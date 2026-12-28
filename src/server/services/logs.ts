import 'server-only';
import { z } from 'zod';
import { kcal, metCardio, metSport, roundKcal } from '@/domain/calories';
import { requireUser } from '../auth';
import type { ServerContext } from '../context';
import { sendToUser } from '../push';
import { fail, ok, type ActionResult } from '../types';
import { evaluateGoalsAndAchievements } from './goals';
import { insertFeedEvent, loadOwnBodyWeightKg, mapSportRow } from './helpers';

const logSportSchema = z.object({
  sportId: z.string().min(1).max(60),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  minutes: z.number().int().min(5).max(300),
  effort: z.number().int().min(1).max(10),
  note: z.string().max(500).nullable().optional(),
});

const logCardioSchema = z.object({
  /** Id generado en el cliente (idempotencia para la cola offline). */
  id: z.string().uuid().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sessionId: z.string().uuid().nullable().optional(),
  cardioType: z.enum(['caminata', 'trote', 'bici', 'eliptica', 'escalera', 'remo', 'cuerda', 'hiit']),
  minutes: z.number().int().min(1).max(300),
  intensity: z.enum(['suave', 'moderada', 'intensa']),
  distanceKm: z.number().positive().max(500).nullable().optional(),
  note: z.string().max(500).nullable().optional(),
});

export async function logSportService(
  ctx: ServerContext,
  input: z.infer<typeof logSportSchema>
): Promise<ActionResult<{ id: string; kcal: number | null }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  const parsed = logSportSchema.safeParse(input);
  if (!parsed.success) return fail('VALIDATION', 'Revisa los datos del deporte.');

  const [{ data: sportRow }, weightKg] = await Promise.all([
    ctx.supabase.from('sports').select('*').eq('id', parsed.data.sportId).maybeSingle(),
    loadOwnBodyWeightKg(ctx, auth.data.userId, parsed.data.date),
  ]);
  const sport = sportRow ? mapSportRow(sportRow) : null;
  if (!sport) return fail('NOT_FOUND', 'Deporte no encontrado.');

  const met = metSport(sport, parsed.data.effort);
  const rawKcal = weightKg !== null ? kcal(met, weightKg, parsed.data.minutes) : null;

  const { data, error } = await ctx.supabase
    .from('sport_logs')
    .insert({
      user_id: auth.data.userId,
      sport_id: sport.id,
      date: parsed.data.date,
      minutes: parsed.data.minutes,
      effort: parsed.data.effort,
      met,
      kcal: rawKcal,
      note: parsed.data.note ?? null,
    })
    .select('id')
    .single();
  if (error || !data) return fail('INTERNAL', 'No pudimos guardar el registro.');

  // Si alcanza umbral activo (>= 15 min), devolver comodín automáticamente y emitir evento en paralelo.
  await Promise.all([
    parsed.data.minutes >= 15
      ? ctx.supabase
          .from('wildcards')
          .delete()
          .eq('user_id', auth.data.userId)
          .eq('date', parsed.data.date)
      : Promise.resolve(),
    insertFeedEvent(ctx, auth.data.couple.id, auth.data.userId, 'sport_logged', data.id, {
      sport_id: sport.id,
      sport_name: sport.name,
      sport_emoji: sport.emoji,
      minutes: parsed.data.minutes,
      effort: parsed.data.effort,
      kcal: rawKcal !== null ? roundKcal(rawKcal) : null,
    }),
  ]);

  if (parsed.data.minutes >= 15 && auth.data.partner) {
    const partnerId = auth.data.partner.id;
    const myName = auth.data.profile.display_name;
    ctx.scheduleAfter(async () => {
      await sendToUser(
        partnerId,
        {
          title: `${sport.emoji} ${myName} registró ${sport.name}`,
          body: `${parsed.data.minutes} min`,
          url: '/pareja',
          tag: `partner_done:${data.id}`,
        },
        'partner_done',
        data.id
      );
    });
  }

  await evaluateGoalsAndAchievements(ctx, auth.data);
  ctx.revalidate('/');
  ctx.revalidate('/progreso');
  ctx.revalidate('/pareja');
  return ok({ id: data.id, kcal: rawKcal !== null ? roundKcal(rawKcal) : null });
}

export async function logCardioService(
  ctx: ServerContext,
  input: z.infer<typeof logCardioSchema>
): Promise<ActionResult<{ id: string; kcal: number | null }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  const parsed = logCardioSchema.safeParse(input);
  if (!parsed.success) return fail('VALIDATION', 'Revisa los datos del cardio.');

  if (parsed.data.id) {
    const { data: existing } = await ctx.supabase
      .from('cardio_logs')
      .select('id, kcal')
      .eq('id', parsed.data.id)
      .eq('user_id', auth.data.userId)
      .maybeSingle();
    if (existing) {
      return ok({ id: existing.id, kcal: existing.kcal !== null ? roundKcal(Number(existing.kcal)) : null });
    }
  }

  const weightKg = await loadOwnBodyWeightKg(ctx, auth.data.userId, parsed.data.date);
  const met = metCardio(
    parsed.data.cardioType,
    parsed.data.intensity,
    parsed.data.distanceKm ?? null,
    parsed.data.minutes
  );
  const rawKcal = weightKg !== null ? kcal(met, weightKg, parsed.data.minutes) : null;

  const { data, error } = await ctx.supabase
    .from('cardio_logs')
    .insert({
      ...(parsed.data.id ? { id: parsed.data.id } : {}),
      user_id: auth.data.userId,
      session_id: parsed.data.sessionId ?? null,
      date: parsed.data.date,
      cardio_type: parsed.data.cardioType,
      minutes: parsed.data.minutes,
      intensity: parsed.data.intensity,
      distance_km: parsed.data.distanceKm ?? null,
      met,
      kcal: rawKcal,
      note: parsed.data.note ?? null,
    })
    .select('id')
    .single();
  if (error || !data) return fail('INTERNAL', 'No pudimos guardar el cardio.');

  // Comprobar suma total de cardio del día para devolver comodín si >= 15 min.
  const { data: allCardioToday } = await ctx.supabase
    .from('cardio_logs')
    .select('minutes')
    .eq('user_id', auth.data.userId)
    .eq('date', parsed.data.date);
  const totalCardioMin = (allCardioToday ?? []).reduce((s, r) => s + r.minutes, 0);
  if (totalCardioMin >= 15) {
    await ctx.supabase
      .from('wildcards')
      .delete()
      .eq('user_id', auth.data.userId)
      .eq('date', parsed.data.date);
  }

  // El cardio hecho dentro de un entreno se reporta junto con la sesión (sin feed/push aparte).
  const standalone = !parsed.data.sessionId;
  if (standalone) {
    await insertFeedEvent(ctx, auth.data.couple.id, auth.data.userId, 'cardio_logged', data.id, {
      cardio_type: parsed.data.cardioType,
      minutes: parsed.data.minutes,
      intensity: parsed.data.intensity,
      distance_km: parsed.data.distanceKm ?? null,
      kcal: rawKcal !== null ? roundKcal(rawKcal) : null,
    });
  }

  if (standalone && parsed.data.minutes >= 15 && auth.data.partner) {
    const partnerId = auth.data.partner.id;
    const myName = auth.data.profile.display_name;
    ctx.scheduleAfter(async () => {
      await sendToUser(
        partnerId,
        {
          title: `🏃 ${myName} hizo cardio (${parsed.data.cardioType})`,
          body: `${parsed.data.minutes} min`,
          url: '/pareja',
          tag: `partner_done:${data.id}`,
        },
        'partner_done',
        data.id
      );
    });
  }

  await evaluateGoalsAndAchievements(ctx, auth.data);
  ctx.revalidate('/');
  ctx.revalidate('/progreso');
  ctx.revalidate('/pareja');
  return ok({ id: data.id, kcal: rawKcal !== null ? roundKcal(rawKcal) : null });
}

export async function deleteLogService(
  ctx: ServerContext,
  input: { kind: 'sport' | 'cardio' | 'session'; id: string }
): Promise<ActionResult<{ deleted: true }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;

  const table =
    input.kind === 'sport'
      ? 'sport_logs'
      : input.kind === 'cardio'
        ? 'cardio_logs'
        : 'workout_sessions';

  await Promise.all([
    ctx.supabase.from(table).delete().eq('id', input.id).eq('user_id', auth.data.userId),
    ctx.supabase
      .from('feed_events')
      .delete()
      .eq('ref_id', input.id)
      .eq('actor_id', auth.data.userId),
  ]);

  if (input.kind === 'session') {
    ctx.revalidate('/(app)');
  } else {
    ctx.revalidate('/');
  }
  ctx.revalidate('/progreso');
  ctx.revalidate('/pareja');
  return ok({ deleted: true });
}
