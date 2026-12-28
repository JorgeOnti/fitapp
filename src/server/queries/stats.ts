import 'server-only';
import { balanceWarnings, effectiveSetsByMuscle, type BalanceWarning } from '@/domain/balance';
import { addDaysISO, localDate, weekStartOf } from '@/domain/dates';
import {
  activityCategory,
  heatmapLevel,
  periodSummary,
  togetherHeatmapLevel,
  type ActivityEntry,
  type CategoryBreakdown,
} from '@/domain/stats';
import { e1rm, exerciseVolume } from '@/domain/strength';
import type { MuscleGroup, SetRecord } from '@/domain/types';
import { formatWeight, fromKg } from '@/domain/units';
import type { Tables } from '@/types/database';
import { requireUser } from '../auth';
import { getDefaultServerContext, type ServerContext } from '../context';
import { loadSharedStreakSummary, recordDailyVisit } from '../services/goals';
import {
  loadExercisesCatalogRows,
  loadSportsCatalogRows,
  mapExerciseRow,
} from '../services/helpers';

export type StatsRange = 'week' | 'month' | 'quarter' | 'year';

export interface StatsSummaryView {
  range: StatsRange;
  fromDate: string;
  toDate: string;
  targetUserId: string;
  activeDays: number;
  plannedDays: number;
  breakdown: CategoryBreakdown;
  weeklyBars: { weekStart: string; pesasMin: number; cardioMin: number; deportesMin: number; totalKcal: number }[];
}

export async function getStatsSummary(
  range: StatsRange,
  userIdOverride?: string,
  ctxOverride?: ServerContext
): Promise<StatsSummaryView | null> {
  const ctx = ctxOverride ?? (await getDefaultServerContext());
  const authRes = await requireUser(ctx);
  if (!authRes.ok) return null;
  const auth = authRes.data;

  const targetUserId = userIdOverride ?? auth.userId;
  const today = localDate(ctx.now(), auth.couple.timezone);
  const daysBack = range === 'week' ? 6 : range === 'month' ? 29 : range === 'quarter' ? 89 : 364;
  const fromDate = addDaysISO(today, -daysBack);
  const barsStart = addDaysISO(weekStartOf(today), -7 * 7);
  const queryFrom = fromDate < barsStart ? fromDate : barsStart;

  const [sessRes, sportRes, cardioRes, sportsRows, planDaysRes] = await Promise.all([
    ctx.supabase
      .from('workout_sessions')
      .select('date, active_minutes, kcal')
      .eq('user_id', targetUserId)
      .in('status', ['completed', 'auto_closed'])
      .gte('date', queryFrom)
      .lte('date', today),
    ctx.supabase
      .from('sport_logs')
      .select('date, sport_id, minutes, kcal')
      .eq('user_id', targetUserId)
      .gte('date', queryFrom)
      .lte('date', today),
    ctx.supabase
      .from('cardio_logs')
      .select('date, minutes, kcal')
      .eq('user_id', targetUserId)
      .gte('date', queryFrom)
      .lte('date', today),
    loadSportsCatalogRows(ctx),
    ctx.supabase
      .from('plan_days')
      .select('date, kind')
      .eq('user_id', targetUserId)
      .gte('date', fromDate)
      .lte('date', today),
  ]);

  const sportCat = new Map(sportsRows.map((s) => [s.id, s.category]));
  const entries: ActivityEntry[] = [];
  const activeDatesInRange = new Set<string>();

  for (const s of sessRes.data ?? []) {
    entries.push({
      date: s.date,
      category: activityCategory('strength'),
      minutes: s.active_minutes ?? 0,
      kcal: Number(s.kcal ?? 0),
    });
    if (s.date >= fromDate) activeDatesInRange.add(s.date);
  }
  for (const sl of sportRes.data ?? []) {
    entries.push({
      date: sl.date,
      category: activityCategory('sport_log', sportCat.get(sl.sport_id)),
      minutes: sl.minutes,
      kcal: Number(sl.kcal ?? 0),
    });
    if (sl.date >= fromDate && sl.minutes >= 15) activeDatesInRange.add(sl.date);
  }
  for (const cl of cardioRes.data ?? []) {
    entries.push({
      date: cl.date,
      category: activityCategory('cardio_log'),
      minutes: cl.minutes,
      kcal: Number(cl.kcal ?? 0),
    });
    if (cl.date >= fromDate && cl.minutes >= 15) activeDatesInRange.add(cl.date);
  }

  const breakdown = periodSummary(entries, fromDate, today);
  const plannedDays = (planDaysRes.data ?? []).filter(
    (d) => d.kind === 'fuerza' || d.kind === 'deporte'
  ).length;

  const weeklyBars: StatsSummaryView['weeklyBars'] = [];
  for (let i = 7; i >= 0; i--) {
    const ws = addDaysISO(weekStartOf(today), -7 * i);
    const we = addDaysISO(ws, 6);
    const wb = periodSummary(entries, ws, we);
    weeklyBars.push({
      weekStart: ws,
      pesasMin: wb.pesasMin,
      cardioMin: wb.cardioMin,
      deportesMin: wb.deportesMin,
      totalKcal: wb.totalKcal,
    });
  }

  return {
    range,
    fromDate,
    toDate: today,
    targetUserId,
    activeDays: activeDatesInRange.size,
    plannedDays,
    breakdown,
    weeklyBars,
  };
}

export interface ExerciseProgressPoint {
  date: string;
  sessionId: string;
  maxWeightKg: number | null;
  maxWeightDisplay: number | null;
  maxWeightLabel: string | null;
  e1rmKg: number | null;
  e1rmDisplay: number | null;
  e1rmLabel: string | null;
  maxReps: number;
  totalReps: number;
  maxSeconds: number;
  totalSeconds: number;
  volume: number;
}

export interface ExerciseProgressView {
  exercise: Tables<'exercises'> | null;
  loadType: Tables<'exercises'>['load_type'];
  targetUserId: string;
  viewerUnit: 'kg' | 'lb';
  points: ExerciseProgressPoint[];
  prs: (Tables<'personal_records'> & { displayValue: number; displayLabel: string })[];
}

export async function getExerciseProgress(
  exerciseId: string,
  userIdOverride?: string,
  ctxOverride?: ServerContext
): Promise<ExerciseProgressView | null> {
  const ctx = ctxOverride ?? (await getDefaultServerContext());
  const authRes = await requireUser(ctx);
  if (!authRes.ok) return null;
  const auth = authRes.data;

  const targetUserId = userIdOverride ?? auth.userId;
  const viewerUnit = auth.profile.weight_unit;

  const [exRows, seRes, prRes] = await Promise.all([
    loadExercisesCatalogRows(ctx),
    ctx.supabase
      .from('session_exercises')
      .select('id, session_id, workout_sessions!inner(date, status), sets(weight_kg, reps, seconds, is_warmup)')
      .eq('user_id', targetUserId)
      .eq('exercise_id', exerciseId)
      .in('workout_sessions.status', ['completed', 'auto_closed']),
    ctx.supabase
      .from('personal_records')
      .select('*')
      .eq('user_id', targetUserId)
      .eq('exercise_id', exerciseId)
      .order('achieved_at', { ascending: false }),
  ]);

  const exercise = exRows.find((e) => e.id === exerciseId) ?? null;
  const seRows = seRes.data ?? [];
  const lt = exercise?.load_type ?? 'ext';
  const points: ExerciseProgressPoint[] = [];

  if (seRows.length > 0) {
    for (const se of seRows) {
      const sets: SetRecord[] = [];
      for (const s of se.sets ?? []) {
        if (s.is_warmup) continue;
        sets.push({
          setIndex: 1,
          weightKg: s.weight_kg !== null ? Number(s.weight_kg) : null,
          reps: s.reps,
          seconds: s.seconds,
          isWarmup: s.is_warmup,
        });
      }
      if (sets.length === 0) continue;
      const ws = se.workout_sessions as unknown as { date: string };
      let maxW: number | null = null;
      let maxE1: number | null = null;
      let maxReps = 0;
      let totalReps = 0;
      let maxSeconds = 0;
      let totalSeconds = 0;
      for (const s of sets) {
        if (s.weightKg !== null && s.weightKg > 0 && (maxW === null || s.weightKg > maxW)) {
          maxW = s.weightKg;
        }
        if (s.reps !== null && s.reps > 0) {
          totalReps += s.reps;
          if (s.reps > maxReps) maxReps = s.reps;
        }
        if (s.seconds !== null && s.seconds > 0) {
          totalSeconds += s.seconds;
          if (s.seconds > maxSeconds) maxSeconds = s.seconds;
        }
        if (lt === 'ext' && s.weightKg !== null && s.weightKg > 0) {
          const est = e1rm(s.weightKg, s.reps);
          if (est !== null && (maxE1 === null || est > maxE1)) maxE1 = est;
        }
      }
      points.push({
        date: ws.date,
        sessionId: se.session_id,
        maxWeightKg: maxW,
        maxWeightDisplay: maxW !== null ? fromKg(maxW, viewerUnit) : null,
        maxWeightLabel: maxW !== null ? formatWeight(maxW, viewerUnit) : null,
        e1rmKg: maxE1,
        e1rmDisplay: maxE1 !== null ? fromKg(maxE1, viewerUnit) : null,
        e1rmLabel: maxE1 !== null ? formatWeight(maxE1, viewerUnit) : null,
        maxReps,
        totalReps,
        maxSeconds,
        totalSeconds,
        volume: exerciseVolume(sets, lt),
      });
    }

    points.sort((a, b) => a.date.localeCompare(b.date));
  }

  return {
    exercise,
    loadType: lt,
    targetUserId,
    viewerUnit,
    points,
    prs: (prRes.data ?? []).map((pr) => {
      const v = Number(pr.value);
      const isWeightKind = pr.kind === 'peso' || pr.kind === 'e1rm' || (pr.kind === 'volumen' && lt === 'ext');
      return {
        ...pr,
        displayValue: isWeightKind ? fromKg(v, viewerUnit) : v,
        displayLabel: isWeightKind
          ? formatWeight(v, viewerUnit)
          : pr.kind === 'tiempo'
            ? `${v} s`
            : `${v} reps`,
      };
    }),
  };
}

export interface HeatmapCell {
  date: string;
  level: 0 | 1 | 2 | 3 | 4;
  minutes: number;
}

export async function getHeatmap(
  year: number,
  mode: 'me' | 'partner' | 'together',
  ctxOverride?: ServerContext
): Promise<HeatmapCell[]> {
  const ctx = ctxOverride ?? (await getDefaultServerContext());
  const authRes = await requireUser(ctx);
  if (!authRes.ok) return [];
  const auth = authRes.data;

  const fromDate = `${year}-01-01`;
  const toDate = `${year}-12-31`;
  const targetIds =
    mode === 'me'
      ? [auth.userId]
      : mode === 'partner'
        ? auth.partner
          ? [auth.partner.id]
          : []
        : auth.partner
          ? [auth.userId, auth.partner.id]
          : [auth.userId];

  if (targetIds.length === 0) return [];

  const [sessRes, sportRes, cardioRes] = await Promise.all([
    ctx.supabase
      .from('workout_sessions')
      .select('user_id, date, active_minutes')
      .in('user_id', targetIds)
      .in('status', ['completed', 'auto_closed'])
      .gte('date', fromDate)
      .lte('date', toDate),
    ctx.supabase
      .from('sport_logs')
      .select('user_id, date, minutes')
      .in('user_id', targetIds)
      .gte('date', fromDate)
      .lte('date', toDate),
    ctx.supabase
      .from('cardio_logs')
      .select('user_id, date, minutes')
      .in('user_id', targetIds)
      .gte('date', fromDate)
      .lte('date', toDate),
  ]);

  const byUserDate = new Map<string, number>();
  const addMin = (uid: string, date: string, min: number) => {
    const key = `${uid}:${date}`;
    byUserDate.set(key, (byUserDate.get(key) ?? 0) + min);
  };

  for (const s of sessRes.data ?? []) addMin(s.user_id, s.date, s.active_minutes ?? 0);
  for (const sl of sportRes.data ?? []) addMin(sl.user_id, sl.date, sl.minutes);
  for (const cl of cardioRes.data ?? []) addMin(cl.user_id, cl.date, cl.minutes);

  const cells: HeatmapCell[] = [];
  let cursor = fromDate;
  while (cursor <= toDate) {
    if (mode === 'together') {
      const mA = byUserDate.get(`${auth.userId}:${cursor}`) ?? 0;
      const mB = auth.partner ? (byUserDate.get(`${auth.partner.id}:${cursor}`) ?? 0) : 0;
      cells.push({
        date: cursor,
        minutes: mA + mB,
        level: togetherHeatmapLevel(mA >= 15, mB >= 15),
      });
    } else {
      const uid = targetIds[0]!;
      const m = byUserDate.get(`${uid}:${cursor}`) ?? 0;
      cells.push({ date: cursor, minutes: m, level: heatmapLevel(m) });
    }
    cursor = addDaysISO(cursor, 1);
  }
  return cells;
}

export interface MuscleBalanceView {
  month: string;
  sessionsCount: number;
  totals: Record<MuscleGroup, number>;
  warnings: BalanceWarning[];
}

export async function getMuscleBalance(
  month: string,
  userIdOverride?: string,
  ctxOverride?: ServerContext
): Promise<MuscleBalanceView | null> {
  const ctx = ctxOverride ?? (await getDefaultServerContext());
  const authRes = await requireUser(ctx);
  if (!authRes.ok) return null;
  const auth = authRes.data;

  const targetUserId = userIdOverride ?? auth.userId;
  const fromDate = `${month}-01`;
  const toDate = `${month}-31`;

  const [sessRes, exRows] = await Promise.all([
    ctx.supabase
      .from('workout_sessions')
      .select('id, session_exercises(id, exercise_id), sets(session_exercise_id, is_warmup)')
      .eq('user_id', targetUserId)
      .in('status', ['completed', 'auto_closed'])
      .gte('date', fromDate)
      .lte('date', toDate),
    loadExercisesCatalogRows(ctx),
  ]);

  const sessions = sessRes.data ?? [];
  const exMap = new Map(exRows.map((e) => [e.id, mapExerciseRow(e)]));

  if (sessions.length === 0) {
    return {
      month,
      sessionsCount: 0,
      totals: effectiveSetsByMuscle([]),
      warnings: [],
    };
  }

  const counts = new Map<string, number>();
  const items: { exercise: ReturnType<typeof mapExerciseRow>; workSetsCount: number }[] = [];
  for (const sess of sessions) {
    for (const s of sess.sets ?? []) {
      if (s.is_warmup) continue;
      counts.set(s.session_exercise_id, (counts.get(s.session_exercise_id) ?? 0) + 1);
    }
  }
  for (const sess of sessions) {
    for (const se of sess.session_exercises ?? []) {
      const ex = exMap.get(se.exercise_id);
      if (!ex) continue;
      items.push({
        exercise: ex,
        workSetsCount: counts.get(se.id) ?? 0,
      });
    }
  }

  return {
    month,
    sessionsCount: sessions.length,
    totals: effectiveSetsByMuscle(items),
    warnings: balanceWarnings(items, sessions.length),
  };
}

export async function getStreaks(ctxOverride?: ServerContext) {
  const ctx = ctxOverride ?? (await getDefaultServerContext());
  const authRes = await requireUser(ctx);
  if (!authRes.ok) return null;
  const auth = authRes.data;

  const today = localDate(ctx.now(), auth.couple.timezone);
  const monthPrefix = today.slice(0, 7);
  await recordDailyVisit(ctx, auth.userId, today);
  const summary = await loadSharedStreakSummary(ctx, auth, today, {
    visitedTodayUserId: auth.userId,
  });

  const usedInMonth = summary.myWildcardDates.filter(
    (d) => d >= `${monthPrefix}-01` && d <= `${monthPrefix}-31`
  ).length;
  return {
    ...summary,
    wildcardsUsedThisMonth: usedInMonth,
    wildcardsRemaining: Math.max(0, auth.couple.wildcards_per_month - usedInMonth),
  };
}
