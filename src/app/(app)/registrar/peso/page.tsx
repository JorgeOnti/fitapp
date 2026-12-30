import { redirect } from 'next/navigation';
import { WeightLogClient } from '@/components/logs/WeightLogClient';
import { localDate } from '@/domain/dates';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext } from '@/server/context';
import { loadOwnBodyWeightKg } from '@/server/services/helpers';

export default async function RegisterWeightPage() {
  const ctx = await getDefaultServerContext();
  const authRes = await requireUser(ctx);
  if (!authRes.ok) redirect('/login');
  const today = localDate(ctx.now(), authRes.data.couple.timezone);
  const lastWeightKg = await loadOwnBodyWeightKg(ctx, authRes.data.userId, today);
  return (
    <WeightLogClient
      date={today}
      unit={authRes.data.profile.weight_unit}
      shared={authRes.data.privacy.share_body}
      lastWeightKg={lastWeightKg}
    />
  );
}
