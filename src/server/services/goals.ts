import 'server-only';
import { z } from 'zod';
import { ACHIEVEMENT_META, evaluateAchievements } from '@/domain/achievements';
import { localDate, localTimeHHMM } from '@/domain/dates';
import { goalProgress, type GoalActivityRecord, type GoalProgressResult } from '@/domain/goals';
import {
  bestIndividualStreak,
  dayStatus,
  individualStreak,
  sharedStreak,
  type DayStatus,
} from '@/domain/streaks';
import type { Tables } from '@/types/database';
import { requireUser, type AuthenticatedContext } from '../auth';
import { memoizeOnContext, type ServerContext } from '../context';
import { sendToUser } from '../push';
import { fail, ok, type ActionResult } from '../types';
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
): Promise<void> {
  await memoizeOnContext(ctx, `visit:${userId}:${today}`, async () => {
    try {
      await ctx.supabase
        .from('daily_visits')
        .upsert({ user_id: userId, date: today }, { onConflict: 'user_id,date', ignoreDuplicates: true });
    } catch {
      // Ignore transient visit recording failures so Home never fails.
    }
    return true;
  });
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
    const [planDaysRes, sessRes, setsRes, sportLogsRes, sportsRows, cardioRes, wildRes, propRes, visitsRes] =
      await Promise.all([
        ctx.supabase.from('plan_days').select('user_id, date, kind').in('user_id', memberIds).lte('date', today),
        ctx.supabase
          .from('workout_sessions')
          .select('id, user_id, date, status, active_minutes, started_at')
          .in('user_id', memberIds)
          .in('status', ['completed', 'auto_closed']),
        ctx.supabase.from('sets').select('session_id').in('user_id', memberIds).eq('is_warmup', false),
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

    const sportCat = new Map(sportsRows.map((s) => [s.id, s.category]));
    const workSetsBySession = new Map<string, number>();
    for (const s of setsRes.data ?? []) {
      workSetsBySession.set(s.session_id, (workSetsBySession.get(s.session_id) ?? 0) + 1);
    }

    function buildDays(uid: string): { date: string; status: DayStatus }[] {
      const planDays = (planDaysRes.data ?? []).filter((d) => d.user_id === uid);
      const allDates = new Set<string>(planDays.map((d) => d.date));
      const planByDate = new Map(planDays.map((d) => [d.date, d.kind]));

      const workSetsByDate = new Map<string, number>();
      for (const s of sessRes.data ?? []) {
        if (s.user_id !== uid) continue;
        allDates.add(s.date);
        workSetsByDate.set(
          s.date,
          (workSetsByDate.get(s.date) ?? 0) + (workSetsBySession.get(s.id) ?? 0)
        );
      }

      const sportMaxByDate = new Map<string, number>();
      const cardioSumByDate = new Map<string, number>();
      for (const sl of sportLogsRes.data ?? []) {
        if (sl.user_id !== uid) continue;
        allDates.add(sl.date);
        if (sportCat.get(sl.sport_id) === 'cardio') {
          cardioSumByDate.set(sl.date, (cardioSumByDate.get(sl.date) ?? 0) + sl.minutes);
        } else {
          sportMaxByDate.set(sl.date, Math.max(sportMaxByDate.get(sl.date) ?? 0, sl.minutes));
        }
      }

      for (const cl of cardioRes.data ?? []) {
        if (cl.user_id !== uid) continue;
        allDates.add(cl.date);
        cardioSumByDate.set(cl.date, (cardioSumByDate.get(cl.date) ?? 0) + cl.minutes);
      }

      const wildcardDates = new Set(
        (wildRes.data ?? []).filter((w) => w.user_id === uid).map((w) => w.date)
      );
      for (const wd of wildcardDates) allDates.add(wd);

      const visitedDates = new Set(
        (visitsRes?.data ?? []).filter((v) => v.user_id === uid).map((v) => v.date)
      );
      if (options?.visitedTodayUserId === uid) {
        visitedDates.add(today);
      }
      for (const vd of visitedDates) allDates.add(vd);

      return Array.from(allDates)
        .filter((d) => d <= today)
        .sort()
        .map((date) => {
          const kind = planByDate.get(date);
          const status = dayStatus(
            {
              date,
              hasPlan: kind !== undefined,
              plannedActive: kind === 'fuerza' || kind === 'deporte',
              completedStrengthWorkSets: workSetsByDate.get(date) ?? 0,
              sportMinutesMax: sportMaxByDate.get(date) ?? 0,
              totalCardioMinutes: cardioSumByDate.get(date) ?? 0,
              hasWildcard: wildcardDates.has(date),
              visited: visitedDates.has(date),
            },
            today
          );
          return { date, status };
        });
    }

    const myDays = buildDays(auth.userId);
    const partnerDays = auth.partner ? buildDays(auth.partner.id) : [];
    const myDayMap = new Map(myDays.map((d) => [d.date, d.status]));
    const partnerDayMap = new Map(partnerDays.map((d) => [d.date, d.status]));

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
        isActiveDay: true,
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
        isActiveDay: sl.minutes >= 15,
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
        isActiveDay: cl.minutes >= 15,
        isSharedDayAccepted: acceptedDates.has(cl.date),
      });
    }

    const myWildcards = (wildRes.data ?? []).filter((w) => w.user_id === auth.userId);
    const myWildcardDates = myWildcards.map((w) => w.date);

    const sharedCurrent = auth.partner ? sharedStreak(myDays, partnerDays, today) : individualStreak(myDays, today);
    return {
      myCurrent: individualStreak(myDays, today),
      myBest: bestIndividualStreak(myDays),
      partnerCurrent: individualStreak(partnerDays, today),
      partnerBest: bestIndividualStreak(partnerDays),
      sharedCurrent,
      sharedBest: sharedCurrent,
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
