import { redirect } from 'next/navigation';
import { PlanViewClient } from '@/components/plan/PlanViewClient';
import { localDate, weekStartOf } from '@/domain/dates';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext } from '@/server/context';
import { getWeekPlan } from '@/server/queries/plan';

export default async function PlanCurrentWeekPage({
  searchParams,
}: {
  searchParams: Promise<{ u?: string }>;
}) {
  const ctx = await getDefaultServerContext();
  const authRes = await requireUser(ctx);
  if (!authRes.ok) redirect('/login');
  const auth = authRes.data;
  const today = localDate(ctx.now(), auth.couple.timezone);
  const weekStart = weekStartOf(today);
  const sp = await searchParams;
  const planView = await getWeekPlan(weekStart, sp.u, ctx);
  if (!planView) redirect('/login');

  return (
    <PlanViewClient
      planView={planView}
      today={today}
      myUserId={auth.userId}
      partnerId={auth.partner?.id ?? null}
      partnerName={auth.partner?.display_name ?? null}
    />
  );
}
