import 'server-only';
import { z } from 'zod';
import { diffDaysISO, localDate } from '@/domain/dates';
import { canUseWildcard, isDayActive } from '@/domain/streaks';
import { inToCm, toKg } from '@/domain/units';
import type { TablesInsert } from '@/types/database';
import { requireUser } from '../auth';
import type { ServerContext } from '../context';
import { fail, ok, type ActionResult } from '../types';
import { insertFeedEvent } from './helpers';

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

function isTodayOrYesterday(date: string, today: string): boolean {
  const diff = diffDaysISO(date, today);
  return diff === 0 || diff === 1;
}

export async function setWellbeingService(
  ctx: ServerContext,
  input:
    | { date: string; field: 'energy'; value: 'baja' | 'normal' | 'a_tope' }
    | { date: string; field: 'sleep'; value: 'menos_6' | 'h6_7' | 'h7_8' | 'mas_8' }
    | { date: string; field: 'body'; value: 'fresco' | 'cargado' | 'muy_cansado' }
): Promise<ActionResult<{ saved: true }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  const today = localDate(ctx.now(), auth.data.couple.timezone);
  if (!dateSchema.safeParse(input.date).success || !isTodayOrYesterday(input.date, today)) {
    return fail('VALIDATION', 'Solo puedes editar el check-in de hoy o ayer.');
  }

  const payload: TablesInsert<'checkin_wellbeing'> = {
    user_id: auth.data.userId,
    date: input.date,
  };
  if (input.field === 'energy') payload.energy = input.value;
  else if (input.field === 'sleep') payload.sleep = input.value;
  else payload.body = input.value;

  const { error } = await ctx.supabase
    .from('checkin_wellbeing')
    .upsert(payload, { onConflict: 'user_id,date' });
  if (error) return fail('INTERNAL', 'No pudimos guardar tu check-in.');
  ctx.revalidate('/');
  return ok({ saved: true });
}

export async function addWaterService(
  ctx: ServerContext,
  input: { date: string; deltaMl: 250 | 500 | -250 | -500 }
): Promise<ActionResult<{ waterMl: number }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  const today = localDate(ctx.now(), auth.data.couple.timezone);
  if (!isTodayOrYesterday(input.date, today)) {
    return fail('VALIDATION', 'Solo puedes ajustar el agua de hoy o ayer.');
  }

  const { data: current } = await ctx.supabase
    .from('checkin_wellbeing')
    .select('water_ml')
    .eq('user_id', auth.data.userId)
    .eq('date', input.date)
    .maybeSingle();

  const next = Math.min(10000, Math.max(0, (current?.water_ml ?? 0) + input.deltaMl));
  const { error } = await ctx.supabase
    .from('checkin_wellbeing')
    .upsert({ user_id: auth.data.userId, date: input.date, water_ml: next }, { onConflict: 'user_id,date' });
  if (error) return fail('INTERNAL', 'No pudimos actualizar tu agua.');
  ctx.revalidate('/');
  return ok({ waterMl: next });
}

export async function setFoodService(
  ctx: ServerContext,
  input: { date: string; preset: 'ligero' | 'en_meta' | 'extra' }
): Promise<ActionResult<{ saved: true }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  const today = localDate(ctx.now(), auth.data.couple.timezone);
  if (!isTodayOrYesterday(input.date, today)) {
    return fail('VALIDATION', 'Solo puedes editar hoy o ayer.');
  }
  const { error } = await ctx.supabase
    .from('checkin_food')
    .upsert({ user_id: auth.data.userId, date: input.date, preset: input.preset }, { onConflict: 'user_id,date' });
  if (error) return fail('INTERNAL', 'No pudimos guardar tu alimentación.');
  ctx.revalidate('/');
  return ok({ saved: true });
}

export async function setHealthNoteService(
  ctx: ServerContext,
  input: { date: string; note: string | null }
): Promise<ActionResult<{ saved: true }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  const today = localDate(ctx.now(), auth.data.couple.timezone);
  if (!isTodayOrYesterday(input.date, today)) {
    return fail('VALIDATION', 'Solo puedes editar la nota de hoy o ayer.');
  }
  const trimmed = input.note?.trim() ?? '';
  if (!trimmed) {
    await ctx.supabase
      .from('health_notes')
      .delete()
      .eq('user_id', auth.data.userId)
      .eq('date', input.date);
    ctx.revalidate('/');
    return ok({ saved: true });
  }
  if (trimmed.length > 500) return fail('VALIDATION', 'La nota debe tener máximo 500 caracteres.');
  const { error } = await ctx.supabase
    .from('health_notes')
    .upsert({ user_id: auth.data.userId, date: input.date, note: trimmed }, { onConflict: 'user_id,date' });
  if (error) return fail('INTERNAL', 'No pudimos guardar tu nota.');
  ctx.revalidate('/');
  return ok({ saved: true });
}

export async function logBodyWeightService(
  ctx: ServerContext,
  input: { date: string; value: number; unit: 'kg' | 'lb' }
): Promise<ActionResult<{ weightKg: number }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  const weightKg = toKg(input.value, input.unit);
  if (weightKg < 25 || weightKg > 300) {
    return fail('VALIDATION', 'El peso debe estar entre 25 y 300 kg.');
  }
  const { error } = await ctx.supabase.from('body_weights').upsert(
    {
      user_id: auth.data.userId,
      date: input.date,
      weight_kg: weightKg,
      input_value: input.value,
      input_unit: input.unit,
    },
    { onConflict: 'user_id,date' }
  );
  if (error) return fail('INTERNAL', 'No pudimos guardar tu peso.');
  ctx.revalidate('/');
  ctx.revalidate('/registrar/peso');
  return ok({ weightKg });
}

export async function logMeasurementsService(
  ctx: ServerContext,
  input: {
    date: string;
    waist?: number | null;
    hip?: number | null;
    arm?: number | null;
    thigh?: number | null;
    unit: 'cm' | 'in';
  }
): Promise<ActionResult<{ saved: true }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  const conv = (v: number | null | undefined) => {
    if (v === null || v === undefined) return null;
    return input.unit === 'in' ? inToCm(v) : Math.round(v * 10) / 10;
  };
  const { error } = await ctx.supabase.from('body_measurements').upsert(
    {
      user_id: auth.data.userId,
      date: input.date,
      waist_cm: conv(input.waist),
      hip_cm: conv(input.hip),
      arm_cm: conv(input.arm),
      thigh_cm: conv(input.thigh),
    },
    { onConflict: 'user_id,date' }
  );
  if (error) return fail('INTERNAL', 'No pudimos guardar tus medidas.');
  ctx.revalidate('/registrar/peso');
  return ok({ saved: true });
}

export async function applyWildcardService(
  ctx: ServerContext,
  date: string
): Promise<ActionResult<{ remaining: number }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  const today = localDate(ctx.now(), auth.data.couple.timezone);

  const [planDayRes, usedRes, sessRes, sportRes, cardioRes, sportsCatalog] = await Promise.all([
    ctx.supabase.from('plan_days').select('kind').eq('user_id', auth.data.userId).eq('date', date).maybeSingle(),
    ctx.supabase.from('wildcards').select('date').eq('user_id', auth.data.userId),
    ctx.supabase
      .from('workout_sessions')
      .select('id, status')
      .eq('user_id', auth.data.userId)
      .eq('date', date)
      .in('status', ['completed', 'auto_closed']),
    ctx.supabase.from('sport_logs').select('sport_id, minutes').eq('user_id', auth.data.userId).eq('date', date),
    ctx.supabase.from('cardio_logs').select('minutes').eq('user_id', auth.data.userId).eq('date', date),
    ctx.supabase.from('sports').select('id, category'),
  ]);

  const sportCat = new Map((sportsCatalog.data ?? []).map((s) => [s.id, s.category]));
  let workSetsCount = 0;
  if ((sessRes.data ?? []).length > 0) {
    const { count } = await ctx.supabase
      .from('sets')
      .select('id', { count: 'exact', head: true })
      .in('session_id', sessRes.data!.map((s) => s.id))
      .eq('is_warmup', false);
    workSetsCount = count ?? 0;
  }

  let sportMax = 0;
  let cardioSum = (cardioRes.data ?? []).reduce((s, r) => s + r.minutes, 0);
  for (const sl of sportRes.data ?? []) {
    if (sportCat.get(sl.sport_id) === 'cardio') cardioSum += sl.minutes;
    else sportMax = Math.max(sportMax, sl.minutes);
  }

  const active = isDayActive({
    date,
    hasPlan: Boolean(planDayRes.data),
    plannedActive: planDayRes.data?.kind === 'fuerza' || planDayRes.data?.kind === 'deporte',
    completedStrengthWorkSets: workSetsCount,
    sportMinutesMax: sportMax,
    totalCardioMinutes: cardioSum,
    hasWildcard: false,
  });

  const usedDates = (usedRes.data ?? []).map((w) => w.date);
  const check = canUseWildcard({
    targetDate: date,
    today,
    plannedActive: planDayRes.data?.kind === 'fuerza' || planDayRes.data?.kind === 'deporte',
    isActive: active,
    usedDates,
    limitPerMonth: auth.data.couple.wildcards_per_month,
  });
  if (!check.allowed) {
    return fail('CONFLICT', check.reason ?? 'No puedes usar un comodín este día.');
  }

  const { data: inserted, error } = await ctx.supabase
    .from('wildcards')
    .insert({ user_id: auth.data.userId, date })
    .select('id')
    .single();
  if (error || !inserted) return fail('CONFLICT', 'No pudimos aplicar tu comodín.');

  await insertFeedEvent(ctx, auth.data.couple.id, auth.data.userId, 'wildcard_used', inserted.id, {
    date,
  });

  const month = date.slice(0, 7);
  const usedInMonth = usedDates.filter((d) => d.startsWith(month)).length + 1;
  ctx.revalidate('/');
  ctx.revalidate('/progreso');
  ctx.revalidate('/pareja');
  return ok({ remaining: Math.max(0, auth.data.couple.wildcards_per_month - usedInMonth) });
}

export async function removeWildcardForDate(ctx: ServerContext, userId: string, date: string): Promise<boolean> {
  const { data, error } = await ctx.supabase
    .from('wildcards')
    .delete()
    .eq('user_id', userId)
    .eq('date', date)
    .select('id')
    .maybeSingle();
  if (error) return false;
  if (!data) return true;
  const { error: feedError } = await ctx.supabase
    .from('feed_events')
    .delete()
    .eq('actor_id', userId)
    .eq('type', 'wildcard_used')
    .eq('ref_id', data.id);
  return !feedError;
}

export async function undoWildcardService(
  ctx: ServerContext,
  date: string
): Promise<ActionResult<{ removed: true }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;

  const removed = await removeWildcardForDate(ctx, auth.data.userId, date);
  ctx.revalidate('/');
  ctx.revalidate('/progreso');
  ctx.revalidate('/pareja');
  return removed ? ok({ removed: true }) : fail('INTERNAL', 'No pudimos deshacer tu comodín.');
}
