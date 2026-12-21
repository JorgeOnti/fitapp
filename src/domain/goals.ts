import type { GoalMetric } from './types';

export interface GoalDefinition {
  metric: GoalMetric;
  target: number;
  periodStart: string;
  periodEnd: string;
}

export interface GoalActivityRecord {
  userId: string;
  date: string;
  kind: 'strength' | 'sport' | 'cardio';
  minutes: number;
  distanceKm: number;
  isActiveDay: boolean;
  isSharedDayAccepted: boolean;
}

export interface GoalProgressResult {
  current: number;
  target: number;
  percent: number;
  byUser: Record<string, number>;
  achieved: boolean;
}

export function goalProgress(
  goal: GoalDefinition,
  activities: readonly GoalActivityRecord[],
  userAId: string,
  userBId: string,
  currentSharedStreak = 0
): GoalProgressResult {
  const inRange = activities.filter((a) => a.date >= goal.periodStart && a.date <= goal.periodEnd);
  let aVal = 0;
  let bVal = 0;
  let current = 0;

  if (goal.metric === 'racha_compartida') {
    current = currentSharedStreak;
    aVal = currentSharedStreak;
    bVal = currentSharedStreak;
  } else if (goal.metric === 'sesiones') {
    for (const r of inRange) {
      if (r.kind !== 'strength') continue;
      if (r.userId === userAId) aVal += 1;
      else if (r.userId === userBId) bVal += 1;
    }
    current = aVal + bVal;
  } else if (goal.metric === 'dias_activos') {
    const aDays = new Set<string>();
    const bDays = new Set<string>();
    for (const r of inRange) {
      if (!r.isActiveDay) continue;
      if (r.userId === userAId) aDays.add(r.date);
      else if (r.userId === userBId) bDays.add(r.date);
    }
    aVal = aDays.size;
    bVal = bDays.size;
    current = aVal + bVal;
  } else if (goal.metric === 'minutos_activos') {
    for (const r of inRange) {
      if (r.userId === userAId) aVal += r.minutes;
      else if (r.userId === userBId) bVal += r.minutes;
    }
    current = aVal + bVal;
  } else if (goal.metric === 'km_cardio') {
    for (const r of inRange) {
      if (r.kind !== 'cardio') continue;
      if (r.userId === userAId) aVal += r.distanceKm;
      else if (r.userId === userBId) bVal += r.distanceKm;
    }
    aVal = Math.round(aVal * 100) / 100;
    bVal = Math.round(bVal * 100) / 100;
    current = Math.round((aVal + bVal) * 100) / 100;
  } else if (goal.metric === 'sesiones_juntos') {
    const aDates = new Set(
      inRange
        .filter((r) => r.userId === userAId && r.kind === 'strength' && r.isSharedDayAccepted)
        .map((r) => r.date)
    );
    const bDates = new Set(
      inRange
        .filter((r) => r.userId === userBId && r.kind === 'strength' && r.isSharedDayAccepted)
        .map((r) => r.date)
    );
    let together = 0;
    for (const d of aDates) {
      if (bDates.has(d)) together += 1;
    }
    current = together;
    aVal = together;
    bVal = together;
  }

  const percent = goal.target > 0 ? Math.min(100, Math.round((current / goal.target) * 100)) : 0;

  return {
    current,
    target: goal.target,
    percent,
    byUser: {
      [userAId]: aVal,
      [userBId]: bVal,
    },
    achieved: current >= goal.target,
  };
}
