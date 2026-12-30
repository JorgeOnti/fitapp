import 'server-only';
import { weekStartOf } from '@/domain/dates';
import type { AuthenticatedContext, PrivacyRow } from '../auth';
import type { ServerContext } from '../context';
import type { ScopedBlock } from '../types';

async function shared<T>(enabled: boolean | undefined, read: () => Promise<T>): Promise<ScopedBlock<T>> {
  if (!enabled) return { locked: true, data: null };
  return { locked: false, data: await read() };
}

async function loadDetails(ctx: ServerContext, partnerId: string, privacy: PrivacyRow | null, today: string) {
  const [body, kcalGoal, pains] = await Promise.all([
    shared(privacy?.share_body, async () => {
      const [weight, measurements] = await Promise.all([
        ctx.supabase.from('body_weights')
          .select('date, weight_kg, input_value, input_unit')
          .eq('user_id', partnerId).lte('date', today)
          .order('date', { ascending: false }).limit(1).maybeSingle(),
        ctx.supabase.from('body_measurements')
          .select('date, waist_cm, hip_cm, arm_cm, thigh_cm')
          .eq('user_id', partnerId).lte('date', today)
          .order('date', { ascending: false }).limit(1).maybeSingle(),
      ]);
      return { weight: weight.data, measurements: measurements.data };
    }),
    shared(privacy?.share_food, async () => {
      const { data } = await ctx.supabase.from('nutrition_settings')
        .select('kcal_goal').eq('user_id', partnerId).maybeSingle();
      return data?.kcal_goal ?? null;
    }),
    shared(privacy?.share_health_notes, async () => {
      const { data } = await ctx.supabase.from('survey_pains')
        .select('zones').eq('user_id', partnerId).eq('week_start', weekStartOf(today)).maybeSingle();
      return data?.zones ?? null;
    }),
  ]);
  return { body, kcalGoal, pains };
}

export async function loadPartnerData(
  ctx: ServerContext,
  auth: AuthenticatedContext,
  today: string,
  view: 'today' | 'couple'
) {
  if (!auth.partner) return null;
  const partnerId = auth.partner.id;
  const privacy = auth.partnerPrivacy?.user_id === partnerId ? auth.partnerPrivacy : null;
  const [wellbeing, food, healthNote, details] = await Promise.all([
    shared(privacy?.share_wellbeing, async () => {
      const { data } = await ctx.supabase.from('checkin_wellbeing')
        .select('energy, sleep, body, water_ml').eq('user_id', partnerId).eq('date', today).maybeSingle();
      return data;
    }),
    shared(privacy?.share_food, async () => {
      const { data } = await ctx.supabase.from('checkin_food')
        .select('preset').eq('user_id', partnerId).eq('date', today).maybeSingle();
      return data;
    }),
    shared(privacy?.share_health_notes, async () => {
      const { data } = await ctx.supabase.from('health_notes')
        .select('note').eq('user_id', partnerId).eq('date', today).maybeSingle();
      return data?.note ?? null;
    }),
    view === 'couple' ? loadDetails(ctx, partnerId, privacy, today) : null,
  ]);
  return { wellbeing, food, healthNote, details };
}

export type PartnerData = NonNullable<Awaited<ReturnType<typeof loadPartnerData>>>;