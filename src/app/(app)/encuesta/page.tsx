import { redirect } from 'next/navigation';
import { SurveyClient } from '@/components/survey/SurveyClient';
import { localDate, weekStartOf } from '@/domain/dates';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext } from '@/server/context';
import { parseSurveySports } from '@/server/services/helpers';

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
  const weekStart =
    sp.semana && /^\d{4}-\d{2}-\d{2}$/.test(sp.semana) ? sp.semana : weekStartOf(today);

  const [sportsRes, lastSurveyRes] = await Promise.all([
    ctx.supabase.from('sports').select('id, name, emoji, impact').order('name'),
    ctx.supabase
      .from('weekly_surveys')
      .select('*')
      .eq('user_id', auth.userId)
      .order('week_start', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  let pains: ('rodillas' | 'espalda_baja' | 'hombros' | 'munecas')[] = [];
  if (lastSurveyRes.data) {
    const { data: pRow } = await ctx.supabase
      .from('survey_pains')
      .select('zones')
      .eq('user_id', auth.userId)
      .eq('week_start', lastSurveyRes.data.week_start)
      .maybeSingle();
    pains = pRow?.zones ?? [];
  }

  const last = lastSurveyRes.data;
  return (
    <SurveyClient
      weekStart={weekStart}
      sportsCatalog={sportsRes.data ?? []}
      initial={{
        availableDays: last?.available_days ?? [1, 3, 5],
        equipment: last?.equipment ?? 'gym',
        durationMin: (last?.duration_min as 30 | 45 | 60 | 75) ?? 60,
        sports: last ? parseSurveySports(last.sports) : [],
        focus: last?.focus ?? 'mantenerme',
        pains,
      }}
    />
  );
}
