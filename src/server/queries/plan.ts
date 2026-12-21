import 'server-only';
import { addDaysISO, localDate } from '@/domain/dates';
import { suggestSharedDay, type SharedDaySuggestion } from '@/domain/generator/shared-day';
import type { IsoDow } from '@/domain/types';
import type { Tables } from '@/types/database';
import { requireUser } from '../auth';
import { getDefaultServerContext, type ServerContext } from '../context';
import { loadPartnerAvailability, loadPlannedDaysDomain, parseSurveySports } from '../services/helpers';
import type { ScopedBlock } from '../types';

export interface PlanDayView extends Tables<'plan_days'> {
  exercises: (Tables<'plan_exercises'> & {
    exercise: Tables<'exercises'> | null;
  })[];
  cardioBlocks: Tables<'plan_cardio_blocks'>[];
  sport: Tables<'sports'> | null;
  isSharedAccepted: boolean;
}

export interface WeekPlanView {
  weekStart: string;
  weekEnd: string;
  targetUserId: string;
  isOwnPlan: boolean;
  viewerUnit: 'kg' | 'lb';
  plan: Tables<'weekly_plans'> | null;
  survey: Tables<'weekly_surveys'> | null;
  pains: ScopedBlock<Tables<'survey_pains'>['zones'] | null>;
  days: PlanDayView[];
  sharedProposals: Tables<'shared_day_proposals'>[];
  sharedSuggestion: SharedDaySuggestion | null;
}

export async function getWeekPlan(
  weekStart: string,
  userIdOverride?: string,
  ctxOverride?: ServerContext
): Promise<WeekPlanView | null> {
  const ctx = ctxOverride ?? (await getDefaultServerContext());
  const authRes = await requireUser(ctx);
  if (!authRes.ok) return null;
  const auth = authRes.data;

  const targetUserId = userIdOverride ?? auth.userId;
  const isOwnPlan = targetUserId === auth.userId;
  const canReadHealth =
    isOwnPlan || Boolean(auth.partner?.id === targetUserId && auth.partnerPrivacy?.share_health_notes);

  const weekEnd = addDaysISO(weekStart, 6);

  const [planRes, surveyRes, painsRes, exCatalogRes, spCatalogRes, proposalsRes, partnerAvail] =
    await Promise.all([
      ctx.supabase
        .from('weekly_plans')
        .select('*')
        .eq('user_id', targetUserId)
        .eq('week_start', weekStart)
        .maybeSingle(),
      ctx.supabase
        .from('weekly_surveys')
        .select('*')
        .eq('user_id', targetUserId)
        .eq('week_start', weekStart)
        .maybeSingle(),
      canReadHealth
        ? ctx.supabase
            .from('survey_pains')
            .select('zones')
            .eq('user_id', targetUserId)
            .eq('week_start', weekStart)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      ctx.supabase.from('exercises').select('*'),
      ctx.supabase.from('sports').select('*'),
      ctx.supabase
        .from('shared_day_proposals')
        .select('*')
        .eq('couple_id', auth.couple.id)
        .eq('week_start', weekStart)
        .order('date', { ascending: true }),
      auth.partner ? loadPartnerAvailability(ctx, auth.partner.id, weekStart) : Promise.resolve(null),
    ]);

  const exMap = new Map((exCatalogRes.data ?? []).map((e) => [e.id, e]));
  const spMap = new Map((spCatalogRes.data ?? []).map((s) => [s.id, s]));
  const acceptedDates = new Set(
    (proposalsRes.data ?? []).filter((p) => p.status === 'accepted').map((p) => p.date)
  );

  let days: PlanDayView[] = [];
  if (planRes.data) {
    const { data: dayRows } = await ctx.supabase
      .from('plan_days')
      .select('*')
      .eq('plan_id', planRes.data.id)
      .order('date', { ascending: true });

    const dayIds = (dayRows ?? []).map((d) => d.id);
    if (dayIds.length > 0) {
      const [peRes, cbRes] = await Promise.all([
        ctx.supabase
          .from('plan_exercises')
          .select('*')
          .in('plan_day_id', dayIds)
          .order('position', { ascending: true }),
        ctx.supabase.from('plan_cardio_blocks').select('*').in('plan_day_id', dayIds),
      ]);

      const peByDay = new Map<string, PlanDayView['exercises']>();
      for (const pe of peRes.data ?? []) {
        const arr = peByDay.get(pe.plan_day_id) ?? [];
        arr.push({ ...pe, exercise: exMap.get(pe.exercise_id) ?? null });
        peByDay.set(pe.plan_day_id, arr);
      }

      const cbByDay = new Map<string, Tables<'plan_cardio_blocks'>[]>();
      for (const cb of cbRes.data ?? []) {
        const arr = cbByDay.get(cb.plan_day_id) ?? [];
        arr.push(cb);
        cbByDay.set(cb.plan_day_id, arr);
      }

      days = (dayRows ?? []).map((d) => ({
        ...d,
        exercises: peByDay.get(d.id) ?? [],
        cardioBlocks: cbByDay.get(d.id) ?? [],
        sport: d.sport_id ? (spMap.get(d.sport_id) ?? null) : null,
        isSharedAccepted: acceptedDates.has(d.date),
      }));
    }
  }

  let sharedSuggestion: SharedDaySuggestion | null = null;
  if (isOwnPlan && surveyRes.data && partnerAvail && auth.partner) {
    const today = localDate(ctx.now(), auth.couple.timezone);
    const [myPlanDomain, partnerPlanDomain] = await Promise.all([
      loadPlannedDaysDomain(ctx, auth.userId, weekStart),
      loadPlannedDaysDomain(ctx, auth.partner.id, weekStart),
    ]);
    const mySports = parseSurveySports(surveyRes.data.sports);
    sharedSuggestion = suggestSharedDay(
      myPlanDomain,
      partnerPlanDomain,
      {
        availableDays: surveyRes.data.available_days as IsoDow[],
        sportDays: mySports.flatMap((s) => s.days),
      },
      partnerAvail,
      today
    );
  }

  return {
    weekStart,
    weekEnd,
    targetUserId,
    isOwnPlan,
    viewerUnit: auth.profile.weight_unit,
    plan: planRes.data ?? null,
    survey: surveyRes.data ?? null,
    pains: canReadHealth
      ? { locked: false, data: painsRes.data?.zones ?? null }
      : { locked: true, data: null },
    days,
    sharedProposals: proposalsRes.data ?? [],
    sharedSuggestion,
  };
}
