import 'server-only';
import type { Tables } from '@/types/database';
import { requireUser } from '../auth';
import { getDefaultServerContext, type ServerContext } from '../context';
import type { ScopedBlock } from '../types';

export interface SettingsView {
  profile: Tables<'profiles'>;
  couple: Tables<'couples'>;
  privacy: Tables<'privacy_settings'>;
  partner: Pick<
    Tables<'profiles'>,
    'id' | 'display_name' | 'avatar_emoji' | 'accent_color' | 'weight_unit'
  > | null;
  partnerPrivacy: Tables<'privacy_settings'> | null;
  partnerBodyWeights: ScopedBlock<Tables<'body_weights'>[]>;
  partnerNutritionGoal: ScopedBlock<number | null>;
  partnerHealthNotes: ScopedBlock<Tables<'health_notes'>[]>;
  kcalGoal: number | null;
  ownMessages: Tables<'motivation_messages'>[];
  favoriteExerciseIds: string[];
  customExercises: Tables<'exercises'>[];
  customSports: Tables<'sports'>[];
  achievements: Tables<'achievements'>[];
  pushSubscriptionsCount: number;
}

export async function getSettings(ctxOverride?: ServerContext): Promise<SettingsView | null> {
  const ctx = ctxOverride ?? (await getDefaultServerContext());
  const authRes = await requireUser(ctx);
  if (!authRes.ok) return null;
  const auth = authRes.data;

  const partnerId = auth.partner?.id ?? null;
  const pp = auth.partnerPrivacy;

  const [nutrRes, msgsRes, favsRes, exRes, spRes, achRes, pushRes, pBodyRes, pNutrRes, pHealthRes] =
    await Promise.all([
      ctx.supabase
        .from('nutrition_settings')
        .select('kcal_goal')
        .eq('user_id', auth.userId)
        .maybeSingle(),
      ctx.supabase
        .from('motivation_messages')
        .select('*')
        .eq('author_id', auth.userId)
        .order('created_at', { ascending: false }),
      ctx.supabase.from('favorites').select('exercise_id').eq('user_id', auth.userId),
      ctx.supabase.from('exercises').select('*').eq('owner_id', auth.userId),
      ctx.supabase.from('sports').select('*').eq('owner_id', auth.userId),
      ctx.supabase.from('achievements').select('*').eq('user_id', auth.userId),
      ctx.supabase
        .from('push_subscriptions')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', auth.userId),
      partnerId && pp?.share_body
        ? ctx.supabase
            .from('body_weights')
            .select('*')
            .eq('user_id', partnerId)
            .order('date', { ascending: false })
            .limit(10)
        : Promise.resolve({ data: null }),
      partnerId && pp?.share_food
        ? ctx.supabase
            .from('nutrition_settings')
            .select('kcal_goal')
            .eq('user_id', partnerId)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      partnerId && pp?.share_health_notes
        ? ctx.supabase
            .from('health_notes')
            .select('*')
            .eq('user_id', partnerId)
            .order('date', { ascending: false })
            .limit(10)
        : Promise.resolve({ data: null }),
    ]);

  return {
    profile: auth.profile,
    couple: auth.couple,
    privacy: auth.privacy,
    partner: auth.partner
      ? {
          id: auth.partner.id,
          display_name: auth.partner.display_name,
          avatar_emoji: auth.partner.avatar_emoji,
          accent_color: auth.partner.accent_color,
          weight_unit: auth.partner.weight_unit,
        }
      : null,
    partnerPrivacy: pp,
    partnerBodyWeights: pp?.share_body
      ? { locked: false, data: pBodyRes.data ?? [] }
      : { locked: true, data: null },
    partnerNutritionGoal: pp?.share_food
      ? { locked: false, data: pNutrRes.data?.kcal_goal ?? null }
      : { locked: true, data: null },
    partnerHealthNotes: pp?.share_health_notes
      ? { locked: false, data: pHealthRes.data ?? [] }
      : { locked: true, data: null },
    kcalGoal: nutrRes.data?.kcal_goal ?? null,
    ownMessages: msgsRes.data ?? [],
    favoriteExerciseIds: (favsRes.data ?? []).map((f) => f.exercise_id),
    customExercises: exRes.data ?? [],
    customSports: spRes.data ?? [],
    achievements: achRes.data ?? [],
    pushSubscriptionsCount: pushRes.count ?? 0,
  };
}
