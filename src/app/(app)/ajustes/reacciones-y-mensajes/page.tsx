import { redirect } from 'next/navigation';
import { MessagesSettingsClient } from '@/components/settings/MessagesSettingsClient';
import { getSettings } from '@/server/queries/settings';

export default async function ReactionsMessagesSettingsPage() {
  const s = await getSettings();
  if (!s) redirect('/login');
  return <MessagesSettingsClient initialMessages={s.ownMessages} />;
}
