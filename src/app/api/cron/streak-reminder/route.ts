import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { localDate, localTimeHHMM } from '@/domain/dates';
import { streakTotals } from '@/domain/streaks';
import { sendToUser, type PushDeps } from '@/server/push';
import { buildMemberDayMap } from '@/server/services/day-status';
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
      .select('user_id, date, sets(is_warmup)')
      .in('status', ['completed', 'auto_closed'])
      .eq('sets.is_warmup', false)
      .limit(1, { referencedTable: 'sets' }),
    admin.from('sport_logs').select('user_id, date, sport_id, minutes'),
    admin.from('sports').select('id, category'),
    admin.from('cardio_logs').select('user_id, date, minutes'),
    admin.from('wildcards').select('user_id, date'),
    admin.from('daily_visits').select('user_id, date'),
  ]);

  const tzByCouple = new Map((couples ?? []).map((c) => [c.id, c.timezone]));
  const restDays = new Set((planDays ?? []).filter((d) => d.kind === 'descanso').map((d) => `${d.user_id}:${d.date}`));
  const rows = {
    planDays: planDays ?? [],
    sessions: sessions ?? [],
    sportLogs: sportLogs ?? [],
    sportCategories: new Map((sports ?? []).map((s) => [s.id, s.category])),
    cardioLogs: cardioLogs ?? [],
    wildcards: wildcards ?? [],
    visits: visits ?? [],
  };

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

    const daysByUser = new Map(memberIds.map((uid) => [uid, buildMemberDayMap(uid, today, rows)]));
    const [first, second] = daysByUser.values();
    const coupleStreak = first && second ? streakTotals(first, today, second).current : 0;

    for (const [uid, userDays] of daysByUser) {
      const todayStatus = userDays.get(today);
      const myStreak = streakTotals(userDays, today).current;

      if (todayStatus === 'pendiente') {
        out.push({ userId: uid, date: today, hourLocal, reason: 'workout', myStreak, coupleStreak });
      } else if (todayStatus === 'descanso' && restDays.has(`${uid}:${today}`) && (myStreak > 0 || coupleStreak > 0)) {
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
