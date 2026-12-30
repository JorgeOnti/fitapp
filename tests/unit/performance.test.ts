import { describe, expect, it, vi } from 'vitest';
import { processSyncBatch } from '@/app/api/sync/route';
import {
  addDaysISO,
  diffDaysISO,
  isoDow,
  localDate,
  localTimeHHMM,
  weekStartOf,
} from '@/domain/dates';
import { requireUser, type AuthenticatedContext } from '@/server/auth';
import {
  clearContextMemo,
  enableContextMemo,
  memoizeOnContext,
  type ServerContext,
} from '@/server/context';
import { getSessionForSummary } from '@/server/queries/workout';
import { loadVisitedStreakSummary } from '@/server/services/goals';
import { startSessionService } from '@/server/services/workout';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const PARTNER_ID = '22222222-2222-4222-8222-222222222222';
const COUPLE_ID = '33333333-3333-4333-8333-333333333333';

function createMockProfile(id: string, accent: 'coral' | 'menta') {
  return {
    id,
    couple_id: COUPLE_ID,
    display_name: id === USER_ID ? 'Ana' : 'Luis',
    avatar_emoji: '🦊',
    avatar_path: null,
    accent_color: accent,
    weight_unit: 'kg' as const,
    theme: 'dark' as const,
    water_goal_ml: 2000,
    auto_cardio: false,
    reactions: [],
    notify_partner_done: true,
    notify_reactions: true,
    notify_nudges: true,
    notify_goals: true,
    notify_survey: true,
    quiet_start: '22:00',
    quiet_end: '07:00',
    onboarded_at: '2026-12-01T00:00:00Z',
    created_at: '2026-12-01T00:00:00Z',
  };
}

function createMockSupabase(options?: {
  onUpsert?: (table: string, payload: unknown) => { error: unknown };
}) {
  const fromCalls: string[] = [];
  const upsertCalls: { table: string; payload: unknown }[] = [];
  const inFlightTables = new Set<string>();
  let maxConcurrentAuthTables = 0;

  const profiles = [createMockProfile(USER_ID, 'coral'), createMockProfile(PARTNER_ID, 'menta')];
  const couples = [
    {
      id: COUPLE_ID,
      name: 'Equipo',
      timezone: 'America/Mexico_City',
      wildcards_per_month: 2,
      created_at: '2026-12-01T00:00:00Z',
    },
  ];
  const privacy = [
    {
      user_id: USER_ID,
      share_body: false,
      share_food: false,
      share_health_notes: false,
      share_wellbeing: true,
      updated_at: '2026-12-01T00:00:00Z',
    },
  ];

  const supabase = {
    auth: {
      getClaims: vi.fn(async () => ({
        data: { claims: { sub: USER_ID } },
        error: null,
      })),
    },
    from(table: string) {
      fromCalls.push(table);
      const makeAuthRead = (data: unknown) => {
        const exec = async () => {
          inFlightTables.add(table);
          maxConcurrentAuthTables = Math.max(maxConcurrentAuthTables, inFlightTables.size);
          await new Promise((resolve) => setTimeout(resolve, 10));
          inFlightTables.delete(table);
          return { data, error: null };
        };
        const chain: Record<string, unknown> = {
          order: () => exec(),
          then: (onFulfilled: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) =>
            exec().then(onFulfilled, onRejected),
        };
        return chain;
      };

      if (table === 'profiles') {
        return { select: () => makeAuthRead(profiles) };
      }
      if (table === 'couples') {
        return { select: () => makeAuthRead(couples) };
      }
      if (table === 'privacy_settings') {
        return { select: () => makeAuthRead(privacy) };
      }

      return {
        upsert: async (payload: unknown) => {
          upsertCalls.push({ table, payload });
          if (options?.onUpsert) {
            return options.onUpsert(table, payload);
          }
          return { error: null };
        },
        select: () => ({
          in: () => ({
            eq: () => ({
              in: async () => ({ data: [], error: null }),
            }),
          }),
        }),
      };
    },
  };

  return {
    supabase: supabase as unknown as ServerContext['supabase'],
    fromCalls,
    upsertCalls,
    getMaxConcurrentAuthTables: () => maxConcurrentAuthTables,
  };
}

function makeCtx(supabase: ServerContext['supabase']): ServerContext {
  return {
    supabase,
    now: () => new Date('2026-12-22T18:00:00Z'),
    scheduleAfter: () => {},
    revalidate: () => {},
  };
}

describe('PERF: context memoization', () => {
  it('does not cache on plain ServerContext without enableContextMemo', async () => {
    const mock = createMockSupabase();
    const ctx = makeCtx(mock.supabase);
    let calls = 0;

    const r1 = await memoizeOnContext(ctx, 'k', async () => ++calls);
    const r2 = await memoizeOnContext(ctx, 'k', async () => ++calls);

    expect(r1).toBe(1);
    expect(r2).toBe(2);
    expect(calls).toBe(2);
  });

  it('deduplicates concurrent/sequential calls, evicts rejections, and clears memo', async () => {
    const mock = createMockSupabase();
    const ctx = enableContextMemo(makeCtx(mock.supabase));
    let calls = 0;

    const [a, b] = await Promise.all([
      memoizeOnContext(ctx, 'ok', async () => {
        await Promise.resolve();
        return ++calls;
      }),
      memoizeOnContext(ctx, 'ok', async () => {
        await Promise.resolve();
        return ++calls;
      }),
    ]);
    const c = await memoizeOnContext(ctx, 'ok', async () => ++calls);

    expect(a).toBe(1);
    expect(b).toBe(1);
    expect(c).toBe(1);

    clearContextMemo(ctx);
    const d = await memoizeOnContext(ctx, 'ok', async () => ++calls);
    expect(d).toBe(2);

    let failCount = 0;
    await expect(
      memoizeOnContext(ctx, 'flaky', async () => {
        failCount += 1;
        throw new Error('boom');
      })
    ).rejects.toThrow('boom');
    const recovered = await memoizeOnContext(ctx, 'flaky', async () => {
      failCount += 1;
      return 'ok';
    });
    expect(recovered).toBe('ok');
    expect(failCount).toBe(2);
  });
});

describe('PERF: requireUser single-roundtrip & memoization', () => {
  it('fetches profiles, couples, and privacy_settings in parallel and deduplicates calls', async () => {
    const mock = createMockSupabase();
    const ctx = enableContextMemo(makeCtx(mock.supabase));

    const [r1, r2] = await Promise.all([requireUser(ctx), requireUser(ctx)]);
    const r3 = await requireUser(ctx);

    expect(r1.ok && r2.ok && r3.ok).toBe(true);
    expect(mock.getMaxConcurrentAuthTables()).toBe(3);
    expect(mock.fromCalls).toEqual(['profiles', 'couples', 'privacy_settings']);
    expect(mock.supabase.auth.getClaims).toHaveBeenCalledTimes(1);
  });
});

describe('PERF: processSyncBatch bulk upsert coalescing', () => {
  it('coalesces contiguous session, session_exercise, and set upserts into 3 bulk calls', async () => {
    const mock = createMockSupabase();
    const ctx = makeCtx(mock.supabase);
    const sessId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const seIds = [
      'bbbbbbbb-bbbb-4bbb-8bbb-000000000001',
      'bbbbbbbb-bbbb-4bbb-8bbb-000000000002',
      'bbbbbbbb-bbbb-4bbb-8bbb-000000000003',
    ];

    const ops = [
      {
        op: 'upsert_session' as const,
        id: sessId,
        planDayId: null,
        date: '2026-12-22',
        title: 'Torso A',
        template: 'TORSO-A',
        isLight: false,
        startedAt: '2026-12-22T18:00:00Z',
      },
      ...seIds.map((id, i) => ({
        op: 'upsert_session_exercise' as const,
        id,
        sessionId: sessId,
        exerciseId: `ex-${i}`,
        position: i + 1,
        plannedSets: 2,
        repsMin: 8,
        repsMax: 12,
        restSeconds: 90,
      })),
      ...seIds.flatMap((seId, i) =>
        [1, 2].map((setIndex) => ({
          op: 'upsert_set' as const,
          id: `cccccccc-cccc-4ccc-8ccc-0000000000${i}${setIndex}`,
          sessionExerciseId: seId,
          sessionId: sessId,
          setIndex,
          weightInput: 60,
          unit: 'kg' as const,
          reps: 10,
          seconds: null,
          isWarmup: false,
          completedAt: '2026-12-22T18:10:00Z',
        }))
      ),
    ];

    const res = await processSyncBatch(ctx, { ops });
    expect(res.status).toBe(200);
    expect(res.body.results).toEqual(ops.map((_, index) => ({ index, ok: true })));
    expect(mock.upsertCalls).toHaveLength(3);
    expect(mock.upsertCalls[0]!.table).toBe('workout_sessions');
    expect(Array.isArray(mock.upsertCalls[0]!.payload)).toBe(false);
    expect(mock.upsertCalls[1]!.table).toBe('session_exercises');
    expect(mock.upsertCalls[1]!.payload).toHaveLength(3);
    expect(mock.upsertCalls[2]!.table).toBe('sets');
    expect(mock.upsertCalls[2]!.payload).toHaveLength(6);
  });

  it('splits contiguous upsert_set ops on duplicate id or (sessionExerciseId, setIndex)', async () => {
    const mock = createMockSupabase();
    const ctx = makeCtx(mock.supabase);
    const sessId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const seId = 'bbbbbbbb-bbbb-4bbb-8bbb-000000000001';

    const ops = [
      {
        op: 'upsert_set' as const,
        id: 'cccccccc-cccc-4ccc-8ccc-000000000001',
        sessionExerciseId: seId,
        sessionId: sessId,
        setIndex: 1,
        weightInput: 50,
        unit: 'kg' as const,
        reps: 10,
        seconds: null,
        isWarmup: false,
        completedAt: '2026-12-22T18:01:00Z',
      },
      // Same id -> must split chunk
      {
        op: 'upsert_set' as const,
        id: 'cccccccc-cccc-4ccc-8ccc-000000000001',
        sessionExerciseId: seId,
        sessionId: sessId,
        setIndex: 1,
        weightInput: 55,
        unit: 'kg' as const,
        reps: 10,
        seconds: null,
        isWarmup: false,
        completedAt: '2026-12-22T18:02:00Z',
      },
      // Different id, same (sessionExerciseId, setIndex) -> must split chunk
      {
        op: 'upsert_set' as const,
        id: 'cccccccc-cccc-4ccc-8ccc-000000000002',
        sessionExerciseId: seId,
        sessionId: sessId,
        setIndex: 1,
        weightInput: 60,
        unit: 'kg' as const,
        reps: 8,
        seconds: null,
        isWarmup: false,
        completedAt: '2026-12-22T18:03:00Z',
      },
    ];

    const res = await processSyncBatch(ctx, { ops });
    expect(res.status).toBe(200);
    expect(res.body.results).toEqual([
      { index: 0, ok: true },
      { index: 1, ok: true },
      { index: 2, ok: true },
    ]);
    expect(mock.upsertCalls).toHaveLength(3);
  });

  it('falls back to single-row execution when a bulk upsert fails', async () => {
    const badId = 'cccccccc-cccc-4ccc-8ccc-000000000002';
    const mock = createMockSupabase({
      onUpsert: (_table, payload) => {
        if (Array.isArray(payload)) return { error: { message: 'chunk error' } };
        const row = payload as { id: string };
        return row.id === badId ? { error: { message: 'bad row' } } : { error: null };
      },
    });
    const ctx = makeCtx(mock.supabase);
    const sessId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const seId = 'bbbbbbbb-bbbb-4bbb-8bbb-000000000001';

    const ops = [1, 2, 3].map((setIndex) => ({
      op: 'upsert_set' as const,
      id: `cccccccc-cccc-4ccc-8ccc-00000000000${setIndex}`,
      sessionExerciseId: seId,
      sessionId: sessId,
      setIndex,
      weightInput: 60,
      unit: 'kg' as const,
      reps: 10,
      seconds: null,
      isWarmup: false,
      completedAt: '2026-12-22T18:01:00Z',
    }));

    const res = await processSyncBatch(ctx, { ops });
    expect(res.status).toBe(200);
    expect(res.body.results).toEqual([
      { index: 0, ok: true },
      { index: 1, ok: false, error: 'INTERNAL' },
      { index: 2, ok: true },
    ]);
  });
});

describe('PERF: src/domain/dates.ts fast paths', () => {
  it('handles midnight h23, leap days, year boundaries, and arithmetic correctly', () => {
    // 06:00 UTC in America/Mexico_City (UTC-6) is 00:00 (never 24:00)
    expect(localTimeHHMM('2026-12-22T06:00:00Z', 'America/Mexico_City')).toBe('00:00');
    expect(localDate('2026-12-22T06:00:00Z', 'America/Mexico_City')).toBe('2026-12-22');
    expect(localDate('2026-12-22T05:59:00Z', 'America/Mexico_City')).toBe('2026-12-21');

    // Leap day & year boundaries
    expect(addDaysISO('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDaysISO('2028-02-29', 1)).toBe('2028-03-01');
    expect(addDaysISO('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysISO('2027-01-01', -1)).toBe('2026-12-31');

    // ISO day of week (1=Mon..7=Sun) & weekStartOf
    expect(isoDow('2026-12-21')).toBe(1);
    expect(isoDow('2026-12-27')).toBe(7);
    expect(weekStartOf('2026-12-27')).toBe('2026-12-21');
    expect(weekStartOf('2027-01-01')).toBe('2026-12-28');

    // diffDaysISO
    expect(diffDaysISO('2026-12-21', '2026-12-27')).toBe(6);
    expect(diffDaysISO('2026-12-27', '2026-12-21')).toBe(-6);
    expect(diffDaysISO('2028-02-28', '2028-03-01')).toBe(2);
  });
});

describe('PERF: Round 2 query & service roundtrips', () => {
  it('getSessionForSummary fetches only workout_sessions and personal_records in parallel', async () => {
    const mock = createMockSupabase();
    const sessId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const calledTables: string[] = [];
    const inFlight = new Set<string>();
    let maxConcurrent = 0;

    const baseFrom = mock.supabase.from.bind(mock.supabase);
    const wrappedSupabase = {
      ...mock.supabase,
      from(table: string) {
        if (table === 'profiles' || table === 'couples' || table === 'privacy_settings') {
          return baseFrom(table);
        }
        calledTables.push(table);
        const exec = async (data: unknown) => {
          inFlight.add(table);
          maxConcurrent = Math.max(maxConcurrent, inFlight.size);
          await new Promise((resolve) => setTimeout(resolve, 10));
          inFlight.delete(table);
          return { data, error: null };
        };
        if (table === 'workout_sessions') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: () =>
                  exec({
                    id: sessId,
                    status: 'completed',
                    title: 'Torso A',
                    effort: 'normal',
                    note: null,
                    photo_path: null,
                    active_minutes: 42,
                    volume_kg: 3200,
                    kcal: 280,
                  }),
              }),
            }),
          };
        }
        if (table === 'personal_records') {
          return {
            select: () => ({
              eq: () => exec([{ id: 'pr-1' }, { id: 'pr-2' }]),
            }),
          };
        }
        throw new Error(`Unexpected table queried: ${table}`);
      },
    } as unknown as ServerContext['supabase'];

    const ctx = enableContextMemo(makeCtx(wrappedSupabase));
    const view = await getSessionForSummary(sessId, ctx);

    expect(view).not.toBeNull();
    expect(view?.prsCount).toBe(2);
    expect(view?.viewerUnit).toBe('kg');
    expect(calledTables.sort()).toEqual(['personal_records', 'workout_sessions']);
    expect(maxConcurrent).toBe(2);
  });

  it('startSessionService with includeGhosts: false queries plan_days + workout_sessions in parallel and skips sets', async () => {
    const mock = createMockSupabase();
    const planDayId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
    const calledTables: string[] = [];
    const inFlight = new Set<string>();
    let maxConcurrent = 0;

    const baseFrom = mock.supabase.from.bind(mock.supabase);
    const wrappedSupabase = {
      ...mock.supabase,
      from(table: string) {
        if (table === 'profiles' || table === 'couples' || table === 'privacy_settings') {
          return baseFrom(table);
        }
        calledTables.push(table);
        const track = async (data: unknown) => {
          inFlight.add(table);
          maxConcurrent = Math.max(maxConcurrent, inFlight.size);
          await new Promise((resolve) => setTimeout(resolve, 10));
          inFlight.delete(table);
          return { data, error: null };
        };
        if (table === 'workout_sessions') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  eq: () => ({
                    maybeSingle: () => track(null),
                  }),
                }),
              }),
            }),
            insert: async () => ({ error: null }),
          };
        }
        if (table === 'plan_days') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: () =>
                    track({
                      id: planDayId,
                      title: 'Pierna A',
                      template: 'PIERNA-A',
                      plan_exercises: [
                        {
                          exercise_id: 'sentadilla',
                          position: 1,
                          sets: 3,
                          reps_min: 8,
                          reps_max: 12,
                          rest_seconds: 90,
                        },
                      ],
                    }),
                }),
              }),
            }),
          };
        }
        if (table === 'session_exercises') {
          return {
            insert: async () => ({ error: null }),
          };
        }
        throw new Error(`Unexpected table queried: ${table}`);
      },
    } as unknown as ServerContext['supabase'];

    const ctx = enableContextMemo(makeCtx(wrappedSupabase));
    const res = await startSessionService(ctx, {
      planDayId,
      light: false,
      includeGhosts: false,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.title).toBe('Pierna A');
    expect(res.data.exercises).toHaveLength(1);
    expect(res.data.exercises[0]!.ghostSets).toEqual([]);
    expect(calledTables).not.toContain('sets');
    expect(maxConcurrent).toBe(2);
  });

  it('loads at most one work-set marker per closed session without scanning all sets separately', async () => {
    const selects = new Map<string, string>();
    const filters = vi.fn();
    const limits = vi.fn();
    const date = '2026-12-22';
    const rested = { user_id: USER_ID, date, kind: 'descanso' };
    const visits = [{ user_id: PARTNER_ID, date }];
    const upsert = vi.fn().mockResolvedValueOnce({ error: null }).mockResolvedValue({ error: { code: '42501' } });
    const makeQuery = (table: string) => {
      const data = table === 'plan_days' ? [rested, { ...rested, user_id: PARTNER_ID }]
        : table === 'daily_visits' ? visits : [];
      const result = Promise.resolve({ data, error: null });
      const chain: Record<string, unknown> = {
        in: () => chain,
        eq: (...args: unknown[]) => { filters(table, ...args); return chain; },
        limit: (...args: unknown[]) => { limits(table, ...args); return chain; },
        lte: () => chain,
        order: () => chain,
        then: result.then.bind(result),
      };
      return chain;
    };
    const supabase = {
      from(table: string) {
        return {
          upsert,
          select(cols: string) {
            selects.set(table, cols);
            return makeQuery(table);
          },
        };
      },
    } as unknown as ServerContext['supabase'];

    const auth: AuthenticatedContext = {
      userId: USER_ID,
      profile: createMockProfile(USER_ID, 'coral'),
      avatarUrl: null,
      couple: {
        id: COUPLE_ID,
        name: 'Equipo',
        timezone: 'America/Mexico_City',
        wildcards_per_month: 2,
        created_at: '2026-12-01T00:00:00Z',
      },
      privacy: {
        user_id: USER_ID,
        share_body: false,
        share_food: false,
        share_health_notes: false,
        share_wellbeing: true,
        updated_at: '2026-12-01T00:00:00Z',
      },
      partner: createMockProfile(PARTNER_ID, 'menta'),
      partnerAvatarUrl: null,
      partnerPrivacy: null,
    };

    const ctx = enableContextMemo(makeCtx(supabase));
    const [first, second] = await Promise.all([
      loadVisitedStreakSummary(ctx, auth, date), loadVisitedStreakSummary(ctx, auth, date),
    ]);
    expect(upsert).toHaveBeenCalledExactlyOnceWith(
      { user_id: USER_ID, date }, { onConflict: 'user_id,date', ignoreDuplicates: true }
    );
    expect(first).toBe(second);
    expect(first).toMatchObject({ myCurrent: 1, partnerCurrent: 1, sharedCurrent: 1, togetherDays: 0 });

    expect(selects.has('sets')).toBe(false);
    expect(selects.get('workout_sessions')).toContain('sets(is_warmup)');
    expect(filters).toHaveBeenCalledWith('workout_sessions', 'sets.is_warmup', false);
    expect(limits).toHaveBeenCalledWith('workout_sessions', 1, { referencedTable: 'sets' });

    clearContextMemo(ctx);
    expect(await loadVisitedStreakSummary(ctx, auth, date)).toMatchObject({ myCurrent: 0, sharedCurrent: 0 });
    visits.push({ user_id: USER_ID, date });
    clearContextMemo(ctx);
    expect(await loadVisitedStreakSummary(ctx, auth, date)).toMatchObject({ myCurrent: 1, sharedCurrent: 1 });
  });
});
