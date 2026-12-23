import { redirect } from 'next/navigation';
import { TeamSettingsClient } from '@/components/settings/TeamSettingsClient';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext } from '@/server/context';

export default async function TeamSettingsPage() {
  const ctx = await getDefaultServerContext();
  const authRes = await requireUser(ctx);
  if (!authRes.ok) redirect('/login');
  const { couple } = authRes.data;
  return (
    <TeamSettingsClient
      initial={{
        name: couple.name,
        timezone: couple.timezone,
        wildcardsPerMonth: couple.wildcards_per_month,
      }}
    />
  );
}
