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

  const [view, rawCatalog] = await Promise.all([
    getSessionForLogging(sesionId, ctx),
    loadExercisesCatalogRows(ctx),
  ]);
  if (!view) redirect('/');

  const catalog = rawCatalog.map((e) => ({
    id: e.id,
    name: e.name,
    primary_muscle: e.primary_muscle,
    load_type: e.load_type,
    increment_kg: e.increment_kg,
    increment_lb: e.increment_lb,
  }));

  return <WorkoutLoggerClient view={view} catalog={catalog} />;
}
