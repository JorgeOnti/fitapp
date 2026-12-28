import type { CardioIntensity, CardioType, FoodPreset, SessionEffort, Sport } from './types';

export const STRENGTH_MET: Record<SessionEffort, number> = {
  suave: 3.5,
  normal: 5.0,
  intensa: 6.0,
};

export const CARDIO_MET: Record<CardioType, Record<CardioIntensity, number>> = {
  caminata: { suave: 3.0, moderada: 3.5, intensa: 5.0 },
  trote: { suave: 7.0, moderada: 8.3, intensa: 10.5 },
  bici: { suave: 5.5, moderada: 7.0, intensa: 10.0 },
  eliptica: { suave: 4.5, moderada: 5.0, intensa: 7.0 },
  escalera: { suave: 6.0, moderada: 8.8, intensa: 11.0 },
  remo: { suave: 4.8, moderada: 7.0, intensa: 8.5 },
  cuerda: { suave: 8.8, moderada: 11.8, intensa: 12.3 },
  hiit: { suave: 6.0, moderada: 8.0, intensa: 10.0 },
};

export const FOOD_FACTORS: Record<FoodPreset, number> = {
  ligero: 0.85,
  en_meta: 1.0,
  extra: 1.2,
};

export function roundKcal(raw: number): number {
  return Math.round(raw / 5) * 5;
}

export function kcal(met: number, weightKg: number, minutes: number): number {
  return Math.round(met * weightKg * (minutes / 60) * 10) / 10;
}

export function strengthActiveMinutes(totalMinutes: number, cardioMinutesInSession: number): number {
  const capped = Math.min(180, Math.max(0, totalMinutes));
  return Math.max(0, capped - Math.max(0, cardioMinutesInSession));
}

export function metStrength(effort: SessionEffort): number {
  return STRENGTH_MET[effort];
}

export function metCardio(
  type: CardioType,
  intensity: CardioIntensity,
  distanceKm?: number | null,
  minutes?: number | null
): number {
  if (distanceKm && distanceKm > 0 && minutes && minutes > 0) {
    const speedKmh = distanceKm / (minutes / 60);
    if (type === 'caminata') {
      if (speedKmh < 4) return 2.8;
      if (speedKmh < 5.5) return 3.5;
      if (speedKmh < 6.5) return 4.3;
      return 5.0;
    }
    if (type === 'trote') {
      if (speedKmh < 8) return 7.0;
      if (speedKmh < 9.6) return 8.3;
      if (speedKmh < 11) return 9.8;
      if (speedKmh < 12.8) return 11.0;
      return 11.8;
    }
  }
  return CARDIO_MET[type][intensity];
}

export function metSport(sport: Pick<Sport, 'metMin' | 'metMax'>, effort: number): number {
  const clamped = Math.min(10, Math.max(1, effort));
  const raw = sport.metMin + ((sport.metMax - sport.metMin) * (clamped - 1)) / 9;
  return Math.round(raw * 1000) / 1000;
}

export interface WeightEntry {
  date: string;
  weightKg: number;
}

export function selectBodyWeightForDate(
  weights: readonly WeightEntry[],
  activityDate: string,
  fallbackKg: number | null = null
): number | null {
  let latest: WeightEntry | null = null;
  for (const w of weights) {
    if (w.date <= activityDate && (!latest || w.date > latest.date)) {
      latest = w;
    }
  }
  return latest?.weightKg ?? fallbackKg ?? null;
}

export function estimatedIntake(kcalGoal: number | null, preset: FoodPreset): number | null {
  if (kcalGoal === null || kcalGoal <= 0) return null;
  return Math.round(kcalGoal * FOOD_FACTORS[preset]);
}
