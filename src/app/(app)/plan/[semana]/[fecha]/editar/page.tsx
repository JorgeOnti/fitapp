import { redirect } from 'next/navigation';
import { DayEditorClient } from '@/components/plan/DayEditorClient';
import { localDate } from '@/domain/dates';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext } from '@/server/context';
import { getWeekPlan } from '@/server/queries/plan';
import { loadExercisesCatalogRows } from '@/server/services/helpers';

export default async function EditDayPage({
  params,
}: {
  params: Promise<{ semana: string; fecha: string }>;
}) {
  const ctx = await getDefaultServerContext();
  const authRes = await requireUser(ctx);
  if (!authRes.ok) redirect('/login');
  const auth = authRes.data;
  const { semana, fecha } = await params;

  const [planView, catalog, favRes] = await Promise.all([
    getWeekPlan(semana, auth.userId, ctx),
    loadExercisesCatalogRows(ctx),
    ctx.supabase.from('favorites').select('exercise_id').eq('user_id', auth.userId),
  ]);

  const day = planView?.days.find((d) => d.date === fecha);
  if (!day || day.kind !== 'fuerza') redirect(`/plan/${semana}`);

  const today = localDate(ctx.now(), auth.couple.timezone);
  const movableDates = (planView?.days ?? [])
    .filter((d) => d.date >= today && d.kind !== 'deporte')
    .map((d) => d.date);

  return (
    <DayEditorClient
      weekStart={semana}
      day={day}
      catalog={catalog}
      initialFavorites={(favRes.data ?? []).map((f) => f.exercise_id)}
      movableDates={movableDates}
    />
  );
}
