'use client';

import { Check, Copy, Pause, Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { BigButton } from '@/components/ui/BigButton';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Chip } from '@/components/ui/Chip';
import { useToast } from '@/components/ui/Toast';
import { playRestChime, vibrate } from '@/lib/haptics';
import { enqueueOutboxOp, flushOutbox, subscribeOutbox } from '@/lib/outbox';
import {
  adjustRestTimer,
  clearRestTimer,
  formatTimerMMSS,
  getRemainingRestSeconds,
  readRestTimer,
  startRestTimer,
  type RestTimerState,
} from '@/lib/rest-timer';
import {
  getLocalSession,
  saveLocalSession,
  type LocalExerciseState,
  type LocalSessionState,
  type LocalSetState,
} from '@/lib/workout-store';
import { finishSession } from '@/server/actions/workout';
import type { SessionForLoggingView } from '@/server/queries/workout';
import type { Tables } from '@/types/database';

function buildInitialLocalState(view: SessionForLoggingView): LocalSessionState {
  const unit = view.viewerUnit;
  const exercises: LocalExerciseState[] = view.exercises.map((ex) => {
    const loadType = ex.exercise?.load_type ?? 'ext';
    const doneSets = ex.sets;
    const count = Math.max(ex.planned_sets, doneSets.length, 1);
    const sets: LocalSetState[] = [];
    for (let i = 0; i < count; i++) {
      const existing = doneSets.find((s) => s.set_index === i + 1);
      const ghost = ex.ghostSets[i] ?? ex.ghostSets[ex.ghostSets.length - 1] ?? null;
      sets.push({
        id: existing?.id ?? crypto.randomUUID(),
        setIndex: i + 1,
        weightInput: existing?.displayWeight ?? null,
        unit: existing ? unit : null,
        reps: existing?.reps ?? null,
        seconds: existing?.seconds ?? null,
        isWarmup: existing?.is_warmup ?? false,
        completed: Boolean(existing),
        completedAt: existing?.completed_at ?? null,
        ghostWeight: ghost?.displayWeight ?? null,
        ghostReps: ghost?.reps ?? (loadType === 'tiempo' ? null : ex.reps_min),
        ghostSeconds: ghost?.seconds ?? (loadType === 'tiempo' ? ex.reps_min : null),
      });
    }
    return {
      id: ex.id,
      exerciseId: ex.exercise_id,
      name: ex.exercise?.name ?? ex.exercise_id,
      loadType,
      incrementKg: ex.exercise?.increment_kg !== null && ex.exercise?.increment_kg !== undefined ? Number(ex.exercise.increment_kg) : 2.5,
      incrementLb: ex.exercise?.increment_lb !== null && ex.exercise?.increment_lb !== undefined ? Number(ex.exercise.increment_lb) : 5,
      position: ex.position,
      plannedSets: ex.planned_sets,
      repsMin: ex.reps_min,
      repsMax: ex.reps_max,
      restSeconds: ex.rest_seconds,
      sets,
    };
  });

  return {
    sessionId: view.session.id,
    planDayId: view.session.plan_day_id,
    date: view.session.date,
    title: view.session.title,
    template: view.session.template,
    isLight: view.session.is_light,
    startedAt: view.session.started_at,
    viewerUnit: unit,
    exercises,
    pendingFinish: null,
    updatedAt: Date.now(),
  };
}

export function WorkoutLoggerClient({
  view,
  catalog,
}: {
  view: SessionForLoggingView;
  catalog: Tables<'exercises'>[];
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [session, setSession] = useState<LocalSessionState>(() => buildInitialLocalState(view));
  const [restTimer, setRestTimer] = useState<RestTimerState | null>(null);
  const [restSecondsLeft, setRestSecondsLeft] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [pendingOps, setPendingOps] = useState(0);
  const [offlineMsg, setOfflineMsg] = useState<string | null>(null);
  const [addExOpen, setAddExOpen] = useState(false);
  const [search, setSearch] = useState('');

  // Restaurar estado local de IndexedDB + cronómetro persistido
  useEffect(() => {
    let mounted = true;
    void getLocalSession(view.session.id).then((local) => {
      if (!mounted) return;
      if (local) {
        const serverUpdated = new Date(view.session.started_at).getTime();
        if (local.updatedAt >= serverUpdated && local.exercises.length >= view.exercises.length) {
          setSession(local);
        }
      }
      const savedTimer = readRestTimer();
      if (savedTimer && savedTimer.sessionId === view.session.id) {
        const rem = getRemainingRestSeconds(savedTimer);
        if (rem > 0) {
          setRestTimer(savedTimer);
          setRestSecondsLeft(rem);
        } else {
          clearRestTimer();
        }
      }
    });

    const unsub = subscribeOutbox(setPendingOps);
    return () => {
      mounted = false;
      unsub();
    };
  }, [view.session.id, view.session.started_at, view.exercises.length]);

  // Cronómetro total + descanso
  useEffect(() => {
    const startMs = new Date(session.startedAt).getTime();
    const tick = () => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
      if (restTimer) {
        const rem = getRemainingRestSeconds(restTimer);
        setRestSecondsLeft(rem);
        if (rem === 0) {
          clearRestTimer();
          setRestTimer(null);
          vibrate([80, 40, 80]);
          playRestChime();
        }
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [session.startedAt, restTimer]);

  // Auto-sincronizar y completar pendiente al recuperar conexión (PWA-03)
  useEffect(() => {
    const onOnline = async () => {
      setOfflineMsg(null);
      const res = await flushOutbox();
      if (res.ok && session.pendingFinish) {
        const fin = await finishSession({
          sessionId: session.sessionId,
          effort: session.pendingFinish.effort,
          note: session.pendingFinish.note ?? null,
        });
        if (fin.ok) {
          const cleared = { ...session, pendingFinish: null };
          setSession(cleared);
          await saveLocalSession(cleared);
          router.push(`/entreno/${session.sessionId}/resumen`);
        }
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [session, router]);

  const filteredCatalog = useMemo(
    () => catalog.filter((e) => e.name.toLowerCase().includes(search.trim().toLowerCase())),
    [catalog, search]
  );

  async function persist(next: LocalSessionState) {
    setSession(next);
    await saveLocalSession(next);
  }

  function updateSetField(exId: string, setId: string, patch: Partial<LocalSetState>) {
    const next: LocalSessionState = {
      ...session,
      exercises: session.exercises.map((ex) =>
        ex.id !== exId
          ? ex
          : {
              ...ex,
              sets: ex.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)),
            }
      ),
      updatedAt: session.updatedAt,
    };
    void persist(next);
  }

  function toggleCompleteSet(ex: LocalExerciseState, s: LocalSetState) {
    if (s.completed) {
      updateSetField(ex.id, s.id, { completed: false, completedAt: null });
      void enqueueOutboxOp({ op: 'delete_set', id: s.id });
      return;
    }

    const weightInput =
      ex.loadType === 'tiempo'
        ? null
        : s.weightInput ?? s.ghostWeight ?? (ex.loadType === 'ext' ? 0 : null);
    const reps = ex.loadType === 'tiempo' ? null : s.reps ?? s.ghostReps ?? ex.repsMin;
    const seconds = ex.loadType === 'tiempo' ? s.seconds ?? s.ghostSeconds ?? ex.repsMin : null;
    const completedAt = new Date().toISOString();

    updateSetField(ex.id, s.id, {
      weightInput,
      unit: weightInput !== null ? session.viewerUnit : null,
      reps,
      seconds,
      completed: true,
      completedAt,
    });

    vibrate(25);
    const nextTimer = startRestTimer(session.sessionId, ex.restSeconds);
    setRestTimer(nextTimer);
    setRestSecondsLeft(getRemainingRestSeconds(nextTimer));

    void enqueueOutboxOp({
      op: 'upsert_set',
      id: s.id,
      sessionExerciseId: ex.id,
      sessionId: session.sessionId,
      setIndex: s.setIndex,
      weightInput,
      unit: weightInput !== null ? session.viewerUnit : null,
      reps,
      seconds,
      isWarmup: s.isWarmup,
      completedAt,
    });
  }

  function duplicateLastSet(ex: LocalExerciseState) {
    const done = ex.sets.filter((s) => s.completed);
    const source = done[done.length - 1] ?? ex.sets[ex.sets.length - 1];
    const newSet: LocalSetState = {
      id: crypto.randomUUID(),
      setIndex: ex.sets.length + 1,
      weightInput: source?.weightInput ?? source?.ghostWeight ?? null,
      unit: source?.unit ?? session.viewerUnit,
      reps: source?.reps ?? source?.ghostReps ?? ex.repsMin,
      seconds: source?.seconds ?? source?.ghostSeconds ?? null,
      isWarmup: false,
      completed: false,
      completedAt: null,
      ghostWeight: source?.weightInput ?? source?.ghostWeight ?? null,
      ghostReps: source?.reps ?? source?.ghostReps ?? ex.repsMin,
      ghostSeconds: source?.seconds ?? source?.ghostSeconds ?? null,
    };
    const next: LocalSessionState = {
      ...session,
      exercises: session.exercises.map((item) =>
        item.id === ex.id ? { ...item, sets: [...item.sets, newSet] } : item
      ),
      updatedAt: Date.now(),
    };
    void persist(next);
    showToast({ message: 'Serie duplicada' });
  }

  function stepValue(ex: LocalExerciseState, s: LocalSetState, field: 'weight' | 'reps', dir: -1 | 1) {
    if (field === 'weight') {
      const inc = session.viewerUnit === 'kg' ? (ex.incrementKg ?? 2.5) : (ex.incrementLb ?? 5);
      const base = s.weightInput ?? s.ghostWeight ?? 0;
      const next = Math.max(0, Math.round((base + dir * inc) * 100) / 100);
      updateSetField(ex.id, s.id, { weightInput: next, unit: session.viewerUnit });
    } else if (ex.loadType === 'tiempo') {
      const base = s.seconds ?? s.ghostSeconds ?? ex.repsMin;
      updateSetField(ex.id, s.id, { seconds: Math.max(5, base + dir * 5) });
    } else {
      const base = s.reps ?? s.ghostReps ?? ex.repsMin;
      updateSetField(ex.id, s.id, { reps: Math.max(0, base + dir) });
    }
  }

  function addExerciseToSession(exRow: Tables<'exercises'>) {
    const newId = crypto.randomUUID();
    const newEx: LocalExerciseState = {
      id: newId,
      exerciseId: exRow.id,
      name: exRow.name,
      loadType: exRow.load_type,
      incrementKg: exRow.increment_kg !== null ? Number(exRow.increment_kg) : 2.5,
      incrementLb: exRow.increment_lb !== null ? Number(exRow.increment_lb) : 5,
      position: session.exercises.length + 1,
      plannedSets: 3,
      repsMin: exRow.load_type === 'tiempo' ? 30 : 8,
      repsMax: exRow.load_type === 'tiempo' ? 45 : 12,
      restSeconds: 90,
      sets: [1, 2, 3].map((idx) => ({
        id: crypto.randomUUID(),
        setIndex: idx,
        weightInput: null,
        unit: null,
        reps: null,
        seconds: null,
        isWarmup: false,
        completed: false,
        completedAt: null,
        ghostWeight: null,
        ghostReps: exRow.load_type === 'tiempo' ? null : 10,
        ghostSeconds: exRow.load_type === 'tiempo' ? 30 : null,
      })),
    };
    const next = {
      ...session,
      exercises: [...session.exercises, newEx],
      updatedAt: session.updatedAt,
    };
    void persist(next);
    void enqueueOutboxOp({
      op: 'upsert_session_exercise',
      id: newId,
      sessionId: session.sessionId,
      exerciseId: exRow.id,
      position: newEx.position,
      plannedSets: newEx.plannedSets,
      repsMin: newEx.repsMin,
      repsMax: newEx.repsMax,
      restSeconds: newEx.restSeconds,
    });
    setAddExOpen(false);
  }

  async function handleFinishClick() {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const pending = { ...session, pendingFinish: { effort: 'normal' as const }, updatedAt: Date.now() };
      await persist(pending);
      setOfflineMsg('Sin conexión · se guardará al volver');
      showToast({ message: 'Sin conexión · se guardará al volver' });
      return;
    }
    await flushOutbox();
    router.push(`/entreno/${session.sessionId}/resumen`);
  }

  return (
    <main className="space-y-4 pb-24">
      <header className="flex items-center justify-between gap-2 sticky top-0 z-30 bg-[var(--bg)]/95 backdrop-blur-sm py-2">
        <div className="min-w-0">
          <h1 className="text-lg font-extrabold font-heading truncate">{session.title}</h1>
          <p className="text-xs text-[var(--text-muted)] tabular-nums">
            ⏱ {formatTimerMMSS(elapsedSec)}
            {pendingOps > 0 ? ` · ${pendingOps} por sincronizar` : ''}
          </p>
        </div>
        <Chip selected onClick={() => void handleFinishClick()}>
          Terminar
        </Chip>
      </header>

      {offlineMsg ? (
        <div role="status" className="rounded-2xl bg-[var(--warning)]/15 border border-[var(--warning)]/40 px-4 py-2.5 text-sm font-semibold text-[var(--warning)]">
          {offlineMsg}
        </div>
      ) : null}

      <div className="space-y-4">
        {session.exercises.map((ex) => (
          <section
            key={ex.id}
            className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-base font-bold font-heading truncate">{ex.name}</h2>
                <p className="text-xs text-[var(--text-muted)] tabular-nums">
                  {ex.plannedSets} × {ex.repsMin}-{ex.repsMax} · descanso {ex.restSeconds} s
                </p>
              </div>
              <button
                type="button"
                aria-label="Quitar ejercicio de la sesión"
                onClick={() => {
                  const next = {
                    ...session,
                    exercises: session.exercises.filter((item) => item.id !== ex.id),
                    updatedAt: Date.now(),
                  };
                  void persist(next);
                  void enqueueOutboxOp({ op: 'delete_session_exercise', id: ex.id });
                }}
                className="min-w-[44px] min-h-[44px] rounded-full bg-[var(--surface-2)] text-[var(--text-muted)] inline-flex items-center justify-center cursor-pointer shrink-0"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-2">
              {ex.sets.map((s) => {
                const shownW = s.weightInput ?? s.ghostWeight;
                const isGhostW = s.weightInput === null && s.ghostWeight !== null;
                const shownR =
                  ex.loadType === 'tiempo' ? (s.seconds ?? s.ghostSeconds) : (s.reps ?? s.ghostReps);
                const isGhostR =
                  ex.loadType === 'tiempo'
                    ? s.seconds === null && s.ghostSeconds !== null
                    : s.reps === null && s.ghostReps !== null;

                return (
                  <div
                    key={s.id}
                    className={`rounded-2xl border p-2 flex items-center gap-1.5 ${
                      s.completed
                        ? 'bg-[var(--success)]/12 border-[var(--success)]/40'
                        : 'bg-[var(--surface-2)] border-[var(--border)]'
                    }`}
                  >
                    <button
                      type="button"
                      aria-label={`Serie ${s.setIndex} calentamiento`}
                      aria-pressed={s.isWarmup}
                      onClick={() => updateSetField(ex.id, s.id, { isWarmup: !s.isWarmup })}
                      className={`min-w-[36px] min-h-[44px] rounded-xl text-xs font-bold tabular-nums cursor-pointer ${
                        s.isWarmup ? 'bg-[var(--warning)] text-[#0F1115]' : 'bg-[var(--surface)] text-[var(--text-muted)]'
                      }`}
                    >
                      {s.isWarmup ? 'W' : s.setIndex}
                    </button>

                    {ex.loadType !== 'tiempo' ? (
                      <div className="flex-1 min-w-0 flex items-center justify-center gap-1 bg-[var(--surface)] rounded-xl px-1 py-0.5">
                        <button
                          type="button"
                          aria-label="Bajar peso"
                          onClick={() => stepValue(ex, s, 'weight', -1)}
                          className="min-w-[30px] min-h-[40px] rounded-lg text-sm font-bold text-[var(--text-muted)] cursor-pointer"
                        >
                          −
                        </button>
                        <span
                          className={`text-sm font-bold tabular-nums truncate ${
                            isGhostW ? 'text-[var(--ghost)]' : 'text-[var(--text)]'
                          }`}
                        >
                          {shownW !== null ? `${shownW}` : '0'}
                          <span className="text-[10px] ml-0.5">{session.viewerUnit}</span>
                        </span>
                        <button
                          type="button"
                          aria-label="Subir peso"
                          onClick={() => stepValue(ex, s, 'weight', 1)}
                          className="min-w-[30px] min-h-[40px] rounded-lg text-sm font-bold text-[var(--text-muted)] cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    ) : null}

                    <div className="flex-1 min-w-0 flex items-center justify-center gap-1 bg-[var(--surface)] rounded-xl px-1 py-0.5">
                      <button
                        type="button"
                        aria-label={ex.loadType === 'tiempo' ? 'Bajar segundos' : 'Bajar repeticiones'}
                        onClick={() => stepValue(ex, s, 'reps', -1)}
                        className="min-w-[30px] min-h-[40px] rounded-lg text-sm font-bold text-[var(--text-muted)] cursor-pointer"
                      >
                        −
                      </button>
                      <span
                        className={`text-sm font-bold tabular-nums truncate ${
                          isGhostR ? 'text-[var(--ghost)]' : 'text-[var(--text)]'
                        }`}
                      >
                        {shownR ?? 0}
                        <span className="text-[10px] ml-0.5">{ex.loadType === 'tiempo' ? 's' : 'r'}</span>
                      </span>
                      <button
                        type="button"
                        aria-label={ex.loadType === 'tiempo' ? 'Subir segundos' : 'Subir repeticiones'}
                        onClick={() => stepValue(ex, s, 'reps', 1)}
                        className="min-w-[30px] min-h-[40px] rounded-lg text-sm font-bold text-[var(--text-muted)] cursor-pointer"
                      >
                        +
                      </button>
                    </div>

                    <button
                      type="button"
                      data-testid={`complete-set-${ex.position}-${s.setIndex}`}
                      aria-label={`Completar serie ${s.setIndex} de ${ex.name}`}
                      aria-pressed={s.completed}
                      onClick={() => toggleCompleteSet(ex, s)}
                      className={`min-w-[48px] min-h-[48px] w-[48px] h-[48px] rounded-xl inline-flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer ${
                        s.completed
                          ? 'bg-[var(--success)] text-[#0F1115]'
                          : 'bg-[var(--accent)] text-[var(--accent-fg)]'
                      }`}
                    >
                      <Check className="w-5 h-5" strokeWidth={3} aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="flex gap-2">
              <Chip onClick={() => duplicateLastSet(ex)} showCheck={false}>
                <Copy className="w-4 h-4 inline mr-1" aria-hidden="true" />
                Duplicar serie
              </Chip>
            </div>
          </section>
        ))}
      </div>

      <BigButton variant="secondary" onClick={() => { setSearch(''); setAddExOpen(true); }}>
        <Plus className="w-5 h-5" aria-hidden="true" />
        <span>Agregar ejercicio</span>
      </BigButton>

      {/* Rest timer bar */}
      {restTimer && restSecondsLeft > 0 ? (
        <div
          role="region"
          aria-label="Cronómetro de descanso"
          className="fixed bottom-3 left-3 right-3 z-40 mx-auto max-w-md rounded-2xl bg-[var(--surface-2)] border border-[var(--accent)] px-4 py-2.5 flex items-center justify-between gap-2 shadow-2xl"
          style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
        >
          <div className="flex items-center gap-2">
            <Pause className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
            <span className="text-sm font-bold tabular-nums" data-testid="rest-timer-display">
              {formatTimerMMSS(restSecondsLeft)}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Chip
              showCheck={false}
              onClick={() => {
                const next = adjustRestTimer(-15);
                setRestTimer(next);
                setRestSecondsLeft(getRemainingRestSeconds(next));
              }}
              className="px-2.5"
            >
              −15
            </Chip>
            <Chip
              showCheck={false}
              onClick={() => {
                const next = adjustRestTimer(15);
                setRestTimer(next);
                setRestSecondsLeft(getRemainingRestSeconds(next));
              }}
              className="px-2.5"
            >
              +15
            </Chip>
            <Chip
              showCheck={false}
              onClick={() => {
                clearRestTimer();
                setRestTimer(null);
                setRestSecondsLeft(0);
              }}
              className="px-2.5"
            >
              Saltar
            </Chip>
          </div>
        </div>
      ) : null}

      <BottomSheet open={addExOpen} onClose={() => setAddExOpen(false)} title="Agregar ejercicio">
        <div className="space-y-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar…"
            className="w-full min-h-[44px] rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] px-4 text-sm"
          />
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {filteredCatalog.map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => addExerciseToSession(ex)}
                className="min-h-[48px] w-full rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] px-4 py-2 text-left cursor-pointer"
              >
                <p className="text-sm font-bold">{ex.name}</p>
                <p className="text-xs text-[var(--text-muted)]">{ex.primary_muscle}</p>
              </button>
            ))}
          </div>
        </div>
      </BottomSheet>
    </main>
  );
}
