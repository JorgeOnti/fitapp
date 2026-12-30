import { roundKcal } from './calories';
import type { DayStatus } from './streaks';
import type { SportCategory } from './types';

export type ActivityCategory = 'pesas' | 'cardio' | 'deportes';

export interface ActivityEntry {
  date: string;
  category: ActivityCategory;
  minutes: number;
  kcal: number;
}

export function activityCategory(
  kind: 'strength' | 'cardio_log' | 'sport_log',
  sportCategory?: SportCategory
): ActivityCategory {
  if (kind === 'strength') return 'pesas';
  if (kind === 'cardio_log') return 'cardio';
  return sportCategory === 'cardio' ? 'cardio' : 'deportes';
}

export function activeDatesInRange(days: ReadonlyMap<string, DayStatus>, fromDate: string, toDate: string) {
  const dates = new Set<string>();
  for (const [date, status] of days) {
    if (status === 'activo' && date >= fromDate && date <= toDate) dates.add(date);
  }
  return dates;
}

export function heatmapLevel(activeMinutes: number): 0 | 1 | 2 | 3 | 4 {
  if (activeMinutes <= 0) return 0;
  if (activeMinutes < 30) return 1;
  if (activeMinutes < 60) return 2;
  if (activeMinutes < 90) return 3;
  return 4;
}

export function togetherHeatmapLevel(activeA: boolean, activeB: boolean): 0 | 1 | 2 {
  if (activeA && activeB) return 2;
  if (activeA || activeB) return 1;
  return 0;
}

export interface CategoryBreakdown {
  pesasMin: number;
  cardioMin: number;
  deportesMin: number;
  pesasKcal: number;
  cardioKcal: number;
  deportesKcal: number;
  totalMinutes: number;
  totalKcal: number;
}

export function periodSummary(
  entries: readonly ActivityEntry[],
  fromDate: string,
  toDate: string
): CategoryBreakdown {
  let pesasMin = 0;
  let cardioMin = 0;
  let deportesMin = 0;
  let pesasKcal = 0;
  let cardioKcal = 0;
  let deportesKcal = 0;

  for (const e of entries) {
    if (e.date < fromDate || e.date > toDate) continue;
    if (e.category === 'pesas') {
      pesasMin += e.minutes;
      pesasKcal += e.kcal;
    } else if (e.category === 'cardio') {
      cardioMin += e.minutes;
      cardioKcal += e.kcal;
    } else {
      deportesMin += e.minutes;
      deportesKcal += e.kcal;
    }
  }

  return {
    pesasMin,
    cardioMin,
    deportesMin,
    pesasKcal: roundKcal(pesasKcal),
    cardioKcal: roundKcal(cardioKcal),
    deportesKcal: roundKcal(deportesKcal),
    totalMinutes: pesasMin + cardioMin + deportesMin,
    totalKcal: roundKcal(pesasKcal + cardioKcal + deportesKcal),
  };
}
