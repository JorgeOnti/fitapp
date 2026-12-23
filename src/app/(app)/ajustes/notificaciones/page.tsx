import { redirect } from 'next/navigation';
import { NotificationsSettingsClient } from '@/components/settings/NotificationsSettingsClient';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext } from '@/server/context';

export default async function NotificationsSettingsPage() {
  const ctx = await getDefaultServerContext();
  const authRes = await requireUser(ctx);
  if (!authRes.ok) redirect('/login');
  const { profile, userId } = authRes.data;
  const { count } = await ctx.supabase
    .from('push_subscriptions')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId);
  return (
    <NotificationsSettingsClient
      vapidPublicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ''}
      initialSubsCount={count ?? 0}
      initial={{
        notifyPartnerDone: profile.notify_partner_done,
        notifyReactions: profile.notify_reactions,
        notifyNudges: profile.notify_nudges,
        notifyGoals: profile.notify_goals,
        notifySurvey: profile.notify_survey,
        quietStart: profile.quiet_start,
        quietEnd: profile.quiet_end,
      }}
    />
  );
}
