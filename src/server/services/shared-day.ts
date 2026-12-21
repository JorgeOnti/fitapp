import 'server-only';
import { localDate, weekStartOf } from '@/domain/dates';
import { requireUser, type AuthenticatedContext } from '../auth';
import type { ServerContext } from '../context';
import { fail, ok, type ActionResult } from '../types';
import { movePlanDayService } from './plan';

async function ensureStrengthOnDateForUser(
  ctx: ServerContext,
  auth: AuthenticatedContext,
  targetDate: string
): Promise<void> {
  const today = localDate(ctx.now(), auth.couple.timezone);
  const { data: targetDay } = await ctx.supabase
    .from('plan_days')
    .select('id, plan_id, kind')
    .eq('user_id', auth.userId)
    .eq('date', targetDate)
    .maybeSingle();

  if (!targetDay || targetDay.kind !== 'descanso') return;

  const { data: candidates } = await ctx.supabase
    .from('plan_days')
    .select('id, date')
    .eq('plan_id', targetDay.plan_id)
    .eq('user_id', auth.userId)
    .eq('kind', 'fuerza')
    .gte('date', today)
    .order('date', { ascending: true });

  const nearest = candidates?.[0];
  if (nearest) {
    await movePlanDayService(ctx, { planDayId: nearest.id, targetDate });
  }
}

export async function proposeSharedDayService(
  ctx: ServerContext,
  date: string
): Promise<ActionResult<{ id: string }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;

  const today = localDate(ctx.now(), auth.data.couple.timezone);
  if (date < today) return fail('VALIDATION', 'Solo puedes proponer días futuros o de hoy.');

  await ensureStrengthOnDateForUser(ctx, auth.data, date);

  const weekStart = weekStartOf(date);
  const { data, error } = await ctx.supabase
    .from('shared_day_proposals')
    .upsert(
      {
        couple_id: auth.data.couple.id,
        week_start: weekStart,
        date,
        proposed_by: auth.data.userId,
        status: 'proposed',
        responded_by: null,
      },
      { onConflict: 'couple_id,date' }
    )
    .select('id')
    .single();
  if (error || !data) return fail('INTERNAL', 'No pudimos enviar la propuesta.');

  ctx.revalidate('/plan');
  ctx.revalidate('/');
  return ok({ id: data.id });
}

export async function respondSharedDayService(
  ctx: ServerContext,
  input: { proposalId: string; accept: boolean }
): Promise<ActionResult<{ status: 'accepted' | 'dismissed' }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;

  const { data: proposal } = await ctx.supabase
    .from('shared_day_proposals')
    .select('*')
    .eq('id', input.proposalId)
    .eq('couple_id', auth.data.couple.id)
    .single();
  if (!proposal) return fail('NOT_FOUND', 'Propuesta no encontrada.');

  if (input.accept) {
    await ensureStrengthOnDateForUser(ctx, auth.data, proposal.date);
  }

  const nextStatus = input.accept ? 'accepted' : 'dismissed';
  const { error } = await ctx.supabase
    .from('shared_day_proposals')
    .update({ status: nextStatus, responded_by: auth.data.userId })
    .eq('id', proposal.id)
    .eq('couple_id', auth.data.couple.id);
  if (error) return fail('INTERNAL', 'No pudimos responder la propuesta.');

  ctx.revalidate('/plan');
  ctx.revalidate('/');
  return ok({ status: nextStatus });
}
