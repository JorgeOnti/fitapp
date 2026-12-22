import { redirect } from 'next/navigation';
import { ExercisePreferencesClient } from '@/components/settings/ExercisePreferencesClient';
import { localDate, weekStartOf } from '@/domain/dates';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext } from '@/server/context';
import { getExercisePreferencesView } from '@/server/services/preferences';

export default async function ExercisePreferencesPage() {
  const ctx = await getDefaultServerContext();
  const authRes = await requireUser(ctx);
  if (!authRes.ok) redirect('/login');
  const view = await getExercisePreferencesView(ctx);
  if (!view) redirect('/login');
  const weekStart = weekStartOf(localDate(ctx.now(), authRes.data.couple.timezone));
  return <ExercisePreferencesClient view={view} weekStart={weekStart} />;
}