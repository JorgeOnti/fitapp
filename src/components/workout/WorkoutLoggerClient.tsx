'use client';

import {
  Bell,
  Check,
  Copy,
  Flame,
  Home,
  MoreVertical,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sun,
  ThumbsDown,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { memo, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { AppBottomSlot } from '@/components/AppShell';
import { BigButton } from '@/components/ui/BigButton';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Chip } from '@/components/ui/Chip';
import { ChipGroup } from '@/components/ui/ChipGroup';
import { Stepper } from '@/components/ui/Stepper';
import { useToast } from '@/components/ui/Toast';
import { StartCountdownOverlay } from '@/components/workout/StartCountdownOverlay';
import { formatExerciseTarget, sideSuffix } from '@/domain/exercise-units';
import { playRestChime, playTimerGo, playTimerTick, unlockAudio, vibrate } from '@/lib/haptics';
import {
  buildSnapshot,
  cancelRestPush,
  clearLiveNotification,
  describeSet,
  nextPendingSet,
  notificationsAllowed,
  publishLiveWorkout,
  readKeepAwakePref,
  requestWakeLock,
  wakeLockSupported,
  writeKeepAwakePref,
} from '@/lib/live-workout';
import { discardSessionOutboxOps, enqueueOutboxOp, flushOutbox, subscribeOutbox } from '@/lib/outbox';
import {
  adjustRestTimer,
  createRestTimer,
  formatTimerMMSS,
  getRemainingRestSeconds,
  persistRestTimer,
  readRestTimer,
  type RestTimerState,
} from '@/lib/rest-timer';
import {
  getLocalSession,
  removeLocalSession,
  saveLocalSession,
  type LocalCardioEntry,
  type LocalExerciseState,
  type LocalSessionState,
  type LocalSetState,
} from '@/lib/workout-store';
import { setExercisePreference } from '@/server/actions/preferences';
import { cancelSession, finishSession, getExerciseGhosts } from '@/server/actions/workout';
import type { SessionForLoggingView } from '@/server/queries/workout';
import type { Tables } from '@/types/database';
import {
  CARDIO_LABEL,
  CARDIO_OPTIONS,
  WARMUP_MINUTES,
  buildInitialLocalState,
  fmtNum,
  ghostFor,
  holdIntervalResult,
  newSet,
  nextSetIndex,
  normalizeLocal,
  sortSets,
  summarizeGhosts,
  warmupTips,
} from './workout-helpers';

export type WorkoutCatalogItem = Pick<
  Tables<'exercises'>,
  'id' | 'name' | 'primary_muscle' | 'load_type' | 'increment_kg' | 'increment_lb'
>;

type CardioType = LocalCardioEntry['cardioType'];
type CardioIntensity = LocalCardioEntry['intensity'];

function setDone(s: LocalSetState) {
  return s.completed;
}

const EMPTY_DRAFTS: Record<string, string> = {};

function shallowEqualDrafts(a: Record<string, string>, b: Record<string, string>): boolean {
  if (a === b) return true;
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) return false;
  for (const k of aKeys) {
    if (a[k] !== b[k]) return false;
  }
  return true;
}

interface ActiveHoldTimer {
  exId: string;
  setId: string;
  phase: 'prep' | 'running' | 'paused';
  targetSeconds: number;
  firstSideSeconds: number | null;
  endsAtMs: number;
  pausedRemainingMs: number;
}

interface WorkoutExerciseCardProps {
  ex: LocalExerciseState;
  viewerUnit: 'kg' | 'lb';
  isJustFinished: boolean;
  justCompletedSetId: string | null;
  activeHold: ActiveHoldTimer | null;
  holdNowMs: number;
  drafts: Record<string, string>;
  handlersRef: MutableRefObject<ExerciseCardHandlers>;
}

function areExerciseCardPropsEqual(
  prev: WorkoutExerciseCardProps,
  next: WorkoutExerciseCardProps
): boolean {
  return (
    prev.ex === next.ex &&
    prev.viewerUnit === next.viewerUnit &&
    prev.isJustFinished === next.isJustFinished &&
    prev.justCompletedSetId === next.justCompletedSetId &&
    prev.activeHold === next.activeHold &&
    (prev.activeHold === null && next.activeHold === null ? true : prev.holdNowMs === next.holdNowMs) &&
    prev.handlersRef === next.handlersRef &&
    shallowEqualDrafts(prev.drafts, next.drafts)
  );
}

interface ExerciseCardHandlers {
  applySuggested: (ex: LocalExerciseState) => void;
  openExMenu: (exId: string) => void;
  openSetMenu: (exId: string, setId: string) => void;
  stepValue: (ex: LocalExerciseState, s: LocalSetState, field: 'weight' | 'reps', dir: -1 | 1) => void;
  onTypeNumber: (ex: LocalExerciseState, s: LocalSetState, field: 'w' | 'r', raw: string) => void;
  clearDraft: (setId: string, field: 'w' | 'r') => void;
  toggleCompleteSet: (ex: LocalExerciseState, s: LocalSetState) => void;
  startHoldTimer: (ex: LocalExerciseState, s: LocalSetState) => void;
  skipHoldPrep: () => void;
  togglePauseHoldTimer: () => void;
  extendHoldTimer: (deltaSec: number) => void;
  cancelHoldTimer: () => void;
  finishHoldTimerEarly: () => void;
  addSet: (ex: LocalExerciseState) => void;
  addWarmupSets: (ex: LocalExerciseState) => void;
}

const WorkoutExerciseCard = memo(function WorkoutExerciseCard({
  ex,
  viewerUnit,
  isJustFinished,
  justCompletedSetId,
  activeHold,
  holdNowMs,
  drafts,
  handlersRef,
}: WorkoutExerciseCardProps) {
  const side = sideSuffix(ex.exerciseId);
  let workNumber = 0;
  const hasWarmups = ex.sets.some((s) => s.isWarmup);
  const workSets = ex.sets.filter((s) => !s.isWarmup);
  const exAllDone = workSets.length > 0 && workSets.every((s) => s.completed);
  const nextPendingTimeSet =
    ex.loadType === 'tiempo' ? (ex.sets.find((s) => !s.completed) ?? null) : null;
  const nextPendingTimeTargetSec = nextPendingTimeSet
    ? (nextPendingTimeSet.seconds ?? nextPendingTimeSet.ghostSeconds ?? ex.repsMin)
    : 0;
  const holdSet = activeHold ? ex.sets.find((s) => s.id === activeHold.setId) ?? null : null;
  const holdRemainingMs = activeHold
    ? activeHold.phase === 'paused'
      ? activeHold.pausedRemainingMs
      : Math.max(0, activeHold.endsAtMs - holdNowMs)
    : 0;
  const holdRemainingSec = Math.ceil(holdRemainingMs / 1000);
  const holdTotalMs = activeHold
    ? (activeHold.phase === 'prep' ? 3 : activeHold.targetSeconds) * 1000
    : 1000;
  const holdElapsedPct = activeHold
    ? Math.min(100, Math.max(0, Math.round(((holdTotalMs - holdRemainingMs) / Math.max(1, holdTotalMs)) * 100)))
    : 0;

  return (
    <section
      className={`rounded-[20px] bg-[var(--surface)] border p-4 space-y-3 transition-colors duration-200 [contain:layout_style] ${
        exAllDone ? 'border-[var(--success)]/50' : 'border-[var(--border)]'
      } ${isJustFinished ? 'animate-set-flash' : ''}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base font-bold font-heading">{ex.name}</h2>
            {exAllDone ? (
              <span className="rounded-full bg-[var(--success)]/15 border border-[var(--success)]/40 px-2 py-0.5 text-[11px] font-bold text-[var(--success)] animate-card-rise">
                ✓ Listo
              </span>
            ) : null}
          </div>
          <p className="text-xs text-[var(--text-muted)] tabular-nums">
            {formatExerciseTarget(ex.exerciseId, ex.loadType, ex.plannedSets, ex.repsMin, ex.repsMax)}
            {' · '}descanso {ex.restSeconds} s
          </p>
          {side ? (
            <p className="text-xs font-medium text-[var(--accent)] mt-1">
              Registra {ex.loadType === 'tiempo' ? 'el tiempo' : 'las reps'}{side}, sin sumarlos.
              {' '}Marca la serie al terminar ambos lados.
            </p>
          ) : null}
          {ex.lastSummary ? (
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              ↺ Última vez: <span className="font-semibold text-[var(--text)]">{ex.lastSummary}{side}</span>
            </p>
          ) : null}
          {ex.suggestedWeight != null && ex.progressionHint && ex.progressionHint !== 'mantener' ? (
            <button
              type="button"
              onClick={() => handlersRef.current.applySuggested(ex)}
              className="mt-1 min-h-[32px] text-xs font-bold text-[var(--accent)] cursor-pointer text-left"
            >
              ↗ Hoy puedes subir a {fmtNum(ex.suggestedWeight)} {viewerUnit} ({ex.progressionHint}) · Usar
            </button>
          ) : null}
        </div>
        <button
          type="button"
          aria-label={`Opciones de ${ex.name}`}
          onClick={() => handlersRef.current.openExMenu(ex.id)}
          className="min-w-[44px] min-h-[44px] rounded-full bg-[var(--surface-2)] text-[var(--text-muted)] inline-flex items-center justify-center cursor-pointer shrink-0"
        >
          <MoreVertical className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {activeHold ? (
        <div
          role="region"
          aria-label={`Cuenta regresiva de ${ex.name}`}
          className={`rounded-2xl bg-[var(--surface-2)] border p-3.5 space-y-2.5 animate-card-rise ${
            activeHold.phase === 'prep' ? 'border-[var(--warning)]' : 'border-[var(--accent)]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                activeHold.phase === 'prep'
                  ? 'bg-[var(--warning)]/20 text-[var(--warning)]'
                  : activeHold.phase === 'paused'
                    ? 'bg-[var(--surface)] text-[var(--text-muted)]'
                    : 'bg-[var(--accent)]/20 text-[var(--accent)]'
              }`}
            >
              {side ? (activeHold.firstSideSeconds === null ? 'Lado 1 de 2 · ' : 'Lado 2 de 2 · ') : ''}
              {activeHold.phase === 'prep'
                ? activeHold.firstSideSeconds === null ? 'Prepárate…' : 'Cambia de lado'
                : activeHold.phase === 'paused'
                  ? 'En pausa'
                  : 'En curso'}
            </span>
            <button
              type="button"
              aria-label="Cancelar temporizador"
              onClick={() => handlersRef.current.cancelHoldTimer()}
              className="min-w-[36px] min-h-[36px] rounded-full bg-[var(--surface)] text-[var(--text-muted)] inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="text-center space-y-0.5">
            <p
              className={`text-5xl font-extrabold font-heading tabular-nums ${
                activeHold.phase === 'prep' ? 'text-[var(--warning)] animate-countdown-pop' : 'text-[var(--text)]'
              }`}
              key={activeHold.phase === 'prep' ? `prep-${holdRemainingSec}` : 'hold-run'}
            >
              {activeHold.phase === 'prep'
                ? Math.max(1, holdRemainingSec)
                : formatTimerMMSS(holdRemainingSec)}
            </p>
            <p className="text-xs text-[var(--text-muted)] tabular-nums">
              {activeHold.phase === 'prep' ? `Inicia en ${Math.max(1, holdRemainingSec)} · ` : ''}
              Meta: {activeHold.targetSeconds} s{side}
            </p>
          </div>

          <div className="h-2 w-full rounded-full bg-[var(--surface)] overflow-hidden">
            <div
              className={`h-full w-full origin-left rounded-full transition-transform duration-200 ease-linear ${
                activeHold.phase === 'prep' ? 'bg-[var(--warning)]' : 'bg-[var(--accent)]'
              }`}
              style={{ transform: `scaleX(${holdElapsedPct / 100})` }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            {activeHold.phase === 'prep' ? (
              <Chip selected showCheck={false} onClick={() => handlersRef.current.skipHoldPrep()}>
                Empezar ya
              </Chip>
            ) : (
              <>
                <Chip showCheck={false} onClick={() => handlersRef.current.togglePauseHoldTimer()}>
                  {activeHold.phase === 'paused' ? (
                    <>
                      <Play className="w-3.5 h-3.5 inline mr-1 fill-current" aria-hidden="true" />
                      Seguir
                    </>
                  ) : (
                    <>
                      <Pause className="w-3.5 h-3.5 inline mr-1" aria-hidden="true" />
                      Pausar
                    </>
                  )}
                </Chip>
                {activeHold.firstSideSeconds === null ? (
                  <Chip showCheck={false} onClick={() => handlersRef.current.extendHoldTimer(10)}>
                    +10 s
                  </Chip>
                ) : null}
                {holdSet ? (
                  <Chip showCheck={false} onClick={() => handlersRef.current.startHoldTimer(ex, holdSet)}>
                    <RotateCcw className="w-3.5 h-3.5 inline mr-1" aria-hidden="true" />
                    Reiniciar
                  </Chip>
                ) : null}
                <Chip selected showCheck={false} onClick={() => handlersRef.current.finishHoldTimerEarly()}>
                  {side && activeHold.firstSideSeconds === null ? 'Cambiar de lado' : '✓ Guardar'}
                </Chip>
              </>
            )}
          </div>
        </div>
      ) : null}

      <div className="space-y-2">
        {ex.sets.map((s) => {
          const label = s.isWarmup ? 'W' : String(++workNumber);
          const isTime = ex.loadType === 'tiempo';
          const wDraft = drafts[`${s.id}:w`];
          const rDraft = drafts[`${s.id}:r`];
          const wValue = wDraft ?? (s.weightInput !== null ? fmtNum(s.weightInput) : '');
          const rRaw = isTime ? s.seconds : s.reps;
          const rValue = rDraft ?? (rRaw !== null ? String(rRaw) : '');
          const wGhost = s.ghostWeight !== null ? fmtNum(s.ghostWeight) : '0';
          const rGhost = String((isTime ? s.ghostSeconds : s.ghostReps) ?? 0);
          return (
            <div
              key={s.id}
              className={`rounded-2xl border p-2 flex items-center gap-1.5 transition-colors duration-200 ${
                s.completed
                  ? 'bg-[var(--success)]/12 border-[var(--success)]/40'
                  : s.isWarmup
                    ? 'bg-[var(--warning)]/10 border-[var(--warning)]/30'
                    : 'bg-[var(--surface-2)] border-[var(--border)]'
              } ${justCompletedSetId === s.id ? 'animate-set-flash' : ''}`}
            >
              <button
                type="button"
                aria-label={s.isWarmup ? 'Opciones de la serie de calentamiento' : `Opciones de la serie ${label}`}
                onClick={() => handlersRef.current.openSetMenu(ex.id, s.id)}
                className={`min-w-[36px] min-h-[44px] rounded-xl text-xs font-bold tabular-nums cursor-pointer ${
                  s.isWarmup ? 'bg-[var(--warning)] text-[#0F1115]' : 'bg-[var(--surface)] text-[var(--text-muted)]'
                }`}
              >
                {label}
              </button>

              {!isTime ? (
                <div className="flex-1 min-w-0 flex items-center justify-center gap-0.5 bg-[var(--surface)] rounded-xl px-1 py-0.5">
                  <button
                    type="button"
                    aria-label="Bajar peso"
                    onClick={() => handlersRef.current.stepValue(ex, s, 'weight', -1)}
                    className="min-w-[28px] min-h-[40px] rounded-lg text-sm font-bold text-[var(--text-muted)] cursor-pointer"
                  >
                    −
                  </button>
                  <input
                    aria-label={`Peso serie ${label} (${viewerUnit})`}
                    inputMode="decimal"
                    value={wValue}
                    placeholder={wGhost}
                    onChange={(e) => handlersRef.current.onTypeNumber(ex, s, 'w', e.target.value)}
                    onBlur={() => handlersRef.current.clearDraft(s.id, 'w')}
                    onFocus={(e) => e.target.select()}
                    className="w-full min-w-0 max-w-[56px] min-h-[40px] bg-transparent text-center text-sm font-bold tabular-nums text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none"
                  />
                  <span className="text-[10px] text-[var(--text-muted)]">{viewerUnit}</span>
                  <button
                    type="button"
                    aria-label="Subir peso"
                    onClick={() => handlersRef.current.stepValue(ex, s, 'weight', 1)}
                    className="min-w-[28px] min-h-[40px] rounded-lg text-sm font-bold text-[var(--text-muted)] cursor-pointer"
                  >
                    +
                  </button>
                </div>
              ) : null}

              <div className="flex-1 min-w-0 flex items-center justify-center gap-0.5 bg-[var(--surface)] rounded-xl px-1 py-0.5">
                <button
                  type="button"
                  aria-label={isTime ? 'Bajar segundos' : 'Bajar repeticiones'}
                  onClick={() => handlersRef.current.stepValue(ex, s, 'reps', -1)}
                  className="min-w-[28px] min-h-[40px] rounded-lg text-sm font-bold text-[var(--text-muted)] cursor-pointer"
                >
                  −
                </button>
                <input
                  aria-label={`${isTime ? 'Segundos' : 'Repeticiones'}${side} serie ${label}`}
                  inputMode="numeric"
                  value={rValue}
                  placeholder={rGhost}
                  onChange={(e) => handlersRef.current.onTypeNumber(ex, s, 'r', e.target.value)}
                  onBlur={() => handlersRef.current.clearDraft(s.id, 'r')}
                  onFocus={(e) => e.target.select()}
                  className="w-full min-w-0 max-w-[44px] min-h-[40px] bg-transparent text-center text-sm font-bold tabular-nums text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none"
                />
                <span className="text-[10px] text-[var(--text-muted)]">{isTime ? 's' : 'r'}</span>
                <button
                  type="button"
                  aria-label={isTime ? 'Subir segundos' : 'Subir repeticiones'}
                  onClick={() => handlersRef.current.stepValue(ex, s, 'reps', 1)}
                  className="min-w-[28px] min-h-[40px] rounded-lg text-sm font-bold text-[var(--text-muted)] cursor-pointer"
                >
                  +
                </button>
              </div>

              {isTime && !s.completed ? (
                <button
                  type="button"
                  aria-label={`Iniciar cuenta regresiva serie ${label} de ${ex.name}`}
                  onClick={() => handlersRef.current.startHoldTimer(ex, s)}
                  className="min-w-[44px] min-h-[48px] px-2.5 rounded-xl bg-[var(--accent)]/15 border border-[var(--accent)]/40 text-[var(--accent)] inline-flex items-center justify-center shrink-0 active:scale-95 transition-transform cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                </button>
              ) : null}

              <button
                type="button"
                data-testid={`complete-set-${ex.position}-${s.setIndex}`}
                aria-label={`Completar serie ${label} de ${ex.name}`}
                aria-pressed={s.completed}
                disabled={Boolean(side && activeHold?.setId === s.id)}
                onClick={() => handlersRef.current.toggleCompleteSet(ex, s)}
                className={`min-w-[48px] min-h-[48px] w-[48px] h-[48px] rounded-xl inline-flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer ${
                  s.completed ? 'bg-[var(--success)] text-[#0F1115]' : 'bg-[var(--accent)] text-[var(--accent-fg)]'
                }`}
              >
                <Check
                  className={`w-5 h-5 ${justCompletedSetId === s.id ? 'animate-check-pop' : ''}`}
                  strokeWidth={3}
                  aria-hidden="true"
                />
              </button>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-2">
        {nextPendingTimeSet && !activeHold ? (
          <Chip
            selected
            showCheck={false}
            onClick={() => handlersRef.current.startHoldTimer(ex, nextPendingTimeSet)}
          >
            <Timer className="w-4 h-4 inline mr-1" aria-hidden="true" />
            Cronómetro ({nextPendingTimeTargetSec} s{side})
          </Chip>
        ) : null}
        <Chip onClick={() => handlersRef.current.addSet(ex)} showCheck={false}>
          <Copy className="w-4 h-4 inline mr-1" aria-hidden="true" />
          Duplicar serie
        </Chip>
        {ex.loadType === 'ext' && !hasWarmups && !ex.sets.some(setDone) ? (
          <Chip onClick={() => handlersRef.current.addWarmupSets(ex)} showCheck={false}>
            <Flame className="w-4 h-4 inline mr-1" aria-hidden="true" />
            Series de calentamiento
          </Chip>
        ) : null}
      </div>
    </section>
  );
}, areExerciseCardPropsEqual);

export function WorkoutLoggerClient({
  view,
  catalog,
}: {
  view: SessionForLoggingView;
  catalog: WorkoutCatalogItem[];
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [session, setSession] = useState<LocalSessionState>(() => buildInitialLocalState(view));
  const sessionRef = useRef(session);
  const [restTimer, setRestTimer] = useState<RestTimerState | null>(null);
  const restTimerRef = useRef(restTimer);
  useEffect(() => {
    sessionRef.current = session;
    restTimerRef.current = restTimer;
  }, [session, restTimer]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [pendingOps, setPendingOps] = useState(0);
  const [offlineMsg, setOfflineMsg] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  const [exSheet, setExSheet] = useState<{ mode: 'add' } | { mode: 'swap'; exId: string } | null>(null);
  const [search, setSearch] = useState('');
  const [exMenuId, setExMenuId] = useState<string | null>(null);
  const [setMenu, setSetMenu] = useState<{ exId: string; setId: string } | null>(null);
  const [cardioOpen, setCardioOpen] = useState(false);
  const [cardioType, setCardioType] = useState<CardioType>('caminata');
  const [cardioMin, setCardioMin] = useState(10);
  const [cardioIntensity, setCardioIntensity] = useState<CardioIntensity>('moderada');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [keepAwake, setKeepAwake] = useState(true);
  const [showNotifTip, setShowNotifTip] = useState(false);
  const [showCountdown, setShowCountdown] = useState(false);
  const [holdTimer, setHoldTimer] = useState<ActiveHoldTimer | null>(null);
  const holdTimerRef = useRef(holdTimer);
  const holdLastBeepRef = useRef<string | null>(null);
  const [holdNowMs, setHoldNowMs] = useState(() => Date.now());
  const [justCompletedSetId, setJustCompletedSetId] = useState<string | null>(null);
  const [justFinishedExId, setJustFinishedExId] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const setFlashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const exFlashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    holdTimerRef.current = holdTimer;
  }, [holdTimer]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const key = 'fitapp:countdown';
    if (window.sessionStorage.getItem(key) !== view.session.id) return;
    window.sessionStorage.removeItem(key);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const raf = window.requestAnimationFrame(() => setShowCountdown(true));
    return () => window.cancelAnimationFrame(raf);
  }, [view.session.id]);

  useEffect(() => {
    return () => {
      if (setFlashTimerRef.current) clearTimeout(setFlashTimerRef.current);
      if (exFlashTimerRef.current) clearTimeout(exFlashTimerRef.current);
    };
  }, []);

  // ---------- Persistencia ----------
  function update(fn: (prev: LocalSessionState) => LocalSessionState) {
    setSession((prev) => {
      const next = fn(prev);
      void saveLocalSession(next);
      return next;
    });
  }

  function updateExercise(exId: string, fn: (ex: LocalExerciseState) => LocalExerciseState) {
    update((prev) => ({ ...prev, exercises: prev.exercises.map((ex) => (ex.id === exId ? fn(ex) : ex)) }));
  }

  function setTimer(next: RestTimerState | null) {
    setRestTimer(next);
    void persistRestTimer(next);
  }

  async function reloadFromDevice() {
    const [local, timer] = await Promise.all([getLocalSession(view.session.id), readRestTimer()]);
    if (local) setSession(normalizeLocal(local, view));
    setRestTimer(timer && timer.sessionId === view.session.id && timer.endsAtMs > Date.now() ? timer : null);
  }

  // Restaurar estado local (IndexedDB) y temporizador.
  useEffect(() => {
    let mounted = true;
    void Promise.all([getLocalSession(view.session.id), readRestTimer()]).then(([local, timer]) => {
      if (!mounted) return;
      if (local) {
        const serverUpdated = new Date(view.session.started_at).getTime();
        if (local.updatedAt >= serverUpdated && (local.exercises.length > 0 || view.exercises.length === 0)) {
          setSession(normalizeLocal(local, view));
        }
      }
      if (timer && timer.sessionId === view.session.id && timer.endsAtMs > Date.now()) {
        setRestTimer(timer);
      }
      setKeepAwake(readKeepAwakePref());
      setShowNotifTip(
        typeof Notification !== 'undefined' &&
          Notification.permission !== 'granted' &&
          window.localStorage.getItem('fitapp-notif-tip') !== '0'
      );
    });
    const unsub = subscribeOutbox(setPendingOps);
    return () => {
      mounted = false;
      unsub();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.session.id]);

  // Al volver a la app: recargar lo que haya cambiado (p. ej. serie marcada desde la notificación).
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void reloadFromDevice();
    };
    const onSwMessage = (e: MessageEvent) => {
      if ((e.data as { type?: string } | null)?.type === 'fitapp:workout-updated') void reloadFromDevice();
    };
    document.addEventListener('visibilitychange', onVisible);
    navigator.serviceWorker?.addEventListener('message', onSwMessage);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      navigator.serviceWorker?.removeEventListener('message', onSwMessage);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.session.id]);

  // Publicar el estado en vivo (banner, notificación en pantalla de bloqueo, aviso push).
  useEffect(() => {
    publishLiveWorkout(buildSnapshot(session, restTimer));
  }, [session, restTimer]);

  // Pantalla siempre encendida durante el entreno (si el navegador lo permite).
  useEffect(() => {
    if (!keepAwake || !wakeLockSupported()) return;
    let sentinel: Awaited<ReturnType<typeof requestWakeLock>> = null;
    let cancelled = false;
    const acquire = async () => {
      if (document.visibilityState !== 'visible') return;
      const s = await requestWakeLock();
      if (cancelled) void s?.release();
      else sentinel = s;
    };
    void acquire();
    const onVis = () => void acquire();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      void sentinel?.release();
    };
  }, [keepAwake]);

  // Reloj: cronómetro total, fin del descanso y del calentamiento.
  useEffect(() => {
    const id = setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      const timer = restTimerRef.current;
      if (timer && timer.endsAtMs <= now) {
        setTimer(null);
        const next = nextPendingSet(sessionRef.current);
        setFlash(`⏰ ¡A darle! ${describeSet(next)}`);
        setTimeout(() => setFlash(null), 6000);
      }
      const w = sessionRef.current.warmup;
      if (w?.status === 'running' && w.endsAtMs !== null && w.endsAtMs <= now) {
        update((prev) => ({ ...prev, warmup: { status: 'done', endsAtMs: null } }));
        vibrate([120, 60, 120]);
        playRestChime();
        setFlash('🔥 Calentamiento listo · ¡a entrenar!');
        setTimeout(() => setFlash(null), 5000);
      }
    }, 1000);
    return () => clearInterval(id);
  }, []);

  // Auto-sincronizar y completar pendiente al recuperar conexión (PWA-03)
  useEffect(() => {
    const onOnline = async () => {
      setOfflineMsg(null);
      const res = await flushOutbox();
      const current = sessionRef.current;
      if (res.ok && current.pendingFinish) {
        const fin = await finishSession({
          sessionId: current.sessionId,
          effort: current.pendingFinish.effort,
          note: current.pendingFinish.note ?? null,
        });
        if (fin.ok) {
          update((prev) => ({ ...prev, pendingFinish: null }));
          router.push(`/entreno/${current.sessionId}/resumen`);
        }
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [router]);

  const startedAtMs = useMemo(() => new Date(session.startedAt).getTime(), [session.startedAt]);
  const elapsedSec = Math.max(0, Math.floor((nowMs - startedAtMs) / 1000));
  const restSecondsLeft = getRemainingRestSeconds(restTimer, nowMs);
  const nextInfo = useMemo(() => nextPendingSet(session), [session]);
  const { totalWorkSets, completedWorkSets, progressPct, nextTarget } = useMemo(() => {
    let total = 0;
    let done = 0;
    let firstPending: { ex: LocalExerciseState; set: LocalSetState } | null = null;
    for (const ex of session.exercises) {
      for (const s of ex.sets) {
        if (!firstPending && !s.completed) firstPending = { ex, set: s };
        if (s.isWarmup) continue;
        total += 1;
        if (s.completed) done += 1;
      }
    }
    return {
      totalWorkSets: total,
      completedWorkSets: done,
      progressPct: total > 0 ? Math.round((done / total) * 100) : 0,
      nextTarget: firstPending,
    };
  }, [session.exercises]);
  // ---------- Series ----------
  function upsertOp(ex: LocalExerciseState, s: LocalSetState) {
    void enqueueOutboxOp({
      op: 'upsert_set',
      id: s.id,
      sessionExerciseId: ex.id,
      sessionId: session.sessionId,
      setIndex: s.setIndex,
      weightInput: s.weightInput,
      unit: s.weightInput !== null ? session.viewerUnit : null,
      reps: s.reps,
      seconds: s.seconds,
      isWarmup: s.isWarmup,
      completedAt: s.completedAt ?? new Date().toISOString(),
    });
  }

  /** Copia un peso a las series siguientes que aún no tienen uno propio. */
  function propagateWeight(sets: LocalSetState[], fromId: string, weight: number | null): LocalSetState[] {
    const from = sets.findIndex((s) => s.id === fromId);
    if (from === -1 || weight === null) return sets;
    return sets.map((s, i) =>
      i > from && !s.completed && !s.isWarmup && s.weightInput === null ? { ...s, ghostWeight: weight } : s
    );
  }

  function patchSet(ex: LocalExerciseState, setId: string, patch: Partial<LocalSetState>, propagate?: number | null) {
    updateExercise(ex.id, (item) => {
      let sets = item.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s));
      if (propagate !== undefined) sets = propagateWeight(sets, setId, propagate);
      return { ...item, sets };
    });
    // Si la serie ya estaba hecha, guardar también la corrección.
    const original = ex.sets.find((s) => s.id === setId);
    if (original?.completed && patch.completed !== false) {
      upsertOp(ex, { ...original, ...patch });
    }
  }

  function toggleCompleteSet(ex: LocalExerciseState, s: LocalSetState, overrideSeconds?: number) {
    unlockAudio();
    if (holdTimerRef.current?.setId === s.id) {
      setHoldTimer(null);
    }
    if (s.completed) {
      patchSet(ex, s.id, { completed: false, completedAt: null });
      void enqueueOutboxOp({ op: 'delete_set', id: s.id });
      return;
    }
    const weightInput =
      ex.loadType === 'tiempo' ? null : s.weightInput ?? s.ghostWeight ?? (ex.loadType === 'ext' ? 0 : null);
    const reps = ex.loadType === 'tiempo' ? null : s.reps ?? s.ghostReps ?? ex.repsMin;
    const seconds =
      ex.loadType === 'tiempo' ? (overrideSeconds ?? s.seconds ?? s.ghostSeconds ?? ex.repsMin) : null;
    const done: LocalSetState = {
      ...s,
      weightInput,
      unit: weightInput !== null ? session.viewerUnit : null,
      reps,
      seconds,
      completed: true,
      completedAt: new Date().toISOString(),
    };
    updateExercise(ex.id, (item) => ({
      ...item,
      sets: propagateWeight(
        item.sets.map((x) => (x.id === s.id ? done : x)),
        s.id,
        s.isWarmup ? null : weightInput
      ),
    }));
    const w = session.warmup;
    if (w && (w.status === 'pending' || w.status === 'running') && !s.isWarmup) {
      update((prev) => ({ ...prev, warmup: { status: 'skipped', endsAtMs: null } }));
    }
    vibrate(25);
    setJustCompletedSetId(s.id);
    if (setFlashTimerRef.current) clearTimeout(setFlashTimerRef.current);
    setFlashTimerRef.current = setTimeout(() => {
      setJustCompletedSetId((curr) => (curr === s.id ? null : curr));
    }, 500);
    const updatedSets = ex.sets.map((x) => (x.id === s.id ? done : x));
    const workSets = updatedSets.filter((x) => !x.isWarmup);
    if (!s.isWarmup && workSets.length > 0 && workSets.every((x) => x.completed)) {
      vibrate([25, 45, 35]);
      setJustFinishedExId(ex.id);
      if (exFlashTimerRef.current) clearTimeout(exFlashTimerRef.current);
      exFlashTimerRef.current = setTimeout(() => {
        setJustFinishedExId((curr) => (curr === ex.id ? null : curr));
      }, 1800);
    }
    const rest = s.isWarmup ? Math.min(60, ex.restSeconds) : ex.restSeconds;
    setTimer(createRestTimer(session.sessionId, rest));
    upsertOp(ex, done);
  }

  // ---------- Temporizador en vivo para ejercicios por tiempo (ej. Plancha) ----------
  function startHoldTimer(ex: LocalExerciseState, s: LocalSetState) {
    unlockAudio();
    setTimer(null);
    const current = holdTimerRef.current;
    const firstSideSeconds = current?.setId === s.id ? current.firstSideSeconds : null;
    const targetSeconds = firstSideSeconds ?? Math.max(5, s.seconds ?? s.ghostSeconds ?? ex.repsMin);
    const now = Date.now();
    holdLastBeepRef.current = null;
    setHoldNowMs(now);
    setHoldTimer({
      exId: ex.id,
      setId: s.id,
      phase: 'prep',
      targetSeconds,
      firstSideSeconds,
      endsAtMs: now + 3000,
      pausedRemainingMs: 0,
    });
    playTimerTick();
    vibrate(20);
  }

  function skipHoldPrep() {
    const cur = holdTimerRef.current;
    if (!cur || cur.phase !== 'prep') return;
    const now = Date.now();
    holdLastBeepRef.current = null;
    setHoldNowMs(now);
    setHoldTimer({ ...cur, phase: 'running', endsAtMs: now + cur.targetSeconds * 1000 });
    playTimerGo();
    vibrate([30, 40, 30]);
  }

  function togglePauseHoldTimer() {
    const cur = holdTimerRef.current;
    if (!cur || cur.phase === 'prep') return;
    const now = Date.now();
    if (cur.phase === 'running') {
      setHoldTimer({ ...cur, phase: 'paused', pausedRemainingMs: Math.max(0, cur.endsAtMs - now) });
    } else {
      setHoldNowMs(now);
      setHoldTimer({ ...cur, phase: 'running', endsAtMs: now + cur.pausedRemainingMs });
    }
  }

  function extendHoldTimer(deltaSec: number) {
    const cur = holdTimerRef.current;
    if (!cur) return;
    setHoldTimer({
      ...cur,
      targetSeconds: Math.max(5, cur.targetSeconds + deltaSec),
      endsAtMs: cur.phase === 'running' ? cur.endsAtMs + deltaSec * 1000 : cur.endsAtMs,
      pausedRemainingMs:
        cur.phase === 'paused' ? Math.max(0, cur.pausedRemainingMs + deltaSec * 1000) : cur.pausedRemainingMs,
    });
  }

  function cancelHoldTimer() {
    setHoldTimer(null);
  }

  function finishHoldInterval(cur: ActiveHoldTimer, seconds: number) {
    const ex = sessionRef.current.exercises.find((item) => item.id === cur.exId);
    const s = ex?.sets.find((item) => item.id === cur.setId);
    if (!ex || !s || s.completed) {
      setHoldTimer(null);
      return;
    }
    const result = holdIntervalResult(ex.exerciseId, cur.firstSideSeconds, seconds);
    if (!result.complete) {
      holdLastBeepRef.current = null;
      setHoldTimer({
        ...cur,
        phase: 'prep',
        firstSideSeconds: result.seconds,
        targetSeconds: result.seconds,
        endsAtMs: Date.now() + 3000,
        pausedRemainingMs: 0,
      });
      showToast({ message: 'Cambia de lado · falta el segundo lado' });
      return;
    }
    toggleCompleteSet(ex, s, result.seconds);
    showToast({ message: `✓ ${ex.name} guardado (${result.seconds} s${sideSuffix(ex.exerciseId)})` });
  }

  function finishHoldTimerEarly() {
    const cur = holdTimerRef.current;
    if (!cur || cur.phase === 'prep') return;
    const now = Date.now();
    const remainingMs =
      cur.phase === 'paused' ? cur.pausedRemainingMs : Math.max(0, cur.endsAtMs - now);
    finishHoldInterval(cur, Math.max(1, cur.targetSeconds - Math.ceil(remainingMs / 1000)));
  }

  const holdActive = holdTimer !== null && holdTimer.phase !== 'paused';
  useEffect(() => {
    if (!holdActive) return;
    const id = setInterval(() => {
      const now = Date.now();
      setHoldNowMs(now);
      const cur = holdTimerRef.current;
      if (!cur || cur.phase === 'paused') return;
      const left = Math.ceil((cur.endsAtMs - now) / 1000);
      if (cur.phase === 'prep') {
        if (left <= 0) {
          holdLastBeepRef.current = null;
          setHoldTimer({ ...cur, phase: 'running', endsAtMs: now + cur.targetSeconds * 1000 });
          playTimerGo();
          vibrate([30, 40, 30]);
        } else if (left <= 2) {
          const beepKey = `prep:${cur.setId}:${left}`;
          if (holdLastBeepRef.current !== beepKey) {
            holdLastBeepRef.current = beepKey;
            playTimerTick();
            vibrate(15);
          }
        }
      } else if (cur.phase === 'running') {
        if (left <= 0) {
          playRestChime();
          vibrate([200, 100, 200]);
          finishHoldInterval(cur, cur.targetSeconds);
        } else if (left <= 3) {
          const beepKey = `run:${cur.setId}:${left}`;
          if (holdLastBeepRef.current !== beepKey) {
            holdLastBeepRef.current = beepKey;
            playTimerTick();
            vibrate(20);
          }
        }
      }
    }, 200);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holdActive]);

  function setWeight(ex: LocalExerciseState, s: LocalSetState, value: number | null) {
    patchSet(ex, s.id, { weightInput: value, unit: value !== null ? session.viewerUnit : null }, s.isWarmup ? undefined : value);
  }

  function setRepsOrSeconds(ex: LocalExerciseState, s: LocalSetState, value: number | null) {
    if (ex.loadType === 'tiempo') patchSet(ex, s.id, { seconds: value });
    else patchSet(ex, s.id, { reps: value });
  }

  function stepValue(ex: LocalExerciseState, s: LocalSetState, field: 'weight' | 'reps', dir: -1 | 1) {
    if (field === 'weight') {
      const inc = session.viewerUnit === 'kg' ? (ex.incrementKg ?? 2.5) : (ex.incrementLb ?? 5);
      const base = s.weightInput ?? s.ghostWeight ?? 0;
      setWeight(ex, s, Math.max(0, Math.round((base + dir * inc) * 100) / 100));
    } else if (ex.loadType === 'tiempo') {
      const base = s.seconds ?? s.ghostSeconds ?? ex.repsMin;
      setRepsOrSeconds(ex, s, Math.max(5, base + dir * 5));
    } else {
      const base = s.reps ?? s.ghostReps ?? ex.repsMin;
      setRepsOrSeconds(ex, s, Math.max(0, base + dir));
    }
  }

  function onTypeNumber(ex: LocalExerciseState, s: LocalSetState, field: 'w' | 'r', raw: string) {
    const key = `${s.id}:${field}`;
    setDrafts((d) => ({ ...d, [key]: raw }));
    const normalized = raw.replace(',', '.').trim();
    if (normalized === '') {
      if (field === 'w') setWeight(ex, s, null);
      else setRepsOrSeconds(ex, s, null);
      return;
    }
    const n = Number(normalized);
    if (!Number.isFinite(n) || n < 0) return;
    if (field === 'w') setWeight(ex, s, Math.min(1000, Math.round(n * 100) / 100));
    else setRepsOrSeconds(ex, s, Math.min(ex.loadType === 'tiempo' ? 3600 : 200, Math.round(n)));
  }

  function clearDraft(setId: string, field: 'w' | 'r') {
    setDrafts((d) => {
      const copy = { ...d };
      delete copy[`${setId}:${field}`];
      return copy;
    });
  }

  function addSet(ex: LocalExerciseState) {
    const work = ex.sets.filter((s) => !s.isWarmup);
    const source = work[work.length - 1];
    const ghost = source
      ? {
          ghostWeight: source.weightInput ?? source.ghostWeight,
          ghostReps: source.reps ?? source.ghostReps,
          ghostSeconds: source.seconds ?? source.ghostSeconds,
        }
      : ghostFor(0, [], ex.loadType, ex.repsMin, ex.suggestedWeight ?? null);
    updateExercise(ex.id, (item) => ({ ...item, sets: [...item.sets, newSet(nextSetIndex(item), ghost)] }));
  }

  function duplicateSet(ex: LocalExerciseState, s: LocalSetState) {
    const ghost = {
      ghostWeight: s.weightInput ?? s.ghostWeight,
      ghostReps: s.reps ?? s.ghostReps,
      ghostSeconds: s.seconds ?? s.ghostSeconds,
    };
    updateExercise(ex.id, (item) => ({
      ...item,
      sets: sortSets([...item.sets, newSet(nextSetIndex(item), ghost, s.isWarmup)]),
    }));
    showToast({ message: 'Serie duplicada' });
  }

  function deleteSet(ex: LocalExerciseState, s: LocalSetState) {
    updateExercise(ex.id, (item) => ({ ...item, sets: item.sets.filter((x) => x.id !== s.id) }));
    if (s.completed) void enqueueOutboxOp({ op: 'delete_set', id: s.id });
    showToast({
      message: 'Serie eliminada',
      onUndo: () => {
        updateExercise(ex.id, (item) => ({ ...item, sets: sortSets([...item.sets, s]) }));
        if (s.completed) upsertOp(ex, s);
      },
    });
  }

  function toggleWarmup(ex: LocalExerciseState, s: LocalSetState) {
    const next = { ...s, isWarmup: !s.isWarmup };
    updateExercise(ex.id, (item) => ({
      ...item,
      sets: sortSets(item.sets.map((x) => (x.id === s.id ? next : x))),
    }));
    if (s.completed) upsertOp(ex, next);
  }

  function addWarmupSets(ex: LocalExerciseState) {
    const firstWork = ex.sets.find((s) => !s.isWarmup);
    const base = firstWork ? (firstWork.weightInput ?? firstWork.ghostWeight) : null;
    const inc = session.viewerUnit === 'kg' ? (ex.incrementKg ?? 2.5) : (ex.incrementLb ?? 5);
    const round = (w: number) => Math.max(0, Math.round(w / inc) * inc);
    const idx = nextSetIndex(ex);
    const sets = [
      newSet(idx, { ghostWeight: base ? round(base * 0.5) : null, ghostReps: 10, ghostSeconds: null }, true),
      newSet(idx + 1, { ghostWeight: base ? round(base * 0.7) : null, ghostReps: 5, ghostSeconds: null }, true),
    ];
    updateExercise(ex.id, (item) => ({ ...item, sets: sortSets([...item.sets, ...sets]) }));
    showToast({ message: 'Agregamos 2 series de calentamiento (W) al 50% y 70%' });
  }

  function applySuggested(ex: LocalExerciseState) {
    const w = ex.suggestedWeight;
    if (w == null) return;
    updateExercise(ex.id, (item) => ({
      ...item,
      sets: item.sets.map((s) => (!s.completed && !s.isWarmup && s.weightInput === null ? { ...s, ghostWeight: w } : s)),
    }));
  }

  // ---------- Ejercicios ----------
  function buildNewExercise(exRow: WorkoutCatalogItem, position: number, base?: LocalExerciseState): LocalExerciseState {
    const isTime = exRow.load_type === 'tiempo';
    const repsMin = base?.repsMin ?? (isTime ? 30 : 8);
    const count = Math.max(1, base?.plannedSets ?? 3);
    return {
      id: crypto.randomUUID(),
      exerciseId: exRow.id,
      name: exRow.name,
      loadType: exRow.load_type,
      incrementKg: exRow.increment_kg !== null ? Number(exRow.increment_kg) : 2.5,
      incrementLb: exRow.increment_lb !== null ? Number(exRow.increment_lb) : 5,
      position,
      plannedSets: count,
      repsMin,
      repsMax: base?.repsMax ?? (isTime ? 45 : 12),
      restSeconds: base?.restSeconds ?? 90,
      sets: Array.from({ length: count }, (_, i) => newSet(i + 1, ghostFor(0, [], exRow.load_type, repsMin, null))),
      lastSummary: null,
      suggestedWeight: null,
      progressionHint: null,
    };
  }

  function enqueueExercise(ex: LocalExerciseState) {
    void enqueueOutboxOp({
      op: 'upsert_session_exercise',
      id: ex.id,
      sessionId: session.sessionId,
      exerciseId: ex.exerciseId,
      position: ex.position,
      plannedSets: ex.plannedSets,
      repsMin: ex.repsMin,
      repsMax: ex.repsMax,
      restSeconds: ex.restSeconds,
    });
  }

  /** Prellena con lo que hiciste la última vez en ese ejercicio. */
  function loadGhostsFor(ex: LocalExerciseState) {
    void getExerciseGhosts(ex.exerciseId)
      .then((ghosts) => {
        if (ghosts.length === 0) return;
        const work = ghosts.filter((g) => !g.isWarmup);
        updateExercise(ex.id, (item) => {
          let k = 0;
          return {
            ...item,
            lastSummary: summarizeGhosts(ghosts, item.loadType, session.viewerUnit),
            sets: item.sets.map((s) =>
              s.isWarmup || s.completed ? s : { ...s, ...ghostFor(k++, work, item.loadType, item.repsMin, null) }
            ),
          };
        });
      })
      .catch(() => {});
  }

  function addExerciseToSession(exRow: WorkoutCatalogItem) {
    const position = Math.max(0, ...session.exercises.map((e) => e.position)) + 1;
    const ex = buildNewExercise(exRow, position);
    update((prev) => ({ ...prev, exercises: [...prev.exercises, ex] }));
    enqueueExercise(ex);
    loadGhostsFor(ex);
    setExSheet(null);
  }

  function swapExercise(target: LocalExerciseState, exRow: WorkoutCatalogItem) {
    if (target.sets.some(setDone)) {
      showToast({ message: 'Ya registraste series de este ejercicio; agrega el nuevo por separado.' });
      return;
    }
    const ex = buildNewExercise(exRow, target.position, target);
    update((prev) => ({ ...prev, exercises: prev.exercises.map((e) => (e.id === target.id ? ex : e)) }));
    void enqueueOutboxOp({ op: 'delete_session_exercise', id: target.id }).then(() => {
      enqueueExercise(ex);
    });
    loadGhostsFor(ex);
    setExSheet(null);
    showToast({ message: `Cambiado por ${exRow.name}` });
  }

  function removeExercise(ex: LocalExerciseState) {
    update((prev) => ({ ...prev, exercises: prev.exercises.filter((item) => item.id !== ex.id) }));
    void enqueueOutboxOp({ op: 'delete_session_exercise', id: ex.id });
    setExMenuId(null);
  }

  async function dislikeExercise(ex: LocalExerciseState) {
    setExMenuId(null);
    const res = await setExercisePreference({ exerciseId: ex.exerciseId, preference: 'dislike' }).catch(() => null);
    if (!res || !res.ok) {
      showToast({ message: 'Sin conexión: márcalo después en Ajustes › Mis ejercicios.' });
      return;
    }
    showToast({ message: 'Listo, no lo volveremos a programar.' });
    if (!ex.sets.some(setDone)) {
      setSearch('');
      setExSheet({ mode: 'swap', exId: ex.id });
    }
  }

  // ---------- Cardio ----------
  function addCardio(entry: Omit<LocalCardioEntry, 'id'>) {
    const item: LocalCardioEntry = { id: crypto.randomUUID(), ...entry };
    update((prev) => ({ ...prev, cardio: [...(prev.cardio ?? []), item] }));
    void enqueueOutboxOp(
      {
        op: 'log_cardio',
        id: item.id,
        sessionId: session.sessionId,
        date: session.date,
        cardioType: item.cardioType,
        minutes: item.minutes,
        intensity: item.intensity,
      },
      true
    );
    setCardioOpen(false);
    showToast({ message: `Cardio agregado: ${item.minutes} min de ${CARDIO_LABEL[item.cardioType] ?? item.cardioType}` });
  }

  function deleteCardio(item: LocalCardioEntry) {
    update((prev) => ({ ...prev, cardio: (prev.cardio ?? []).filter((c) => c.id !== item.id) }));
    void enqueueOutboxOp({ op: 'delete_cardio', id: item.id });
  }

  // ---------- Calentamiento ----------
  function startWarmup() {
    unlockAudio();
    update((prev) => ({ ...prev, warmup: { status: 'running', endsAtMs: Date.now() + WARMUP_MINUTES * 60_000 } }));
  }
  function endWarmup(status: 'done' | 'skipped') {
    update((prev) => ({ ...prev, warmup: { status, endsAtMs: null } }));
  }

  // ---------- Terminar / Cancelar ----------
  const completedSetsCount = session.exercises.reduce(
    (sum, ex) => sum + ex.sets.filter((s) => s.completed).length,
    0
  );
  const hasAnyWork = completedSetsCount > 0 || (session.cardio?.length ?? 0) > 0;

  async function handleFinishClick() {
    if (!hasAnyWork) {
      setCancelOpen(true);
      return;
    }
    setTimer(null);
    cancelRestPush(true);
    void clearLiveNotification();
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      update((prev) => ({ ...prev, pendingFinish: { effort: 'normal' } }));
      setOfflineMsg('Sin conexión · se guardará al volver');
      showToast({ message: 'Sin conexión · se guardará al volver' });
      return;
    }
    await flushOutbox();
    router.push(`/entreno/${session.sessionId}/resumen`);
  }

  async function handleConfirmCancel() {
    setCancelling(true);
    setTimer(null);
    setHoldTimer(null);
    cancelRestPush(true);
    publishLiveWorkout(null);
    void clearLiveNotification();
    await discardSessionOutboxOps(session.sessionId);
    await removeLocalSession(session.sessionId);
    const res = await cancelSession(session.sessionId);
    setCancelling(false);
    if (!res.ok) {
      showToast({ message: res.error.message });
      return;
    }
    setCancelOpen(false);
    showToast({ message: 'Rutina cancelada' });
    router.push('/');
    router.refresh();
  }

  // ---------- Derivados para la UI ----------
  const handlersRef = useRef<ExerciseCardHandlers>({
    applySuggested: () => {},
    openExMenu: () => {},
    openSetMenu: () => {},
    stepValue: () => {},
    onTypeNumber: () => {},
    clearDraft: () => {},
    toggleCompleteSet: () => {},
    startHoldTimer: () => {},
    skipHoldPrep: () => {},
    togglePauseHoldTimer: () => {},
    extendHoldTimer: () => {},
    cancelHoldTimer: () => {},
    finishHoldTimerEarly: () => {},
    addSet: () => {},
    addWarmupSets: () => {},
  });
  // Siempre mantener las referencias más recientes para evitar re-renderizar tarjetas memoizadas en cada tick del reloj.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    handlersRef.current = {
      applySuggested,
      openExMenu: setExMenuId,
      openSetMenu: (exId, setId) => setSetMenu({ exId, setId }),
      stepValue,
      onTypeNumber,
      clearDraft,
      toggleCompleteSet,
      startHoldTimer,
      skipHoldPrep,
      togglePauseHoldTimer,
      extendHoldTimer,
      cancelHoldTimer,
      finishHoldTimerEarly,
      addSet,
      addWarmupSets,
    };
  });

  const hasDraftKeys = Object.keys(drafts).length > 0;
  const sheetTarget = exSheet?.mode === 'swap' ? session.exercises.find((e) => e.id === exSheet.exId) ?? null : null;
  const targetMuscle = sheetTarget ? catalog.find((c) => c.id === sheetTarget.exerciseId)?.primary_muscle ?? null : null;
  const isSheetOpen = exSheet !== null;
  const filteredCatalog = useMemo(() => {
    if (!isSheetOpen) return [];
    const target = exSheet?.mode === 'swap' ? session.exercises.find((e) => e.id === exSheet.exId) ?? null : null;
    const muscle = target ? catalog.find((c) => c.id === target.exerciseId)?.primary_muscle ?? null : null;
    const q = search.trim().toLowerCase();
    return catalog
      .filter((e) => e.name.toLowerCase().includes(q))
      .filter((e) => !target || e.id !== target.exerciseId)
      .sort((a, b) =>
        muscle ? Number(b.primary_muscle === muscle) - Number(a.primary_muscle === muscle) : 0
      );
  }, [isSheetOpen, exSheet, session.exercises, catalog, search]);
  const menuEx = exMenuId ? session.exercises.find((e) => e.id === exMenuId) ?? null : null;
  const menuSetEx = setMenu ? session.exercises.find((e) => e.id === setMenu.exId) ?? null : null;
  const menuSet = setMenu && menuSetEx ? menuSetEx.sets.find((s) => s.id === setMenu.setId) ?? null : null;
  const menuSetNumber =
    menuSet && menuSetEx && !menuSet.isWarmup ? menuSetEx.sets.filter((s) => !s.isWarmup).indexOf(menuSet) + 1 : null;
  const warmup = session.warmup ?? { status: 'done' as const, endsAtMs: null };
  const warmupLeft =
    warmup.status === 'running' && warmup.endsAtMs ? Math.max(0, Math.ceil((warmup.endsAtMs - nowMs) / 1000)) : 0;
  const cardioEntries = session.cardio ?? [];
  const pendingPlannedCardio = view.plannedCardio.filter(
    (pc) => !cardioEntries.some((c) => c.cardioType === pc.cardio_type)
  );
  return (
    <main className="space-y-4 pb-4">
      {showCountdown ? (
        <StartCountdownOverlay title={session.title} onDone={() => setShowCountdown(false)} />
      ) : null}
      <header className="flex items-center justify-between gap-2 sticky top-0 z-30 -mx-4 px-4 bg-[var(--bg)] border-b border-[var(--border)]/60 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <Link
            href="/"
            aria-label="Ir al inicio (tu entreno sigue en curso)"
            className="min-w-[44px] min-h-[44px] rounded-full bg-[var(--surface-2)] inline-flex items-center justify-center shrink-0"
          >
            <Home className="w-5 h-5" aria-hidden="true" />
          </Link>
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold font-heading truncate">{session.title}</h1>
            <p className="text-xs text-[var(--text-muted)] tabular-nums">
              ⏱ {formatTimerMMSS(elapsedSec)}
              {pendingOps > 0 ? ` · ${pendingOps} por sincronizar` : ' · guardado ✓'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {wakeLockSupported() ? (
            <button
              type="button"
              aria-label="Mantener pantalla encendida"
              aria-pressed={keepAwake}
              onClick={() => {
                const next = !keepAwake;
                setKeepAwake(next);
                writeKeepAwakePref(next);
                showToast({ message: next ? 'La pantalla se mantendrá encendida' : 'La pantalla se apagará normal' });
              }}
              className={`min-w-[44px] min-h-[44px] rounded-full inline-flex items-center justify-center cursor-pointer ${
                keepAwake ? 'bg-[var(--warning)]/20 text-[var(--warning)]' : 'bg-[var(--surface-2)] text-[var(--text-muted)]'
              }`}
            >
              <Sun className="w-5 h-5" aria-hidden="true" />
            </button>
          ) : null}
          <button
            type="button"
            aria-label="Cancelar rutina"
            onClick={() => setCancelOpen(true)}
            className="min-w-[44px] min-h-[44px] rounded-full bg-[var(--surface-2)] text-[var(--danger)] inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
          <Chip selected onClick={() => void handleFinishClick()}>
            Terminar
          </Chip>
        </div>
      </header>

      {flash ? (
        <button
          type="button"
          role="alert"
          className="fixed left-3 right-3 z-[60] mx-auto max-w-md rounded-2xl bg-[var(--accent)] text-[var(--accent-fg)] px-4 py-3 text-sm font-bold shadow-2xl text-left cursor-pointer"
          style={{ top: 'max(0.75rem, env(safe-area-inset-top))' }}
          onClick={() => setFlash(null)}
        >
          {flash}
        </button>
      ) : null}

      {offlineMsg ? (
        <div role="status" className="rounded-2xl bg-[var(--warning)]/15 border border-[var(--warning)]/40 px-4 py-2.5 text-sm font-semibold text-[var(--warning)]">
          {offlineMsg}
        </div>
      ) : null}

      {showNotifTip && !notificationsAllowed() ? (
        <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] px-4 py-3 flex items-start gap-3">
          <Bell className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-xs text-[var(--text-muted)] flex-1">
            Activa las notificaciones para recibir un aviso cuando termine tu descanso.{' '}
            <Link href="/ajustes/notificaciones" className="font-bold text-[var(--accent)]">
              Activar
            </Link>
          </div>
          <button
            type="button"
            aria-label="Ocultar aviso"
            onClick={() => {
              setShowNotifTip(false);
              window.localStorage.setItem('fitapp-notif-tip', '0');
            }}
            className="min-w-[44px] min-h-[44px] -m-2 inline-flex items-center justify-center text-[var(--text-muted)] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {warmup.status === 'pending' || warmup.status === 'running' ? (
        <section className="rounded-[20px] bg-[var(--warning)]/10 border border-[var(--warning)]/40 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold font-heading inline-flex items-center gap-2">
              <Flame className="w-5 h-5 text-[var(--warning)]" aria-hidden="true" />
              Calentamiento · ~{WARMUP_MINUTES} min
            </h2>
            {warmup.status === 'running' ? (
              <span className="text-lg font-extrabold tabular-nums text-[var(--warning)]">{formatTimerMMSS(warmupLeft)}</span>
            ) : null}
          </div>
          <ul className="text-xs text-[var(--text-muted)] space-y-1 list-disc pl-4">
            {warmupTips(session.template, session.exercises[0]?.name ?? null).map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            {warmup.status === 'pending' ? (
              <Chip variant="warning" selected showCheck={false} onClick={startWarmup}>
                <Timer className="w-4 h-4 inline mr-1" aria-hidden="true" />
                Iniciar {WARMUP_MINUTES} min
              </Chip>
            ) : (
              <Chip variant="warning" selected onClick={() => endWarmup('done')}>
                Terminé
              </Chip>
            )}
            <Chip onClick={() => endWarmup('skipped')}>Ya calenté · saltar</Chip>
          </div>
        </section>
      ) : null}

      <div className="space-y-4">
        {session.exercises.map((ex) => {
          let exDrafts = EMPTY_DRAFTS;
          if (hasDraftKeys) {
            for (const s of ex.sets) {
              const wk = `${s.id}:w`;
              const rk = `${s.id}:r`;
              if (wk in drafts || rk in drafts) {
                if (exDrafts === EMPTY_DRAFTS) exDrafts = {};
                if (wk in drafts) exDrafts[wk] = drafts[wk]!;
                if (rk in drafts) exDrafts[rk] = drafts[rk]!;
              }
            }
          }
          const completedSetIdForEx =
            justCompletedSetId && ex.sets.some((s) => s.id === justCompletedSetId)
              ? justCompletedSetId
              : null;
          return (
            <WorkoutExerciseCard
              key={ex.id}
              ex={ex}
              viewerUnit={session.viewerUnit}
              isJustFinished={justFinishedExId === ex.id}
              justCompletedSetId={completedSetIdForEx}
              activeHold={holdTimer?.exId === ex.id ? holdTimer : null}
              holdNowMs={holdTimer?.exId === ex.id ? holdNowMs : 0}
              drafts={exDrafts}
              handlersRef={handlersRef}
            />
          );
        })}
      </div>
      {cardioEntries.length > 0 || pendingPlannedCardio.length > 0 ? (
        <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-2.5">
          <h2 className="text-base font-bold font-heading">Cardio</h2>
          {cardioEntries.map((c) => (
            <div key={c.id} className="rounded-2xl bg-[var(--success)]/12 border border-[var(--success)]/40 px-3 py-2 flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">
                {CARDIO_LABEL[c.cardioType] ?? c.cardioType} · {c.minutes} min · {c.intensity}
              </span>
              <button
                type="button"
                aria-label="Quitar cardio"
                onClick={() => deleteCardio(c)}
                className="min-w-[44px] min-h-[44px] rounded-full bg-[var(--surface)] text-[var(--text-muted)] inline-flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          ))}
          {pendingPlannedCardio.map((pc) => (
            <div key={pc.id} className="rounded-2xl bg-[var(--surface-2)] border border-dashed border-[var(--border)] px-3 py-2 flex items-center justify-between gap-2">
              <span className="text-sm">
                Plan: {CARDIO_LABEL[pc.cardio_type] ?? pc.cardio_type} · {pc.minutes} min · {pc.intensity}
              </span>
              <Chip selected onClick={() => addCardio({ cardioType: pc.cardio_type, minutes: pc.minutes, intensity: pc.intensity })}>
                Hecho
              </Chip>
            </div>
          ))}
        </section>
      ) : null}

      <div className="grid grid-cols-2 gap-2.5">
        <BigButton
          variant="secondary"
          onClick={() => {
            setSearch('');
            setExSheet({ mode: 'add' });
          }}
        >
          <Plus className="w-5 h-5" aria-hidden="true" />
          <span>Ejercicio</span>
        </BigButton>
        <BigButton variant="secondary" onClick={() => setCardioOpen(true)}>
          <Timer className="w-5 h-5" aria-hidden="true" />
          <span>Cardio</span>
        </BigButton>
      </div>

      <button
        type="button"
        onClick={() => setCancelOpen(true)}
        className="w-full min-h-[44px] rounded-2xl text-sm font-semibold text-[var(--danger)] hover:bg-[var(--danger)]/10 transition-colors cursor-pointer"
      >
        Cancelar rutina
      </button>

      {/* Barra fija inferior de progreso / descanso */}
      {session.exercises.length > 0 ? (
        <AppBottomSlot>
          <div
            className="border-t border-[var(--border)] bg-[var(--surface)] px-3 pt-2.5 shadow-2xl space-y-2"
            style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
          >
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
                <span>
                  Progreso · {completedWorkSets}/{totalWorkSets} series
                </span>
                <span>{progressPct}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[var(--surface-2)] overflow-hidden">
                <div
                  className="h-full w-full origin-left rounded-full bg-[var(--accent)] transition-transform duration-200"
                  style={{ transform: `scaleX(${progressPct / 100})` }}
                />
              </div>
            </div>

            {restTimer && restSecondsLeft > 0 ? (
              <div
                role="region"
                aria-label="Cronómetro de descanso"
                className="rounded-2xl bg-[var(--surface-2)] border border-[var(--accent)] px-3 py-2 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Pause className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                    <span className="text-xl font-extrabold tabular-nums" data-testid="rest-timer-display">
                      {formatTimerMMSS(restSecondsLeft)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Chip showCheck={false} onClick={() => setTimer(adjustRestTimer(restTimer, -15))} className="px-2.5">
                      −15
                    </Chip>
                    <Chip showCheck={false} onClick={() => setTimer(adjustRestTimer(restTimer, 15))} className="px-2.5">
                      +15
                    </Chip>
                    <Chip showCheck={false} onClick={() => setTimer(null)} className="px-2.5">
                      Saltar
                    </Chip>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] text-[var(--text-muted)] truncate min-w-0">
                    Siguiente: {describeSet(nextInfo)}
                  </p>
                  {nextTarget ? (
                    <button
                      type="button"
                      aria-label="Completar siguiente serie"
                      onClick={() => toggleCompleteSet(nextTarget.ex, nextTarget.set)}
                      className="min-h-[36px] px-3 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-bold shrink-0 inline-flex items-center gap-1 active:scale-95 transition-transform cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" strokeWidth={3} aria-hidden="true" />
                      <span>Listo</span>
                    </button>
                  ) : null}
                </div>
              </div>
            ) : nextTarget ? (
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">{nextInfo?.exerciseName ?? nextTarget.ex.name}</p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">
                    {nextInfo
                      ? `${nextInfo.setNumber === null ? 'Calentamiento' : `Serie ${nextInfo.setNumber} de ${nextInfo.setTotal}`} · ${nextInfo.label}`
                      : ''}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Completar siguiente serie"
                  onClick={() => toggleCompleteSet(nextTarget.ex, nextTarget.set)}
                  className="min-h-[44px] px-3.5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-bold text-sm shrink-0 inline-flex items-center gap-1.5 active:scale-95 transition-transform cursor-pointer"
                >
                  <Check className="w-4 h-4" strokeWidth={3} aria-hidden="true" />
                  <span>Listo</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-bold text-[var(--success)] truncate">✅ Todas las series listas</p>
                <button
                  type="button"
                  aria-label="Finalizar entreno"
                  onClick={() => void handleFinishClick()}
                  className="min-h-[44px] px-3.5 rounded-xl bg-[var(--success)] text-[#0F1115] font-bold text-sm shrink-0 inline-flex items-center gap-1.5 active:scale-95 transition-transform cursor-pointer"
                >
                  <span>Finalizar</span>
                </button>
              </div>
            )}
          </div>
        </AppBottomSlot>
      ) : null}

      {/* Agregar / cambiar ejercicio */}
      <BottomSheet
        open={exSheet !== null}
        onClose={() => setExSheet(null)}
        title={exSheet?.mode === 'swap' ? `Cambiar ${sheetTarget?.name ?? 'ejercicio'}` : 'Agregar ejercicio'}
      >
        <div className="space-y-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar…"
            className="w-full min-h-[44px] rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] px-4 text-sm"
          />
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {filteredCatalog.map((exRow) => (
              <button
                key={exRow.id}
                type="button"
                onClick={() => (sheetTarget ? swapExercise(sheetTarget, exRow) : addExerciseToSession(exRow))}
                className="cv-auto min-h-[48px] w-full rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] px-4 py-2 text-left cursor-pointer"
              >
                <p className="text-sm font-bold">{exRow.name}{sideSuffix(exRow.id)}</p>
                <p className="text-xs text-[var(--text-muted)]">
                  {targetMuscle && exRow.primary_muscle === targetMuscle ? '⭐ mismo músculo · ' : ''}
                  {exRow.primary_muscle}
                </p>
              </button>
            ))}
          </div>
        </div>
      </BottomSheet>

      {/* Opciones del ejercicio */}
      <BottomSheet open={menuEx !== null} onClose={() => setExMenuId(null)} title={menuEx?.name ?? 'Ejercicio'}>
        {menuEx ? (
          <div className="space-y-2.5">
            <BigButton
              variant="secondary"
              disabled={menuEx.sets.some(setDone)}
              onClick={() => {
                setExMenuId(null);
                setSearch('');
                setExSheet({ mode: 'swap', exId: menuEx.id });
              }}
            >
              Cambiar por otro ejercicio
            </BigButton>
            <BigButton variant="secondary" onClick={() => void dislikeExercise(menuEx)}>
              <ThumbsDown className="w-5 h-5" aria-hidden="true" />
              <span>No me gusta (no volver a programarlo)</span>
            </BigButton>
            <BigButton variant="danger" onClick={() => removeExercise(menuEx)}>
              <Trash2 className="w-5 h-5" aria-hidden="true" />
              <span>Quitar de esta sesión</span>
            </BigButton>
          </div>
        ) : null}
      </BottomSheet>

      {/* Opciones de la serie */}
      <BottomSheet
        open={menuSet !== null}
        onClose={() => setSetMenu(null)}
        title={menuSet?.isWarmup ? 'Serie de calentamiento (W)' : `Serie ${menuSetNumber ?? ''}`}
      >
        {menuSet && menuSetEx ? (
          <div className="space-y-3">
            <button
              type="button"
              role="switch"
              aria-checked={menuSet.isWarmup}
              onClick={() => toggleWarmup(menuSetEx, menuSet)}
              className="w-full min-h-[56px] rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] px-4 py-2 flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <span>
                <span className="block text-sm font-bold">Es de calentamiento (W)</span>
                <span className="block text-xs text-[var(--text-muted)]">
                  Serie ligera de aproximación: no cuenta para volumen, récords ni para calcular tu progreso.
                </span>
              </span>
              <span className={`w-12 h-7 rounded-full p-1 shrink-0 transition-colors ${menuSet.isWarmup ? 'bg-[var(--warning)]' : 'bg-[var(--border)]'}`}>
                <span className={`block w-5 h-5 rounded-full bg-white transition-transform ${menuSet.isWarmup ? 'translate-x-5' : ''}`} />
              </span>
            </button>
            <BigButton
              variant="secondary"
              onClick={() => {
                duplicateSet(menuSetEx, menuSet);
                setSetMenu(null);
              }}
            >
              <Copy className="w-5 h-5" aria-hidden="true" />
              <span>Duplicar serie</span>
            </BigButton>
            <BigButton
              variant="danger"
              onClick={() => {
                deleteSet(menuSetEx, menuSet);
                setSetMenu(null);
              }}
            >
              <Trash2 className="w-5 h-5" aria-hidden="true" />
              <span>Eliminar serie</span>
            </BigButton>
          </div>
        ) : null}
      </BottomSheet>

      {/* Agregar cardio */}
      <BottomSheet open={cardioOpen} onClose={() => setCardioOpen(false)} title="Agregar cardio">
        <div className="space-y-4">
          <ChipGroup role="radiogroup" label="Tipo de cardio">
            {CARDIO_OPTIONS.map(([val, lbl]) => (
              <Chip key={val} radio selected={cardioType === val} onClick={() => setCardioType(val)}>
                {lbl}
              </Chip>
            ))}
          </ChipGroup>
          <ChipGroup role="radiogroup" label="Minutos">
            {[5, 10, 15, 20, 30].map((m) => (
              <Chip key={m} radio selected={cardioMin === m} onClick={() => setCardioMin(m)}>
                {m} min
              </Chip>
            ))}
          </ChipGroup>
          <Stepper value={cardioMin} min={1} max={180} step={1} suffix="min" label="Minutos de cardio" onChange={setCardioMin} />
          <ChipGroup role="radiogroup" label="Intensidad">
            {(['suave', 'moderada', 'intensa'] as const).map((i) => (
              <Chip key={i} radio selected={cardioIntensity === i} onClick={() => setCardioIntensity(i)}>
                {i}
              </Chip>
            ))}
          </ChipGroup>
          <BigButton onClick={() => addCardio({ cardioType, minutes: cardioMin, intensity: cardioIntensity })}>
            Agregar al entreno
          </BigButton>
        </div>
      </BottomSheet>

      {/* Cancelar rutina */}
      <BottomSheet
        open={cancelOpen}
        onClose={() => {
          if (!cancelling) setCancelOpen(false);
        }}
        title="¿Cancelar rutina?"
      >
        <div className="space-y-3">
          <p className="text-sm text-[var(--text-muted)]">
            {hasAnyWork
              ? `Tienes ${completedSetsCount} ${completedSetsCount === 1 ? 'serie marcada' : 'series marcadas'}. Si cancelas, se eliminará esta sesión y no contará para hoy ni para tu racha.`
              : 'Aún no registraste series ni cardio. Si cancelas, se descartará sin contar como entrenamiento ni afectar tu racha.'}
          </p>
          <BigButton
            variant="danger"
            disabled={cancelling}
            onClick={() => void handleConfirmCancel()}
          >
            {cancelling ? 'Cancelando…' : 'Sí, cancelar rutina'}
          </BigButton>
          <BigButton
            variant="secondary"
            disabled={cancelling}
            onClick={() => setCancelOpen(false)}
          >
            Seguir entrenando
          </BigButton>
        </div>
      </BottomSheet>
    </main>
  );
}