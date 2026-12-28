import 'server-only';
import crypto from 'node:crypto';
import { z } from 'zod';
import { kcal, metStrength, roundKcal, strengthActiveMinutes } from '@/domain/calories';
import { localDate } from '@/domain/dates';
import {
  computeSessionSummary,
  e1rm,
  exerciseVolume,
  type DetectedPR,
  type ExerciseHistoryStats,
} from '@/domain/strength';
import type { SessionEffort, SetRecord } from '@/domain/types';
import { requireUser, type AuthenticatedContext } from '../auth';
import type { ServerContext } from '../context';
import { sendToUser } from '../push';
import { fail, ok, type ActionResult } from '../types';
import { evaluateGoalsAndAchievements } from './goals';
import {
  insertFeedEvent,
  loadExercisesCatalogRows,
  loadLastPerformanceForExercises,
  loadOwnBodyWeightKg,
} from './helpers';

const startSessionSchema = z.object({
  sessionId: z.string().uuid().optional(),
  planDayId: z.string().uuid().nullable(),
  light: z.boolean().default(false),
  includeGhosts: z.boolean().default(true),
});

const finishSessionSchema = z.object({
  sessionId: z.string().uuid(),
  effort: z.enum(['suave', 'normal', 'intensa']).default('normal'),
  note: z.string().max(500).nullable().optional(),
});

export interface SessionStartResult {
  sessionId: string;
  resumed: boolean;
  title: string;
  exercises: {
    id: string;
    exerciseId: string;
    position: number;
    plannedSets: number;
    repsMin: number;
    repsMax: number;
    restSeconds: number;
    ghostSets: SetRecord[];
  }[];
}

export async function startSessionService(
  ctx: ServerContext,
  input: z.input<typeof startSessionSchema>
): Promise<ActionResult<SessionStartResult>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  const parsed = startSessionSchema.safeParse(input);
  if (!parsed.success) return fail('VALIDATION', 'Datos inválidos para iniciar sesión.');

  const today = localDate(ctx.now(), auth.data.couple.timezone);

  // Buscar sesión abierta hoy y (en paralelo) el día del plan con sus ejercicios.
  const [openSessRes, planDayRes] = await Promise.all([
    ctx.supabase
      .from('workout_sessions')
      .select('id, title')
      .eq('user_id', auth.data.userId)
      .eq('date', today)
      .eq('status', 'in_progress')
      .maybeSingle(),
    parsed.data.planDayId
      ? ctx.supabase
          .from('plan_days')
          .select('id, title, template, plan_exercises(exercise_id, position, sets, reps_min, reps_max, rest_seconds)')
          .eq('id', parsed.data.planDayId)
          .eq('user_id', auth.data.userId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const openSess = openSessRes.data;
  if (openSess) {
    if (!parsed.data.includeGhosts) {
      return ok({
        sessionId: openSess.id,
        resumed: true,
        title: openSess.title,
        exercises: [],
      });
    }
    const { data: exRows } = await ctx.supabase
      .from('session_exercises')
      .select('*')
      .eq('session_id', openSess.id)
      .order('position', { ascending: true });
    const exIds = (exRows ?? []).map((e) => e.exercise_id);
    const lastPerf = await loadLastPerformanceForExercises(ctx, auth.data.userId, exIds, openSess.id);
    const lpMap = new Map(lastPerf.map((l) => [l.exerciseId, l.sets]));
    return ok({
      sessionId: openSess.id,
      resumed: true,
      title: openSess.title,
      exercises: (exRows ?? []).map((e) => ({
        id: e.id,
        exerciseId: e.exercise_id,
        position: e.position,
        plannedSets: e.planned_sets,
        repsMin: e.reps_min,
        repsMax: e.reps_max,
        restSeconds: e.rest_seconds,
        ghostSets: lpMap.get(e.exercise_id) ?? [],
      })),
    });
  }

  const sessionId = parsed.data.sessionId ?? crypto.randomUUID();
  let title = 'Entreno libre';
  let template: string | null = null;
  let planExercises: {
    exercise_id: string;
    position: number;
    sets: number;
    reps_min: number;
    reps_max: number;
    rest_seconds: number;
  }[] = [];

  if (parsed.data.planDayId) {
    const day = planDayRes.data;
    if (!day) return fail('NOT_FOUND', 'Día del plan no encontrado.');
    title = day.title ?? day.template ?? 'Entreno';
    template = day.template;
    planExercises = [...(day.plan_exercises ?? [])].sort((a, b) => a.position - b.position);
  }

  const { error: sessErr } = await ctx.supabase.from('workout_sessions').insert({
    id: sessionId,
    user_id: auth.data.userId,
    plan_day_id: parsed.data.planDayId,
    date: today,
    title,
    template,
    is_light: parsed.data.light,
    status: 'in_progress',
    started_at: ctx.now().toISOString(),
  });
  if (sessErr) return fail('INTERNAL', 'No pudimos iniciar tu entreno.');

  const seInserts = planExercises.map((pe) => ({
    id: crypto.randomUUID(),
    session_id: sessionId,
    user_id: auth.data.userId,
    exercise_id: pe.exercise_id,
    position: pe.position,
    planned_sets: parsed.data.light ? Math.max(2, pe.sets - 1) : pe.sets,
    reps_min: parsed.data.light ? pe.reps_max : pe.reps_min,
    reps_max: pe.reps_max,
    rest_seconds: pe.rest_seconds,
  }));

  const [, lastPerf] = await Promise.all([
    seInserts.length > 0
      ? ctx.supabase.from('session_exercises').insert(seInserts)
      : Promise.resolve({ error: null }),
    parsed.data.includeGhosts
      ? loadLastPerformanceForExercises(
          ctx,
          auth.data.userId,
          seInserts.map((s) => s.exercise_id),
          sessionId
        )
      : Promise.resolve([]),
  ]);
  const lpMap = new Map(lastPerf.map((l) => [l.exerciseId, l.sets]));

  ctx.revalidate('/(app)');
  return ok({
    sessionId,
    resumed: false,
    title,
    exercises: seInserts.map((e) => ({
      id: e.id,
      exerciseId: e.exercise_id,
      position: e.position,
      plannedSets: e.planned_sets,
      repsMin: e.reps_min,
      repsMax: e.reps_max,
      restSeconds: e.rest_seconds,
      ghostSets: lpMap.get(e.exercise_id) ?? [],
    })),
  });
}

async function computeExerciseHistory(
  ctx: ServerContext,
  userId: string,
  exerciseIds: readonly string[],
  loadTypeById: Map<string, 'ext' | 'corp' | 'liga' | 'tiempo'>,
  excludeSessionId: string
): Promise<Map<string, ExerciseHistoryStats>> {
  const result = new Map<string, ExerciseHistoryStats>();
  for (const id of exerciseIds) {
    result.set(id, {
      hasHistory: false,
      maxWeightKg: null,
      maxE1rmKg: null,
      maxVolume: null,
      maxReps: null,
      maxSeconds: null,
    });
  }
  if (exerciseIds.length === 0) return result;

  const { data: rows } = await ctx.supabase
    .from('session_exercises')
    .select('id, session_id, exercise_id, workout_sessions!inner(status), sets(weight_kg, reps, seconds, is_warmup)')
    .eq('user_id', userId)
    .in('exercise_id', [...exerciseIds])
    .neq('session_id', excludeSessionId)
    .in('workout_sessions.status', ['completed', 'auto_closed']);

  if (!rows || rows.length === 0) return result;

  for (const row of rows) {
    const sets: SetRecord[] = [];
    for (const s of row.sets ?? []) {
      if (s.is_warmup) continue;
      sets.push({
        setIndex: 1,
        weightKg: s.weight_kg !== null ? Number(s.weight_kg) : null,
        reps: s.reps,
        seconds: s.seconds,
        isWarmup: s.is_warmup,
      });
    }
    if (sets.length === 0) continue;
    const exId = row.exercise_id;
    const lt = loadTypeById.get(exId) ?? 'ext';
    const stats = result.get(exId)!;
    stats.hasHistory = true;

    const vol = exerciseVolume(sets, lt);
    if (vol > (stats.maxVolume ?? -Infinity)) stats.maxVolume = vol;

    for (const s of sets) {
      if (s.weightKg !== null && s.weightKg > (stats.maxWeightKg ?? -Infinity)) {
        stats.maxWeightKg = s.weightKg;
      }
      if (lt === 'ext') {
        const est = e1rm(s.weightKg, s.reps);
        if (est !== null && est > (stats.maxE1rmKg ?? -Infinity)) stats.maxE1rmKg = est;
      }
      if (s.reps !== null && s.reps > (stats.maxReps ?? -Infinity)) stats.maxReps = s.reps;
      if (s.seconds !== null && s.seconds > (stats.maxSeconds ?? -Infinity)) stats.maxSeconds = s.seconds;
    }
  }

  return result;
}

export interface SessionSummaryResult {
  sessionId: string;
  activeMinutes: number;
  volumeKg: number;
  kcal: number | null;
  prs: DetectedPR[];
  firstMarks: string[];
  myStreak?: number;
  sharedStreak?: number;
}

export async function finalizeOrRecomputeSession(
  ctx: ServerContext,
  auth: AuthenticatedContext,
  sessionId: string,
  options: {
    status: 'completed' | 'auto_closed';
    effort: SessionEffort;
    note?: string | null;
    overrideEndedAt?: Date;
    overrideActiveMinutes?: number;
    emitFeedAndPush: boolean;
  }
): Promise<ActionResult<SessionSummaryResult>> {
  const [sessRes, seRes, setsRes, cardioRes, exCatalogRows] = await Promise.all([
    ctx.supabase
      .from('workout_sessions')
      .select('*')
      .eq('id', sessionId)
      .eq('user_id', auth.userId)
      .maybeSingle(),
    ctx.supabase
      .from('session_exercises')
      .select('*')
      .eq('session_id', sessionId)
      .order('position', { ascending: true }),
    ctx.supabase
      .from('sets')
      .select('*')
      .eq('session_id', sessionId)
      .order('set_index', { ascending: true }),
    ctx.supabase.from('cardio_logs').select('minutes').eq('session_id', sessionId),
    loadExercisesCatalogRows(ctx),
  ]);

  const session = sessRes.data;
  if (!session) return fail('NOT_FOUND', 'Sesión no encontrada.');

  const seRows = seRes.data ?? [];
  const exLoadTypeById = new Map(exCatalogRows.map((e) => [e.id, e.load_type]));
  const loadTypeMap = new Map<string, 'ext' | 'corp' | 'liga' | 'tiempo'>();
  for (const se of seRows) {
    loadTypeMap.set(se.exercise_id, exLoadTypeById.get(se.exercise_id) ?? 'ext');
  }

  const [historyMap, bodyWeightKg] = await Promise.all([
    computeExerciseHistory(
      ctx,
      auth.userId,
      seRows.map((s) => s.exercise_id),
      loadTypeMap,
      sessionId
    ),
    loadOwnBodyWeightKg(ctx, auth.userId, session.date),
  ]);

  const setsBySe = new Map<string, SetRecord[]>();
  for (const s of setsRes.data ?? []) {
    const arr = setsBySe.get(s.session_exercise_id) ?? [];
    arr.push({
      id: s.id,
      setIndex: s.set_index,
      weightKg: s.weight_kg !== null ? Number(s.weight_kg) : null,
      reps: s.reps,
      seconds: s.seconds,
      isWarmup: s.is_warmup,
    });
    setsBySe.set(s.session_exercise_id, arr);
  }

  const summary = computeSessionSummary(
    seRows.map((se) => ({
      exercise: { id: se.exercise_id, loadType: loadTypeMap.get(se.exercise_id) ?? 'ext' },
      sets: setsBySe.get(se.id) ?? [],
      history: historyMap.get(se.exercise_id) ?? {
        hasHistory: false,
        maxWeightKg: null,
        maxE1rmKg: null,
        maxVolume: null,
        maxReps: null,
        maxSeconds: null,
      },
    }))
  );

  const endedAt = options.overrideEndedAt ?? ctx.now();
  const totalElapsedMin = Math.max(
    1,
    Math.round((endedAt.getTime() - new Date(session.started_at).getTime()) / 60_000)
  );
  const cardioMin = (cardioRes.data ?? []).reduce((sum, c) => sum + c.minutes, 0);
  const activeMinutes =
    options.overrideActiveMinutes ?? strengthActiveMinutes(totalElapsedMin, cardioMin);

  const met = metStrength(options.effort);
  const computedKcal = bodyWeightKg !== null ? kcal(met, bodyWeightKg, activeMinutes) : null;

  const { error: updErr } = await ctx.supabase
    .from('workout_sessions')
    .update({
      status: options.status,
      ended_at: endedAt.toISOString(),
      active_minutes: activeMinutes,
      effort: options.effort,
      met,
      kcal: computedKcal,
      volume_kg: summary.volumeKg,
      note: options.note === undefined ? session.note : options.note,
    })
    .eq('id', sessionId)
    .eq('user_id', auth.userId);
  if (updErr) return fail('INTERNAL', 'No pudimos guardar el resumen del entreno.');

  // Recalcular PRs, devolver comodín y emitir feed en paralelo.
  await Promise.all([
    (async () => {
      await ctx.supabase.from('personal_records').delete().eq('session_id', sessionId).eq('user_id', auth.userId);
      if (summary.prs.length > 0) {
        await ctx.supabase.from('personal_records').insert(
          summary.prs.map((pr) => ({
            user_id: auth.userId,
            exercise_id: pr.exerciseId,
            session_id: sessionId,
            set_id: pr.setId,
            kind: pr.kind,
            value: pr.value,
            achieved_at: endedAt.toISOString(),
          }))
        );
      }
    })(),
    summary.workSetsCount >= 1
      ? ctx.supabase
          .from('wildcards')
          .delete()
          .eq('user_id', auth.userId)
          .eq('date', session.date)
      : Promise.resolve(),
    options.emitFeedAndPush && (summary.workSetsCount >= 1 || cardioMin > 0)
      ? insertFeedEvent(ctx, auth.couple.id, auth.userId, 'session_completed', sessionId, {
          title: session.title,
          active_minutes: activeMinutes,
          kcal: computedKcal !== null ? roundKcal(computedKcal) : null,
          volume_kg: summary.volumeKg,
          pr_count: summary.prs.length,
          is_light: session.is_light,
          auto_closed: options.status === 'auto_closed',
          has_photo: Boolean(session.photo_path),
        })
      : Promise.resolve(),
  ]);

  let myStreak: number | undefined;
  let sharedStreak: number | undefined;
  if (options.emitFeedAndPush) {
    if (auth.partner && options.status === 'completed' && (summary.workSetsCount >= 1 || cardioMin > 0)) {
      const partnerId = auth.partner.id;
      const myName = auth.profile.display_name;
      const prTxt = summary.prs.length > 0 ? ` · ${summary.prs.length} PR` : '';
      ctx.scheduleAfter(async () => {
        await sendToUser(
          partnerId,
          {
            title: `💪 ${myName} terminó ${session.title}`,
            body: `${activeMinutes} min${prTxt}`,
            url: '/pareja',
            tag: `partner_done:${sessionId}`,
          },
          'partner_done',
          sessionId
        );
      });
    }

    const evaluated = await evaluateGoalsAndAchievements(ctx, auth);
    myStreak = evaluated.myStreak;
    sharedStreak = evaluated.sharedStreak;
  }

  ctx.revalidate('/(app)');
  ctx.revalidate('/progreso');
  ctx.revalidate('/pareja');
  return ok({
    sessionId,
    activeMinutes,
    volumeKg: summary.volumeKg,
    kcal: computedKcal !== null ? roundKcal(computedKcal) : null,
    prs: summary.prs,
    firstMarks: summary.firstMarks,
    myStreak,
    sharedStreak,
  });
}

export async function finishSessionService(
  ctx: ServerContext,
  input: z.infer<typeof finishSessionSchema>
): Promise<ActionResult<SessionSummaryResult>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  const parsed = finishSessionSchema.safeParse(input);
  if (!parsed.success) return fail('VALIDATION', 'Datos inválidos para terminar la sesión.');

  return finalizeOrRecomputeSession(ctx, auth.data, parsed.data.sessionId, {
    status: 'completed',
    effort: parsed.data.effort,
    note: parsed.data.note,
    emitFeedAndPush: true,
  });
}

export async function cancelSessionService(
  ctx: ServerContext,
  sessionId: string
): Promise<ActionResult<{ cancelled: true }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  const parsed = z.string().uuid().safeParse(sessionId);
  if (!parsed.success) return fail('VALIDATION', 'Identificador de sesión inválido.');

  const { data: session } = await ctx.supabase
    .from('workout_sessions')
    .select('id, status, photo_path')
    .eq('id', parsed.data)
    .eq('user_id', auth.data.userId)
    .maybeSingle();

  if (!session) return ok({ cancelled: true });
  if (session.status !== 'in_progress') {
    return fail('CONFLICT', 'Esta sesión ya fue guardada.');
  }

  if (session.photo_path) {
    await ctx.supabase.storage.from('photos').remove([session.photo_path]).catch(() => {});
  }

  await Promise.all([
    ctx.supabase
      .from('cardio_logs')
      .delete()
      .eq('session_id', session.id)
      .eq('user_id', auth.data.userId),
    ctx.supabase
      .from('feed_events')
      .delete()
      .eq('ref_id', session.id)
      .eq('actor_id', auth.data.userId),
  ]);

  const { error } = await ctx.supabase
    .from('workout_sessions')
    .delete()
    .eq('id', session.id)
    .eq('user_id', auth.data.userId);
  if (error) return fail('INTERNAL', 'No pudimos cancelar la rutina.');

  ctx.revalidate('/(app)');
  ctx.revalidate('/');
  ctx.revalidate('/plan');
  ctx.revalidate('/progreso');
  ctx.revalidate('/pareja');
  return ok({ cancelled: true });
}

export async function recomputeCompletedSession(
  ctx: ServerContext,
  auth: AuthenticatedContext,
  sessionId: string
): Promise<ActionResult<SessionSummaryResult>> {
  const { data: sess } = await ctx.supabase
    .from('workout_sessions')
    .select('status, effort, ended_at, active_minutes')
    .eq('id', sessionId)
    .eq('user_id', auth.userId)
    .single();
  if (!sess || sess.status === 'in_progress') {
    return fail('CONFLICT', 'La sesión no está cerrada.');
  }
  return finalizeOrRecomputeSession(ctx, auth, sessionId, {
    status: sess.status,
    effort: sess.effort ?? 'normal',
    overrideEndedAt: sess.ended_at ? new Date(sess.ended_at) : undefined,
    overrideActiveMinutes: sess.active_minutes ?? undefined,
    emitFeedAndPush: false,
  });
}

export async function attachPhotoService(
  ctx: ServerContext,
  input: { target: 'session' | 'sport' | 'cardio'; id: string; path: string }
): Promise<ActionResult<{ attached: true }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;

  const expectedPrefix = `${auth.data.couple.id}/${auth.data.userId}/`;
  if (!input.path.startsWith(expectedPrefix) || input.path.includes('..')) {
    return fail('FORBIDDEN', 'Ruta de foto no válida.');
  }

  const table =
    input.target === 'session'
      ? 'workout_sessions'
      : input.target === 'sport'
        ? 'sport_logs'
        : 'cardio_logs';

  const { error } = await ctx.supabase
    .from(table)
    .update({ photo_path: input.path })
    .eq('id', input.id)
    .eq('user_id', auth.data.userId);
  if (error) return fail('INTERNAL', 'No pudimos guardar la foto.');
  ctx.revalidate('/pareja');
  return ok({ attached: true });
}

export async function deletePhotoService(
  ctx: ServerContext,
  input: { target: 'session' | 'sport' | 'cardio'; id: string }
): Promise<ActionResult<{ deleted: true }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;

  const table =
    input.target === 'session'
      ? 'workout_sessions'
      : input.target === 'sport'
        ? 'sport_logs'
        : 'cardio_logs';

  const { data: row } = await ctx.supabase
    .from(table)
    .select('photo_path')
    .eq('id', input.id)
    .eq('user_id', auth.data.userId)
    .single();
  if (row?.photo_path) {
    await ctx.supabase.storage.from('photos').remove([row.photo_path]);
    await ctx.supabase
      .from(table)
      .update({ photo_path: null })
      .eq('id', input.id)
      .eq('user_id', auth.data.userId);
  }
  ctx.revalidate('/pareja');
  return ok({ deleted: true });
}
