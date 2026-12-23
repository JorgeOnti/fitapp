import { redirect } from 'next/navigation';
import { ExercisesSettingsClient } from '@/components/settings/ExercisesSettingsClient';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext } from '@/server/context';

export default async function ExercisesSettingsPage() {
  const ctx = await getDefaultServerContext();
  const authRes = await requireUser(ctx);
  if (!authRes.ok) redirect('/login');
  const { data: customExercises } = await ctx.supabase
    .from('exercises')
    .select('*')
    .eq('owner_id', authRes.data.userId);
  return <ExercisesSettingsClient customExercises={customExercises ?? []} />;
}
