import { redirect } from 'next/navigation';
import { NotificationsSettingsClient } from '@/components/settings/NotificationsSettingsClient';
import { getSettings } from '@/server/queries/settings';

export default async function NotificationsSettingsPage() {
  const s = await getSettings();
  if (!s) redirect('/login');
  return (
    <NotificationsSettingsClient
      vapidPublicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ''}
      initialSubsCount={s.pushSubscriptionsCount}
      initial={{
        notifyPartnerDone: s.profile.notify_partner_done,
        notifyReactions: s.profile.notify_reactions,
        notifyNudges: s.profile.notify_nudges,
        notifyGoals: s.profile.notify_goals,
        notifySurvey: s.profile.notify_survey,
        quietStart: s.profile.quiet_start,
        quietEnd: s.profile.quiet_end,
      }}
    />
  );
}
