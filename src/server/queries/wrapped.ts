import 'server-only';
import { addDaysISO, isoDow, localDate, weekStartOf } from '@/domain/dates';
import type { MuscleGroup } from '@/domain/types';
import { formatWeight } from '@/domain/units';
import type { Database } from '@/types/database';
import { requireUser } from '../auth';
import { getDefaultServerContext, type ServerContext } from '../context';
import { loadSharedStreakSummary } from '../services/goals';
import { loadExercisesCatalogRows } from '../services/helpers';

const MUSCLE_LABELS: Record<MuscleGroup, string> = {
  pecho: 'Pecho',
  espalda: 'Espalda',
  hombros: 'Hombros',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  cuadriceps: 'Cuádriceps',
  gluteos_femorales: 'Glúteos y femorales',
  gemelos: 'Pantorrilla',
  core: 'Core',
};

const DOW_LABELS = ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

const PR_KIND_LABELS: Record<Database['public']['Enums']['pr_kind'], string> = {
  peso: 'Peso',
  e1rm: 'e1RM',
  volumen: 'Volumen',
  reps: 'Máx reps',
  tiempo: 'Máx tiempo',
};

export interface WeeklyWrappedData {
  weekStart: string;
  weekEnd: string;
  prevWeekStart: string;
  nextWeekStart: string;
  canGoNext: boolean;
  isWeekend: boolean;
  hasNextWeekSurvey: boolean;
  viewerUnit: 'kg' | 'lb';
  me: {
    displayName: string;
    avatarEmoji: string;
    avatarUrl: string | null;
    accentColor: Database['public']['Enums']['accent_color'];
    activeDays: number;
    plannedDays: number;
    totalMinutes: number;
    totalKcal: number;
    strengthSessions: number;
    cardioCount: number;
    sportCount: number;
    workSets: number;
    totalVolumeLabel: string;
    topMuscle: { muscle: MuscleGroup; label: string; sets: number } | null;
    favoriteExercise: { id: string; name: string; sets: number } | null;
    bestDay: { date: string; label: string; minutes: number } | null;
    prs: { id: string; exerciseName: string; kindLabel: string; valueLabel: string }[];
    wildcardsUsed: number;
    myStreakCurrent: number;
  };
  couple: {
    partnerName: string;
    partnerEmoji: string;
    partnerAvatarUrl: string | null;
    partnerColor: Database['public']['Enums']['accent_color'];
    partnerActiveDays: number;
    combinedMinutes: number;
    combinedKcal: number;
    combinedSessions: number;
    togetherDays: number;
    sharedStreakCurrent: number;
  } | null;
}

export async function getWeeklyWrapped(
  weekStart: string,
  ctxOverride?: ServerContext
): Promise<WeeklyWrappedData | null> {
  const ctx = ctxOverride ?? (await getDefaultServerContext());
  const authRes = await requireUser(ctx);
  if (!authRes.ok) return null;
  const auth = authRes.data;

  const today = localDate(ctx.now(), auth.couple.timezone);
  const dow = isoDow(today);
  const currentWeekStart = weekStartOf(today);
  const weekEnd = addDaysISO(weekStart, 6);
  const prevWeekStart = addDaysISO(weekStart, -7);
  const nextWeekStart = addDaysISO(weekStart, 7);
  const memberIds = auth.partner ? [auth.userId, auth.partner.id] : [auth.userId];
  const weekEndIso = `${weekEnd}T23:59:59.999Z`;
  const weekStartIso = `${addDaysISO(weekStart, -1)}T00:00:00.000Z`;

  const [
    sessionsRes,
    cardioRes,
    sportsLogsRes,
    planDaysRes,
    wildcardsRes,
    prsRes,
    exercisesRows,
    nextSurveyRes,
    streakInfo,
  ] = await Promise.all([
    ctx.supabase
      .from('workout_sessions')
      .select('id, user_id, date, active_minutes, volume_kg, kcal, session_exercises(id, exercise_id), sets(session_exercise_id, is_warmup)')
      .in('user_id', memberIds)
      .in('status', ['completed', 'auto_closed'])
      .gte('date', weekStart)
      .lte('date', weekEnd),
    ctx.supabase
      .from('cardio_logs')
      .select('user_id, date, minutes, kcal')
      .in('user_id', memberIds)
      .gte('date', weekStart)
      .lte('date', weekEnd),
    ctx.supabase
      .from('sport_logs')
      .select('user_id, date, minutes, kcal')
      .in('user_id', memberIds)
      .gte('date', weekStart)
      .lte('date', weekEnd),
    ctx.supabase
      .from('plan_days')
      .select('user_id, date, kind')
      .eq('user_id', auth.userId)
      .gte('date', weekStart)
      .lte('date', weekEnd),
    ctx.supabase
      .from('wildcards')
      .select('user_id, date')
      .eq('user_id', auth.userId)
      .gte('date', weekStart)
      .lte('date', weekEnd),
    ctx.supabase
      .from('personal_records')
      .select('id, exercise_id, kind, value, achieved_at')
      .eq('user_id', auth.userId)
      .gte('achieved_at', weekStartIso)
      .lte('achieved_at', weekEndIso),
    loadExercisesCatalogRows(ctx),
    ctx.supabase
      .from('weekly_surveys')
      .select('id')
      .eq('user_id', auth.userId)
      .eq('week_start', nextWeekStart)
      .maybeSingle(),
    loadSharedStreakSummary(ctx, auth, today),
  ]);

  const exMap = new Map(exercisesRows.map((e) => [e.id, e]));
  const viewerUnit = auth.profile.weight_unit;

  const mySessions = (sessionsRes.data ?? []).filter((s) => s.user_id === auth.userId);
  const myCardio = (cardioRes.data ?? []).filter((c) => c.user_id === auth.userId);
  const mySports = (sportsLogsRes.data ?? []).filter((sp) => sp.user_id === auth.userId);

  const myActiveDates = new Set<string>();
  const minutesByDate = new Map<string, number>();
  const addMin = (date: string, min: number) => {
    minutesByDate.set(date, (minutesByDate.get(date) ?? 0) + min);
  };

  let myTotalMinutes = 0;
  let myTotalKcal = 0;
  let myWorkSets = 0;
  let myTotalVolumeKg = 0;
  const muscleCounts = new Map<MuscleGroup, number>();
  const exerciseCounts = new Map<string, number>();

  for (const s of mySessions) {
    const m = s.active_minutes ?? 0;
    myTotalMinutes += m;
    myTotalKcal += Number(s.kcal ?? 0);
    myTotalVolumeKg += Number(s.volume_kg ?? 0);
    myActiveDates.add(s.date);
    addMin(s.date, m);

    const setsBySe = new Map<string, number>();
    for (const st of s.sets ?? []) {
      if (st.is_warmup) continue;
      myWorkSets += 1;
      setsBySe.set(st.session_exercise_id, (setsBySe.get(st.session_exercise_id) ?? 0) + 1);
    }
    for (const se of s.session_exercises ?? []) {
      const cnt = setsBySe.get(se.id) ?? 0;
      if (cnt === 0) continue;
      exerciseCounts.set(se.exercise_id, (exerciseCounts.get(se.exercise_id) ?? 0) + cnt);
      const ex = exMap.get(se.exercise_id);
      if (ex) {
        muscleCounts.set(ex.primary_muscle, (muscleCounts.get(ex.primary_muscle) ?? 0) + cnt);
      }
    }
  }
  for (const c of myCardio) {
    myTotalMinutes += c.minutes;
    myTotalKcal += Number(c.kcal ?? 0);
    addMin(c.date, c.minutes);
    if (c.minutes >= 15) myActiveDates.add(c.date);
  }
  for (const sp of mySports) {
    myTotalMinutes += sp.minutes;
    myTotalKcal += Number(sp.kcal ?? 0);
    addMin(sp.date, sp.minutes);
    if (sp.minutes >= 15) myActiveDates.add(sp.date);
  }

  let topMuscle: WeeklyWrappedData['me']['topMuscle'] = null;
  for (const [muscle, sets] of muscleCounts) {
    if (!topMuscle || sets > topMuscle.sets) {
      topMuscle = { muscle, label: MUSCLE_LABELS[muscle] ?? muscle, sets };
    }
  }

  let favoriteExercise: WeeklyWrappedData['me']['favoriteExercise'] = null;
  for (const [id, sets] of exerciseCounts) {
    if (!favoriteExercise || sets > favoriteExercise.sets) {
      favoriteExercise = { id, name: exMap.get(id)?.name ?? id, sets };
    }
  }

  let bestDay: WeeklyWrappedData['me']['bestDay'] = null;
  for (const [date, minutes] of minutesByDate) {
    if (!bestDay || minutes > bestDay.minutes) {
      bestDay = { date, label: DOW_LABELS[isoDow(date)] ?? date, minutes };
    }
  }

  const prs = (prsRes.data ?? [])
    .filter((pr) => {
      const d = localDate(pr.achieved_at, auth.couple.timezone);
      return d >= weekStart && d <= weekEnd;
    })
    .map((pr) => {
      const ex = exMap.get(pr.exercise_id);
      const v = Number(pr.value);
      const isWeightKind =
        pr.kind === 'peso' || pr.kind === 'e1rm' || (pr.kind === 'volumen' && ex?.load_type === 'ext');
      return {
        id: pr.id,
        exerciseName: ex?.name ?? pr.exercise_id,
        kindLabel: PR_KIND_LABELS[pr.kind] ?? pr.kind,
        valueLabel: isWeightKind
          ? formatWeight(v, viewerUnit)
          : pr.kind === 'tiempo'
            ? `${v} s`
            : `${v} reps`,
      };
    });

  const plannedDays = (planDaysRes.data ?? []).filter(
    (d) => d.kind === 'fuerza' || d.kind === 'deporte'
  ).length;

  let couple: WeeklyWrappedData['couple'] = null;
  if (auth.partner) {
    const pid = auth.partner.id;
    const pSessions = (sessionsRes.data ?? []).filter((s) => s.user_id === pid);
    const pCardio = (cardioRes.data ?? []).filter((c) => c.user_id === pid);
    const pSports = (sportsLogsRes.data ?? []).filter((sp) => sp.user_id === pid);

    const pActiveDates = new Set<string>();
    let pMinutes = 0;
    let pKcal = 0;
    for (const s of pSessions) {
      pMinutes += s.active_minutes ?? 0;
      pKcal += Number(s.kcal ?? 0);
      pActiveDates.add(s.date);
    }
    for (const c of pCardio) {
      pMinutes += c.minutes;
      pKcal += Number(c.kcal ?? 0);
      if (c.minutes >= 15) pActiveDates.add(c.date);
    }
    for (const sp of pSports) {
      pMinutes += sp.minutes;
      pKcal += Number(sp.kcal ?? 0);
      if (sp.minutes >= 15) pActiveDates.add(sp.date);
    }

    let togetherDays = 0;
    for (const d of myActiveDates) {
      if (pActiveDates.has(d)) togetherDays += 1;
    }

    couple = {
      partnerName: auth.partner.display_name,
      partnerEmoji: auth.partner.avatar_emoji,
      partnerAvatarUrl: auth.partnerAvatarUrl,
      partnerColor: auth.partner.accent_color,
      partnerActiveDays: pActiveDates.size,
      combinedMinutes: Math.round(myTotalMinutes + pMinutes),
      combinedKcal: Math.round(myTotalKcal + pKcal),
      combinedSessions:
        mySessions.length + myCardio.length + mySports.length + pSessions.length + pCardio.length + pSports.length,
      togetherDays,
      sharedStreakCurrent: streakInfo.sharedCurrent,
    };
  }

  return {
    weekStart,
    weekEnd,
    prevWeekStart,
    nextWeekStart,
    canGoNext: nextWeekStart <= currentWeekStart,
    isWeekend: dow === 6 || dow === 7,
    hasNextWeekSurvey: Boolean(nextSurveyRes.data),
    viewerUnit,
    me: {
      displayName: auth.profile.display_name,
      avatarEmoji: auth.profile.avatar_emoji,
      avatarUrl: auth.avatarUrl,
      accentColor: auth.profile.accent_color,
      activeDays: myActiveDates.size,
      plannedDays,
      totalMinutes: Math.round(myTotalMinutes),
      totalKcal: Math.round(myTotalKcal),
      strengthSessions: mySessions.length,
      cardioCount: myCardio.length,
      sportCount: mySports.length,
      workSets: myWorkSets,
      totalVolumeLabel: formatWeight(myTotalVolumeKg, viewerUnit),
      topMuscle,
      favoriteExercise,
      bestDay,
      prs,
      wildcardsUsed: (wildcardsRes.data ?? []).length,
      myStreakCurrent: streakInfo.myCurrent,
    },
    couple,
  };
}
