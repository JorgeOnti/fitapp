import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { localDate, localTimeHHMM } from '@/domain/dates';
import {
  dayStatus,
  individualStreak,
  sharedStreak,
  type DayStatus,
} from '@/domain/streaks';
import { sendToUser, type PushDeps } from '@/server/push';
import { getAdminSupabaseClient } from '@/server/supabase/admin';

export interface StreakReminderCandidate {
  userId: string;
  date: string;
  hourLocal: number;
  reason: 'workout' | 'rest_visit';
  myStreak: number;
  coupleStreak: number;
}

export interface StreakReminderDeps {
  now?: () => Date;
  cronSecret?: string;
  listCandidates?: (now: Date) => Promise<StreakReminderCandidate[]>;
  pushDeps?: PushDeps;
}

/** Genera un UUID determinista por fecha + hora para deduplicar recordatorios en push_log. */
export function deterministicStreakSlotRefId(date: string, hour: number): string {
  const hash = crypto
    .createHash('sha256')
    .update(`streak_reminder:${date}:${hour}`)
    .digest('hex');
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

async function listCandidatesFromAdmin(now: Date): Promise<StreakReminderCandidate[]> {
  const admin = getAdminSupabaseClient();
  if (!admin) return [];

  const [
    { data: profiles },
    { data: couples },
    { data: planDays },
    { data: sessions },
    { data: workSets },
    { data: sportLogs },
    { data: sports },
    { data: cardioLogs },
    { data: wildcards },
    { data: visits },
  ] = await Promise.all([
    admin.from('profiles').select('id, couple_id'),
    admin.from('couples').select('id, timezone'),
    admin.from('plan_days').select('user_id, date, kind'),
    admin
      .from('workout_sessions')
      .select('id, user_id, date, status')
      .in('status', ['completed', 'auto_closed']),
    admin.from('sets').select('session_id').eq('is_warmup', false),
    admin.from('sport_logs').select('user_id, date, sport_id, minutes'),
    admin.from('sports').select('id, category'),
    admin.from('cardio_logs').select('user_id, date, minutes'),
    admin.from('wildcards').select('user_id, date'),
    admin.from('daily_visits').select('user_id, date'),
  ]);

  const tzByCouple = new Map((couples ?? []).map((c) => [c.id, c.timezone]));
  const sportCat = new Map((sports ?? []).map((s) => [s.id, s.category]));
  const workSetsBySession = new Map<string, number>();
  for (const s of workSets ?? []) {
    workSetsBySession.set(s.session_id, (workSetsBySession.get(s.session_id) ?? 0) + 1);
  }

  function buildUserDays(uid: string, today: string): { date: string; status: DayStatus }[] {
    const userPlans = (planDays ?? []).filter((d) => d.user_id === uid && d.date <= today);
    const allDates = new Set<string>(userPlans.map((d) => d.date));
    const planByDate = new Map(userPlans.map((d) => [d.date, d.kind]));

    const workSetsByDate = new Map<string, number>();
    for (const s of sessions ?? []) {
      if (s.user_id !== uid || s.date > today) continue;
      allDates.add(s.date);
      workSetsByDate.set(
        s.date,
        (workSetsByDate.get(s.date) ?? 0) + (workSetsBySession.get(s.id) ?? 0)
      );
    }

    const sportMaxByDate = new Map<string, number>();
    const cardioSumByDate = new Map<string, number>();
    for (const sl of sportLogs ?? []) {
      if (sl.user_id !== uid || sl.date > today) continue;
      allDates.add(sl.date);
      if (sportCat.get(sl.sport_id) === 'cardio') {
        cardioSumByDate.set(sl.date, (cardioSumByDate.get(sl.date) ?? 0) + sl.minutes);
      } else {
        sportMaxByDate.set(sl.date, Math.max(sportMaxByDate.get(sl.date) ?? 0, sl.minutes));
      }
    }

    for (const cl of cardioLogs ?? []) {
      if (cl.user_id !== uid || cl.date > today) continue;
      allDates.add(cl.date);
      cardioSumByDate.set(cl.date, (cardioSumByDate.get(cl.date) ?? 0) + cl.minutes);
    }

    const wildcardDates = new Set(
      (wildcards ?? []).filter((w) => w.user_id === uid && w.date <= today).map((w) => w.date)
    );
    for (const wd of wildcardDates) allDates.add(wd);

    const visitedDates = new Set(
      (visits ?? []).filter((v) => v.user_id === uid && v.date <= today).map((v) => v.date)
    );
    for (const vd of visitedDates) allDates.add(vd);

    allDates.add(today);

    return Array.from(allDates)
      .filter((d) => d <= today)
      .sort()
      .map((date) => {
        const kind = planByDate.get(date);
        const status = dayStatus(
          {
            date,
            hasPlan: kind !== undefined,
            plannedActive: kind === 'fuerza' || kind === 'deporte',
            completedStrengthWorkSets: workSetsByDate.get(date) ?? 0,
            sportMinutesMax: sportMaxByDate.get(date) ?? 0,
            totalCardioMinutes: cardioSumByDate.get(date) ?? 0,
            hasWildcard: wildcardDates.has(date),
            visited: visitedDates.has(date),
          },
          today
        );
        return { date, status };
      });
  }

  const profilesByCouple = new Map<string, string[]>();
  for (const prof of profiles ?? []) {
    const arr = profilesByCouple.get(prof.couple_id) ?? [];
    arr.push(prof.id);
    profilesByCouple.set(prof.couple_id, arr);
  }

  const out: StreakReminderCandidate[] = [];
  for (const [coupleId, memberIds] of profilesByCouple) {
    const tz = tzByCouple.get(coupleId) ?? 'America/Mexico_City';
    const today = localDate(now, tz);
    const hourLocal = Number(localTimeHHMM(now, tz).slice(0, 2));
    if (hourLocal < 19) continue;

    const daysByUser = new Map(memberIds.map((uid) => [uid, buildUserDays(uid, today)]));
    const coupleStreak =
      memberIds.length >= 2
        ? sharedStreak(daysByUser.get(memberIds[0]!) ?? [], daysByUser.get(memberIds[1]!) ?? [], today)
        : 0;

    for (const uid of memberIds) {
      const userDays = daysByUser.get(uid) ?? [];
      const todayStatus = userDays.find((d) => d.date === today)?.status ?? 'descanso';
      const myStreak = individualStreak(userDays, today);

      if (todayStatus === 'pendiente') {
        out.push({ userId: uid, date: today, hourLocal, reason: 'workout', myStreak, coupleStreak });
      } else if (todayStatus === 'descanso' && (myStreak > 0 || coupleStreak > 0)) {
        out.push({ userId: uid, date: today, hourLocal, reason: 'rest_visit', myStreak, coupleStreak });
      }
    }
  }

  return out;
}

export async function runStreakReminderJob(
  request: Request,
  deps?: StreakReminderDeps
): Promise<{ status: number; body: Record<string, unknown> }> {
  const secret = deps?.cronSecret ?? process.env.CRON_SECRET;
  const authHeader = request.headers.get('authorization');
  if (!secret || authHeader !== `Bearer ${secret}`) {
    return { status: 401, body: { ok: false, error: 'Unauthorized' } };
  }

  const now = deps?.now?.() ?? new Date();
  const candidates = await (deps?.listCandidates ?? listCandidatesFromAdmin)(now);

  let sentCount = 0;
  let skippedCount = 0;
  for (const cand of candidates) {
    const title =
      cand.reason === 'workout'
        ? cand.myStreak > 0
          ? `🔥 ¡Cuida tu racha de ${cand.myStreak} días!`
          : '🔥 ¡Cumple tu racha de hoy!'
        : '🔥 ¡Entra a la app para activar tu racha!';
    const body =
      cand.reason === 'workout'
        ? 'Aún te falta terminar tu entreno de hoy (o usar un comodín).'
        : 'Hoy es descanso: abre la app unos segundos para sumar el día.';

    const refId = deterministicStreakSlotRefId(cand.date, cand.hourLocal);
    const res = await sendToUser(
      cand.userId,
      {
        title,
        body,
        url: '/',
        tag: `streak_reminder:${cand.date}:${cand.hourLocal}`,
      },
      'streak_reminder',
      refId,
      deps?.pushDeps
    );
    if (res.sent > 0) sentCount += 1;
    else skippedCount += 1;
  }

  return {
    status: 200,
    body: { ok: true, candidates: candidates.length, sent: sentCount, skipped: skippedCount },
  };
}

export async function POST(request: Request) {
  const result = await runStreakReminderJob(request);
  return NextResponse.json(result.body, { status: result.status });
}
