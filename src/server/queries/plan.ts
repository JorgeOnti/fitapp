import 'server-only';
import { addDaysISO, isoDow, localDate } from '@/domain/dates';
import { suggestSharedDay, type SharedDaySuggestion } from '@/domain/generator/shared-day';
import type { IsoDow, PlannedDay, TemplateId } from '@/domain/types';
import type { Tables } from '@/types/database';
import { requireUser } from '../auth';
import { getDefaultServerContext, type ServerContext } from '../context';
import {
  loadExercisesCatalogRows,
  loadPartnerAvailability,
  loadSportsCatalogRows,
  parseSurveySports,
} from '../services/helpers';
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
  const planMemberIds = isOwnPlan && auth.partner ? [auth.userId, auth.partner.id] : [targetUserId];

  const [
    planRes,
    surveyRes,
    painsRes,
    exCatalogRows,
    spCatalogRows,
    proposalsRes,
    partnerAvail,
    weekDaysRes,
  ] = await Promise.all([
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
    loadExercisesCatalogRows(ctx),
    loadSportsCatalogRows(ctx),
    ctx.supabase
      .from('shared_day_proposals')
      .select('*')
      .eq('couple_id', auth.couple.id)
      .eq('week_start', weekStart)
      .order('date', { ascending: true }),
    isOwnPlan && auth.partner
      ? loadPartnerAvailability(ctx, auth.partner.id, weekStart)
      : Promise.resolve(null),
    ctx.supabase
      .from('plan_days')
      .select('*, plan_exercises(*), plan_cardio_blocks(*)')
      .in('user_id', planMemberIds)
      .gte('date', weekStart)
      .lte('date', weekEnd)
      .order('date', { ascending: true }),
  ]);

  const exMap = new Map(exCatalogRows.map((e) => [e.id, e]));
  const spMap = new Map(spCatalogRows.map((s) => [s.id, s]));
  const acceptedDates = new Set(
    (proposalsRes.data ?? []).filter((p) => p.status === 'accepted').map((p) => p.date)
  );
  const allWeekDays = weekDaysRes.data ?? [];

  let days: PlanDayView[] = [];
  if (planRes.data) {
    days = allWeekDays
      .filter((d) => d.plan_id === planRes.data!.id)
      .map((d) => {
        const { plan_exercises, plan_cardio_blocks, ...dayCols } = d;
        return {
          ...dayCols,
          exercises: [...(plan_exercises ?? [])]
            .sort((a, b) => a.position - b.position)
            .map((pe) => ({ ...pe, exercise: exMap.get(pe.exercise_id) ?? null })),
          cardioBlocks: plan_cardio_blocks ?? [],
          sport: dayCols.sport_id ? (spMap.get(dayCols.sport_id) ?? null) : null,
          isSharedAccepted: acceptedDates.has(dayCols.date),
        };
      });
  }

  let sharedSuggestion: SharedDaySuggestion | null = null;
  if (isOwnPlan && surveyRes.data && partnerAvail && auth.partner) {
    const today = localDate(ctx.now(), auth.couple.timezone);
    const toMinimalPlannedDay = (row: (typeof allWeekDays)[number]): PlannedDay => ({
      date: row.date,
      dow: isoDow(row.date),
      kind: row.kind,
      template: row.template as TemplateId | null,
      title: row.title,
      sportId: row.sport_id,
      estimatedMinutes: row.estimated_minutes,
      exercises: [],
      cardioBlocks: [],
    });
    const myPlanDomain = allWeekDays
      .filter((d) => d.user_id === auth.userId)
      .map(toMinimalPlannedDay);
    const partnerPlanDomain = allWeekDays
      .filter((d) => d.user_id === auth.partner!.id)
      .map(toMinimalPlannedDay);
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
