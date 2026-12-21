import { redirect } from 'next/navigation';
import { ExercisesSettingsClient } from '@/components/settings/ExercisesSettingsClient';
import { getSettings } from '@/server/queries/settings';

export default async function ExercisesSettingsPage() {
  const s = await getSettings();
  if (!s) redirect('/login');
  return <ExercisesSettingsClient customExercises={s.customExercises} />;
}
