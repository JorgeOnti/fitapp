import 'server-only';
import { z } from 'zod';
import { localDate } from '@/domain/dates';
import { toKg } from '@/domain/units';
import type { TablesUpdate } from '@/types/database';
import { requireUser } from '../auth';
import type { ServerContext } from '../context';
import { sendToUser } from '../push';
import { fail, ok, type ActionResult } from '../types';

const privacySchema = z.object({
  shareBody: z.boolean(),
  shareFood: z.boolean(),
  shareHealthNotes: z.boolean(),
  shareWellbeing: z.boolean(),
});

const onboardingSchema = z.object({
  displayName: z.string().trim().min(1).max(30),
  avatarEmoji: z.string().min(1).max(16),
  accentColor: z.enum(['coral', 'ambar', 'menta', 'cielo', 'lavanda', 'rosa']),
  weightUnit: z.enum(['kg', 'lb']),
  weightValue: z.number().min(25).max(660).nullable().optional(),
  privacy: privacySchema,
});

const updateProfileSchema = z.object({
  displayName: z.string().trim().min(1).max(30).optional(),
  avatarEmoji: z.string().min(1).max(16).optional(),
  avatarPath: z.string().min(1).max(300).nullable().optional(),
  accentColor: z.enum(['coral', 'ambar', 'menta', 'cielo', 'lavanda', 'rosa']).optional(),
  weightUnit: z.enum(['kg', 'lb']).optional(),
  theme: z.enum(['dark', 'light']).optional(),
  waterGoalMl: z.number().int().min(1000).max(4000).optional(),
  autoCardio: z.boolean().optional(),
});

const reactionsSchema = z.object({
  items: z
    .array(z.object({ emoji: z.string().min(1).max(16), label: z.string().max(12) }))
    .length(6),
});

const notificationsSchema = z.object({
  notifyPartnerDone: z.boolean().optional(),
  notifyReactions: z.boolean().optional(),
  notifyNudges: z.boolean().optional(),
  notifyGoals: z.boolean().optional(),
  notifySurvey: z.boolean().optional(),
  quietStart: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  quietEnd: z.string().regex(/^\d{2}:\d{2}$/).optional(),
});

const coupleSchema = z.object({
  name: z.string().trim().min(1).max(40).optional(),
  timezone: z.string().min(3).max(64).optional(),
  wildcardsPerMonth: z.number().int().min(0).max(4).optional(),
});

const pushSubSchema = z.object({
  endpoint: z.string().url().max(2048),
  keys: z.object({
    p256dh: z.string().min(1).max(512),
    auth: z.string().min(1).max(512),
  }),
  userAgent: z.string().max(512).optional(),
});

async function savePrivacy(ctx: ServerContext, userId: string, privacy: z.infer<typeof privacySchema>) {
  const { data, error } = await ctx.supabase
    .from('privacy_settings')
    .update({
      share_body: privacy.shareBody,
      share_food: privacy.shareFood,
      share_health_notes: privacy.shareHealthNotes,
      share_wellbeing: privacy.shareWellbeing,
    })
    .eq('user_id', userId)
    .select('user_id')
    .single();
  if (error || data?.user_id !== userId) return fail('INTERNAL', 'No pudimos actualizar la privacidad.');
  return ok({ updated: true as const });
}

export async function completeOnboardingService(
  ctx: ServerContext,
  input: z.infer<typeof onboardingSchema>
): Promise<ActionResult<{ onboardedAt: string }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  const parsed = onboardingSchema.safeParse(input);
  if (!parsed.success) return fail('VALIDATION', 'Revisa los datos de tu perfil.');

  const d = parsed.data;
  const nowIso = ctx.now().toISOString();
  const { error: pErr } = await ctx.supabase
    .from('profiles')
    .update({
      display_name: d.displayName,
      avatar_emoji: d.avatarEmoji,
      accent_color: d.accentColor,
      weight_unit: d.weightUnit,
    })
    .eq('id', auth.data.userId);
  if (pErr) {
    if (pErr.code === '23505') return fail('CONFLICT', 'Ese color ya lo eligió tu pareja.');
    return fail('INTERNAL', 'No pudimos guardar tu perfil.');
  }

  const saved = await savePrivacy(ctx, auth.data.userId, d.privacy);
  if (!saved.ok) return saved;
  if (d.weightValue != null) {
    const { error } = await ctx.supabase.from('body_weights').upsert(
      {
        user_id: auth.data.userId,
        date: localDate(nowIso, auth.data.couple.timezone),
        weight_kg: toKg(d.weightValue, d.weightUnit),
        input_value: d.weightValue,
        input_unit: d.weightUnit,
      },
      { onConflict: 'user_id,date' }
    );
    if (error) return fail('INTERNAL', 'No pudimos guardar tu peso.');
  }

  const { error: completionError } = await ctx.supabase
    .from('profiles')
    .update({ onboarded_at: nowIso })
    .eq('id', auth.data.userId)
    .select('id')
    .single();
  if (completionError) return fail('INTERNAL', 'No pudimos completar tu perfil.');

  ctx.revalidate('/(app)');
  ctx.revalidate('/');
  ctx.revalidate('/ajustes');
  return ok({ onboardedAt: nowIso });
}

export async function updateProfileService(
  ctx: ServerContext,
  input: z.infer<typeof updateProfileSchema>
): Promise<ActionResult<{ updated: true }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  const parsed = updateProfileSchema.safeParse(input);
  if (!parsed.success) return fail('VALIDATION', 'Datos de perfil inválidos.');

  const d = parsed.data;
  const patch: TablesUpdate<'profiles'> = {};
  if (d.displayName !== undefined) patch.display_name = d.displayName;
  if (d.avatarEmoji !== undefined) patch.avatar_emoji = d.avatarEmoji;
  if (d.avatarPath !== undefined) {
    if (d.avatarPath !== null) {
      const expectedPrefix = `${auth.data.couple.id}/${auth.data.userId}/avatar/`;
      if (!d.avatarPath.startsWith(expectedPrefix) || d.avatarPath.includes('..')) {
        return fail('FORBIDDEN', 'Ruta de imagen inválida.');
      }
    }
    patch.avatar_path = d.avatarPath;
  }
  if (d.accentColor !== undefined) patch.accent_color = d.accentColor;
  if (d.weightUnit !== undefined) patch.weight_unit = d.weightUnit;
  if (d.theme !== undefined) patch.theme = d.theme;
  if (d.waterGoalMl !== undefined) patch.water_goal_ml = d.waterGoalMl;
  if (d.autoCardio !== undefined) patch.auto_cardio = d.autoCardio;

  const { error } = await ctx.supabase
    .from('profiles')
    .update(patch)
    .eq('id', auth.data.userId);
  if (error) {
    if (error.code === '23505') return fail('CONFLICT', 'Ese color ya lo usa tu pareja.');
    return fail('INTERNAL', 'No pudimos actualizar tu perfil.');
  }

  const oldPath = auth.data.profile.avatar_path;
  if (d.avatarPath !== undefined && oldPath && oldPath !== d.avatarPath) {
    await ctx.supabase.storage.from('photos').remove([oldPath]).catch(() => {});
  }

  ctx.revalidate('/(app)');
  ctx.revalidate('/');
  ctx.revalidate('/pareja');
  ctx.revalidate('/ajustes');
  ctx.revalidate('/ajustes/perfil');
  ctx.revalidate('/progreso');
  return ok({ updated: true });
}

export async function updatePrivacyService(
  ctx: ServerContext,
  input: z.infer<typeof privacySchema>
): Promise<ActionResult<{ updated: true }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  const parsed = privacySchema.safeParse(input);
  if (!parsed.success) return fail('VALIDATION', 'Opciones de privacidad inválidas.');

  const saved = await savePrivacy(ctx, auth.data.userId, parsed.data);
  if (saved.ok) ctx.revalidate('/(app)');
  return saved;
}

export async function updateNutritionGoalService(
  ctx: ServerContext,
  kcalGoal: number | null
): Promise<ActionResult<{ updated: true }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  if (kcalGoal !== null && (!Number.isInteger(kcalGoal) || kcalGoal < 1200 || kcalGoal > 4000)) {
    return fail('VALIDATION', 'La meta calórica debe estar entre 1200 y 4000 kcal.');
  }
  const { error } = await ctx.supabase
    .from('nutrition_settings')
    .upsert({ user_id: auth.data.userId, kcal_goal: kcalGoal }, { onConflict: 'user_id' });
  if (error) return fail('INTERNAL', 'No pudimos guardar tu meta calórica.');
  ctx.revalidate('/');
  ctx.revalidate('/ajustes/perfil');
  return ok({ updated: true });
}

export async function updateReactionsService(
  ctx: ServerContext,
  input: z.infer<typeof reactionsSchema>
): Promise<ActionResult<{ updated: true }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  const parsed = reactionsSchema.safeParse(input);
  if (!parsed.success) return fail('VALIDATION', 'Debes configurar exactamente 6 reacciones.');

  const { error } = await ctx.supabase
    .from('profiles')
    .update({ reactions: parsed.data.items })
    .eq('id', auth.data.userId);
  if (error) return fail('INTERNAL', 'No pudimos guardar tus reacciones.');
  ctx.revalidate('/');
  ctx.revalidate('/pareja');
  return ok({ updated: true });
}

export async function updateNotificationSettingsService(
  ctx: ServerContext,
  input: z.infer<typeof notificationsSchema>
): Promise<ActionResult<{ updated: true }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  const parsed = notificationsSchema.safeParse(input);
  if (!parsed.success) return fail('VALIDATION', 'Configuración de avisos inválida.');

  const d = parsed.data;
  const patch: TablesUpdate<'profiles'> = {};
  if (d.notifyPartnerDone !== undefined) patch.notify_partner_done = d.notifyPartnerDone;
  if (d.notifyReactions !== undefined) patch.notify_reactions = d.notifyReactions;
  if (d.notifyNudges !== undefined) patch.notify_nudges = d.notifyNudges;
  if (d.notifyGoals !== undefined) patch.notify_goals = d.notifyGoals;
  if (d.notifySurvey !== undefined) patch.notify_survey = d.notifySurvey;
  if (d.quietStart !== undefined) patch.quiet_start = d.quietStart;
  if (d.quietEnd !== undefined) patch.quiet_end = d.quietEnd;

  const { error } = await ctx.supabase
    .from('profiles')
    .update(patch)
    .eq('id', auth.data.userId);
  if (error) return fail('INTERNAL', 'No pudimos guardar tus avisos.');
  ctx.revalidate('/ajustes/notificaciones');
  return ok({ updated: true });
}

export async function updateCoupleSettingsService(
  ctx: ServerContext,
  input: z.infer<typeof coupleSchema>
): Promise<ActionResult<{ updated: true }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  const parsed = coupleSchema.safeParse(input);
  if (!parsed.success) return fail('VALIDATION', 'Ajustes de equipo inválidos.');

  const patch: TablesUpdate<'couples'> = {};
  if (parsed.data.name !== undefined) patch.name = parsed.data.name;
  if (parsed.data.timezone !== undefined) patch.timezone = parsed.data.timezone;
  if (parsed.data.wildcardsPerMonth !== undefined) {
    patch.wildcards_per_month = parsed.data.wildcardsPerMonth;
  }

  const { error } = await ctx.supabase
    .from('couples')
    .update(patch)
    .eq('id', auth.data.couple.id);
  if (error) return fail('INTERNAL', 'No pudimos actualizar tu equipo.');
  ctx.revalidate('/(app)');
  ctx.revalidate('/ajustes/equipo');
  ctx.revalidate('/');
  ctx.revalidate('/pareja');
  return ok({ updated: true });
}

export async function savePushSubscriptionService(
  ctx: ServerContext,
  input: z.infer<typeof pushSubSchema>
): Promise<ActionResult<{ saved: true }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  const parsed = pushSubSchema.safeParse(input);
  if (!parsed.success) return fail('VALIDATION', 'Suscripción push inválida.');

  const { error } = await ctx.supabase.from('push_subscriptions').upsert(
    {
      user_id: auth.data.userId,
      endpoint: parsed.data.endpoint,
      p256dh: parsed.data.keys.p256dh,
      auth: parsed.data.keys.auth,
      user_agent: parsed.data.userAgent ?? null,
    },
    { onConflict: 'endpoint' }
  );
  if (error) return fail('INTERNAL', 'No pudimos activar las notificaciones.');
  return ok({ saved: true });
}

export async function deletePushSubscriptionService(
  ctx: ServerContext,
  endpoint: string
): Promise<ActionResult<{ deleted: true }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  await ctx.supabase
    .from('push_subscriptions')
    .delete()
    .eq('user_id', auth.data.userId)
    .eq('endpoint', endpoint);
  return ok({ deleted: true });
}

export async function sendTestPushService(
  ctx: ServerContext
): Promise<ActionResult<{ sent: number; deleted: number; skipped?: string }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;

  const res = await sendToUser(
    auth.data.userId,
    {
      title: '🔔 FitApp Dúo',
      body: '¡Las notificaciones push sí están funcionando!',
      url: '/ajustes/notificaciones',
      tag: `test:${Date.now()}`,
    },
    'nudge',
    null,
    undefined,
    { ignoreQuietHours: true }
  );

  if (res.sent === 0) {
    if (res.skipped === 'no_admin') {
      return fail('INTERNAL', 'Falta configurar SUPABASE_SECRET_KEY en el servidor.');
    }
    if (res.skipped === 'no_subs') {
      return fail('VALIDATION', 'No hay dispositivos suscritos para tu usuario.');
    }
    return fail('INTERNAL', 'No se pudo entregar el push de prueba. Revisa los logs de Vercel.');
  }
  return ok(res);
}
