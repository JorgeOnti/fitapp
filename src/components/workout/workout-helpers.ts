import { sideSuffix } from '@/domain/exercise-units';
import { WARMUP_MINUTES } from '@/domain/generator/prescription';
import type { SessionForLoggingView } from '@/server/queries/workout';
import type { LocalExerciseState, LocalSessionState, LocalSetState } from '@/lib/workout-store';

export { WARMUP_MINUTES };

export const CARDIO_OPTIONS = [
  ['caminata', '🚶 Caminata'],
  ['trote', '🏃 Trote'],
  ['bici', '🚴 Bici'],
  ['eliptica', '⚡ Elíptica'],
  ['escalera', '🪜 Escalera'],
  ['remo', '🚣 Remo'],
  ['cuerda', '🪢 Cuerda'],
  ['hiit', '🔥 HIIT'],
] as const;

export const CARDIO_LABEL: Record<string, string> = Object.fromEntries(CARDIO_OPTIONS);

const LEG_TEMPLATES = new Set(['PIERNA-A', 'PIERNA-B', 'GLUTEO-CUAD', 'GLUTEO-FEMORAL', 'GLUTEO']);
const FULL_TEMPLATES = new Set(['FB-A', 'FB-B', 'FB-C']);

/** Sugerencias de calentamiento según lo que toca hoy. */
export function warmupTips(template: string | null, firstExercise: string | null): string[] {
  const tips = ['3–5 min de cardio suave (caminadora, bici o elíptica) para subir pulsaciones.'];
  if (template && LEG_TEMPLATES.has(template)) {
    tips.push('Movilidad de cadera: 10 sentadillas sin peso, 10 puentes de glúteo y balanceos de pierna.');
  } else if (template && FULL_TEMPLATES.has(template)) {
    tips.push('Movilidad general: 10 sentadillas sin peso, círculos de hombro y 10 puentes de glúteo.');
  } else {
    tips.push('Movilidad de hombro: círculos de brazos, 10 rotaciones con liga o face pulls muy ligeros.');
  }
  if (firstExercise) {
    tips.push(`1–2 series ligeras de ${firstExercise} (márcalas como calentamiento “W”).`);
  }
  return tips;
}

export function fmtNum(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

export function sortSets(sets: LocalSetState[]): LocalSetState[] {
  return [...sets].sort((a, b) => Number(b.isWarmup) - Number(a.isWarmup) || a.setIndex - b.setIndex);
}

export function nextSetIndex(ex: LocalExerciseState): number {
  return Math.max(0, ...ex.sets.map((s) => s.setIndex)) + 1;
}

export function holdIntervalResult(exerciseId: string, firstSideSeconds: number | null, seconds: number) {
  if (!sideSuffix(exerciseId)) return { complete: true, seconds };
  if (firstSideSeconds === null) return { complete: false, seconds };
  return { complete: true, seconds: Math.min(firstSideSeconds, seconds) };
}

type Ghost = { weight: number | null; reps: number | null; seconds: number | null; isWarmup: boolean };

export function summarizeGhosts(ghosts: Ghost[], loadType: LocalExerciseState['loadType'], unit: 'kg' | 'lb'): string | null {
  const work = ghosts.filter((g) => !g.isWarmup);
  if (work.length === 0) return null;
  if (loadType === 'tiempo') return work.map((g) => `${g.seconds ?? 0} s`).join(' · ');
  const weights = work.map((g) => g.weight).filter((w): w is number => w !== null && w > 0);
  const reps = work.map((g) => g.reps ?? 0).join(' · ');
  if (weights.length === 0) return `${reps} reps`;
  const sameWeight = weights.every((w) => w === weights[0]);
  if (sameWeight) return `${fmtNum(weights[0]!)} ${unit} × ${reps}`;
  return work.map((g) => `${fmtNum(g.weight ?? 0)}×${g.reps ?? 0}`).join(' · ');
}

/** Valores por defecto de la serie de trabajo k (0-based): lo último que hiciste, o lo sugerido. */
export function ghostFor(
  k: number,
  workGhosts: Ghost[],
  loadType: LocalExerciseState['loadType'],
  repsMin: number,
  suggestedWeight: number | null
): Pick<LocalSetState, 'ghostWeight' | 'ghostReps' | 'ghostSeconds'> {
  const g = workGhosts[k] ?? workGhosts[workGhosts.length - 1] ?? null;
  return {
    ghostWeight: loadType === 'tiempo' ? null : (g?.weight ?? suggestedWeight ?? null),
    ghostReps: loadType === 'tiempo' ? null : (g?.reps ?? repsMin),
    ghostSeconds: loadType === 'tiempo' ? (g?.seconds ?? repsMin) : null,
  };
}

export function newSet(setIndex: number, ghost: Pick<LocalSetState, 'ghostWeight' | 'ghostReps' | 'ghostSeconds'>, isWarmup = false): LocalSetState {
  return {
    id: crypto.randomUUID(),
    setIndex,
    weightInput: null,
    unit: null,
    reps: null,
    seconds: null,
    isWarmup,
    completed: false,
    completedAt: null,
    ...ghost,
  };
}

export function buildInitialLocalState(view: SessionForLoggingView): LocalSessionState {
  const unit = view.viewerUnit;
  const exercises: LocalExerciseState[] = view.exercises.map((ex) => {
    const loadType = ex.exercise?.load_type ?? 'ext';
    const ghosts: Ghost[] = ex.ghostSets.map((g) => ({
      weight: g.displayWeight,
      reps: g.reps,
      seconds: g.seconds,
      isWarmup: g.isWarmup,
    }));
    const workGhosts = ghosts.filter((g) => !g.isWarmup);
    const suggested = ex.suggestedDisplayWeight;
    const done = [...ex.sets].sort(
      (a, b) => Number(b.is_warmup) - Number(a.is_warmup) || a.set_index - b.set_index
    );

    let workIdx = 0;
    const sets: LocalSetState[] = done.map((existing) => {
      const ghost = existing.is_warmup
        ? { ghostWeight: null, ghostReps: null, ghostSeconds: null }
        : ghostFor(workIdx++, workGhosts, loadType, ex.reps_min, suggested);
      return {
        id: existing.id,
        setIndex: existing.set_index,
        weightInput: existing.displayWeight ?? null,
        unit: existing.displayWeight !== null ? unit : null,
        reps: existing.reps ?? null,
        seconds: existing.seconds ?? null,
        isWarmup: existing.is_warmup,
        completed: true,
        completedAt: existing.completed_at,
        ...ghost,
      };
    });
    let maxIndex = Math.max(0, ...done.map((s) => s.set_index));
    const planned = Math.max(ex.planned_sets, 1);
    while (workIdx < planned) {
      maxIndex += 1;
      sets.push(newSet(maxIndex, ghostFor(workIdx, workGhosts, loadType, ex.reps_min, suggested)));
      workIdx += 1;
    }

    return {
      id: ex.id,
      exerciseId: ex.exercise_id,
      name: ex.exercise?.name ?? ex.exercise_id,
      loadType,
      incrementKg: ex.exercise?.increment_kg != null ? Number(ex.exercise.increment_kg) : 2.5,
      incrementLb: ex.exercise?.increment_lb != null ? Number(ex.exercise.increment_lb) : 5,
      position: ex.position,
      plannedSets: ex.planned_sets,
      repsMin: ex.reps_min,
      repsMax: ex.reps_max,
      restSeconds: ex.rest_seconds,
      sets,
      lastSummary: summarizeGhosts(ghosts, loadType, unit),
      suggestedWeight: suggested,
      progressionHint: ex.progressionHint,
    };
  });

  const anyLogged = view.exercises.some((e) => e.sets.length > 0);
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
    warmup: { status: anyLogged ? 'done' : 'pending', endsAtMs: null },
    cardio: view.cardioLogs.map((c) => ({
      id: c.id,
      cardioType: c.cardio_type,
      minutes: c.minutes,
      intensity: c.intensity,
    })),
  };
}

/** Completa campos nuevos en sesiones guardadas localmente con una versión anterior. */
export function normalizeLocal(local: LocalSessionState, view: SessionForLoggingView): LocalSessionState {
  const anyCompleted = local.exercises.some((e) => e.sets.some((s) => s.completed));
  const localCardio = local.cardio ?? [];
  const serverCardio = view.cardioLogs
    .filter((c) => !localCardio.some((l) => l.id === c.id))
    .map((c) => ({ id: c.id, cardioType: c.cardio_type, minutes: c.minutes, intensity: c.intensity }));
  return {
    ...local,
    warmup: local.warmup ?? { status: anyCompleted ? 'done' : 'pending', endsAtMs: null },
    cardio: [...localCardio, ...serverCardio],
    exercises: local.exercises.map((ex) => ({ ...ex, sets: sortSets(ex.sets) })),
  };
}