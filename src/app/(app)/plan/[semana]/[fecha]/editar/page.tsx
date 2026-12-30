import { redirect } from 'next/navigation';
import { DayEditorClient, type PastDayActivity } from '@/components/plan/DayEditorClient';
import { localDate } from '@/domain/dates';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext } from '@/server/context';
import { getWeekPlan } from '@/server/queries/plan';
import { loadExercisesCatalogRows, loadSportsCatalogRows } from '@/server/services/helpers';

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

  const today = localDate(ctx.now(), auth.couple.timezone);
  const isPast = fecha < today;

  const [planView, catalog, favRes] = await Promise.all([
    getWeekPlan(semana, auth.userId, ctx),
    loadExercisesCatalogRows(ctx),
    ctx.supabase.from('favorites').select('exercise_id').eq('user_id', auth.userId),
  ]);

  const day = planView?.days.find((d) => d.date === fecha);
  if (!day || (!isPast && day.kind !== 'fuerza')) redirect(`/plan/${semana}`);

  let pastActivity: PastDayActivity | null = null;
  if (isPast) {
    const [sessRes, cardioRes, sportRes, sportsRows, wildcardRes] = await Promise.all([
      ctx.supabase
        .from('workout_sessions')
        .select('id, title, active_minutes, kcal, session_exercises(id, exercise_id, position), sets(id, session_exercise_id, set_index, weight_kg, reps, seconds, is_warmup)')
        .eq('user_id', auth.userId)
        .eq('date', fecha)
        .in('status', ['completed', 'auto_closed'])
        .order('created_at', { ascending: true }),
      ctx.supabase
        .from('cardio_logs')
        .select('id, cardio_type, minutes, intensity, kcal')
        .eq('user_id', auth.userId)
        .eq('date', fecha),
      ctx.supabase
        .from('sport_logs')
        .select('id, sport_id, minutes, effort, kcal')
        .eq('user_id', auth.userId)
        .eq('date', fecha),
      loadSportsCatalogRows(ctx),
      ctx.supabase
        .from('wildcards')
        .select('id')
        .eq('user_id', auth.userId)
        .eq('date', fecha)
        .maybeSingle(),
    ]);

    const exMap = new Map(catalog.map((e) => [e.id, e]));
    const spMap = new Map(sportsRows.map((s) => [s.id, s]));

    pastActivity = {
      sessions: (sessRes.data ?? []).map((sess) => {
        const sesSets = sess.sets ?? [];
        const exercises = [...(sess.session_exercises ?? [])]
          .sort((a, b) => a.position - b.position)
          .map((se) => {
            const ex = exMap.get(se.exercise_id);
            const workSets = sesSets
              .filter((st) => st.session_exercise_id === se.id && !st.is_warmup)
              .sort((a, b) => a.set_index - b.set_index)
              .map((st) => ({
                id: st.id,
                weightKg: st.weight_kg !== null ? Number(st.weight_kg) : null,
                reps: st.reps,
                seconds: st.seconds,
              }));
            return {
              id: se.id,
              exerciseId: se.exercise_id,
              name: ex?.name ?? se.exercise_id,
              loadType: ex?.load_type ?? 'ext',
              sets: workSets,
            };
          })
          .filter((ex) => ex.sets.length > 0);
        return {
          id: sess.id,
          title: sess.title,
          activeMinutes: sess.active_minutes ?? 0,
          kcal: sess.kcal !== null ? Math.round(Number(sess.kcal)) : 0,
          exercises,
        };
      }),
      cardioLogs: (cardioRes.data ?? []).map((c) => ({
        id: c.id,
        cardioType: c.cardio_type,
        minutes: c.minutes,
        intensity: c.intensity,
        kcal: c.kcal !== null ? Math.round(Number(c.kcal)) : 0,
      })),
      sportLogs: (sportRes.data ?? []).map((sl) => {
        const sp = spMap.get(sl.sport_id);
        return {
          id: sl.id,
          name: sp?.name ?? sl.sport_id,
          emoji: sp?.emoji ?? '⚽',
          minutes: sl.minutes,
          kcal: sl.kcal !== null ? Math.round(Number(sl.kcal)) : 0,
        };
      }),
      usedWildcard: Boolean(wildcardRes.data),
    };
  }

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
      readOnly={isPast}
      viewerUnit={auth.profile.weight_unit}
      pastActivity={pastActivity}
    />
  );
}
