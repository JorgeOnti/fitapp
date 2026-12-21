import { redirect } from 'next/navigation';
import { WorkoutLoggerClient } from '@/components/workout/WorkoutLoggerClient';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext } from '@/server/context';
import { getSessionForLogging } from '@/server/queries/workout';

export default async function WorkoutPage({
  params,
}: {
  params: Promise<{ sesionId: string }>;
}) {
  const ctx = await getDefaultServerContext();
  const authRes = await requireUser(ctx);
  if (!authRes.ok) redirect('/login');
  const { sesionId } = await params;

  const [view, catalogRes] = await Promise.all([
    getSessionForLogging(sesionId, ctx),
    ctx.supabase.from('exercises').select('*').order('name'),
  ]);
  if (!view) redirect('/');

  return <WorkoutLoggerClient view={view} catalog={catalogRes.data ?? []} />;
}
