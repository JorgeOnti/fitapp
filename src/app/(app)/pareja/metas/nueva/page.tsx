import { redirect } from 'next/navigation';
import { NewGoalClient } from '@/components/couple/NewGoalClient';
import { localDate } from '@/domain/dates';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext } from '@/server/context';

export default async function NewGoalPage() {
  const ctx = await getDefaultServerContext();
  const authRes = await requireUser(ctx);
  if (!authRes.ok) redirect('/login');
  const today = localDate(ctx.now(), authRes.data.couple.timezone);
  return <NewGoalClient today={today} />;
}
