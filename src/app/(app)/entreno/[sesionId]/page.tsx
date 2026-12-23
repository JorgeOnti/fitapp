import { redirect } from 'next/navigation';
import { WorkoutLoggerClient } from '@/components/workout/WorkoutLoggerClient';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext } from '@/server/context';
import { getSessionForLogging } from '@/server/queries/workout';
import { loadExercisesCatalogRows } from '@/server/services/helpers';

export default async function WorkoutPage({
  params,
}: {
  params: Promise<{ sesionId: string }>;
}) {
  const ctx = await getDefaultServerContext();
  const authRes = await requireUser(ctx);
  if (!authRes.ok) redirect('/login');
  const { sesionId } = await params;

  const [view, catalog] = await Promise.all([
    getSessionForLogging(sesionId, ctx),
    loadExercisesCatalogRows(ctx),
  ]);
  if (!view) redirect('/');

  return <WorkoutLoggerClient view={view} catalog={catalog} />;
}
