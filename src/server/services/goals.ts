import 'server-only';
import { z } from 'zod';
import { ACHIEVEMENT_META, evaluateAchievements } from '@/domain/achievements';
import { localDate, localTimeHHMM } from '@/domain/dates';
import { goalProgress, type GoalActivityRecord, type GoalProgressResult } from '@/domain/goals';
import { streakTotals, type DayStatus } from '@/domain/streaks';
import type { Tables } from '@/types/database';
import { requireUser, type AuthenticatedContext } from '../auth';
import { memoizeOnContext, type ServerContext } from '../context';
import { sendToUser } from '../push';
import { fail, ok, type ActionResult } from '../types';
import { buildMemberDayMap } from './day-status';
import { insertFeedEvent, loadSportsCatalogRows } from './helpers';

const createGoalSchema = z.object({
  metric: z.enum([
    'sesiones',
    'dias_activos',
    'minutos_activos',
    'km_cardio',
    'sesiones_juntos',
    'racha_compartida',
  ]),
  target: z.number().positive().max(100000),
  periodStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  periodEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reward: z.string().trim().min(1).max(60),
});

export interface GoalWithProgress extends Tables<'team_goals'> {
  progress: GoalProgressResult;
}

export async function recordDailyVisit(
  ctx: ServerContext,
  userId: string,
  today: string
): Promise<boolean> {
  return memoizeOnContext(ctx, `visit:${userId}:${today}`, async () => {
    try {
      const { error } = await ctx.supabase
        .from('daily_visits')
        .upsert({ user_id: userId, date: today }, { onConflict: 'user_id,date', ignoreDuplicates: true });
      return !error;
    } catch {
      return false;
    }
  });
}

export async function loadVisitedStreakSummary(ctx: ServerContext, auth: AuthenticatedContext, today: string) {
  const saved = await recordDailyVisit(ctx, auth.userId, today);
  return loadSharedStreakSummary(ctx, auth, today, saved ? { visitedTodayUserId: auth.userId } : undefined);
}

export async function loadSharedStreakSummary(
  ctx: ServerContext,
  auth: AuthenticatedContext,
  today: string,
  options?: { visitedTodayUserId?: string }
): Promise<{
  myCurrent: number;
  myBest: number;
  partnerCurrent: number;
  partnerBest: number;
  sharedCurrent: number;
  sharedBest: number;
  togetherDays: number;
  togetherSessions: number;
  myDayMap: Map<string, DayStatus>;
  partnerDayMap: Map<string, DayStatus>;
  activities: GoalActivityRecord[];
  myWildcards: Tables<'wildcards'>[];
  myWildcardDates: string[];
  myCompletedSessions: { id: string; date: string; started_at: string }[];
}> {
  return memoizeOnContext(
    ctx,
    `streaks:${auth.userId}:${today}:${options?.visitedTodayUserId ?? ''}`,
    async () => {
    const memberIds = auth.partner ? [auth.userId, auth.partner.id] : [auth.userId];
    const [planDaysRes, sessRes, sportLogsRes, sportsRows, cardioRes, wildRes, propRes, visitsRes] =
      await Promise.all([
        ctx.supabase.from('plan_days').select('user_id, date, kind').in('user_id', memberIds).lte('date', today),
        ctx.supabase
          .from('workout_sessions')
          .select('id, user_id, date, active_minutes, started_at, sets(is_warmup)')
          .in('user_id', memberIds)
          .in('status', ['completed', 'auto_closed'])
          .eq('sets.is_warmup', false)
          .limit(1, { referencedTable: 'sets' }),
        ctx.supabase.from('sport_logs').select('user_id, date, sport_id, minutes').in('user_id', memberIds),
        loadSportsCatalogRows(ctx),
        ctx.supabase.from('cardio_logs').select('user_id, date, minutes, distance_km').in('user_id', memberIds),
        ctx.supabase.from('wildcards').select('*').in('user_id', memberIds),
        ctx.supabase
          .from('shared_day_proposals')
          .select('date, status')
          .eq('couple_id', auth.couple.id)
          .eq('status', 'accepted'),
        ctx.supabase
          .from('daily_visits')
          .select('user_id, date')
          .in('user_id', memberIds)
          .lte('date', today),
      ]);

    const rows = {
      planDays: planDaysRes.data ?? [],
      sessions: sessRes.data ?? [],
      sportLogs: sportLogsRes.data ?? [],
      sportCategories: new Map(sportsRows.map((s) => [s.id, s.category])),
      cardioLogs: cardioRes.data ?? [],
      wildcards: wildRes.data ?? [],
      visits: visitsRes.data ?? [],
      visitedTodayUserId: options?.visitedTodayUserId,
    };
    const myDayMap = buildMemberDayMap(auth.userId, today, rows);
    const partnerDayMap = auth.partner ? buildMemberDayMap(auth.partner.id, today, rows) : new Map<string, DayStatus>();
    const isActiveDay = (row: { user_id: string; date: string }) =>
      (row.user_id === auth.userId ? myDayMap : partnerDayMap).get(row.date) === 'activo';

    let togetherDays = 0;
    for (const [date, status] of myDayMap) {
      if (status === 'activo' && partnerDayMap.get(date) === 'activo') {
        togetherDays += 1;
      }
    }

    const acceptedDates = new Set((propRes.data ?? []).map((p) => p.date));
    const myCompletedSessions = (sessRes.data ?? [])
      .filter((s) => s.user_id === auth.userId)
      .map((s) => ({ id: s.id, date: s.date, started_at: s.started_at }));
    const myCompletedDates = new Set(myCompletedSessions.map((s) => s.date));
    const partnerCompletedDates = new Set(
      auth.partner ? (sessRes.data ?? []).filter((s) => s.user_id === auth.partner!.id).map((s) => s.date) : []
    );
    let togetherSessions = 0;
    for (const date of acceptedDates) {
      if (myCompletedDates.has(date) && partnerCompletedDates.has(date)) {
        togetherSessions += 1;
      }
    }

    const activities: GoalActivityRecord[] = [];
    for (const s of sessRes.data ?? []) {
      activities.push({
        userId: s.user_id,
        date: s.date,
        kind: 'strength',
        minutes: s.active_minutes ?? 0,
        distanceKm: 0,
        isActiveDay: isActiveDay(s),
        isSharedDayAccepted: acceptedDates.has(s.date),
      });
    }
    for (const sl of sportLogsRes.data ?? []) {
      activities.push({
        userId: sl.user_id,
        date: sl.date,
        kind: 'sport',
        minutes: sl.minutes,
        distanceKm: 0,
        isActiveDay: isActiveDay(sl),
        isSharedDayAccepted: acceptedDates.has(sl.date),
      });
    }
    for (const cl of cardioRes.data ?? []) {
      activities.push({
        userId: cl.user_id,
        date: cl.date,
        kind: 'cardio',
        minutes: cl.minutes,
        distanceKm: cl.distance_km !== null ? Number(cl.distance_km) : 0,
        isActiveDay: isActiveDay(cl),
        isSharedDayAccepted: acceptedDates.has(cl.date),
      });
    }

    const myWildcards = (wildRes.data ?? []).filter((w) => w.user_id === auth.userId);
    const myWildcardDates = myWildcards.map((w) => w.date);

    const mine = streakTotals(myDayMap, today);
    const partner = streakTotals(partnerDayMap, today);
    const shared = streakTotals(myDayMap, today, partnerDayMap);
    return {
      myCurrent: mine.current,
      myBest: mine.best,
      partnerCurrent: partner.current,
      partnerBest: partner.best,
      sharedCurrent: shared.current,
      sharedBest: shared.best,
      togetherDays,
      togetherSessions,
      myDayMap,
      partnerDayMap,
      activities,
      myWildcards,
      myWildcardDates,
      myCompletedSessions,
    };
  });
}

export async function evaluateGoalsAndAchievements(
  ctx: ServerContext,
  auth: AuthenticatedContext
): Promise<{
  newlyAchievedGoals: string[];
  newlyEarnedAchievements: string[];
  myStreak: number;
  sharedStreak: number;
  myDayMap: Map<string, DayStatus>;
  myWildcardDates: string[];
}> {
  const today = localDate(ctx.now(), auth.couple.timezone);
  const partnerId = auth.partner?.id ?? auth.userId;

  const [goalsRes, streakInfo, achRes] = await Promise.all([
    ctx.supabase
      .from('team_goals')
      .select('*')
      .eq('couple_id', auth.couple.id)
      .in('status', ['active', 'achieved', 'redeemed']),
    loadSharedStreakSummary(ctx, auth, today),
    ctx.supabase.from('achievements').select('code').eq('user_id', auth.userId),
  ]);

  const activities = streakInfo.activities;

  const newlyAchievedGoals: string[] = [];
  let achievedGoalsCount = 0;
  for (const goal of goalsRes.data ?? []) {
    if (goal.status === 'achieved' || goal.status === 'redeemed') {
      achievedGoalsCount += 1;
      continue;
    }
    const progress = goalProgress(
      {
        metric: goal.metric,
        target: Number(goal.target),
        periodStart: goal.period_start,
        periodEnd: goal.period_end,
      },
      activities,
      auth.userId,
      partnerId,
      streakInfo.sharedCurrent
    );
    if (progress.achieved) {
      await ctx.supabase
        .from('team_goals')
        .update({ status: 'achieved', achieved_at: ctx.now().toISOString() })
        .eq('id', goal.id);
      await insertFeedEvent(ctx, auth.couple.id, auth.userId, 'goal_achieved', goal.id, {
        metric: goal.metric,
        target: Number(goal.target),
        reward: goal.reward,
      });
      newlyAchievedGoals.push(goal.id);
      achievedGoalsCount += 1;

      const recipients = auth.partner ? [auth.userId, auth.partner.id] : [auth.userId];
      ctx.scheduleAfter(async () => {
        for (const rId of recipients) {
          await sendToUser(
            rId,
            {
              title: '🏆 ¡Meta lograda!',
              body: `Premio desbloqueado: ${goal.reward}`,
              url: '/pareja/metas',
              tag: `goal_achieved:${goal.id}`,
            },
            'goal_achieved',
            goal.id
          );
        }
      });
    }
  }

  const mySessions = streakInfo.myCompletedSessions;
  const hasEarlyMorningSession = mySessions.some(
    (s) => localTimeHHMM(s.started_at, auth.couple.timezone) < '07:00'
  );
  const earnedCodes = evaluateAchievements({
    completedSessionsCount: mySessions.length,
    togetherSessionsCount: streakInfo.togetherSessions,
    bestIndividualStreak: streakInfo.myBest,
    bestSharedStreak: streakInfo.sharedBest,
    achievedTeamGoalsCount: achievedGoalsCount,
    hasPerfectWeek: false,
    hasEarlyMorningSession,
  });

  const existingCodes = new Set((achRes.data ?? []).map((a) => a.code));
  const newlyEarnedAchievements: string[] = [];
  for (const code of earnedCodes) {
    if (existingCodes.has(code)) continue;
    const { error } = await ctx.supabase.from('achievements').insert({
      user_id: auth.userId,
      code,
      achieved_at: ctx.now().toISOString(),
    });
    if (!error) {
      newlyEarnedAchievements.push(code);
      const meta = ACHIEVEMENT_META[code] ?? { label: code, emoji: '🏅' };
      await insertFeedEvent(ctx, auth.couple.id, auth.userId, 'achievement', null, {
        code,
        label: meta.label,
        emoji: meta.emoji,
      });
    }
  }

  return {
    newlyAchievedGoals,
    newlyEarnedAchievements,
    myStreak: streakInfo.myCurrent,
    sharedStreak: streakInfo.sharedCurrent,
    myDayMap: streakInfo.myDayMap,
    myWildcardDates: streakInfo.myWildcardDates,
  };
}

export async function createGoalService(
  ctx: ServerContext,
  input: z.infer<typeof createGoalSchema>
): Promise<ActionResult<{ id: string }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  const parsed = createGoalSchema.safeParse(input);
  if (!parsed.success) return fail('VALIDATION', 'Revisa los datos de la meta.');
  if (parsed.data.periodEnd < parsed.data.periodStart) {
    return fail('VALIDATION', 'La fecha final debe ser posterior a la inicial.');
  }

  const { data, error } = await ctx.supabase
    .from('team_goals')
    .insert({
      couple_id: auth.data.couple.id,
      created_by: auth.data.userId,
      metric: parsed.data.metric,
      target: parsed.data.target,
      period_start: parsed.data.periodStart,
      period_end: parsed.data.periodEnd,
      reward: parsed.data.reward,
      status: 'active',
    })
    .select('id')
    .single();
  if (error || !data) {
    if (error?.code === '23514') {
      return fail('CONFLICT', 'Ya tienes 3 metas activas. Archiva una para crear otra.');
    }
    return fail('INTERNAL', 'No pudimos crear la meta.');
  }

  await insertFeedEvent(ctx, auth.data.couple.id, auth.data.userId, 'goal_created', data.id, {
    metric: parsed.data.metric,
    target: parsed.data.target,
    reward: parsed.data.reward,
  });

  ctx.revalidate('/pareja');
  ctx.revalidate('/pareja/metas');
  return ok({ id: data.id });
}

export async function archiveGoalService(
  ctx: ServerContext,
  goalId: string
): Promise<ActionResult<{ archived: true }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  const { error } = await ctx.supabase
    .from('team_goals')
    .update({ status: 'archived' })
    .eq('id', goalId)
    .eq('couple_id', auth.data.couple.id);
  if (error) return fail('INTERNAL', 'No pudimos archivar la meta.');
  ctx.revalidate('/pareja/metas');
  return ok({ archived: true });
}

export async function redeemGoalService(
  ctx: ServerContext,
  goalId: string
): Promise<ActionResult<{ redeemed: true }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  const { error } = await ctx.supabase
    .from('team_goals')
    .update({ status: 'redeemed', redeemed_at: ctx.now().toISOString() })
    .eq('id', goalId)
    .eq('couple_id', auth.data.couple.id);
  if (error) return fail('INTERNAL', 'No pudimos marcar el premio como canjeado.');
  ctx.revalidate('/pareja/metas');
  return ok({ redeemed: true });
}
