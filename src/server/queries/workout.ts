import 'server-only';
import { formatWeight, fromKg } from '@/domain/units';
import type { LastPerformanceEntry } from '@/domain/types';
import type { Tables } from '@/types/database';
import { requireUser } from '../auth';
import { getDefaultServerContext, type ServerContext } from '../context';
import { loadLastPerformanceForExercises } from '../services/helpers';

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
  })[];
  cardioLogs: Tables<'cardio_logs'>[];
  prs: Tables<'personal_records'>[];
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

  const { data: session } = await ctx.supabase
    .from('workout_sessions')
    .select('*')
    .eq('id', sessionId)
    .single();
  if (!session) return null;

  const [seRes, setsRes, exCatalogRes, cbRes, prRes] = await Promise.all([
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
    ctx.supabase.from('exercises').select('*'),
    ctx.supabase.from('cardio_logs').select('*').eq('session_id', sessionId),
    ctx.supabase.from('personal_records').select('*').eq('session_id', sessionId),
  ]);

  const seRows = seRes.data ?? [];
  const exMap = new Map((exCatalogRes.data ?? []).map((e) => [e.id, e]));
  const lastPerf = await loadLastPerformanceForExercises(
    ctx,
    session.user_id,
    seRows.map((e) => e.exercise_id),
    sessionId
  );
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
    })),
    cardioLogs: cbRes.data ?? [],
    prs: prRes.data ?? [],
  };
}
