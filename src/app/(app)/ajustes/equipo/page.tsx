import { redirect } from 'next/navigation';
import { TeamSettingsClient } from '@/components/settings/TeamSettingsClient';
import { getSettings } from '@/server/queries/settings';

export default async function TeamSettingsPage() {
  const s = await getSettings();
  if (!s) redirect('/login');
  return (
    <TeamSettingsClient
      initial={{
        name: s.couple.name,
        timezone: s.couple.timezone,
        wildcardsPerMonth: s.couple.wildcards_per_month,
      }}
    />
  );
}
