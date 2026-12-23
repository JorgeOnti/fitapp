import { redirect } from 'next/navigation';
import { SurveyClient } from '@/components/survey/SurveyClient';
import { addDaysISO, localDate, weekStartOf } from '@/domain/dates';
import { isTemplateId } from '@/domain/generator/days';
import type { PriorityMuscle, TemplateId } from '@/domain/types';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext } from '@/server/context';
import { loadSportsCatalogRows, parseSurveySports } from '@/server/services/helpers';
import { PRIORITY_MUSCLES } from '@/server/services/survey';

export default async function SurveyPage({
  searchParams,
}: {
  searchParams: Promise<{ semana?: string }>;
}) {
  const ctx = await getDefaultServerContext();
  const authRes = await requireUser(ctx);
  if (!authRes.ok) redirect('/login');
  const auth = authRes.data;

  const sp = await searchParams;
  const today = localDate(ctx.now(), auth.couple.timezone);
  const currentWeek = weekStartOf(today);
  const weekStart =
    sp.semana && /^\d{4}-\d{2}-\d{2}$/.test(sp.semana) ? sp.semana : currentWeek;
  const isMidWeek = weekStart === currentWeek && today > weekStart;

  const [sportsRows, sameWeekRes, lastSurveyRes, recentPainsRes, favRes, disRes, doneRes] = await Promise.all([
    loadSportsCatalogRows(ctx),
    ctx.supabase
      .from('weekly_surveys')
      .select('*')
      .eq('user_id', auth.userId)
      .eq('week_start', weekStart)
      .maybeSingle(),
    ctx.supabase
      .from('weekly_surveys')
      .select('*')
      .eq('user_id', auth.userId)
      .order('week_start', { ascending: false })
      .limit(1)
      .maybeSingle(),
    ctx.supabase
      .from('survey_pains')
      .select('week_start, zones')
      .eq('user_id', auth.userId)
      .order('week_start', { ascending: false })
      .limit(5),
    ctx.supabase.from('favorites').select('exercise_id', { count: 'exact', head: true }).eq('user_id', auth.userId),
    ctx.supabase
      .from('exercise_dislikes')
      .select('exercise_id', { count: 'exact', head: true })
      .eq('user_id', auth.userId),
    isMidWeek
      ? ctx.supabase
          .from('workout_sessions')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', auth.userId)
          .gte('date', weekStart)
          .lte('date', addDaysISO(weekStart, 6))
          .in('status', ['completed', 'auto_closed', 'in_progress'])
      : Promise.resolve({ count: 0 }),
  ]);

  // Si ya hay encuesta de esta semana, se edita esa; si no, se parte de la última.
  const last = sameWeekRes.data ?? lastSurveyRes.data;
  let pains: ('rodillas' | 'espalda_baja' | 'hombros' | 'munecas')[] = [];
  if (last) {
    const cachedPain = (recentPainsRes.data ?? []).find((p) => p.week_start === last.week_start);
    if (cachedPain) {
      pains = cachedPain.zones ?? [];
    } else {
      const { data: pRow } = await ctx.supabase
        .from('survey_pains')
        .select('zones')
        .eq('user_id', auth.userId)
        .eq('week_start', last.week_start)
        .maybeSingle();
      pains = pRow?.zones ?? [];
    }
  }

  return (
    <SurveyClient
      weekStart={weekStart}
      sportsCatalog={sportsRows.map(({ id, name, emoji, impact }) => ({ id, name, emoji, impact }))}
      preferenceCounts={{ likes: favRes.count ?? 0, dislikes: disRes.count ?? 0 }}
      midWeek={isMidWeek ? { doneCount: doneRes.count ?? 0 } : null}
      initial={{
        availableDays: last?.available_days ?? [1, 3, 5],
        equipment: last?.equipment ?? 'gym',
        durationMin: (last?.duration_min as 30 | 45 | 60 | 75) ?? 60,
        sports: last ? parseSurveySports(last.sports) : [],
        focus: last?.focus ?? 'mantenerme',
        pains,
        splitMode: last?.split_mode === 'custom' ? 'custom' : 'auto',
        dayFocuses: (last?.day_focuses ?? []).filter(isTemplateId) as TemplateId[],
        priorityMuscles: (last?.priority_muscles ?? []).filter((m): m is PriorityMuscle =>
          (PRIORITY_MUSCLES as readonly string[]).includes(m)
        ),
      }}
    />
  );
}