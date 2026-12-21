import type { Exercise, MovementPattern, MuscleGroup } from './types';

export interface CompletedExerciseSets {
  exercise: Pick<Exercise, 'pattern' | 'primaryMuscle' | 'secondaryMuscles'>;
  workSetsCount: number;
}

export function effectiveSetsByMuscle(
  items: readonly CompletedExerciseSets[]
): Record<MuscleGroup, number> {
  const totals: Record<MuscleGroup, number> = {
    pecho: 0,
    espalda: 0,
    hombros: 0,
    biceps: 0,
    triceps: 0,
    cuadriceps: 0,
    gluteos_femorales: 0,
    gemelos: 0,
    core: 0,
  };

  for (const item of items) {
    if (item.workSetsCount <= 0) continue;
    totals[item.exercise.primaryMuscle] += item.workSetsCount;
    for (const sec of item.exercise.secondaryMuscles) {
      totals[sec] += item.workSetsCount * 0.5;
    }
  }

  return totals;
}

export interface BalanceWarning {
  code: 'push_pull' | 'knee_hip' | 'low_legs';
  message: string;
}

export function balanceWarnings(
  items: readonly CompletedExerciseSets[],
  sessionsInMonth: number
): BalanceWarning[] {
  if (sessionsInMonth < 8) return [];

  const byPattern: Record<MovementPattern, number> = {
    rodilla: 0,
    cadera: 0,
    empuje_h: 0,
    empuje_v: 0,
    tiron_h: 0,
    tiron_v: 0,
    hombro_acc: 0,
    biceps: 0,
    triceps: 0,
    gemelos: 0,
    core: 0,
  };

  let totalSets = 0;
  for (const item of items) {
    if (item.workSetsCount <= 0) continue;
    byPattern[item.exercise.pattern] += item.workSetsCount;
    totalSets += item.workSetsCount;
  }

  const warnings: BalanceWarning[] = [];

  const push = byPattern.empuje_h + byPattern.empuje_v;
  const pull = byPattern.tiron_h + byPattern.tiron_v;
  if (pull === 0 && push > 0) {
    warnings.push({
      code: 'push_pull',
      message: 'Tu empuje y tirón están desbalanceados; agrega un remo extra',
    });
  } else if (pull > 0) {
    const ratio = push / pull;
    if (ratio < 0.67 || ratio > 1.5) {
      warnings.push({
        code: 'push_pull',
        message: 'Tu empuje y tirón están desbalanceados; agrega un remo extra',
      });
    }
  }

  const knee = byPattern.rodilla;
  const hip = byPattern.cadera;
  if ((hip === 0 && knee > 0) || (knee === 0 && hip > 0)) {
    warnings.push({
      code: 'knee_hip',
      message: 'Equilibra tus días de rodilla y cadera para cuidar tus articulaciones',
    });
  } else if (hip > 0 && (knee / hip < 0.5 || knee / hip > 2.0)) {
    warnings.push({
      code: 'knee_hip',
      message: 'Equilibra tus días de rodilla y cadera para cuidar tus articulaciones',
    });
  }

  const legs = byPattern.rodilla + byPattern.cadera + byPattern.gemelos;
  if (totalSets > 0 && legs / totalSets < 0.25) {
    warnings.push({
      code: 'low_legs',
      message: 'Las piernas también cuentan 🦵',
    });
  }

  return warnings;
}
