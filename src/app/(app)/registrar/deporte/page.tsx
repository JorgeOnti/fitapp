import { redirect } from 'next/navigation';
import { SportLogClient } from '@/components/logs/SportLogClient';
import { localDate } from '@/domain/dates';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext } from '@/server/context';
import { loadOwnBodyWeightKg } from '@/server/services/helpers';

export default async function RegisterSportPage({
  searchParams,
}: {
  searchParams: Promise<{ sport?: string }>;
}) {
  const ctx = await getDefaultServerContext();
  const authRes = await requireUser(ctx);
  if (!authRes.ok) redirect('/login');
  const today = localDate(ctx.now(), authRes.data.couple.timezone);
  const sp = await searchParams;

  const [sportsRes, weightKg] = await Promise.all([
    ctx.supabase.from('sports').select('id, name, emoji, met_min, met_max').order('name'),
    loadOwnBodyWeightKg(ctx, authRes.data.userId, today),
  ]);

  return (
    <SportLogClient
      date={today}
      sports={sportsRes.data ?? []}
      initialSportId={sp.sport ?? 'fut'}
      bodyWeightKg={weightKg}
    />
  );
}
