import 'server-only';
import crypto from 'node:crypto';
import { z } from 'zod';
import { localDate } from '@/domain/dates';
import { estimateMinutes, prescribe } from '@/domain/generator/prescription';
import { metRangeForImpact } from '@/domain/sports';
import type { MovementPattern, PainZone } from '@/domain/types';
import type { TablesUpdate } from '@/types/database';
import { requireUser } from '../auth';
import type { ServerContext } from '../context';
import { fail, ok, type ActionResult } from '../types';
import { mapExerciseRow } from './helpers';

const customExerciseSchema = z.object({
  name: z.string().trim().min(1).max(60),
  pattern: z.enum([
    'rodilla',
    'cadera',
    'empuje_h',
    'empuje_v',
    'tiron_h',
    'tiron_v',
    'hombro_acc',
    'biceps',
    'triceps',
    'gemelos',
    'core',
  ]),
  minEquipment: z.enum(['casa', 'mancuernas_ligas', 'gym']),
  primaryMuscle: z.enum([
    'pecho',
    'espalda',
    'hombros',
    'biceps',
    'triceps',
    'cuadriceps',
    'gluteos_femorales',
    'gemelos',
    'core',
  ]),
  secondaryMuscles: z
    .array(
      z.enum([
        'pecho',
        'espalda',
        'hombros',
        'biceps',
        'triceps',
        'cuadriceps',
        'gluteos_femorales',
        'gemelos',
        'core',
      ])
    )
    .default([]),
  loadType: z.enum(['ext', 'corp', 'liga', 'tiempo']),
  incrementKg: z.number().min(0.5).max(20).nullable().optional(),
  incrementLb: z.number().min(1).max(40).nullable().optional(),
  stressZones: z.array(z.enum(['rodillas', 'espalda_baja', 'hombros', 'munecas'])).default([]),
});

const customSportSchema = z.object({
  name: z.string().trim().min(1).max(30),
  emoji: z.string().min(1).max(16).default('🏅'),
  impact: z.enum(['alto', 'moderado', 'bajo']),
});

const cardioBlockSchema = z.object({
  planDayId: z.string().uuid(),
  cardioType: z.enum(['caminata', 'trote', 'bici', 'eliptica', 'escalera', 'remo', 'cuerda', 'hiit']),
  minutes: z.number().int().min(5).max(180),
  intensity: z.enum(['suave', 'moderada', 'intensa']),
  distanceKm: z.number().positive().max(500).nullable().optional(),
});

async function isPlanDayPast(
  ctx: ServerContext,
  planDayId: string,
  userId: string,
  timezone: string
): Promise<boolean> {
  const { data } = await ctx.supabase
    .from('plan_days')
    .select('date')
    .eq('id', planDayId)
    .eq('user_id', userId)
    .maybeSingle();
  if (!data) return false;
  return data.date < localDate(ctx.now(), timezone);
}

async function refreshEstimatedMinutes(ctx: ServerContext, planDayId: string, userId: string) {
  const { data: items } = await ctx.supabase
    .from('plan_exercises')
    .select('sets, rest_seconds')
    .eq('plan_day_id', planDayId);
  const mins = Math.round(
    estimateMinutes((items ?? []).map((i) => ({ sets: i.sets, restSeconds: i.rest_seconds })))
  );
  await ctx.supabase
    .from('plan_days')
    .update({ estimated_minutes: mins, manually_edited: true })
    .eq('id', planDayId)
    .eq('user_id', userId);
}

export async function swapExerciseService(
  ctx: ServerContext,
  input: { planExerciseId: string; exerciseId: string }
): Promise<ActionResult<{ updated: true }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;

  const [{ data: pe }, { data: ex }] = await Promise.all([
    ctx.supabase
      .from('plan_exercises')
      .select('id, plan_day_id, user_id')
      .eq('id', input.planExerciseId)
      .eq('user_id', auth.data.userId)
      .single(),
    ctx.supabase
      .from('exercises')
      .select('id, owner_id')
      .eq('id', input.exerciseId)
      .maybeSingle(),
  ]);
  if (!pe) return fail('NOT_FOUND', 'Ejercicio no encontrado.');
  if (await isPlanDayPast(ctx, pe.plan_day_id, auth.data.userId, auth.data.couple.timezone)) {
    return fail('VALIDATION', 'No puedes editar un día pasado.');
  }
  if (!ex || (ex.owner_id !== null && ex.owner_id !== auth.data.userId)) {
    return fail('FORBIDDEN', 'Ejercicio no disponible.');
  }

  const { error } = await ctx.supabase
    .from('plan_exercises')
    .update({ exercise_id: input.exerciseId, note: null })
    .eq('id', input.planExerciseId)
    .eq('user_id', auth.data.userId);
  if (error) return fail('INTERNAL', 'No pudimos cambiar el ejercicio.');

  await ctx.supabase
    .from('plan_days')
    .update({ manually_edited: true })
    .eq('id', pe.plan_day_id)
    .eq('user_id', auth.data.userId);

  ctx.revalidate('/plan');
  ctx.revalidate('/');
  return ok({ updated: true });
}

export async function addPlanExerciseService(
  ctx: ServerContext,
  input: { planDayId: string; exerciseId: string }
): Promise<ActionResult<{ id: string }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;

  const [{ data: day }, { data: exRow }, { data: existing }] = await Promise.all([
    ctx.supabase
      .from('plan_days')
      .select('id, plan_id, user_id, template, kind')
      .eq('id', input.planDayId)
      .eq('user_id', auth.data.userId)
      .single(),
    ctx.supabase.from('exercises').select('*').eq('id', input.exerciseId).maybeSingle(),
    ctx.supabase.from('plan_exercises').select('position').eq('plan_day_id', input.planDayId),
  ]);
  if (!day || day.kind !== 'fuerza') return fail('NOT_FOUND', 'Sesión no encontrada.');
  if (await isPlanDayPast(ctx, day.id, auth.data.userId, auth.data.couple.timezone)) {
    return fail('VALIDATION', 'No puedes editar un día pasado.');
  }

  const ex = exRow ? mapExerciseRow(exRow) : null;
  if (!ex || (ex.ownerId !== null && ex.ownerId !== auth.data.userId)) {
    return fail('FORBIDDEN', 'Ejercicio no disponible.');
  }

  const { data: plan } = await ctx.supabase
    .from('weekly_plans')
    .select('survey_id')
    .eq('id', day.plan_id)
    .single();
  let focus: 'fuerza' | 'hipertrofia' | 'mantenerme' | 'ligera' = 'mantenerme';
  if (plan?.survey_id) {
    const { data: surv } = await ctx.supabase
      .from('weekly_surveys')
      .select('focus')
      .eq('id', plan.survey_id)
      .single();
    if (surv) focus = surv.focus;
  }

  const rx = prescribe('secundario', focus, ex.loadType, ex, {
    durationMin: 60,
    weeklyImpact: 0,
    template: (day.template as 'FB-A') ?? 'FB-A',
    mediumStress: false,
  });
  const nextPos = Math.max(0, ...(existing ?? []).map((r) => r.position)) + 1;

  const { data: inserted, error } = await ctx.supabase
    .from('plan_exercises')
    .insert({
      plan_day_id: day.id,
      user_id: auth.data.userId,
      position: nextPos,
      exercise_id: ex.id,
      slot_pattern: null as MovementPattern | null,
      slot_type: 'secundario',
      sets: rx.sets,
      reps_min: rx.repsMin,
      reps_max: rx.repsMax,
      rest_seconds: rx.restSeconds,
    })
    .select('id')
    .single();
  if (error || !inserted) return fail('INTERNAL', 'No pudimos agregar el ejercicio.');

  await refreshEstimatedMinutes(ctx, day.id, auth.data.userId);
  ctx.revalidate('/plan');
  return ok({ id: inserted.id });
}

export async function removePlanExerciseService(
  ctx: ServerContext,
  planExerciseId: string
): Promise<ActionResult<{ removed: true }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;

  const { data: pe } = await ctx.supabase
    .from('plan_exercises')
    .select('id, plan_day_id')
    .eq('id', planExerciseId)
    .eq('user_id', auth.data.userId)
    .single();
  if (!pe) return fail('NOT_FOUND', 'Ejercicio no encontrado.');
  if (await isPlanDayPast(ctx, pe.plan_day_id, auth.data.userId, auth.data.couple.timezone)) {
    return fail('VALIDATION', 'No puedes editar un día pasado.');
  }

  const { error } = await ctx.supabase
    .from('plan_exercises')
    .delete()
    .eq('id', planExerciseId)
    .eq('user_id', auth.data.userId);
  if (error) return fail('INTERNAL', 'No pudimos quitar el ejercicio.');

  await refreshEstimatedMinutes(ctx, pe.plan_day_id, auth.data.userId);
  ctx.revalidate('/plan');
  return ok({ removed: true });
}

export async function reorderPlanExercisesService(
  ctx: ServerContext,
  input: { planDayId: string; orderedIds: string[] }
): Promise<ActionResult<{ reordered: true }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  if (await isPlanDayPast(ctx, input.planDayId, auth.data.userId, auth.data.couple.timezone)) {
    return fail('VALIDATION', 'No puedes editar un día pasado.');
  }

  // Primer pase: mover a posiciones temporales en paralelo para evitar colisión en unique (plan_day_id, position).
  await Promise.all(
    input.orderedIds.map((id, i) =>
      ctx.supabase
        .from('plan_exercises')
        .update({ position: 1000 + i })
        .eq('id', id)
        .eq('plan_day_id', input.planDayId)
        .eq('user_id', auth.data.userId)
    )
  );
  await Promise.all([
    ...input.orderedIds.map((id, i) =>
      ctx.supabase
        .from('plan_exercises')
        .update({ position: i + 1 })
        .eq('id', id)
        .eq('plan_day_id', input.planDayId)
        .eq('user_id', auth.data.userId)
    ),
    ctx.supabase
      .from('plan_days')
      .update({ manually_edited: true })
      .eq('id', input.planDayId)
      .eq('user_id', auth.data.userId),
  ]);

  ctx.revalidate('/plan');
  return ok({ reordered: true });
}

export async function updatePlanExerciseService(
  ctx: ServerContext,
  input: { id: string; sets?: number; repsMin?: number; repsMax?: number; restSeconds?: number }
): Promise<ActionResult<{ updated: true }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;

  const { data: existingPe } = await ctx.supabase
    .from('plan_exercises')
    .select('plan_day_id')
    .eq('id', input.id)
    .eq('user_id', auth.data.userId)
    .maybeSingle();
  if (!existingPe) return fail('NOT_FOUND', 'Ejercicio no encontrado.');
  if (await isPlanDayPast(ctx, existingPe.plan_day_id, auth.data.userId, auth.data.couple.timezone)) {
    return fail('VALIDATION', 'No puedes editar un día pasado.');
  }

  const patch: TablesUpdate<'plan_exercises'> = {};
  if (input.sets !== undefined) patch.sets = input.sets;
  if (input.repsMin !== undefined) patch.reps_min = input.repsMin;
  if (input.repsMax !== undefined) patch.reps_max = input.repsMax;
  if (input.restSeconds !== undefined) patch.rest_seconds = input.restSeconds;

  const { data: pe, error } = await ctx.supabase
    .from('plan_exercises')
    .update(patch)
    .eq('id', input.id)
    .eq('user_id', auth.data.userId)
    .select('plan_day_id')
    .single();
  if (error || !pe) return fail('VALIDATION', 'No pudimos actualizar los valores.');

  await refreshEstimatedMinutes(ctx, pe.plan_day_id, auth.data.userId);
  ctx.revalidate('/plan');
  return ok({ updated: true });
}

export async function movePlanDayService(
  ctx: ServerContext,
  input: { planDayId: string; targetDate: string }
): Promise<ActionResult<{ moved: true }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;

  const today = localDate(ctx.now(), auth.data.couple.timezone);
  if (input.targetDate < today) {
    return fail('VALIDATION', 'No puedes mover una sesión a un día pasado.');
  }

  const { data: source } = await ctx.supabase
    .from('plan_days')
    .select('*')
    .eq('id', input.planDayId)
    .eq('user_id', auth.data.userId)
    .single();
  if (!source || source.kind !== 'fuerza') {
    return fail('NOT_FOUND', 'Solo puedes mover sesiones de fuerza.');
  }
  if (source.date < today) {
    return fail('VALIDATION', 'No puedes mover una sesión de un día pasado.');
  }
  if (source.date === input.targetDate) return ok({ moved: true });

  const { data: target } = await ctx.supabase
    .from('plan_days')
    .select('*')
    .eq('plan_id', source.plan_id)
    .eq('user_id', auth.data.userId)
    .eq('date', input.targetDate)
    .maybeSingle();

  if (!target) {
    return fail('VALIDATION', 'La fecha destino debe pertenecer a la misma semana.');
  }
  if (target.kind === 'deporte') {
    return fail('CONFLICT', 'No puedes mover una sesión a un día con deporte fijo.');
  }

  // Intercambio de contenido entre source y target (evita colisiones en unique date y preserva ids).
  const [srcEx, tgtEx, srcCb, tgtCb] = await Promise.all([
    ctx.supabase.from('plan_exercises').select('id').eq('plan_day_id', source.id),
    ctx.supabase.from('plan_exercises').select('id').eq('plan_day_id', target.id),
    ctx.supabase.from('plan_cardio_blocks').select('id').eq('plan_day_id', source.id),
    ctx.supabase.from('plan_cardio_blocks').select('id').eq('plan_day_id', target.id),
  ]);

  await Promise.all([
    ctx.supabase
      .from('plan_days')
      .update({
        kind: target.kind,
        template: target.template,
        title: target.title,
        sport_id: target.sport_id,
        estimated_minutes: target.estimated_minutes,
        manually_edited: true,
      })
      .eq('id', source.id)
      .eq('user_id', auth.data.userId),
    ctx.supabase
      .from('plan_days')
      .update({
        kind: source.kind,
        template: source.template,
        title: source.title,
        sport_id: source.sport_id,
        estimated_minutes: source.estimated_minutes,
        manually_edited: true,
      })
      .eq('id', target.id)
      .eq('user_id', auth.data.userId),
  ]);

  // Mover hijos: src -> target, tgt -> source (plan_exercises secuencial para evitar colisiones en unique (plan_day_id, position)).
  const srcExIds = (srcEx.data ?? []).map((r) => r.id);
  const tgtExIds = (tgtEx.data ?? []).map((r) => r.id);
  if (srcExIds.length > 0) {
    await ctx.supabase.from('plan_exercises').update({ plan_day_id: target.id }).in('id', srcExIds);
  }
  if (tgtExIds.length > 0) {
    await ctx.supabase.from('plan_exercises').update({ plan_day_id: source.id }).in('id', tgtExIds);
  }
  const srcCbIds = (srcCb.data ?? []).map((r) => r.id);
  const tgtCbIds = (tgtCb.data ?? []).map((r) => r.id);
  await Promise.all([
    srcCbIds.length > 0
      ? ctx.supabase.from('plan_cardio_blocks').update({ plan_day_id: target.id }).in('id', srcCbIds)
      : Promise.resolve(),
    tgtCbIds.length > 0
      ? ctx.supabase.from('plan_cardio_blocks').update({ plan_day_id: source.id }).in('id', tgtCbIds)
      : Promise.resolve(),
  ]);

  ctx.revalidate('/plan');
  ctx.revalidate('/');
  return ok({ moved: true });
}

export async function addCardioBlockService(
  ctx: ServerContext,
  input: z.infer<typeof cardioBlockSchema>
): Promise<ActionResult<{ id: string }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  const parsed = cardioBlockSchema.safeParse(input);
  if (!parsed.success) return fail('VALIDATION', 'Datos del bloque de cardio inválidos.');
  if (await isPlanDayPast(ctx, parsed.data.planDayId, auth.data.userId, auth.data.couple.timezone)) {
    return fail('VALIDATION', 'No puedes editar un día pasado.');
  }

  const { data, error } = await ctx.supabase
    .from('plan_cardio_blocks')
    .insert({
      plan_day_id: parsed.data.planDayId,
      user_id: auth.data.userId,
      cardio_type: parsed.data.cardioType,
      minutes: parsed.data.minutes,
      intensity: parsed.data.intensity,
      distance_km: parsed.data.distanceKm ?? null,
      auto_added: false,
    })
    .select('id')
    .single();
  if (error || !data) return fail('INTERNAL', 'No pudimos agregar el bloque de cardio.');

  await ctx.supabase
    .from('plan_days')
    .update({ manually_edited: true })
    .eq('id', parsed.data.planDayId)
    .eq('user_id', auth.data.userId);

  ctx.revalidate('/plan');
  ctx.revalidate('/');
  return ok({ id: data.id });
}

export async function removeCardioBlockService(
  ctx: ServerContext,
  id: string
): Promise<ActionResult<{ removed: true }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  const { data: existing } = await ctx.supabase
    .from('plan_cardio_blocks')
    .select('plan_day_id')
    .eq('id', id)
    .eq('user_id', auth.data.userId)
    .maybeSingle();
  if (!existing) return fail('NOT_FOUND', 'Bloque de cardio no encontrado.');
  if (await isPlanDayPast(ctx, existing.plan_day_id, auth.data.userId, auth.data.couple.timezone)) {
    return fail('VALIDATION', 'No puedes editar un día pasado.');
  }
  const { error } = await ctx.supabase
    .from('plan_cardio_blocks')
    .delete()
    .eq('id', id)
    .eq('user_id', auth.data.userId);
  if (error) return fail('INTERNAL', 'No pudimos quitar el bloque de cardio.');
  ctx.revalidate('/plan');
  return ok({ removed: true });
}

export async function toggleFavoriteService(
  ctx: ServerContext,
  exerciseId: string
): Promise<ActionResult<{ isFavorite: boolean }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;

  const { data: existing } = await ctx.supabase
    .from('favorites')
    .select('exercise_id')
    .eq('user_id', auth.data.userId)
    .eq('exercise_id', exerciseId)
    .maybeSingle();

  if (existing) {
    await ctx.supabase
      .from('favorites')
      .delete()
      .eq('user_id', auth.data.userId)
      .eq('exercise_id', exerciseId);
    return ok({ isFavorite: false });
  }

  await ctx.supabase
    .from('exercise_dislikes')
    .delete()
    .eq('user_id', auth.data.userId)
    .eq('exercise_id', exerciseId);
  const { error } = await ctx.supabase
    .from('favorites')
    .insert({ user_id: auth.data.userId, exercise_id: exerciseId });
  if (error) return fail('INTERNAL', 'No pudimos marcar como favorito.');
  return ok({ isFavorite: true });
}

export async function createCustomExerciseService(
  ctx: ServerContext,
  input: z.infer<typeof customExerciseSchema>
): Promise<ActionResult<{ exerciseId: string }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  const parsed = customExerciseSchema.safeParse(input);
  if (!parsed.success) return fail('VALIDATION', 'Revisa los campos del ejercicio.');

  const d = parsed.data;
  const stress: Partial<Record<PainZone, 'M'>> = {};
  for (const z of d.stressZones) stress[z] = 'M';

  const exerciseId = crypto.randomUUID();
  const { error } = await ctx.supabase.from('exercises').insert({
    id: exerciseId,
    owner_id: auth.data.userId,
    library_number: null,
    name: d.name,
    pattern: d.pattern,
    primary_muscle: d.primaryMuscle,
    secondary_muscles: d.secondaryMuscles,
    min_equipment: d.minEquipment,
    load_type: d.loadType,
    stress,
    increment_kg: d.incrementKg ?? (d.loadType === 'ext' ? 2.5 : null),
    increment_lb: d.incrementLb ?? (d.loadType === 'ext' ? 5 : null),
    technique_tips: [],
  });
  if (error) return fail('INTERNAL', 'No pudimos crear el ejercicio personalizado.');

  ctx.revalidate('/ajustes/ejercicios');
  return ok({ exerciseId });
}

export async function deleteCustomExerciseService(
  ctx: ServerContext,
  exerciseId: string
): Promise<ActionResult<{ deleted: true }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  const { error } = await ctx.supabase
    .from('exercises')
    .delete()
    .eq('id', exerciseId)
    .eq('owner_id', auth.data.userId);
  if (error) {
    return fail('CONFLICT', 'No se pudo eliminar (puede estar en uso en un entreno o plan).');
  }
  ctx.revalidate('/ajustes/ejercicios');
  return ok({ deleted: true });
}

export async function createCustomSportService(
  ctx: ServerContext,
  input: z.infer<typeof customSportSchema>
): Promise<ActionResult<{ sportId: string }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  const parsed = customSportSchema.safeParse(input);
  if (!parsed.success) return fail('VALIDATION', 'Revisa los datos del deporte.');

  const range = metRangeForImpact(parsed.data.impact);
  const sportId = crypto.randomUUID();
  const { error } = await ctx.supabase.from('sports').insert({
    id: sportId,
    owner_id: auth.data.userId,
    name: parsed.data.name,
    emoji: parsed.data.emoji,
    impact: parsed.data.impact,
    category: 'deporte',
    met_min: range.metMin,
    met_max: range.metMax,
  });
  if (error) return fail('INTERNAL', 'No pudimos crear el deporte.');
  ctx.revalidate('/encuesta');
  return ok({ sportId });
}
