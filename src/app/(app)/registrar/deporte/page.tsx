import { redirect } from 'next/navigation';
import { SportLogClient } from '@/components/logs/SportLogClient';
import { localDate } from '@/domain/dates';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext } from '@/server/context';
import { loadOwnBodyWeightKg, loadSportsCatalogRows } from '@/server/services/helpers';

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

  const [sportsRows, weightKg] = await Promise.all([
    loadSportsCatalogRows(ctx),
    loadOwnBodyWeightKg(ctx, authRes.data.userId, today),
  ]);

  return (
    <SportLogClient
      date={today}
      sports={sportsRows.map(({ id, name, emoji, met_min, met_max }) => ({
        id,
        name,
        emoji,
        met_min,
        met_max,
      }))}
      initialSportId={sp.sport ?? 'fut'}
      bodyWeightKg={weightKg}
    />
  );
}
