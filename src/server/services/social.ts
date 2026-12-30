import 'server-only';
import { z } from 'zod';
import { NUDGE_TEXTS } from '@/domain/motivation';
import type { Database } from '@/types/database';
import { requireUser } from '../auth';
import type { ServerContext } from '../context';
import { sendToUser } from '../push';
import { fail, ok, type ActionResult } from '../types';

type MessageContext = Database['public']['Enums']['message_context'];

const reactionSchema = z.object({ eventId: z.string().uuid(), emoji: z.string().trim().min(1).max(16) });

const messageSchema = z.object({
  id: z.string().uuid().optional(),
  context: z.enum([
    'cualquiera',
    'dia_entreno_pendiente',
    'pareja_ya_entreno',
    'ambos_entrenaron',
    'racha_en_riesgo',
    'despues_de_pr',
    'regreso',
    'dia_descanso',
    'comodin_usado',
    'meta_cerca',
  ]),
  body: z.string().trim().min(1).max(140),
});

export async function toggleReactionService(
  ctx: ServerContext,
  input: z.infer<typeof reactionSchema>
): Promise<ActionResult<{ active: boolean }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  const parsed = reactionSchema.safeParse(input);
  if (!parsed.success) return fail('VALIDATION', 'Reacción no válida.');
  const { eventId, emoji } = parsed.data;
  const { data, error } = await ctx.supabase
    .rpc('toggle_feed_reaction', { p_event_id: eventId, p_emoji: emoji })
    .maybeSingle();
  if (error) return fail('INTERNAL', 'No pudimos guardar tu reacción.');
  if (!data) return fail('NOT_FOUND', 'La publicación no está disponible.');

  if (data.active && data.owner_id === auth.data.partner?.id) {
    const myName = auth.data.profile.display_name;
    ctx.scheduleAfter(async () => {
      await sendToUser(
        data.owner_id,
        {
          title: `${myName} reaccionó ${emoji}`,
          body: 'Toca para ver tu actividad',
          url: '/pareja',
          tag: `reaction:${eventId}`,
        },
        'reaction',
        eventId
      );
    });
  }

  ctx.revalidate('/');
  ctx.revalidate('/pareja');
  return ok({ active: data.active });
}

export async function sendNudgeService(
  ctx: ServerContext,
  textOverride?: string
): Promise<ActionResult<{ id: string; body: string }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  if (!auth.data.partner) return fail('CONFLICT', 'Aún no tienes pareja vinculada.');

  const idx = Math.abs(ctx.now().getTime()) % NUDGE_TEXTS.length;
  const body = textOverride ?? NUDGE_TEXTS[idx]!;
  const partnerId = auth.data.partner.id;

  const { data, error } = await ctx.supabase
    .from('nudges')
    .insert({
      couple_id: auth.data.couple.id,
      from_id: auth.data.userId,
      to_id: partnerId,
      body,
    })
    .select('id')
    .single();
  if (error || !data) {
    if (error?.code === '23514') {
      return fail('RATE_LIMITED', 'Ya enviaste 3 empujones hoy. Mañana más 💪');
    }
    return fail('INTERNAL', 'No pudimos enviar el empujón.');
  }

  const myName = auth.data.profile.display_name;
  ctx.scheduleAfter(async () => {
    await sendToUser(
      partnerId,
      {
        title: `${myName} te mandó un empujón 👊`,
        body,
        url: '/',
        tag: `nudge:${data.id}`,
      },
      'nudge',
      data.id
    );
  });

  ctx.revalidate('/');
  ctx.revalidate('/pareja');
  return ok({ id: data.id, body });
}

export async function saveMotivationMessageService(
  ctx: ServerContext,
  input: { id?: string; context: MessageContext; body: string }
): Promise<ActionResult<{ id: string }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  const parsed = messageSchema.safeParse(input);
  if (!parsed.success) return fail('VALIDATION', 'Mensaje inválido (máx. 140 caracteres).');

  if (parsed.data.id) {
    const { data, error } = await ctx.supabase
      .from('motivation_messages')
      .update({ context: parsed.data.context, body: parsed.data.body })
      .eq('id', parsed.data.id)
      .eq('author_id', auth.data.userId)
      .select('id')
      .single();
    if (error || !data) return fail('INTERNAL', 'No pudimos actualizar tu mensaje.');
    ctx.revalidate('/ajustes/reacciones-y-mensajes');
    ctx.revalidate('/');
    return ok({ id: data.id });
  }

  const { count } = await ctx.supabase
    .from('motivation_messages')
    .select('id', { count: 'exact', head: true })
    .eq('author_id', auth.data.userId);
  if ((count ?? 0) >= 20) {
    return fail('CONFLICT', 'Máximo 20 mensajes personalizados.');
  }

  const { data, error } = await ctx.supabase
    .from('motivation_messages')
    .insert({
      couple_id: auth.data.couple.id,
      author_id: auth.data.userId,
      context: parsed.data.context,
      body: parsed.data.body,
    })
    .select('id')
    .single();
  if (error || !data) return fail('INTERNAL', 'No pudimos guardar tu mensaje.');
  ctx.revalidate('/ajustes/reacciones-y-mensajes');
  ctx.revalidate('/');
  return ok({ id: data.id });
}

export async function deleteMotivationMessageService(
  ctx: ServerContext,
  id: string
): Promise<ActionResult<{ deleted: true }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  await ctx.supabase
    .from('motivation_messages')
    .delete()
    .eq('id', id)
    .eq('author_id', auth.data.userId);
  ctx.revalidate('/ajustes/reacciones-y-mensajes');
  ctx.revalidate('/');
  return ok({ deleted: true });
}

export async function markMessageShownService(
  ctx: ServerContext,
  input: { messageId: string; date: string }
): Promise<ActionResult<{ saved: true }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  await ctx.supabase.from('message_views').upsert(
    {
      recipient_id: auth.data.userId,
      message_id: input.messageId,
      shown_on: input.date,
    },
    { onConflict: 'recipient_id,message_id,shown_on' }
  );
  return ok({ saved: true });
}
