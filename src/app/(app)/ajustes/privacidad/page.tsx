import { redirect } from 'next/navigation';
import { PrivacySettingsClient } from '@/components/settings/PrivacySettingsClient';
import { getSettings } from '@/server/queries/settings';

export default async function PrivacySettingsPage() {
  const s = await getSettings();
  if (!s) redirect('/login');
  return (
    <PrivacySettingsClient
      initial={{
        shareBody: s.privacy.share_body,
        shareFood: s.privacy.share_food,
        shareHealthNotes: s.privacy.share_health_notes,
        shareWellbeing: s.privacy.share_wellbeing,
      }}
    />
  );
}
