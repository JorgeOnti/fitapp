import { redirect } from 'next/navigation';
import { WeeklyWrappedClient } from '@/components/progress/WeeklyWrappedClient';
import { addDaysISO, isoDow, localDate, weekStartOf } from '@/domain/dates';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext } from '@/server/context';
import { getWeeklyWrapped } from '@/server/queries/wrapped';

export default async function WeeklyWrappedPage({
  searchParams,
}: {
  searchParams: Promise<{ semana?: string }>;
}) {
  const ctx = await getDefaultServerContext();
  const authRes = await requireUser(ctx);
  if (!authRes.ok) redirect('/login');
  const auth = authRes.data;

  const sp = await searchParams;
  const today = localDate(ctx.now(), auth.couple.timezone);
  const currentWeekStart = weekStartOf(today);
  const dow = isoDow(today);
  const defaultWeek = dow >= 6 ? currentWeekStart : addDaysISO(currentWeekStart, -7);
  const weekStart =
    sp.semana && /^\d{4}-\d{2}-\d{2}$/.test(sp.semana) ? weekStartOf(sp.semana) : defaultWeek;

  const data = await getWeeklyWrapped(weekStart, ctx);
  if (!data) redirect('/progreso');

  return <WeeklyWrappedClient data={data} />;
}
