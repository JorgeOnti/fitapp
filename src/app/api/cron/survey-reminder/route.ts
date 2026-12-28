import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { addDaysISO, localDate, weekStartOf } from '@/domain/dates';
import { getAdminSupabaseClient } from '@/server/supabase/admin';
import { sendToUser, type PushDeps } from '@/server/push';

export interface SurveyReminderCandidate {
  userId: string;
  timezone: string;
  notifySurvey: boolean;
  hasNextWeekSurvey: boolean;
}

export interface SurveyReminderDeps {
  now?: () => Date;
  cronSecret?: string;
  listCandidates?: (now: Date) => Promise<{ nextWeekStart: string; userId: string }[]>;
  pushDeps?: PushDeps;
}

/** Genera un UUID determinista por semana para deduplicar recordatorios en push_log. */
export function deterministicWeekRefId(weekStart: string): string {
  const hash = crypto.createHash('sha256').update(`survey_reminder:${weekStart}`).digest('hex');
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

async function listCandidatesFromAdmin(now: Date): Promise<{ nextWeekStart: string; userId: string }[]> {
  const admin = getAdminSupabaseClient();
  if (!admin) return [];

  const [{ data: profiles }, { data: couples }, { data: surveys }] = await Promise.all([
    admin.from('profiles').select('id, couple_id, notify_survey'),
    admin.from('couples').select('id, timezone'),
    admin.from('weekly_surveys').select('user_id, week_start'),
  ]);

  const tzByCouple = new Map((couples ?? []).map((c) => [c.id, c.timezone]));
  const surveyKeys = new Set((surveys ?? []).map((s) => `${s.user_id}:${s.week_start}`));

  const out: { nextWeekStart: string; userId: string }[] = [];
  for (const prof of profiles ?? []) {
    if (!prof.notify_survey) continue;
    const tz = tzByCouple.get(prof.couple_id) ?? 'America/Mexico_City';
    const today = localDate(now, tz);
    // El lunes siguiente a la semana en curso.
    const nextWeekStart = addDaysISO(weekStartOf(today), 7);
    if (!surveyKeys.has(`${prof.id}:${nextWeekStart}`)) {
      out.push({ userId: prof.id, nextWeekStart });
    }
  }
  return out;
}

export async function runSurveyReminderJob(
  request: Request,
  deps?: SurveyReminderDeps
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
    const res = await sendToUser(
      cand.userId,
      {
        title: 'Buenos días · Arma tu semana ☀️',
        body: 'Responde la encuesta semanal en 10 s para crear tu plan.',
        url: `/encuesta?semana=${cand.nextWeekStart}`,
        tag: `survey_reminder:${cand.nextWeekStart}`,
      },
      'survey_reminder',
      deterministicWeekRefId(cand.nextWeekStart),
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
  const result = await runSurveyReminderJob(request);
  return NextResponse.json(result.body, { status: result.status });
}
