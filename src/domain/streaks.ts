import { diffDaysISO, monthKey } from './dates';

export type DayStatus = 'activo' | 'comodin' | 'descanso' | 'descanso_visitado' | 'pendiente' | 'fallado';

export interface DayStreakInput {
  date: string;
  hasPlan: boolean;
  plannedActive: boolean; // fuerza o deporte en plan vigente
  completedStrengthWorkSets: number; // series de trabajo >= 1 => activo
  sportMinutesMax: number; // check-in deportivo individual >= 15 => activo
  totalCardioMinutes: number; // cardio total del día (bloques + suelto + deporte 'cardio') >= 15 => activo
  hasWildcard: boolean;
  visited?: boolean; // usuario abrió la app ese día (para racha en días de descanso)
}

export function isDayActive(input: DayStreakInput): boolean {
  return (
    input.completedStrengthWorkSets >= 1 ||
    input.sportMinutesMax >= 15 ||
    input.totalCardioMinutes >= 15
  );
}

export function dayStatus(input: DayStreakInput, today: string): DayStatus {
  if (isDayActive(input)) return 'activo';
  if (!input.hasPlan || !input.plannedActive) {
    return input.visited ? 'descanso_visitado' : 'descanso';
  }
  if (input.hasWildcard) return 'comodin';
  if (input.date >= today) return 'pendiente';
  return 'fallado';
}

export function individualStreak(days: readonly { date: string; status: DayStatus }[], today: string): number {
  const sorted = [...days].filter((d) => d.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  let streak = 0;
  for (const day of sorted) {
    if (day.status === 'fallado') {
      streak = 0;
    } else if (day.status === 'activo') {
      streak += 1;
    } else if (day.status === 'descanso_visitado' && streak > 0) {
      streak += 1;
    }
  }
  return streak;
}

export function bestIndividualStreak(days: readonly { date: string; status: DayStatus }[]): number {
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  let best = 0;
  let current = 0;
  for (const day of sorted) {
    if (day.status === 'fallado') {
      current = 0;
    } else if (day.status === 'activo') {
      current += 1;
      if (current > best) best = current;
    } else if (day.status === 'descanso_visitado' && current > 0) {
      current += 1;
      if (current > best) best = current;
    }
  }
  return best;
}

export function sharedStreak(
  daysA: readonly { date: string; status: DayStatus }[],
  daysB: readonly { date: string; status: DayStatus }[],
  today: string
): number {
  const mapA = new Map(daysA.map((d) => [d.date, d.status]));
  const mapB = new Map(daysB.map((d) => [d.date, d.status]));
  const allDates = Array.from(new Set([...mapA.keys(), ...mapB.keys()]))
    .filter((d) => d <= today)
    .sort((a, b) => a.localeCompare(b));

  let streak = 0;
  for (const date of allDates) {
    const statusA = mapA.get(date) ?? 'descanso';
    const statusB = mapB.get(date) ?? 'descanso';
    if (statusA === 'fallado' || statusB === 'fallado') {
      streak = 0;
    } else if (statusA === 'pendiente' || statusB === 'pendiente') {
      continue;
    } else if (statusA === 'activo' || statusB === 'activo') {
      streak += 1;
    } else if (
      streak > 0 &&
      ((statusA === 'descanso_visitado' && statusB === 'descanso_visitado') ||
        (statusA === 'descanso_visitado' && statusB === 'comodin') ||
        (statusA === 'comodin' && statusB === 'descanso_visitado'))
    ) {
      streak += 1;
    }
  }
  return streak;
}

export function wildcardsRemaining(
  usedDates: readonly string[],
  targetMonthDate: string,
  limitPerMonth: number
): number {
  const key = monthKey(targetMonthDate);
  const used = usedDates.filter((d) => monthKey(d) === key).length;
  return Math.max(0, limitPerMonth - used);
}

export interface WildcardCheckInput {
  targetDate: string;
  today: string;
  plannedActive: boolean;
  isActive: boolean;
  usedDates: readonly string[];
  limitPerMonth: number;
}

export function canUseWildcard(input: WildcardCheckInput): { allowed: boolean; reason?: string } {
  const diff = diffDaysISO(input.targetDate, input.today);
  if (diff < 0 || diff > 1) {
    return { allowed: false, reason: 'Solo puedes usar un comodín hoy o ayer.' };
  }
  if (!input.plannedActive) {
    return { allowed: false, reason: 'No necesitas comodín en un día de descanso.' };
  }
  if (input.isActive) {
    return { allowed: false, reason: 'Ya registraste actividad este día.' };
  }
  if (input.usedDates.includes(input.targetDate)) {
    return { allowed: false, reason: 'Ya usaste un comodín este día.' };
  }
  if (wildcardsRemaining(input.usedDates, input.targetDate, input.limitPerMonth) <= 0) {
    return { allowed: false, reason: 'Ya usaste todos tus comodines este mes.' };
  }
  return { allowed: true };
}
