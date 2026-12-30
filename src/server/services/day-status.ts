import 'server-only';
import { dayStatus, type DayStatus, type DayStreakInput } from '@/domain/streaks';
import type { DayKind, SportCategory } from '@/domain/types';

type DatedRow = { user_id: string; date: string };

interface DayRows {
  planDays: (DatedRow & { kind: DayKind })[];
  sessions: (DatedRow & { sets: { is_warmup: boolean }[] })[];
  sportLogs: (DatedRow & { sport_id: string; minutes: number })[];
  sportCategories: ReadonlyMap<string, SportCategory>;
  cardioLogs: (DatedRow & { minutes: number })[];
  wildcards: DatedRow[];
  visits: DatedRow[];
  visitedTodayUserId?: string;
}

export function buildMemberDayMap(userId: string, today: string, rows: DayRows): Map<string, DayStatus> {
  const days = new Map<string, DayStreakInput>();
  const belongs = (row: DatedRow) => row.user_id === userId && row.date <= today;
  function day(date: string): DayStreakInput {
    let input = days.get(date);
    if (!input) {
      input = {
        date,
        hasPlan: false,
        plannedActive: false,
        completedStrengthWorkSets: 0,
        sportMinutesMax: 0,
        totalCardioMinutes: 0,
        hasWildcard: false,
      };
      days.set(date, input);
    }
    return input;
  }

  for (const plan of rows.planDays) {
    if (!belongs(plan)) continue;
    const input = day(plan.date);
    input.hasPlan = true;
    input.plannedActive = plan.kind === 'fuerza' || plan.kind === 'deporte';
  }
  for (const session of rows.sessions) {
    if (belongs(session) && session.sets.some((set) => !set.is_warmup)) {
      day(session.date).completedStrengthWorkSets += 1;
    }
  }
  for (const log of rows.sportLogs) {
    if (!belongs(log)) continue;
    const input = day(log.date);
    if (rows.sportCategories.get(log.sport_id) === 'cardio') input.totalCardioMinutes += log.minutes;
    else input.sportMinutesMax = Math.max(input.sportMinutesMax, log.minutes);
  }
  for (const log of rows.cardioLogs) {
    if (belongs(log)) day(log.date).totalCardioMinutes += log.minutes;
  }
  for (const wildcard of rows.wildcards) {
    if (belongs(wildcard)) day(wildcard.date).hasWildcard = true;
  }
  for (const visit of rows.visits) {
    if (belongs(visit)) day(visit.date).visited = true;
  }
  if (rows.visitedTodayUserId === userId) day(today).visited = true;

  const statuses = new Map<string, DayStatus>();
  for (const [date, input] of days) statuses.set(date, dayStatus(input, today));
  return statuses;
}