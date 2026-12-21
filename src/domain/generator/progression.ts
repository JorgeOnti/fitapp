import type { Exercise, LastPerformanceEntry, Prescription } from '../types';

export interface LoadSuggestion {
  suggestedWeightKg: number | null;
  progressionHint: string | null;
}

export function suggestLoad(
  lastPerformance: LastPerformanceEntry | undefined,
  prescription: Pick<Prescription, 'repsMin' | 'repsMax'>,
  exercise: Exercise
): LoadSuggestion {
  if (!lastPerformance) {
    return { suggestedWeightKg: null, progressionHint: null };
  }

  const workSets = lastPerformance.sets.filter((s) => !s.isWarmup);
  if (workSets.length === 0) {
    return { suggestedWeightKg: null, progressionHint: null };
  }

  if (exercise.loadType === 'tiempo') {
    const allHitTop = workSets.every((s) => (s.seconds ?? 0) >= prescription.repsMax);
    return {
      suggestedWeightKg: null,
      progressionHint: allHitTop ? '+5 s' : null,
    };
  }

  if (exercise.loadType === 'corp' || exercise.loadType === 'liga') {
    const allHitTop = workSets.every((s) => (s.reps ?? 0) >= prescription.repsMax);
    return {
      suggestedWeightKg: null,
      progressionHint: allHitTop ? '+1–2 reps' : null,
    };
  }

  // Carga externa (ext)
  const weights = workSets.map((s) => s.weightKg).filter((w): w is number => w !== null && w > 0);
  if (weights.length === 0) {
    return { suggestedWeightKg: null, progressionHint: null };
  }

  const maxWeight = Math.max(...weights);
  const allHitTop = workSets.every((s) => (s.reps ?? 0) >= prescription.repsMax);
  const missedMinCount = workSets.filter((s) => (s.reps ?? 0) < prescription.repsMin).length;

  if (allHitTop) {
    const inc = exercise.incrementKg ?? 2.5;
    const nextWeight = Math.round((maxWeight + inc) * 1000) / 1000;
    return {
      suggestedWeightKg: nextWeight,
      progressionHint: `+${inc} kg`,
    };
  }

  if (missedMinCount >= 2) {
    return {
      suggestedWeightKg: maxWeight,
      progressionHint: 'mantener',
    };
  }

  return {
    suggestedWeightKg: maxWeight,
    progressionHint: null,
  };
}
