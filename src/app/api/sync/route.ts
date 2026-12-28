import { NextResponse } from 'next/server';
import { z } from 'zod';
import { toKg } from '@/domain/units';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext, type ServerContext } from '@/server/context';
import { deleteLogService, logCardioService } from '@/server/services/logs';
import { recomputeCompletedSession } from '@/server/services/workout';
import type { ErrorCode } from '@/server/types';

const syncOpSchema = z.discriminatedUnion('op', [
  z.object({
    op: z.literal('upsert_session'),
    id: z.string().uuid(),
    planDayId: z.string().uuid().nullable(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    title: z.string().min(1).max(80),
    template: z.string().max(20).nullable(),
    isLight: z.boolean(),
    startedAt: z.string().min(1),
  }),
  z.object({
    op: z.literal('upsert_session_exercise'),
    id: z.string().uuid(),
    sessionId: z.string().uuid(),
    exerciseId: z.string().min(1).max(80),
    position: z.number().int().min(1).max(50),
    plannedSets: z.number().int().min(1).max(20),
    repsMin: z.number().int().min(1).max(600),
    repsMax: z.number().int().min(1).max(600),
    restSeconds: z.number().int().min(15).max(600),
  }),
  z.object({
    op: z.literal('upsert_set'),
    id: z.string().uuid(),
    sessionExerciseId: z.string().uuid(),
    sessionId: z.string().uuid(),
    setIndex: z.number().int().min(1).max(50),
    weightInput: z.number().min(0).max(1000).nullable(),
    unit: z.enum(['kg', 'lb']).nullable(),
    reps: z.number().int().min(0).max(200).nullable(),
    seconds: z.number().int().min(0).max(3600).nullable(),
    isWarmup: z.boolean(),
    completedAt: z.string().min(1),
  }),
  z.object({
    op: z.literal('delete_set'),
    id: z.string().uuid(),
  }),
  z.object({
    op: z.literal('delete_session_exercise'),
    id: z.string().uuid(),
  }),
  z.object({
    op: z.literal('log_cardio'),
    id: z.string().uuid(),
    sessionId: z.string().uuid().nullable(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    cardioType: z.enum(['caminata', 'trote', 'bici', 'eliptica', 'escalera', 'remo', 'cuerda', 'hiit']),
    minutes: z.number().int().min(1).max(300),
    intensity: z.enum(['suave', 'moderada', 'intensa']),
  }),
  z.object({
    op: z.literal('delete_cardio'),
    id: z.string().uuid(),
  }),
]);

const syncBodySchema = z.object({
  ops: z.array(syncOpSchema).min(1).max(200),
});

export interface SyncOpResult {
  index: number;
  ok: boolean;
  error?: ErrorCode;
}

export async function processSyncBatch(
  ctx: ServerContext,
  rawBody: unknown
): Promise<{ status: number; body: { results?: SyncOpResult[]; error?: string } }> {
  const auth = await requireUser(ctx);
  if (!auth.ok) {
    return { status: 401, body: { error: 'No autenticado' } };
  }

  const parsed = syncBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Lote de sincronización inválido (1–200 operaciones).' } };
  }

  const results: SyncOpResult[] = [];
  const touchedSessionIds = new Set<string>();
  const ops = parsed.data.ops;

  const execSingleOp = async (
    op: (typeof ops)[number],
    index: number
  ): Promise<SyncOpResult> => {
    try {
      if (op.op === 'upsert_session') {
        const { error } = await ctx.supabase.from('workout_sessions').upsert(
          {
            id: op.id,
            user_id: auth.data.userId,
            plan_day_id: op.planDayId,
            date: op.date,
            title: op.title,
            template: op.template,
            is_light: op.isLight,
            started_at: op.startedAt,
          },
          { onConflict: 'id' }
        );
        return error ? { index, ok: false, error: 'INTERNAL' } : { index, ok: true };
      }
      if (op.op === 'upsert_session_exercise') {
        const { error } = await ctx.supabase.from('session_exercises').upsert(
          {
            id: op.id,
            session_id: op.sessionId,
            user_id: auth.data.userId,
            exercise_id: op.exerciseId,
            position: op.position,
            planned_sets: op.plannedSets,
            reps_min: op.repsMin,
            reps_max: op.repsMax,
            rest_seconds: op.restSeconds,
          },
          { onConflict: 'id' }
        );
        if (!error) touchedSessionIds.add(op.sessionId);
        return error ? { index, ok: false, error: 'INTERNAL' } : { index, ok: true };
      }
      if (op.op === 'upsert_set') {
        const weightKg =
          op.weightInput !== null && op.unit !== null ? toKg(op.weightInput, op.unit) : null;
        const { error } = await ctx.supabase.from('sets').upsert(
          {
            id: op.id,
            session_exercise_id: op.sessionExerciseId,
            session_id: op.sessionId,
            user_id: auth.data.userId,
            set_index: op.setIndex,
            weight_kg: weightKg,
            input_value: op.weightInput,
            input_unit: op.unit,
            reps: op.reps,
            seconds: op.seconds,
            is_warmup: op.isWarmup,
            completed_at: op.completedAt,
          },
          { onConflict: 'id' }
        );
        if (!error) touchedSessionIds.add(op.sessionId);
        return error ? { index, ok: false, error: 'INTERNAL' } : { index, ok: true };
      }
      if (op.op === 'delete_set') {
        const { data: existing } = await ctx.supabase
          .from('sets')
          .select('session_id')
          .eq('id', op.id)
          .eq('user_id', auth.data.userId)
          .maybeSingle();
        if (existing) {
          touchedSessionIds.add(existing.session_id);
          await ctx.supabase.from('sets').delete().eq('id', op.id).eq('user_id', auth.data.userId);
        }
        return { index, ok: true };
      }
      if (op.op === 'delete_session_exercise') {
        const { data: existing } = await ctx.supabase
          .from('session_exercises')
          .select('session_id')
          .eq('id', op.id)
          .eq('user_id', auth.data.userId)
          .maybeSingle();
        if (existing) {
          touchedSessionIds.add(existing.session_id);
          await ctx.supabase
            .from('session_exercises')
            .delete()
            .eq('id', op.id)
            .eq('user_id', auth.data.userId);
        }
        return { index, ok: true };
      }
      if (op.op === 'log_cardio') {
        const res = await logCardioService(ctx, {
          id: op.id,
          sessionId: op.sessionId,
          date: op.date,
          cardioType: op.cardioType,
          minutes: op.minutes,
          intensity: op.intensity,
          distanceKm: null,
          note: null,
        });
        if (res.ok && op.sessionId) touchedSessionIds.add(op.sessionId);
        return res.ok ? { index, ok: true } : { index, ok: false, error: res.error.code };
      }
      const { data: existing } = await ctx.supabase
        .from('cardio_logs')
        .select('session_id')
        .eq('id', op.id)
        .eq('user_id', auth.data.userId)
        .maybeSingle();
      if (existing) {
        if (existing.session_id) touchedSessionIds.add(existing.session_id);
        await deleteLogService(ctx, { kind: 'cardio', id: op.id });
      }
      return { index, ok: true };
    } catch {
      return { index, ok: false, error: 'INTERNAL' };
    }
  };

  for (let i = 0; i < ops.length; ) {
    const first = ops[i]!;
    if (
      first.op === 'upsert_session' ||
      first.op === 'upsert_session_exercise' ||
      first.op === 'upsert_set'
    ) {
      const seenIds = new Set<string>();
      const seenSetKeys = new Set<string>();
      const chunk: { op: (typeof ops)[number]; index: number }[] = [];

      while (i < ops.length) {
        const candidate = ops[i]!;
        if (candidate.op !== first.op) break;
        if (seenIds.has(candidate.id)) break;
        if (candidate.op === 'upsert_set') {
          const setKey = `${candidate.sessionExerciseId}:${candidate.setIndex}`;
          if (seenSetKeys.has(setKey)) break;
          seenSetKeys.add(setKey);
        }
        seenIds.add(candidate.id);
        chunk.push({ op: candidate, index: i });
        i += 1;
      }

      if (chunk.length === 1) {
        results.push(await execSingleOp(chunk[0]!.op, chunk[0]!.index));
        continue;
      }

      try {
        let bulkError: unknown = null;
        if (first.op === 'upsert_session') {
          const rows = chunk.map(({ op }) => {
            const s = op as Extract<(typeof ops)[number], { op: 'upsert_session' }>;
            return {
              id: s.id,
              user_id: auth.data.userId,
              plan_day_id: s.planDayId,
              date: s.date,
              title: s.title,
              template: s.template,
              is_light: s.isLight,
              started_at: s.startedAt,
            };
          });
          const { error } = await ctx.supabase.from('workout_sessions').upsert(rows, { onConflict: 'id' });
          bulkError = error;
        } else if (first.op === 'upsert_session_exercise') {
          const rows = chunk.map(({ op }) => {
            const se = op as Extract<(typeof ops)[number], { op: 'upsert_session_exercise' }>;
            return {
              id: se.id,
              session_id: se.sessionId,
              user_id: auth.data.userId,
              exercise_id: se.exerciseId,
              position: se.position,
              planned_sets: se.plannedSets,
              reps_min: se.repsMin,
              reps_max: se.repsMax,
              rest_seconds: se.restSeconds,
            };
          });
          const { error } = await ctx.supabase.from('session_exercises').upsert(rows, { onConflict: 'id' });
          bulkError = error;
          if (!error) {
            for (const row of rows) touchedSessionIds.add(row.session_id);
          }
        } else {
          const rows = chunk.map(({ op }) => {
            const st = op as Extract<(typeof ops)[number], { op: 'upsert_set' }>;
            const weightKg =
              st.weightInput !== null && st.unit !== null ? toKg(st.weightInput, st.unit) : null;
            return {
              id: st.id,
              session_exercise_id: st.sessionExerciseId,
              session_id: st.sessionId,
              user_id: auth.data.userId,
              set_index: st.setIndex,
              weight_kg: weightKg,
              input_value: st.weightInput,
              input_unit: st.unit,
              reps: st.reps,
              seconds: st.seconds,
              is_warmup: st.isWarmup,
              completed_at: st.completedAt,
            };
          });
          const { error } = await ctx.supabase.from('sets').upsert(rows, { onConflict: 'id' });
          bulkError = error;
          if (!error) {
            for (const row of rows) touchedSessionIds.add(row.session_id);
          }
        }

        if (!bulkError) {
          for (const item of chunk) {
            results.push({ index: item.index, ok: true });
          }
        } else {
          // Fallback por operación para preservar reporte de error exacto por índice.
          for (const item of chunk) {
            results.push(await execSingleOp(item.op, item.index));
          }
        }
      } catch {
        for (const item of chunk) {
          results.push(await execSingleOp(item.op, item.index));
        }
      }
      continue;
    }

    results.push(await execSingleOp(first, i));
    i += 1;
  }

  // Si alguna operación modificó una sesión ya completada, recalcular volumen, kcal y PRs.
  if (touchedSessionIds.size > 0) {
    const { data: completed } = await ctx.supabase
      .from('workout_sessions')
      .select('id')
      .in('id', Array.from(touchedSessionIds))
      .eq('user_id', auth.data.userId)
      .in('status', ['completed', 'auto_closed']);
    for (const row of completed ?? []) {
      await recomputeCompletedSession(ctx, auth.data, row.id);
    }
  }

  return { status: 200, body: { results } };
}

export async function POST(request: Request) {
  const rawText = await request.text();
  if (rawText.length > 1_048_576) {
    return NextResponse.json({ error: 'Cuerpo demasiado grande (máx. 1 MB).' }, { status: 413 });
  }
  let rawJson: unknown;
  try {
    rawJson = JSON.parse(rawText);
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }
  const ctx = await getDefaultServerContext();
  const result = await processSyncBatch(ctx, rawJson);
  return NextResponse.json(result.body, { status: result.status });
}
