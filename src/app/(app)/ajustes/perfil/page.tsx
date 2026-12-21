import { redirect } from 'next/navigation';
import { ProfileSettingsClient } from '@/components/settings/ProfileSettingsClient';
import { getSettings } from '@/server/queries/settings';

export default async function ProfileSettingsPage() {
  const s = await getSettings();
  if (!s) redirect('/login');
  return (
    <ProfileSettingsClient
      initial={{
        displayName: s.profile.display_name,
        avatarEmoji: s.profile.avatar_emoji,
        accentColor: s.profile.accent_color,
        weightUnit: s.profile.weight_unit,
        theme: s.profile.theme,
        waterGoalMl: s.profile.water_goal_ml,
        autoCardio: s.profile.auto_cardio,
      }}
      partnerColor={s.partner?.accent_color ?? null}
      initialKcalGoal={s.kcalGoal}
    />
  );
}
