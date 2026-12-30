import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addDaysISO, isoDow, localDate, weekStartOf } from '@/domain/dates';
import { processSyncBatch } from '@/app/api/sync/route';
import type { ServerContext } from '@/server/context';
import { getGoals, getFeed } from '@/server/queries/couple';
import { getWeekPlan } from '@/server/queries/plan';
import { getSettings } from '@/server/queries/settings';
import {
  getExerciseProgress,
  getHeatmap,
  getMuscleBalance,
  getStatsSummary,
  getStreaks,
} from '@/server/queries/stats';
import { getToday } from '@/server/queries/today';
import {
  logBodyWeightService,
  applyWildcardService,
} from '@/server/services/checkin-body-wildcard';
import { createGoalService, redeemGoalService } from '@/server/services/goals';
import { logCardioService, logSportService } from '@/server/services/logs';
import {
  addCardioBlockService,
  addPlanExerciseService,
  movePlanDayService,
  reorderPlanExercisesService,
  swapExerciseService,
  updatePlanExerciseService,
} from '@/server/services/plan';
import { proposeSharedDayService, respondSharedDayService } from '@/server/services/shared-day';
import { repeatLastSurveyService, submitSurveyService } from '@/server/services/survey';
import { finishSessionService, startSessionService } from '@/server/services/workout';
import type { Database } from '@/types/database';

function loadEnvFile(filename: string): Record<string, string> {
  const full = path.resolve(process.cwd(), filename);
  if (!fs.existsSync(full)) return {};
  const map: Record<string, string> = {};
  for (const line of fs.readFileSync(full, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    map[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
  }
  return map;
}

const env = { ...loadEnvFile('.env.test.local'), ...process.env };
const SUPABASE_URL = env.TEST_SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const SUPABASE_KEY =
  env.TEST_SUPABASE_PUBLISHABLE_KEY ?? env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';

const USER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const PW = 'FitAppTest2026!';
const TZ = 'America/Mexico_City';

function newClient(): SupabaseClient<Database> {
  return createClient<Database>(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function makeCtx(supabase: SupabaseClient<Database>, nowFn: () => Date = () => new Date()): ServerContext {
  return {
    supabase,
    now: nowFn,
    scheduleAfter: () => {
      // No-op en pruebas de flujos de BD; push se prueba en push-and-cron.test.ts.
    },
    revalidate: () => {},
  };
}

async function cleanupUser(client: SupabaseClient<Database>, userId: string) {
  await client.from('privacy_settings').update({
    share_body: false,
    share_food: false,
    share_health_notes: false,
    share_wellbeing: true,
  }).eq('user_id', userId);
  await client.from('personal_records').delete().eq('user_id', userId);
  await client.from('sets').delete().eq('user_id', userId);
  await client.from('session_exercises').delete().eq('user_id', userId);
  await client.from('cardio_logs').delete().eq('user_id', userId);
  await client.from('workout_sessions').delete().eq('user_id', userId);
  await client.from('sport_logs').delete().eq('user_id', userId);
  await client.from('weekly_plans').delete().eq('user_id', userId);
  await client.from('survey_pains').delete().eq('user_id', userId);
  await client.from('weekly_surveys').delete().eq('user_id', userId);
  await client.from('wildcards').delete().eq('user_id', userId);
  await client.from('body_weights').delete().eq('user_id', userId);
  await client.from('health_notes').delete().eq('user_id', userId);
  await client.from('checkin_food').delete().eq('user_id', userId);
  await client.from('nutrition_settings').delete().eq('user_id', userId);
  await client.from('achievements').delete().eq('user_id', userId);
  await client.from('feed_events').delete().eq('actor_id', userId);
  await client.from('shared_day_proposals').delete().eq('proposed_by', userId);
  await client.from('team_goals').delete().eq('created_by', userId);
}

describe('IT-FLOW-01..08 & IT-PRIV-01 (live Supabase)', () => {
  let anonClient: SupabaseClient<Database>;
  let clientA: SupabaseClient<Database>;
  let clientB: SupabaseClient<Database>;

  const realToday = localDate(new Date(), TZ);
  const currentWeek = weekStartOf(realToday);
  const nextWeek = addDaysISO(currentWeek, 7);

  beforeAll(async () => {
    anonClient = newClient();
    clientA = newClient();
    clientB = newClient();
    const [a, b] = await Promise.all([
      clientA.auth.signInWithPassword({ email: 'test-a@fitapp.test', password: PW }),
      clientB.auth.signInWithPassword({ email: 'test-b@fitapp.test', password: PW }),
    ]);
    expect(a.error).toBeNull();
    expect(b.error).toBeNull();
  });

  beforeEach(async () => {
    await Promise.all([cleanupUser(clientA, USER_A), cleanupUser(clientB, USER_B)]);
  });

  afterAll(async () => {
    await Promise.all([cleanupUser(clientA, USER_A), cleanupUser(clientB, USER_B)]);
    await Promise.all([clientA.auth.signOut(), clientB.auth.signOut()]);
  });

  it('IT-FLOW-01: encuesta -> plan -> entreno -> PRs -> estadisticas -> feed', async () => {
    const ctxA = makeCtx(clientA);

    // Peso privado 75 kg (share_body=false por defecto)
    const wRes = await logBodyWeightService(ctxA, { date: realToday, value: 75, unit: 'kg' });
    expect(wRes.ok).toBe(true);

    // Encuesta para semana siguiente (garantiza 7 días completos desde lunes)
    const survRes = await submitSurveyService(ctxA, {
      weekStart: nextWeek,
      availableDays: [1, 3, 5],
      equipment: 'gym',
      durationMin: 60,
      sports: [],
      focus: 'fuerza',
      pains: [],
    });
    expect(survRes.ok).toBe(true);

    const planView = await getWeekPlan(nextWeek, USER_A, ctxA);
    expect(planView?.days.length).toBe(7);
    const strengthDay = planView!.days.find((d) => d.kind === 'fuerza' && d.exercises.length > 0)!;
    expect(strengthDay).toBeTruthy();

    // Sesión 1 (línea base -> "Primera marca", 0 PRs)
    const sess1Id = crypto.randomUUID();
    const start1 = await startSessionService(ctxA, { sessionId: sess1Id, planDayId: strengthDay.id, light: false });
    expect(start1.ok).toBe(true);
    if (!start1.ok) return;

    const firstEx = start1.data.exercises[0]!;
    const sync1 = await processSyncBatch(ctxA, {
      ops: [
        {
          op: 'upsert_set',
          id: crypto.randomUUID(),
          sessionExerciseId: firstEx.id,
          sessionId: sess1Id,
          setIndex: 1,
          weightInput: 60,
          unit: 'kg',
          reps: 5,
          seconds: null,
          isWarmup: false,
          completedAt: new Date().toISOString(),
        },
        {
          op: 'upsert_set',
          id: crypto.randomUUID(),
          sessionExerciseId: firstEx.id,
          sessionId: sess1Id,
          setIndex: 2,
          weightInput: 60,
          unit: 'kg',
          reps: 5,
          seconds: null,
          isWarmup: false,
          completedAt: new Date().toISOString(),
        },
      ],
    });
    expect(sync1.status).toBe(200);
    expect(sync1.body.results?.every((r) => r.ok)).toBe(true);

    const finish1 = await finishSessionService(ctxA, { sessionId: sess1Id, effort: 'normal' });
    expect(finish1.ok).toBe(true);
    if (!finish1.ok) return;
    expect(finish1.data.prs.length).toBe(0);
    expect(finish1.data.firstMarks).toContain(firstEx.exerciseId);
    expect(finish1.data.kcal).not.toBeNull();

    // Sesión 2 (supera marca -> emite PRs)
    const sess2Id = crypto.randomUUID();
    const start2 = await startSessionService(ctxA, { sessionId: sess2Id, planDayId: strengthDay.id, light: false });
    expect(start2.ok).toBe(true);
    if (!start2.ok) return;

    const firstEx2 = start2.data.exercises[0]!;
    const sync2 = await processSyncBatch(ctxA, {
      ops: [
        {
          op: 'upsert_set',
          id: crypto.randomUUID(),
          sessionExerciseId: firstEx2.id,
          sessionId: sess2Id,
          setIndex: 1,
          weightInput: 65,
          unit: 'kg',
          reps: 6,
          seconds: null,
          isWarmup: false,
          completedAt: new Date().toISOString(),
        },
      ],
    });
    expect(sync2.status).toBe(200);

    const finish2 = await finishSessionService(ctxA, { sessionId: sess2Id, effort: 'normal' });
    expect(finish2.ok).toBe(true);
    if (!finish2.ok) return;
    expect(finish2.data.prs.length).toBeGreaterThanOrEqual(1);

    // Consultas de estadísticas, progreso, balance, heatmap, rachas y feed
    const [summary, exProg, balance, heatmap, streaks, feed] = await Promise.all([
      getStatsSummary('month', USER_A, ctxA),
      getExerciseProgress(firstEx.exerciseId, USER_A, ctxA),
      getMuscleBalance(realToday.slice(0, 7), USER_A, ctxA),
      getHeatmap(Number(realToday.slice(0, 4)), 'me', ctxA),
      getStreaks(ctxA),
      getFeed(null, ctxA),
    ]);

    expect(summary?.breakdown.pesasMin).toBeGreaterThanOrEqual(1);
    expect(exProg?.points.length).toBe(2);
    expect(exProg?.prs.length).toBeGreaterThanOrEqual(1);
    expect(balance?.sessionsCount).toBe(2);
    expect(heatmap.some((c) => c.date === realToday && c.level >= 1)).toBe(true);
    expect(streaks?.myCurrent).toBeGreaterThanOrEqual(1);
    expect(feed?.items.length).toBeGreaterThanOrEqual(2);
    const serializedFeed = JSON.stringify(feed?.items ?? []);
    expect(serializedFeed).not.toContain('weight_kg');
  });

  it('IT-FLOW-02: repetir semana y no sobrescribir días pasados', async () => {
    const ctxA = makeCtx(clientA);
    const prevWeek = addDaysISO(currentWeek, -7);

    const s1 = await submitSurveyService(ctxA, {
      weekStart: prevWeek,
      availableDays: [1, 3, 5],
      equipment: 'gym',
      durationMin: 45,
      sports: [],
      focus: 'hipertrofia',
      pains: ['rodillas'],
    });
    expect(s1.ok).toBe(true);

    const rep = await repeatLastSurveyService(ctxA, nextWeek);
    expect(rep.ok).toBe(true);

    const nextPlan = await getWeekPlan(nextWeek, USER_A, ctxA);
    expect(nextPlan?.survey?.focus).toBe('hipertrofia');
    expect(nextPlan?.survey?.equipment).toBe('gym');
    expect(nextPlan?.days.length).toBe(7);

    // En la semana actual, simular un miércoles con lunes pasado conservado.
    const wed = addDaysISO(currentWeek, 2);
    const ctxWed = makeCtx(clientA, () => new Date(`${wed}T18:00:00Z`));
    const cur1 = await submitSurveyService(ctxWed, {
      weekStart: currentWeek,
      availableDays: [1, 3, 5],
      equipment: 'gym',
      durationMin: 45,
      sports: [],
      focus: 'fuerza',
      pains: [],
    });
    expect(cur1.ok).toBe(true);

    const beforePlan = await getWeekPlan(currentWeek, USER_A, ctxWed);
    const wedDayBefore = beforePlan!.days.find((d) => d.date === wed)!;

    // Actualizar encuesta desde el jueves (simular día jueves)
    const thu = addDaysISO(currentWeek, 3);
    const ctxThu = makeCtx(clientA, () => new Date(`${thu}T18:00:00Z`));
    const cur2 = await submitSurveyService(ctxThu, {
      weekStart: currentWeek,
      availableDays: [2, 4, 6],
      equipment: 'casa',
      durationMin: 30,
      sports: [],
      focus: 'ligera',
      pains: [],
    });
    expect(cur2.ok).toBe(true);

    const afterPlan = await getWeekPlan(currentWeek, USER_A, ctxThu);
    const wedDayAfter = afterPlan!.days.find((d) => d.date === wed)!;
    // Miércoles quedó intacto porque fromDate = jueves
    expect(wedDayAfter.id).toBe(wedDayBefore.id);
    expect(wedDayAfter.kind).toBe(wedDayBefore.kind);
  });

  it('IT-FLOW-03: tareas perezosas (auto-plan semanal y cierre de sesión > 3 h)', async () => {
    const prevWeek = addDaysISO(currentWeek, -7);
    const ctxA = makeCtx(clientA);

    // Solo encuesta de la semana pasada (ninguna en la actual)
    await submitSurveyService(ctxA, {
      weekStart: prevWeek,
      availableDays: [1, 3, 5],
      equipment: 'gym',
      durationMin: 45,
      sports: [],
      focus: 'mantenerme',
      pains: [],
    });

    // Sesión olvidada iniciada hace 3 h 20 min con 12 series de trabajo completadas hace 3 h 05 min
    const staleSessId = crypto.randomUUID();
    const staleSeId = crypto.randomUUID();
    const startedAt = new Date(Date.now() - (3 * 60 + 20) * 60_000).toISOString();
    const setDoneAt = new Date(Date.now() - (3 * 60 + 5) * 60_000).toISOString();

    await clientA.from('workout_sessions').insert({
      id: staleSessId,
      user_id: USER_A,
      date: realToday,
      title: 'Full body olvidada',
      status: 'in_progress',
      started_at: startedAt,
    });
    await clientA.from('session_exercises').insert({
      id: staleSeId,
      session_id: staleSessId,
      user_id: USER_A,
      exercise_id: 'press-banca-barra',
      position: 1,
      planned_sets: 12,
      reps_min: 8,
      reps_max: 10,
      rest_seconds: 90,
    });
    await clientA.from('sets').insert(
      Array.from({ length: 12 }, (_, idx) => ({
        id: crypto.randomUUID(),
        session_exercise_id: staleSeId,
        session_id: staleSessId,
        user_id: USER_A,
        set_index: idx + 1,
        weight_kg: 50,
        input_value: 50,
        input_unit: 'kg' as const,
        reps: 8,
        is_warmup: false,
        completed_at: setDoneAt,
      }))
    );

    const todayData = await getToday(ctxA);
    expect(todayData).not.toBeNull();
    expect(todayData!.autoGeneratedPlan).toBe(true);
    expect(todayData!.autoClosedSessionIds).toContain(staleSessId);

    const { data: closed } = await clientA
      .from('workout_sessions')
      .select('status, active_minutes, effort')
      .eq('id', staleSessId)
      .single();
    expect(closed?.status).toBe('auto_closed');
    expect(closed?.active_minutes).toBe(30); // 12 * 2.5 = 30
    expect(closed?.effort).toBe('normal');
  });

  it('IT-FLOW-04: editor híbrido de plan y restricciones de movePlanDay', async () => {
    const ctxA = makeCtx(clientA);
    await submitSurveyService(ctxA, {
      weekStart: nextWeek,
      availableDays: [1, 3, 5],
      equipment: 'gym',
      durationMin: 45,
      sports: [{ sportId: 'fut', days: [2] }],
      focus: 'fuerza',
      pains: [],
    });

    const plan = await getWeekPlan(nextWeek, USER_A, ctxA);
    const strengthDays = plan!.days.filter((d) => d.kind === 'fuerza');
    const restDay = plan!.days.find((d) => d.kind === 'descanso')!;
    const sportDay = plan!.days.find((d) => d.kind === 'deporte')!;
    expect(strengthDays.length).toBeGreaterThanOrEqual(2);

    const d1 = strengthDays[0]!;
    const ex1 = d1.exercises[0]!;

    expect((await swapExerciseService(ctxA, { planExerciseId: ex1.id, exerciseId: 'press-mancuernas' })).ok).toBe(true);
    const addRes = await addPlanExerciseService(ctxA, { planDayId: d1.id, exerciseId: 'press-hombro-mancuernas' });
    expect(addRes.ok).toBe(true);
    expect((await updatePlanExerciseService(ctxA, { id: ex1.id, sets: 4, repsMin: 6, repsMax: 8 })).ok).toBe(true);
    expect((await addCardioBlockService(ctxA, { planDayId: d1.id, cardioType: 'trote', minutes: 15, intensity: 'suave' })).ok).toBe(true);

    const updated = await getWeekPlan(nextWeek, USER_A, ctxA);
    const d1After = updated!.days.find((d) => d.id === d1.id)!;
    expect(d1After.cardioBlocks.length).toBe(1);
    const reversedIds = d1After.exercises.map((e) => e.id).reverse();
    expect((await reorderPlanExercisesService(ctxA, { planDayId: d1.id, orderedIds: reversedIds })).ok).toBe(true);

    // Mover a deporte -> CONFLICT; a pasado -> VALIDATION; a descanso -> OK
    const moveSport = await movePlanDayService(ctxA, { planDayId: d1.id, targetDate: sportDay.date });
    expect(moveSport.ok).toBe(false);
    if (!moveSport.ok) expect(moveSport.error.code).toBe('CONFLICT');

    const movePast = await movePlanDayService(ctxA, {
      planDayId: d1.id,
      targetDate: addDaysISO(realToday, -2),
    });
    expect(movePast.ok).toBe(false);
    if (!movePast.ok) expect(movePast.error.code).toBe('VALIDATION');

    const moveRest = await movePlanDayService(ctxA, { planDayId: d1.id, targetDate: restDay.date });
    expect(moveRest.ok).toBe(true);
  });

  it('IT-FLOW-05: día juntos propuesto, aceptado y logro first_together_session', async () => {
    const ctxA = makeCtx(clientA);
    const ctxB = makeCtx(clientB);

    await Promise.all([
      submitSurveyService(ctxA, {
        weekStart: currentWeek,
        availableDays: [1, 3, 5, 6],
        equipment: 'gym',
        durationMin: 45,
        sports: [],
        focus: 'mantenerme',
        pains: [],
      }),
      submitSurveyService(ctxB, {
        weekStart: currentWeek,
        availableDays: [2, 4, 6],
        equipment: 'mancuernas_ligas',
        durationMin: 45,
        sports: [],
        focus: 'mantenerme',
        pains: [],
      }),
    ]);

    const propRes = await proposeSharedDayService(ctxA, realToday);
    expect(propRes.ok).toBe(true);
    if (!propRes.ok) return;

    const respRes = await respondSharedDayService(ctxB, { proposalId: propRes.data.id, accept: true });
    expect(respRes.ok).toBe(true);

    // Ambos completan sesión hoy
    const [sA, sB] = await Promise.all([
      startSessionService(ctxA, { planDayId: null, light: false }),
      startSessionService(ctxB, { planDayId: null, light: false }),
    ]);
    expect(sA.ok && sB.ok).toBe(true);
    if (!sA.ok || !sB.ok) return;

    await Promise.all([
      finishSessionService(ctxA, { sessionId: sA.data.sessionId, effort: 'normal' }),
      finishSessionService(ctxB, { sessionId: sB.data.sessionId, effort: 'normal' }),
    ]);

    const streaks = await getStreaks(ctxB);
    expect(streaks?.togetherSessions).toBeGreaterThanOrEqual(1);

    const { data: ach } = await clientB
      .from('achievements')
      .select('code')
      .eq('user_id', USER_B)
      .eq('code', 'first_together_session')
      .maybeSingle();
    expect(ach?.code).toBe('first_together_session');
  });

  it.each(['fut', 'cardio primero', 'deporte cardio primero'])(
    'IT-FLOW-06: el comodín suma de inmediato y se devuelve al alcanzar actividad (%s)', async (order) => {
    const ctxA = makeCtx(clientA);

    // Asegurar que hoy es un día planificado de fuerza (regla D §12.4).
    const todayDow = isoDow(realToday);
    const surv = await submitSurveyService(ctxA, {
      weekStart: currentWeek,
      availableDays: [todayDow],
      equipment: 'gym',
      durationMin: 45,
      sports: [],
      focus: 'mantenerme',
      pains: [],
    });
    expect(surv.ok).toBe(true);

    const before = await getStreaks(ctxA);
    const w1 = await applyWildcardService(ctxA, realToday);
    expect(w1.ok).toBe(true);
    if (!w1.ok) return;
    expect(w1.data.remaining).toBe(1);

    const covered = await getStreaks(ctxA);
    expect(covered?.myCurrent).toBe(before!.myCurrent + 1);
    expect(covered?.sharedCurrent).toBe(before!.sharedCurrent);
    expect((await getStatsSummary('week', USER_A, ctxA))?.activeDays).toBe(0);
    const wildcard = (await getFeed(null, ctxA))?.items.find((item) => item.type === 'wildcard_used');
    expect(wildcard).toBeDefined();

    if (order === 'fut') {
      expect((await logSportService(ctxA, { sportId: 'fut', date: realToday, minutes: 60, effort: 6 })).ok).toBe(true);
    } else {
      const cardio = () => logCardioService(ctxA, {
        date: realToday, minutes: 10, cardioType: 'bici', intensity: 'moderada',
      });
      const sport = () => logSportService(ctxA, { sportId: 'cardio', date: realToday, minutes: 5, effort: 5 });
      const [first, second] = order === 'cardio primero' ? [cardio, sport] as const : [sport, cardio] as const;
      expect((await first()).ok).toBe(true);
      expect((await getStreaks(ctxA))?.wildcardsRemaining).toBe(1);
      expect((await second()).ok).toBe(true);
    }

    const streaks = await getStreaks(ctxA);
    expect(streaks?.wildcardsRemaining).toBe(2);
    expect(streaks?.myDayMap.get(realToday)).toBe('activo');
    expect(streaks?.myCurrent).toBe(covered?.myCurrent);
    expect((await getStatsSummary('week', USER_A, ctxA))?.activeDays).toBe(1);
    expect((await getFeed(null, ctxA))?.items.some((item) => item.id === wildcard!.id)).toBe(false);
  });

  it('IT-FLOW-07: POST /api/sync idempotente, límites (401/400) y recálculo', async () => {
    const ctxAnon = makeCtx(anonClient);
    const unauth = await processSyncBatch(ctxAnon, { ops: [] });
    expect(unauth.status).toBe(401);

    const ctxA = makeCtx(clientA);
    const tooMany = Array.from({ length: 201 }, () => ({
      op: 'delete_set' as const,
      id: crypto.randomUUID(),
    }));
    const badBatch = await processSyncBatch(ctxA, { ops: tooMany });
    expect(badBatch.status).toBe(400);

    const sessId = crypto.randomUUID();
    const seId = crypto.randomUUID();
    const setId = crypto.randomUUID();
    const batch = {
      ops: [
        {
          op: 'upsert_session' as const,
          id: sessId,
          planDayId: null,
          date: realToday,
          title: 'Sync test',
          template: null,
          isLight: false,
          startedAt: new Date().toISOString(),
        },
        {
          op: 'upsert_session_exercise' as const,
          id: seId,
          sessionId: sessId,
          exerciseId: 'press-banca-barra',
          position: 1,
          plannedSets: 3,
          repsMin: 8,
          repsMax: 10,
          restSeconds: 90,
        },
        {
          op: 'upsert_set' as const,
          id: setId,
          sessionExerciseId: seId,
          sessionId: sessId,
          setIndex: 1,
          weightInput: 60,
          unit: 'kg' as const,
          reps: 5,
          seconds: null,
          isWarmup: false,
          completedAt: new Date().toISOString(),
        },
      ],
    };

    const r1 = await processSyncBatch(ctxA, batch);
    const r2 = await processSyncBatch(ctxA, batch);
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);

    const { count } = await clientA
      .from('sets')
      .select('id', { count: 'exact', head: true })
      .eq('session_id', sessId);
    expect(count).toBe(1);

    // Cerrar y luego editar peso vía /api/sync -> debe recalcular volume_kg
    const fin = await finishSessionService(ctxA, { sessionId: sessId, effort: 'normal' });
    expect(fin.ok).toBe(true);
    if (!fin.ok) return;
    expect(fin.data.volumeKg).toBe(300);

    const editBatch = await processSyncBatch(ctxA, {
      ops: [
        {
          ...batch.ops[2]!,
          weightInput: 80,
          reps: 5,
        },
      ],
    });
    expect(editBatch.status).toBe(200);
    const { data: afterSess } = await clientA
      .from('workout_sessions')
      .select('volume_kg')
      .eq('id', sessId)
      .single();
    expect(Number(afterSess?.volume_kg)).toBe(400);
  });

  it('IT-FLOW-08: metas en equipo, logro automático y canje de premio', async () => {
    const ctxA = makeCtx(clientA);
    const ctxB = makeCtx(clientB);

    const gRes = await createGoalService(ctxA, {
      metric: 'sesiones',
      target: 2,
      periodStart: currentWeek,
      periodEnd: addDaysISO(currentWeek, 6),
      reward: 'Tacos al pastor',
    });
    expect(gRes.ok).toBe(true);
    if (!gRes.ok) return;

    const sA = await startSessionService(ctxA, { planDayId: null, light: false });
    expect(sA.ok).toBe(true);
    if (!sA.ok) return;
    await finishSessionService(ctxA, { sessionId: sA.data.sessionId, effort: 'normal' });

    const mid = await getGoals(ctxA);
    const gMid = mid!.find((g) => g.id === gRes.data.id)!;
    expect(gMid.progress.current).toBe(1);
    expect(gMid.status).toBe('active');

    const sB = await startSessionService(ctxB, { planDayId: null, light: false });
    expect(sB.ok).toBe(true);
    if (!sB.ok) return;
    await finishSessionService(ctxB, { sessionId: sB.data.sessionId, effort: 'normal' });

    const done = await getGoals(ctxB);
    const gDone = done!.find((g) => g.id === gRes.data.id)!;
    expect(gDone.progress.current).toBe(2);
    expect(gDone.status).toBe('achieved');

    const red = await redeemGoalService(ctxA, gRes.data.id);
    expect(red.ok).toBe(true);
  });

  it('IT-PRIV-01: conversión de unidades a la del lector y bloques privados locked', async () => {
    const ctxA = makeCtx(clientA);
    const ctxB = makeCtx(clientB);

    // A (kg) guarda peso corporal privado y levanta 100 kg
    await logBodyWeightService(ctxA, { date: realToday, value: 75, unit: 'kg' });
    const sessId = crypto.randomUUID();
    const seId = crypto.randomUUID();
    await processSyncBatch(ctxA, {
      ops: [
        {
          op: 'upsert_session',
          id: sessId,
          planDayId: null,
          date: realToday,
          title: 'Press pesado',
          template: null,
          isLight: false,
          startedAt: new Date().toISOString(),
        },
        {
          op: 'upsert_session_exercise',
          id: seId,
          sessionId: sessId,
          exerciseId: 'press-banca-barra',
          position: 1,
          plannedSets: 1,
          repsMin: 5,
          repsMax: 5,
          restSeconds: 120,
        },
        {
          op: 'upsert_set',
          id: crypto.randomUUID(),
          sessionExerciseId: seId,
          sessionId: sessId,
          setIndex: 1,
          weightInput: 100,
          unit: 'kg',
          reps: 5,
          seconds: null,
          isWarmup: false,
          completedAt: new Date().toISOString(),
        },
      ],
    });
    await finishSessionService(ctxA, { sessionId: sessId, effort: 'normal' });

    // B (lb) consulta progreso de A -> debe recibir peso en lb (~220 lb), pero privacidad locked
    const [progB, todayB, settingsB] = await Promise.all([
      getExerciseProgress('press-banca-barra', USER_A, ctxB),
      getToday(ctxB),
      getSettings(ctxB),
    ]);

    expect(progB?.viewerUnit).toBe('lb');
    expect(progB?.points[0]?.maxWeightLabel).toMatch(/lb$/);
    expect(progB?.points[0]?.maxWeightDisplay).toBeCloseTo(220, 0);

    expect(todayB?.partnerSummary?.food).toEqual({ locked: true, data: null });
    expect(todayB?.partnerSummary?.healthNote).toEqual({ locked: true, data: null });
    expect(settingsB?.partnerBodyWeights).toEqual({ locked: true, data: null });
    expect(settingsB?.partnerNutritionGoal).toEqual({ locked: true, data: null });
    expect(settingsB?.partnerHealthNotes).toEqual({ locked: true, data: null });
  });
});
