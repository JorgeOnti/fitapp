import { redirect } from 'next/navigation';
import { MessagesSettingsClient } from '@/components/settings/MessagesSettingsClient';
import { localDate, weekStartOf } from '@/domain/dates';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext } from '@/server/context';

export default async function ReactionsMessagesSettingsPage() {
  const ctx = await getDefaultServerContext();
  const authRes = await requireUser(ctx);
  if (!authRes.ok) redirect('/login');
  const today = localDate(ctx.now(), authRes.data.couple.timezone);
  const currentWeekStart = weekStartOf(today);
  const { data: ownMessages } = await ctx.supabase
    .from('motivation_messages')
    .select('*')
    .eq('author_id', authRes.data.userId)
    .order('created_at', { ascending: false });
  const mapped = (ownMessages ?? []).map((m) => ({
    ...m,
    isCurrentWeek: weekStartOf(localDate(m.created_at, authRes.data.couple.timezone)) === currentWeekStart,
  }));
  return <MessagesSettingsClient initialMessages={mapped} />;
}
