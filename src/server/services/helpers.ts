import 'server-only';
import { selectBodyWeightForDate, type WeightEntry } from '@/domain/calories';
import { isoDow } from '@/domain/dates';
import type {
  CardioBlock,
  Exercise,
  LastPerformanceEntry,
  PainZone,
  PartnerAvailability,
  PlannedDay,
  Sport,
  StressLevel,
  SurveySportEntry,
  TemplateId,
} from '@/domain/types';
import type { Tables } from '@/types/database';
import type { ServerContext } from '../context';
import { buildFeedPayload } from '../feed';
import type { Database } from '@/types/database';

type FeedType = Database['public']['Enums']['feed_type'];

export function mapExerciseRow(row: Tables<'exercises'>): Exercise {
  return {
    id: row.id,
    ownerId: row.owner_id,
    libraryNumber: row.library_number,
    name: row.name,
    pattern: row.pattern,
    primaryMuscle: row.primary_muscle,
    secondaryMuscles: row.secondary_muscles,
    minEquipment: row.min_equipment,
    loadType: row.load_type,
    stress: (row.stress ?? {}) as Partial<Record<PainZone, StressLevel>>,
    incrementKg: row.increment_kg !== null ? Number(row.increment_kg) : null,
    incrementLb: row.increment_lb !== null ? Number(row.increment_lb) : null,
    techniqueTips: row.technique_tips,
  };
}

export function mapSportRow(row: Tables<'sports'>): Sport {
  return {
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    emoji: row.emoji,
    impact: row.impact,
    category: row.category,
    metMin: Number(row.met_min),
    metMax: Number(row.met_max),
  };
}

export function parseSurveySports(raw: unknown): SurveySportEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: SurveySportEntry[] = [];
  for (const item of raw) {
    if (
      item &&
      typeof item === 'object' &&
      typeof (item as Record<string, unknown>).sport_id === 'string' &&
      Array.isArray((item as Record<string, unknown>).days)
    ) {
      out.push({
        sportId: (item as Record<string, unknown>).sport_id as string,
        days: ((item as Record<string, unknown>).days as number[]).filter(
          (d) => Number.isInteger(d) && d >= 1 && d <= 7
        ) as SurveySportEntry['days'],
      });
    }
  }
  return out;
}

export async function loadCustomCatalog(
  ctx: ServerContext,
  userId: string
): Promise<{ customExercises: Exercise[]; customSports: Sport[]; allExercises: Map<string, Exercise>; allSports: Map<string, Sport> }> {
  const [exRes, spRes] = await Promise.all([
    ctx.supabase.from('exercises').select('*'),
    ctx.supabase.from('sports').select('*'),
  ]);
  const allEx = (exRes.data ?? []).map(mapExerciseRow);
  const allSp = (spRes.data ?? []).map(mapSportRow);
  return {
    customExercises: allEx.filter((e) => e.ownerId === userId),
    customSports: allSp.filter((s) => s.ownerId === userId),
    allExercises: new Map(allEx.map((e) => [e.id, e])),
    allSports: new Map(allSp.map((s) => [s.id, s])),
  };
}

export async function loadOwnBodyWeightKg(
  ctx: ServerContext,
  userId: string,
  activityDate: string
): Promise<number | null> {
  const { data } = await ctx.supabase
    .from('body_weights')
    .select('date, weight_kg')
    .eq('user_id', userId)
    .lte('date', activityDate)
    .order('date', { ascending: false })
    .limit(5);

  const weights: WeightEntry[] = (data ?? []).map((w) => ({
    date: w.date,
    weightKg: Number(w.weight_kg),
  }));
  return selectBodyWeightForDate(weights, activityDate, null);
}

export async function loadLastPerformanceForExercises(
  ctx: ServerContext,
  userId: string,
  exerciseIds: readonly string[],
  excludeSessionId?: string
): Promise<LastPerformanceEntry[]> {
  if (exerciseIds.length === 0) return [];
  const { data: seRows } = await ctx.supabase
    .from('session_exercises')
    .select('id, session_id, exercise_id, created_at, workout_sessions!inner(status, ended_at, date)')
    .eq('user_id', userId)
    .in('exercise_id', [...exerciseIds])
    .in('workout_sessions.status', ['completed', 'auto_closed'])
    .order('created_at', { ascending: false });

  if (!seRows || seRows.length === 0) return [];

  const latestByEx = new Map<string, string>();
  for (const row of seRows) {
    if (excludeSessionId && row.session_id === excludeSessionId) continue;
    if (!latestByEx.has(row.exercise_id)) {
      latestByEx.set(row.exercise_id, row.id);
    }
  }

  const seIds = Array.from(latestByEx.values());
  if (seIds.length === 0) return [];

  const { data: setRows } = await ctx.supabase
    .from('sets')
    .select('id, session_exercise_id, set_index, weight_kg, reps, seconds, is_warmup')
    .eq('user_id', userId)
    .in('session_exercise_id', seIds)
    .order('set_index', { ascending: true });

  const setsBySe = new Map<string, LastPerformanceEntry['sets']>();
  for (const s of setRows ?? []) {
    const arr = setsBySe.get(s.session_exercise_id) ?? [];
    arr.push({
      id: s.id,
      setIndex: s.set_index,
      weightKg: s.weight_kg !== null ? Number(s.weight_kg) : null,
      reps: s.reps,
      seconds: s.seconds,
      isWarmup: s.is_warmup,
    });
    setsBySe.set(s.session_exercise_id, arr);
  }

  const out: LastPerformanceEntry[] = [];
  for (const [exerciseId, seId] of latestByEx) {
    out.push({
      exerciseId,
      sets: setsBySe.get(seId) ?? [],
    });
  }
  return out;
}

export async function loadPartnerAvailability(
  ctx: ServerContext,
  partnerId: string | null,
  weekStart: string
): Promise<PartnerAvailability | null> {
  if (!partnerId) return null;
  const { data } = await ctx.supabase
    .from('weekly_surveys')
    .select('available_days, sports')
    .eq('user_id', partnerId)
    .eq('week_start', weekStart)
    .maybeSingle();
  if (!data) return null;
  const sports = parseSurveySports(data.sports);
  const sportDays = sports.flatMap((s) => s.days);
  return {
    availableDays: data.available_days as PartnerAvailability['availableDays'],
    sportDays,
  };
}

export async function loadPreviousSlotMap(
  ctx: ServerContext,
  userId: string,
  prevWeekStart: string
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const { data: plan } = await ctx.supabase
    .from('weekly_plans')
    .select('id')
    .eq('user_id', userId)
    .eq('week_start', prevWeekStart)
    .maybeSingle();
  if (!plan) return map;

  const { data: days } = await ctx.supabase
    .from('plan_days')
    .select('id, template, kind')
    .eq('plan_id', plan.id)
    .eq('kind', 'fuerza');
  if (!days || days.length === 0) return map;

  const templateByDay = new Map(days.map((d) => [d.id, d.template]));
  const { data: exRows } = await ctx.supabase
    .from('plan_exercises')
    .select('plan_day_id, position, exercise_id')
    .in('plan_day_id', days.map((d) => d.id))
    .order('position', { ascending: true });

  for (const row of exRows ?? []) {
    const tpl = templateByDay.get(row.plan_day_id);
    if (!tpl) continue;
    map.set(`${tpl}:${row.position - 1}`, row.exercise_id);
  }
  return map;
}

export async function loadPlannedDaysDomain(
  ctx: ServerContext,
  userId: string,
  weekStart: string
): Promise<PlannedDay[]> {
  const { data: plan } = await ctx.supabase
    .from('weekly_plans')
    .select('id')
    .eq('user_id', userId)
    .eq('week_start', weekStart)
    .maybeSingle();
  if (!plan) return [];

  const { data: dayRows } = await ctx.supabase
    .from('plan_days')
    .select('*')
    .eq('plan_id', plan.id)
    .order('date', { ascending: true });
  if (!dayRows || dayRows.length === 0) return [];

  const dayIds = dayRows.map((d) => d.id);
  const [exRes, cbRes] = await Promise.all([
    ctx.supabase.from('plan_exercises').select('*').in('plan_day_id', dayIds).order('position', { ascending: true }),
    ctx.supabase.from('plan_cardio_blocks').select('*').in('plan_day_id', dayIds),
  ]);

  const exByDay = new Map<string, PlannedDay['exercises']>();
  for (const ex of exRes.data ?? []) {
    const arr = exByDay.get(ex.plan_day_id) ?? [];
    arr.push({
      position: ex.position,
      exerciseId: ex.exercise_id,
      slotPattern: ex.slot_pattern ?? 'core',
      slotType: ex.slot_type,
      sets: ex.sets,
      repsMin: ex.reps_min,
      repsMax: ex.reps_max,
      restSeconds: ex.rest_seconds,
      suggestedWeightKg: ex.suggested_weight_kg !== null ? Number(ex.suggested_weight_kg) : null,
      progressionHint: ex.progression_hint,
      note: ex.note,
    });
    exByDay.set(ex.plan_day_id, arr);
  }

  const cbByDay = new Map<string, CardioBlock[]>();
  for (const cb of cbRes.data ?? []) {
    const arr = cbByDay.get(cb.plan_day_id) ?? [];
    arr.push({
      cardioType: cb.cardio_type,
      minutes: cb.minutes,
      intensity: cb.intensity,
      distanceKm: cb.distance_km !== null ? Number(cb.distance_km) : null,
      autoAdded: cb.auto_added,
    });
    cbByDay.set(cb.plan_day_id, arr);
  }

  return dayRows.map((d) => ({
    date: d.date,
    dow: isoDow(d.date),
    kind: d.kind,
    template: d.template as TemplateId | null,
    title: d.title,
    sportId: d.sport_id,
    estimatedMinutes: d.estimated_minutes,
    exercises: exByDay.get(d.id) ?? [],
    cardioBlocks: cbByDay.get(d.id) ?? [],
  }));
}

export async function insertFeedEvent(
  ctx: ServerContext,
  coupleId: string,
  actorId: string,
  type: FeedType,
  refId: string | null,
  rawPayload: Record<string, unknown>
): Promise<void> {
  const payload = buildFeedPayload(type, rawPayload);
  await ctx.supabase.from('feed_events').insert({
    couple_id: coupleId,
    actor_id: actorId,
    type,
    ref_id: refId,
    payload,
  });
}

export function serializePlanForRpc(
  weekStart: string,
  fromDate: string,
  surveyId: string | null,
  generatorVersion: string,
  days: readonly PlannedDay[]
) {
  return {
    week_start: weekStart,
    from_date: fromDate,
    survey_id: surveyId,
    generator_version: generatorVersion,
    days: days.map((d) => ({
      date: d.date,
      kind: d.kind,
      template: d.template,
      title: d.title,
      sport_id: d.sportId,
      estimated_minutes: d.estimatedMinutes,
      exercises: d.exercises.map((e) => ({
        position: e.position,
        exercise_id: e.exerciseId,
        slot_pattern: e.slotPattern,
        slot_type: e.slotType,
        sets: e.sets,
        reps_min: e.repsMin,
        reps_max: e.repsMax,
        rest_seconds: e.restSeconds,
        suggested_weight_kg: e.suggestedWeightKg,
        progression_hint: e.progressionHint,
        note: e.note,
      })),
      cardio_blocks: d.cardioBlocks.map((c) => ({
        cardio_type: c.cardioType,
        minutes: c.minutes,
        intensity: c.intensity,
        distance_km: c.distanceKm,
        auto_added: c.autoAdded,
      })),
    })),
  };
}
