import { redirect } from 'next/navigation';
import { CardioLogClient } from '@/components/logs/CardioLogClient';
import { localDate } from '@/domain/dates';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext } from '@/server/context';
import { loadOwnBodyWeightKg } from '@/server/services/helpers';

export default async function RegisterCardioPage() {
  const ctx = await getDefaultServerContext();
  const authRes = await requireUser(ctx);
  if (!authRes.ok) redirect('/login');
  const today = localDate(ctx.now(), authRes.data.couple.timezone);
  const weightKg = await loadOwnBodyWeightKg(ctx, authRes.data.userId, today);
  return <CardioLogClient date={today} bodyWeightKg={weightKg} />;
}
