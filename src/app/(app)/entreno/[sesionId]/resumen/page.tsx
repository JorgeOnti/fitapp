import { redirect } from 'next/navigation';
import { WorkoutSummaryClient } from '@/components/workout/WorkoutSummaryClient';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext } from '@/server/context';
import { getSessionForLogging } from '@/server/queries/workout';

export default async function WorkoutSummaryPage({
  params,
}: {
  params: Promise<{ sesionId: string }>;
}) {
  const ctx = await getDefaultServerContext();
  const authRes = await requireUser(ctx);
  if (!authRes.ok) redirect('/login');
  const { sesionId } = await params;
  const view = await getSessionForLogging(sesionId, ctx);
  if (!view) redirect('/');

  return (
    <WorkoutSummaryClient
      view={view}
      coupleId={authRes.data.couple.id}
      userId={authRes.data.userId}
    />
  );
}
