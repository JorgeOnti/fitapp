import type { Exercise, LoadType, PrKind, SetRecord } from './types';

export function e1rm(weightKg: number | null, reps: number | null): number | null {
  if (weightKg === null || weightKg <= 0 || reps === null || reps < 1 || reps > 12) {
    return null;
  }
  if (reps === 1) return Math.round(weightKg * 1000) / 1000;
  return Math.round(weightKg * (1 + reps / 30) * 1000) / 1000;
}

export function setVolume(set: SetRecord, loadType: LoadType): number {
  if (set.isWarmup) return 0;
  if (loadType === 'tiempo') return set.seconds ?? 0;
  if (loadType === 'liga') return set.reps ?? 0;
  if (loadType === 'corp') {
    const reps = set.reps ?? 0;
    if (set.weightKg !== null && set.weightKg > 0) return set.weightKg * reps;
    return reps;
  }
  // ext
  return (set.weightKg ?? 0) * (set.reps ?? 0);
}

export function exerciseVolume(sets: readonly SetRecord[], loadType: LoadType): number {
  const total = sets.reduce((sum, s) => sum + setVolume(s, loadType), 0);
  return Math.round(total * 100) / 100;
}

export function sessionBestE1rm(sets: readonly SetRecord[], loadType: LoadType): number | null {
  if (loadType !== 'ext') return null;
  let best: number | null = null;
  for (const s of sets) {
    if (s.isWarmup) continue;
    const val = e1rm(s.weightKg, s.reps);
    if (val !== null && (best === null || val > best)) best = val;
  }
  return best;
}

export interface ExerciseHistoryStats {
  hasHistory: boolean;
  maxWeightKg: number | null;
  maxE1rmKg: number | null;
  maxVolume: number | null;
  maxReps: number | null;
  maxSeconds: number | null;
}

export interface DetectedPR {
  exerciseId: string;
  kind: PrKind;
  value: number;
  setId: string | null;
  setIndex: number | null;
}

export interface PRDetectionResult {
  isFirstMark: boolean;
  prs: DetectedPR[];
}

export function detectPRs(
  exercise: Pick<Exercise, 'id' | 'loadType'>,
  history: ExerciseHistoryStats,
  sessionSets: readonly SetRecord[]
): PRDetectionResult {
  const workSets = sessionSets.filter((s) => !s.isWarmup);
  if (workSets.length === 0) {
    return { isFirstMark: false, prs: [] };
  }

  if (!history.hasHistory) {
    return { isFirstMark: true, prs: [] };
  }

  const prs: DetectedPR[] = [];

  if (exercise.loadType === 'ext') {
    let bestWeightSet: SetRecord | null = null;
    let bestE1rmSet: SetRecord | null = null;
    let bestE1rmVal = -Infinity;

    for (const s of workSets) {
      if (s.weightKg !== null && s.weightKg > 0) {
        if (!bestWeightSet || s.weightKg > (bestWeightSet.weightKg ?? 0)) {
          bestWeightSet = s;
        }
      }
      const val = e1rm(s.weightKg, s.reps);
      if (val !== null && val > bestE1rmVal) {
        bestE1rmVal = val;
        bestE1rmSet = s;
      }
    }

    if (
      bestWeightSet &&
      bestWeightSet.weightKg !== null &&
      bestWeightSet.weightKg > (history.maxWeightKg ?? -Infinity)
    ) {
      prs.push({
        exerciseId: exercise.id,
        kind: 'peso',
        value: bestWeightSet.weightKg,
        setId: bestWeightSet.id ?? null,
        setIndex: bestWeightSet.setIndex,
      });
    }

    if (bestE1rmSet && bestE1rmVal > (history.maxE1rmKg ?? -Infinity)) {
      prs.push({
        exerciseId: exercise.id,
        kind: 'e1rm',
        value: bestE1rmVal,
        setId: bestE1rmSet.id ?? null,
        setIndex: bestE1rmSet.setIndex,
      });
    }

    const vol = exerciseVolume(workSets, 'ext');
    if (vol > 0 && vol > (history.maxVolume ?? -Infinity)) {
      prs.push({
        exerciseId: exercise.id,
        kind: 'volumen',
        value: vol,
        setId: null,
        setIndex: null,
      });
    }
  } else if (exercise.loadType === 'corp' || exercise.loadType === 'liga') {
    let bestRepsSet: SetRecord | null = null;
    for (const s of workSets) {
      if (s.reps !== null && s.reps > 0) {
        if (!bestRepsSet || s.reps > (bestRepsSet.reps ?? 0)) {
          bestRepsSet = s;
        }
      }
    }

    if (bestRepsSet && (bestRepsSet.reps ?? 0) > (history.maxReps ?? -Infinity)) {
      prs.push({
        exerciseId: exercise.id,
        kind: 'reps',
        value: bestRepsSet.reps!,
        setId: bestRepsSet.id ?? null,
        setIndex: bestRepsSet.setIndex,
      });
    }

    const vol = exerciseVolume(workSets, exercise.loadType);
    if (vol > 0 && vol > (history.maxVolume ?? -Infinity)) {
      prs.push({
        exerciseId: exercise.id,
        kind: 'volumen',
        value: vol,
        setId: null,
        setIndex: null,
      });
    }
  } else if (exercise.loadType === 'tiempo') {
    let bestTimeSet: SetRecord | null = null;
    for (const s of workSets) {
      if (s.seconds !== null && s.seconds > 0) {
        if (!bestTimeSet || s.seconds > (bestTimeSet.seconds ?? 0)) {
          bestTimeSet = s;
        }
      }
    }

    if (bestTimeSet && (bestTimeSet.seconds ?? 0) > (history.maxSeconds ?? -Infinity)) {
      prs.push({
        exerciseId: exercise.id,
        kind: 'tiempo',
        value: bestTimeSet.seconds!,
        setId: bestTimeSet.id ?? null,
        setIndex: bestTimeSet.setIndex,
      });
    }
  }

  return { isFirstMark: false, prs };
}

export interface SessionExerciseSetsInput {
  exercise: Pick<Exercise, 'id' | 'loadType'>;
  sets: readonly SetRecord[];
  history: ExerciseHistoryStats;
}

export function computeSessionSummary(exercises: readonly SessionExerciseSetsInput[]): {
  volumeKg: number;
  workSetsCount: number;
  prs: DetectedPR[];
  firstMarks: string[];
} {
  let volumeKg = 0;
  let workSetsCount = 0;
  const prs: DetectedPR[] = [];
  const firstMarks: string[] = [];

  for (const item of exercises) {
    const workSets = item.sets.filter((s) => !s.isWarmup);
    workSetsCount += workSets.length;
    if (item.exercise.loadType === 'ext') {
      volumeKg += exerciseVolume(workSets, 'ext');
    } else if (item.exercise.loadType === 'corp') {
      for (const s of workSets) {
        if (s.weightKg !== null && s.weightKg > 0) {
          volumeKg += s.weightKg * (s.reps ?? 0);
        }
      }
    }

    const result = detectPRs(item.exercise, item.history, item.sets);
    if (result.isFirstMark) firstMarks.push(item.exercise.id);
    prs.push(...result.prs);
  }

  return {
    volumeKg: Math.round(volumeKg * 100) / 100,
    workSetsCount,
    prs,
    firstMarks,
  };
}
