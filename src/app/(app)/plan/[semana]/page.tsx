import { redirect } from 'next/navigation';
import { PlanViewClient } from '@/components/plan/PlanViewClient';
import { localDate } from '@/domain/dates';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext } from '@/server/context';
import { getWeekPlan } from '@/server/queries/plan';

export default async function PlanWeekPage({
  params,
  searchParams,
}: {
  params: Promise<{ semana: string }>;
  searchParams: Promise<{ u?: string }>;
}) {
  const ctx = await getDefaultServerContext();
  const authRes = await requireUser(ctx);
  if (!authRes.ok) redirect('/login');
  const auth = authRes.data;
  const today = localDate(ctx.now(), auth.couple.timezone);
  const { semana } = await params;
  const sp = await searchParams;
  const planView = await getWeekPlan(semana, sp.u, ctx);
  if (!planView) redirect('/plan');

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
