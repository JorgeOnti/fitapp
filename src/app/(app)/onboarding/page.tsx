import { redirect } from 'next/navigation';
import { OnboardingClient } from '@/components/onboarding/OnboardingClient';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext } from '@/server/context';

export default async function OnboardingPage() {
  const ctx = await getDefaultServerContext();
  const authRes = await requireUser(ctx);
  if (!authRes.ok) redirect('/login');
  const auth = authRes.data;

  return (
    <OnboardingClient
      initialName={auth.profile.display_name}
      initialEmoji={auth.profile.avatar_emoji}
      initialColor={auth.profile.accent_color}
      partnerColor={auth.partner?.accent_color ?? null}
      coupleName={auth.couple.name}
    />
  );
}
