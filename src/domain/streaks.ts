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
  if (input.hasWildcard) return 'comodin';
  if (!input.hasPlan) return 'descanso';
  if (!input.plannedActive) return input.visited ? 'descanso_visitado' : 'descanso';
  if (input.date >= today) return 'pendiente';
  return 'fallado';
}

type StreakDay = { date: string; status: DayStatus };

function byDate(days: readonly StreakDay[]) {
  return new Map(days.map((day) => [day.date, day.status]));
}

function earnsDay(status: DayStatus | undefined): boolean {
  return status === 'activo' || status === 'comodin' || status === 'descanso_visitado';
}

export function streakTotals(
  days: ReadonlyMap<string, DayStatus>,
  today?: string,
  partnerDays?: ReadonlyMap<string, DayStatus>
) {
  const dates = new Set(days.keys());
  if (partnerDays) for (const date of partnerDays.keys()) dates.add(date);
  let current = 0;
  let best = 0;
  for (const date of [...dates].sort()) {
    if (today && date > today) break;
    const mine = days.get(date);
    const theirs = partnerDays?.get(date);
    if (mine === 'fallado' || theirs === 'fallado') {
      current = 0;
    } else if (earnsDay(mine) && (!partnerDays || earnsDay(theirs))) {
      current += 1;
      best = Math.max(best, current);
    }
  }
  return { current, best };
}

export function individualStreak(days: readonly StreakDay[], today: string): number {
  return streakTotals(byDate(days), today).current;
}

export function bestIndividualStreak(days: readonly StreakDay[]): number {
  return streakTotals(byDate(days)).best;
}

export function sharedStreak(daysA: readonly StreakDay[], daysB: readonly StreakDay[], today: string): number {
  return streakTotals(byDate(daysA), today, byDate(daysB)).current;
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
