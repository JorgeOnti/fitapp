import 'server-only';
import { formatWeight, fromKg } from '@/domain/units';
import type { LastPerformanceEntry } from '@/domain/types';
import type { Tables } from '@/types/database';
import { requireUser } from '../auth';
import { getDefaultServerContext, type ServerContext } from '../context';
import { loadExercisesCatalogRows, loadLastPerformanceForExercises } from '../services/helpers';

export interface SessionForLoggingView {
  session: Tables<'workout_sessions'>;
  viewerUnit: 'kg' | 'lb';
  exercises: (Tables<'session_exercises'> & {
    exercise: Tables<'exercises'> | null;
    sets: (Tables<'sets'> & { displayWeight: number | null; displayLabel: string | null })[];
    ghostSets: {
      setIndex: number;
      weightKg: number | null;
      displayWeight: number | null;
      reps: number | null;
      seconds: number | null;
      isWarmup: boolean;
    }[];
    /** Peso sugerido por el plan (progresión), en la unidad del usuario. */
    suggestedDisplayWeight: number | null;
    progressionHint: string | null;
  })[];
  cardioLogs: Tables<'cardio_logs'>[];
  /** Cardio que el plan del día sugería (bloques de cardio). */
  plannedCardio: Pick<Tables<'plan_cardio_blocks'>, 'id' | 'cardio_type' | 'minutes' | 'intensity'>[];
  prs: Tables<'personal_records'>[];
}

export interface SessionForSummaryView {
  session: Pick<
    Tables<'workout_sessions'>,
    'id' | 'status' | 'title' | 'effort' | 'note' | 'photo_path' | 'active_minutes' | 'volume_kg' | 'kcal'
  >;
  viewerUnit: 'kg' | 'lb';
  prsCount: number;
}

export async function getSessionForSummary(
  sessionId: string,
  ctxOverride?: ServerContext
): Promise<SessionForSummaryView | null> {
  const ctx = ctxOverride ?? (await getDefaultServerContext());
  const authRes = await requireUser(ctx);
  if (!authRes.ok) return null;
  const auth = authRes.data;

  const [sessRes, prRes] = await Promise.all([
    ctx.supabase
      .from('workout_sessions')
      .select('id, status, title, effort, note, photo_path, active_minutes, volume_kg, kcal')
      .eq('id', sessionId)
      .maybeSingle(),
    ctx.supabase.from('personal_records').select('id').eq('session_id', sessionId),
  ]);

  if (!sessRes.data) return null;
  return {
    session: sessRes.data,
    viewerUnit: auth.profile.weight_unit,
    prsCount: (prRes.data ?? []).length,
  };
}

export async function getLastPerformance(
  exerciseIds: readonly string[],
  ctxOverride?: ServerContext
): Promise<LastPerformanceEntry[]> {
  const ctx = ctxOverride ?? (await getDefaultServerContext());
  const authRes = await requireUser(ctx);
  if (!authRes.ok) return [];
  return loadLastPerformanceForExercises(ctx, authRes.data.userId, exerciseIds);
}

export async function getSessionForLogging(
  sessionId: string,
  ctxOverride?: ServerContext
): Promise<SessionForLoggingView | null> {
  const ctx = ctxOverride ?? (await getDefaultServerContext());
  const authRes = await requireUser(ctx);
  if (!authRes.ok) return null;
  const auth = authRes.data;
  const unit = auth.profile.weight_unit;

  const [sessRes, seRes, setsRes, exCatalogRows, cbRes, prRes] = await Promise.all([
    ctx.supabase.from('workout_sessions').select('*').eq('id', sessionId).maybeSingle(),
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
    loadExercisesCatalogRows(ctx),
    ctx.supabase.from('cardio_logs').select('*').eq('session_id', sessionId),
    ctx.supabase.from('personal_records').select('*').eq('session_id', sessionId),
  ]);

  const session = sessRes.data;
  if (!session) return null;

  const seRows = seRes.data ?? [];
  const exMap = new Map(exCatalogRows.map((e) => [e.id, e]));

  const [planExRes, planCardioRes, lastPerf] = await Promise.all([
    session.plan_day_id
      ? ctx.supabase
          .from('plan_exercises')
          .select('exercise_id, suggested_weight_kg, progression_hint')
          .eq('plan_day_id', session.plan_day_id)
      : Promise.resolve({ data: [] as { exercise_id: string; suggested_weight_kg: number | null; progression_hint: string | null }[] }),
    session.plan_day_id
      ? ctx.supabase
          .from('plan_cardio_blocks')
          .select('id, cardio_type, minutes, intensity')
          .eq('plan_day_id', session.plan_day_id)
      : Promise.resolve({ data: [] as Pick<Tables<'plan_cardio_blocks'>, 'id' | 'cardio_type' | 'minutes' | 'intensity'>[] }),
    loadLastPerformanceForExercises(
      ctx,
      session.user_id,
      seRows.map((e) => e.exercise_id),
      sessionId
    ),
  ]);
  const planByEx = new Map((planExRes.data ?? []).map((p) => [p.exercise_id, p]));
  const lpMap = new Map(lastPerf.map((l) => [l.exerciseId, l.sets]));

  const setsBySe = new Map<string, Tables<'sets'>[]>();
  for (const s of setsRes.data ?? []) {
    const arr = setsBySe.get(s.session_exercise_id) ?? [];
    arr.push(s);
    setsBySe.set(s.session_exercise_id, arr);
  }

  return {
    session,
    viewerUnit: unit,
    exercises: seRows.map((se) => ({
      ...se,
      exercise: exMap.get(se.exercise_id) ?? null,
      sets: (setsBySe.get(se.id) ?? []).map((s) => {
        const wKg = s.weight_kg !== null ? Number(s.weight_kg) : null;
        return {
          ...s,
          displayWeight: wKg !== null ? fromKg(wKg, unit) : null,
          displayLabel: wKg !== null ? formatWeight(wKg, unit) : null,
        };
      }),
      ghostSets: (lpMap.get(se.exercise_id) ?? []).map((g) => ({
        setIndex: g.setIndex,
        weightKg: g.weightKg,
        displayWeight: g.weightKg !== null ? fromKg(g.weightKg, unit) : null,
        reps: g.reps,
        seconds: g.seconds,
        isWarmup: g.isWarmup,
      })),
      suggestedDisplayWeight:
        planByEx.get(se.exercise_id)?.suggested_weight_kg != null
          ? fromKg(Number(planByEx.get(se.exercise_id)!.suggested_weight_kg), unit)
          : null,
      progressionHint: planByEx.get(se.exercise_id)?.progression_hint ?? null,
    })),
    cardioLogs: cbRes.data ?? [],
    plannedCardio: planCardioRes.data ?? [],
    prs: prRes.data ?? [],
  };
}
