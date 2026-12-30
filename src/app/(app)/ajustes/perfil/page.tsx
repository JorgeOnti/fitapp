import { redirect } from 'next/navigation';
import { ProfileSettingsClient } from '@/components/settings/ProfileSettingsClient';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext } from '@/server/context';

export default async function ProfileSettingsPage() {
  const ctx = await getDefaultServerContext();
  const authRes = await requireUser(ctx);
  if (!authRes.ok) redirect('/login');
  const { profile, avatarUrl, partner, couple, userId } = authRes.data;
  const { data: nutr } = await ctx.supabase
    .from('nutrition_settings')
    .select('kcal_goal')
    .eq('user_id', userId)
    .maybeSingle();
  return (
    <ProfileSettingsClient
      coupleId={couple.id}
      userId={userId}
      initialAvatarUrl={avatarUrl}
      initialAvatarPath={profile.avatar_path}
      initial={{
        displayName: profile.display_name,
        avatarEmoji: profile.avatar_emoji,
        accentColor: profile.accent_color,
        weightUnit: profile.weight_unit,
        theme: profile.theme,
        waterGoalMl: profile.water_goal_ml,
        autoCardio: profile.auto_cardio,
      }}
      partnerColor={partner?.accent_color ?? null}
      initialKcalGoal={nutr?.kcal_goal ?? null}
      shareFood={authRes.data.privacy.share_food}
    />
  );
}
