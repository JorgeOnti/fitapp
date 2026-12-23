import { redirect } from 'next/navigation';
import { PrivacySettingsClient } from '@/components/settings/PrivacySettingsClient';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext } from '@/server/context';

export default async function PrivacySettingsPage() {
  const ctx = await getDefaultServerContext();
  const authRes = await requireUser(ctx);
  if (!authRes.ok) redirect('/login');
  const { privacy } = authRes.data;
  return (
    <PrivacySettingsClient
      initial={{
        shareBody: privacy.share_body,
        shareFood: privacy.share_food,
        shareHealthNotes: privacy.share_health_notes,
        shareWellbeing: privacy.share_wellbeing,
      }}
    />
  );
}
