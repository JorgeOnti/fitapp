'use client';

import { ArrowDown, ArrowLeft, ArrowLeftRight, ArrowUp, Lock, Plus, Star, ThumbsDown, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { BigButton } from '@/components/ui/BigButton';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Chip } from '@/components/ui/Chip';
import { ChipGroup } from '@/components/ui/ChipGroup';
import { Stepper } from '@/components/ui/Stepper';
import { useToast } from '@/components/ui/Toast';
import { formatExerciseTarget, sideSuffix } from '@/domain/exercise-units';
import { formatWeight } from '@/domain/units';
import {
  addCardioBlock,
  addPlanExercise,
  movePlanDay,
  removeCardioBlock,
  removePlanExercise,
  reorderPlanExercises,
  swapExercise,
  toggleFavorite,
  updatePlanExercise,
} from '@/server/actions/plan';
import { setExercisePreference } from '@/server/actions/preferences';
import type { PlanDayView } from '@/server/queries/plan';
import type { Database, Tables } from '@/types/database';

type CardioType = Database['public']['Enums']['cardio_type'];
type CardioIntensity = Database['public']['Enums']['cardio_intensity'];

const CARDIO_LABELS: Record<CardioType, string> = {
  caminata: 'Caminata',
  trote: 'Trote',
  bici: 'Bici',
  eliptica: 'Elíptica',
  escalera: 'Escalera',
  remo: 'Remo',
  cuerda: 'Cuerda',
  hiit: 'HIIT',
};

export interface PastDayActivity {
  sessions: {
    id: string;
    title: string;
    activeMinutes: number;
    kcal: number;
    exercises: {
      id: string;
      exerciseId: string;
      name: string;
      loadType: Database['public']['Enums']['load_type'];
      sets: {
        id: string;
        weightKg: number | null;
        reps: number | null;
        seconds: number | null;
      }[];
    }[];
  }[];
  cardioLogs: {
    id: string;
    cardioType: CardioType;
    minutes: number;
    intensity: CardioIntensity;
    kcal: number;
  }[];
  sportLogs: {
    id: string;
    name: string;
    emoji: string;
    minutes: number;
    kcal: number;
  }[];
  usedWildcard: boolean;
}

export function DayEditorClient({
  weekStart,
  day,
  catalog,
  initialFavorites,
  movableDates,
  readOnly = false,
  viewerUnit = 'kg',
  pastActivity = null,
}: {
  weekStart: string;
  day: PlanDayView;
  catalog: Tables<'exercises'>[];
  initialFavorites: string[];
  movableDates: string[];
  readOnly?: boolean;
  viewerUnit?: 'kg' | 'lb';
  pastActivity?: PastDayActivity | null;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [exercises, setExercises] = useState(day.exercises);
  const [prevDayExercises, setPrevDayExercises] = useState(day.exercises);
  if (prevDayExercises !== day.exercises) {
    setPrevDayExercises(day.exercises);
    setExercises(day.exercises);
  }
  const [favorites, setFavorites] = useState<string[]>(initialFavorites);
  const [swapTargetId, setSwapTargetId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [cardioOpen, setCardioOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [editItem, setEditItem] = useState<PlanDayView['exercises'][number] | null>(null);
  const editUnit = editItem?.exercise?.load_type === 'tiempo' ? 'Segundos' : 'Reps';
  const editSide = editItem ? sideSuffix(editItem.exercise_id) : '';
  const [search, setSearch] = useState('');

  const [cardioType, setCardioType] = useState<CardioType>('caminata');
  const [cardioMin, setCardioMin] = useState(20);
  const [cardioIntensity, setCardioIntensity] = useState<CardioIntensity>('moderada');

  const [dislikedIds, setDislikedIds] = useState<string[]>([]);
  const swapTarget = swapTargetId ? exercises.find((e) => e.id === swapTargetId) ?? null : null;
  const swapMuscle = swapTarget?.exercise?.primary_muscle ?? null;
  const isCatalogOpen = Boolean(swapTargetId) || addOpen;
  const filteredCatalog = useMemo(() => {
    if (!isCatalogOpen) return [];
    const target = swapTargetId ? exercises.find((e) => e.id === swapTargetId) ?? null : null;
    const muscle = target?.exercise?.primary_muscle ?? null;
    const q = search.trim().toLowerCase();
    return catalog
      .filter(
        (ex) =>
          ex.name.toLowerCase().includes(q) &&
          !dislikedIds.includes(ex.id) &&
          ex.id !== target?.exercise_id
      )
      // Al cambiar, primero los del mismo grupo muscular.
      .sort((a, b) =>
        muscle ? Number(b.primary_muscle === muscle) - Number(a.primary_muscle === muscle) : 0
      );
  }, [isCatalogOpen, swapTargetId, exercises, catalog, search, dislikedIds]);

  async function handleDislike(pe: PlanDayView['exercises'][number]) {
    setDislikedIds((prev) => [...prev, pe.exercise_id]);
    setFavorites((prev) => prev.filter((id) => id !== pe.exercise_id));
    const res = await setExercisePreference({ exerciseId: pe.exercise_id, preference: 'dislike' });
    if (!res.ok) {
      showToast({ message: res.error.message });
      return;
    }
    showToast({
      message: 'No lo volveremos a programar. Elige con qué cambiarlo 👇',
      onUndo: async () => {
        setDislikedIds((prev) => prev.filter((id) => id !== pe.exercise_id));
        await setExercisePreference({ exerciseId: pe.exercise_id, preference: 'none' });
      },
    });
    setSearch('');
    setSwapTargetId(pe.id);
  }

  async function handleRemove(pe: PlanDayView['exercises'][number]) {
    setExercises((prev) => prev.filter((item) => item.id !== pe.id));
    const res = await removePlanExercise(pe.id);
    if (res.ok) {
      showToast({
        message: 'Ejercicio quitado',
        onUndo: async () => {
          await addPlanExercise({ planDayId: day.id, exerciseId: pe.exercise_id });
          router.refresh();
        },
      });
      router.refresh();
    } else {
      setExercises((prev) => [...prev, pe]);
      showToast({ message: res.error.message });
    }
  }

  async function handleReorder(idx: number, dir: -1 | 1) {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= exercises.length) return;
    const copy = [...exercises];
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved!);
    setExercises(copy);
    await reorderPlanExercises({
      planDayId: day.id,
      orderedIds: copy.map((e) => e.id),
    });
  }

  async function handleToggleFav(exId: string) {
    const res = await toggleFavorite(exId);
    if (res.ok) {
      setFavorites((prev) =>
        res.data.isFavorite ? [...prev, exId] : prev.filter((id) => id !== exId)
      );
    }
  }

  async function handleSaveCardio() {
    const res = await addCardioBlock({
      planDayId: day.id,
      cardioType,
      minutes: cardioMin,
      intensity: cardioIntensity,
      distanceKm: null,
    });
    if (res.ok) {
      setCardioOpen(false);
      router.refresh();
    } else {
      showToast({ message: res.error.message });
    }
  }

  if (readOnly) {
    const hasActivity = Boolean(
      pastActivity &&
        (pastActivity.sessions.length > 0 ||
          pastActivity.cardioLogs.length > 0 ||
          pastActivity.sportLogs.length > 0 ||
          pastActivity.usedWildcard)
    );
    return (
      <main className="space-y-4">
        <header className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Link
              href={`/plan/${weekStart}`}
              aria-label="Volver al plan"
              className="min-w-[44px] min-h-[44px] rounded-full bg-[var(--surface-2)] inline-flex items-center justify-center shrink-0"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
            </Link>
            <div className="min-w-0">
              <h1 className="text-lg font-extrabold font-heading truncate">
                {day.title ?? day.template ?? (day.kind === 'descanso' ? 'Descanso' : 'Resumen del día')}
              </h1>
              <p className="text-xs text-[var(--text-muted)]">{day.date}</p>
            </div>
          </div>
          <span className="rounded-full bg-[var(--surface-2)] border border-[var(--border)] px-3 py-1.5 text-xs font-semibold text-[var(--text-muted)] inline-flex items-center gap-1 shrink-0">
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            Solo lectura
          </span>
        </header>

        <section className="space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Lo que hiciste
          </h2>
          {!hasActivity ? (
            <div className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 text-sm text-[var(--text-muted)]">
              Sin actividad registrada este día.
            </div>
          ) : (
            <div className="space-y-2.5">
              {pastActivity?.usedWildcard ? (
                <div className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 text-sm font-semibold">
                  🛋️ Usaste un comodín (día off)
                </div>
              ) : null}

              {pastActivity?.sessions.map((sess) => (
                <div
                  key={sess.id}
                  className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-sm">✅ {sess.title}</p>
                    <span className="text-xs text-[var(--text-muted)] tabular-nums shrink-0">
                      {sess.activeMinutes} min · ≈ {sess.kcal} kcal
                    </span>
                  </div>
                  <div className="space-y-2">
                    {sess.exercises.map((ex) => (
                      <div key={ex.id} className="space-y-0.5">
                        <p className="text-xs font-semibold">{ex.name}</p>
                        <p className="text-xs text-[var(--text-muted)] tabular-nums">
                          {ex.sets
                            .map((s) => {
                              if (ex.loadType === 'tiempo') return `${s.seconds ?? 0} s`;
                              if (s.weightKg !== null && s.weightKg > 0) {
                                return `${formatWeight(s.weightKg, viewerUnit)} × ${s.reps ?? 0}`;
                              }
                              return `${s.reps ?? 0} reps`;
                            })
                            .join(' · ')}
                          {sideSuffix(ex.exerciseId)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              {pastActivity?.cardioLogs.map((c) => (
                <div
                  key={c.id}
                  className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] px-4 py-3 flex items-center justify-between text-sm"
                >
                  <span className="font-semibold">
                    🏃 {CARDIO_LABELS[c.cardioType]} · {c.intensity}
                  </span>
                  <span className="text-xs text-[var(--text-muted)] tabular-nums">
                    {c.minutes} min · ≈ {c.kcal} kcal
                  </span>
                </div>
              ))}

              {pastActivity?.sportLogs.map((sl) => (
                <div
                  key={sl.id}
                  className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] px-4 py-3 flex items-center justify-between text-sm"
                >
                  <span className="font-semibold">
                    {sl.emoji} {sl.name}
                  </span>
                  <span className="text-xs text-[var(--text-muted)] tabular-nums">
                    {sl.minutes} min · ≈ {sl.kcal} kcal
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {exercises.length > 0 || day.cardioBlocks.length > 0 ? (
          <section className="space-y-2.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Plan original
            </h2>
            {exercises.map((pe) => (
              <div
                key={pe.id}
                className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-3.5"
              >
                <p className="font-bold text-sm truncate">{pe.exercise?.name ?? pe.exercise_id}</p>
                <p className="text-xs text-[var(--text-muted)] tabular-nums">
                  {formatExerciseTarget(pe.exercise_id, pe.exercise?.load_type, pe.sets, pe.reps_min, pe.reps_max)}
                  {' · '}descanso {pe.rest_seconds} s
                </p>
              </div>
            ))}
            {day.cardioBlocks.map((cb) => (
              <div
                key={cb.id}
                className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] px-4 py-3 text-sm font-semibold tabular-nums"
              >
                🏃 {CARDIO_LABELS[cb.cardio_type]} · {cb.minutes} min · {cb.intensity}
              </div>
            ))}
          </section>
        ) : null}
      </main>
    );
  }

  return (
    <main className="space-y-4">
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Link
            href={`/plan/${weekStart}`}
            aria-label="Volver al plan"
            className="min-w-[44px] min-h-[44px] rounded-full bg-[var(--surface-2)] inline-flex items-center justify-center shrink-0"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </Link>
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold font-heading truncate">
              {day.title ?? day.template ?? 'Editar sesión'}
            </h1>
            <p className="text-xs text-[var(--text-muted)]">{day.date}</p>
          </div>
        </div>
        <Chip onClick={() => setMoveOpen(true)}>Mover día</Chip>
      </header>

      <div className="space-y-2.5">
        {exercises.map((pe, idx) => (
          <div
            key={pe.id}
            className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-3.5 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setEditItem(pe)}
                className="text-left min-w-0 flex-1 cursor-pointer"
              >
                <p className="font-bold text-sm truncate">{pe.exercise?.name ?? pe.exercise_id}</p>
                <p className="text-xs text-[var(--text-muted)] tabular-nums">
                  {formatExerciseTarget(pe.exercise_id, pe.exercise?.load_type, pe.sets, pe.reps_min, pe.reps_max)}
                  {' · '}descanso {pe.rest_seconds} s
                </p>
              </button>
              <button
                type="button"
                aria-label="Favorito"
                onClick={() => void handleToggleFav(pe.exercise_id)}
                className="min-w-[44px] min-h-[44px] rounded-full bg-[var(--surface-2)] inline-flex items-center justify-center cursor-pointer"
              >
                <Star
                  className={`w-4 h-4 ${favorites.includes(pe.exercise_id) ? 'fill-[var(--pr-gold)] text-[var(--pr-gold)]' : 'text-[var(--text-muted)]'}`}
                  aria-hidden="true"
                />
              </button>
            </div>
            <div className="flex items-center justify-end gap-1.5">
              <button
                type="button"
                aria-label="Subir ejercicio"
                disabled={idx === 0}
                onClick={() => void handleReorder(idx, -1)}
                className="min-w-[44px] min-h-[44px] rounded-full bg-[var(--surface-2)] inline-flex items-center justify-center disabled:opacity-30 cursor-pointer"
              >
                <ArrowUp className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Bajar ejercicio"
                disabled={idx === exercises.length - 1}
                onClick={() => void handleReorder(idx, 1)}
                className="min-w-[44px] min-h-[44px] rounded-full bg-[var(--surface-2)] inline-flex items-center justify-center disabled:opacity-30 cursor-pointer"
              >
                <ArrowDown className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="No me gusta este ejercicio"
                onClick={() => void handleDislike(pe)}
                className="min-w-[44px] min-h-[44px] rounded-full bg-[var(--surface-2)] inline-flex items-center justify-center cursor-pointer text-[var(--text-muted)]"
              >
                <ThumbsDown className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Cambiar ejercicio"
                onClick={() => {
                  setSearch('');
                  setSwapTargetId(pe.id);
                }}
                className="min-w-[44px] min-h-[44px] rounded-full bg-[var(--surface-2)] inline-flex items-center justify-center cursor-pointer"
              >
                <ArrowLeftRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Quitar ejercicio"
                onClick={() => void handleRemove(pe)}
                className="min-w-[44px] min-h-[44px] rounded-full bg-[var(--surface-2)] text-[var(--danger)] inline-flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {day.cardioBlocks.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Bloques de cardio
          </h2>
          {day.cardioBlocks.map((cb) => (
            <div
              key={cb.id}
              className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] px-4 py-3 flex items-center justify-between"
            >
              <span className="text-sm font-semibold tabular-nums">
                🏃 {CARDIO_LABELS[cb.cardio_type]} · {cb.minutes} min · {cb.intensity}
              </span>
              <button
                type="button"
                aria-label="Quitar bloque de cardio"
                onClick={() => {
                  void removeCardioBlock(cb.id).then(() => router.refresh());
                }}
                className="min-w-[44px] min-h-[44px] rounded-full bg-[var(--surface-2)] text-[var(--danger)] inline-flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          ))}
        </section>
      ) : null}

      <div className="grid grid-cols-2 gap-2.5">
        <Chip
          onClick={() => {
            setSearch('');
            setAddOpen(true);
          }}
          className="w-full"
        >
          <Plus className="w-4 h-4 inline mr-1" aria-hidden="true" />
          Ejercicio
        </Chip>
        <Chip onClick={() => setCardioOpen(true)} className="w-full">
          <Plus className="w-4 h-4 inline mr-1" aria-hidden="true" />
          Bloque cardio
        </Chip>
      </div>

      {/* Swap / Add sheet */}
      <BottomSheet
        open={Boolean(swapTargetId) || addOpen}
        onClose={() => {
          setSwapTargetId(null);
          setAddOpen(false);
        }}
        title={swapTargetId ? 'Cambiar ejercicio' : 'Agregar ejercicio'}
      >
        <div className="space-y-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar ejercicio…"
            className="w-full min-h-[44px] rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] px-4 text-sm"
          />
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {filteredCatalog.map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={async () => {
                  if (swapTargetId) {
                    const prev = exercises;
                    const targetId = swapTargetId;
                    setSwapTargetId(null);
                    setExercises((curr) =>
                      curr.map((item) =>
                        item.id === targetId
                          ? { ...item, exercise_id: ex.id, exercise: ex, note: null }
                          : item
                      )
                    );
                    const res = await swapExercise({ planExerciseId: targetId, exerciseId: ex.id });
                    if (!res.ok) {
                      setExercises(prev);
                      showToast({ message: res.error.message });
                    } else {
                      showToast({ message: `Cambiado por ${ex.name}` });
                      router.refresh();
                    }
                  } else {
                    setAddOpen(false);
                    const res = await addPlanExercise({ planDayId: day.id, exerciseId: ex.id });
                    if (!res.ok) {
                      showToast({ message: res.error.message });
                    } else {
                      const nextPosition = Math.max(0, ...exercises.map((e) => e.position)) + 1;
                      const isTime = ex.load_type === 'tiempo';
                      setExercises((curr) => [
                        ...curr,
                        {
                          id: res.data.id,
                          plan_day_id: day.id,
                          user_id: day.user_id,
                          position: nextPosition,
                          exercise_id: ex.id,
                          exercise: ex,
                          slot_pattern: null,
                          slot_type: 'secundario',
                          sets: 3,
                          reps_min: isTime ? 30 : 8,
                          reps_max: isTime ? 45 : 12,
                          rest_seconds: 90,
                          suggested_weight_kg: null,
                          progression_hint: null,
                          note: null,
                        },
                      ]);
                      showToast({ message: `Agregado: ${ex.name}` });
                      router.refresh();
                    }
                  }
                }}
                className="cv-auto min-h-[48px] w-full rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] px-4 py-2 text-left cursor-pointer"
              >
                <p className="text-sm font-bold">{ex.name}{sideSuffix(ex.id)}</p>
                <p className="text-xs text-[var(--text-muted)]">
                  {swapMuscle && ex.primary_muscle === swapMuscle ? '⭐ mismo músculo · ' : ''}
                  {ex.primary_muscle} · {ex.min_equipment}
                </p>
              </button>
            ))}
          </div>
        </div>
      </BottomSheet>

      {/* Edit sets/reps/rest */}
      <BottomSheet
        open={Boolean(editItem)}
        onClose={() => setEditItem(null)}
        title={editItem?.exercise?.name ?? 'Ajustar'}
      >
        {editItem ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">Series</span>
              <Stepper
                value={editItem.sets}
                min={1}
                max={10}
                label="Series"
                onChange={(sets) => setEditItem({ ...editItem, sets })}
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">{editUnit} mín.{editSide}</span>
              <Stepper
                value={editItem.reps_min}
                min={1}
                max={60}
                label={`${editUnit} mín.${editSide}`}
                onChange={(reps_min) => setEditItem({ ...editItem, reps_min })}
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">{editUnit} máx.{editSide}</span>
              <Stepper
                value={editItem.reps_max}
                min={editItem.reps_min}
                max={120}
                label={`${editUnit} máx.${editSide}`}
                onChange={(reps_max) => setEditItem({ ...editItem, reps_max })}
              />
            </div>
            <div className="space-y-2">
              <span className="text-sm font-semibold">Descanso</span>
              <ChipGroup role="radiogroup" label="Descanso">
                {[45, 60, 90, 120, 180].map((sec) => (
                  <Chip
                    key={sec}
                    radio
                    selected={editItem.rest_seconds === sec}
                    onClick={() => setEditItem({ ...editItem, rest_seconds: sec })}
                  >
                    {sec} s
                  </Chip>
                ))}
              </ChipGroup>
            </div>
            <BigButton
              onClick={async () => {
                const prev = exercises;
                const item = editItem;
                setEditItem(null);
                setExercises((curr) =>
                  curr.map((currItem) =>
                    currItem.id === item.id
                      ? {
                          ...currItem,
                          sets: item.sets,
                          reps_min: item.reps_min,
                          reps_max: item.reps_max,
                          rest_seconds: item.rest_seconds,
                        }
                      : currItem
                  )
                );
                const res = await updatePlanExercise({
                  id: item.id,
                  sets: item.sets,
                  repsMin: item.reps_min,
                  repsMax: item.reps_max,
                  restSeconds: item.rest_seconds,
                });
                if (!res.ok) {
                  setExercises(prev);
                  showToast({ message: res.error.message });
                } else {
                  router.refresh();
                }
              }}
            >
              Guardar cambios
            </BigButton>
          </div>
        ) : null}
      </BottomSheet>

      {/* Add Cardio Block */}
      <BottomSheet open={cardioOpen} onClose={() => setCardioOpen(false)} title="Bloque de cardio">
        <div className="space-y-4">
          <ChipGroup role="radiogroup" label="Tipo">
            {(['caminata', 'trote', 'bici', 'eliptica', 'escalera', 'remo', 'cuerda', 'hiit'] as const).map((t) => (
              <Chip key={t} radio selected={cardioType === t} onClick={() => setCardioType(t)}>
                {CARDIO_LABELS[t]}
              </Chip>
            ))}
          </ChipGroup>
          <ChipGroup role="radiogroup" label="Tiempo">
            {[10, 15, 20, 30, 45].map((m) => (
              <Chip key={m} radio selected={cardioMin === m} onClick={() => setCardioMin(m)}>
                {m} min
              </Chip>
            ))}
          </ChipGroup>
          <ChipGroup role="radiogroup" label="Intensidad">
            {(['suave', 'moderada', 'intensa'] as const).map((i) => (
              <Chip key={i} radio selected={cardioIntensity === i} onClick={() => setCardioIntensity(i)}>
                {i}
              </Chip>
            ))}
          </ChipGroup>
          <BigButton onClick={() => void handleSaveCardio()}>Agregar cardio</BigButton>
        </div>
      </BottomSheet>

      {/* Move Day */}
      <BottomSheet open={moveOpen} onClose={() => setMoveOpen(false)} title="Mover a otro día">
        <ChipGroup>
          {movableDates.map((d) => (
            <Chip
              key={d}
              selected={d === day.date}
              onClick={() => {
                void movePlanDay({ planDayId: day.id, targetDate: d }).then((res) => {
                  setMoveOpen(false);
                  if (res.ok) router.push(`/plan/${weekStart}`);
                  else showToast({ message: res.error.message });
                });
              }}
            >
              {d}
            </Chip>
          ))}
        </ChipGroup>
      </BottomSheet>
    </main>
  );
}
