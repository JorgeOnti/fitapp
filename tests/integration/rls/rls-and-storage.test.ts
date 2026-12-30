import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Database } from '@/types/database';
import { addDaysISO, localDate } from '@/domain/dates';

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

const COUPLE_AB = '11111111-1111-4111-8111-111111111111';
const USER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const PW = 'FitAppTest2026!';

function newClient(): SupabaseClient<Database> {
  return createClient<Database>(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

describe('RLS-01..19 privacy, triggers, RPC & Storage against Supabase', () => {
  let anonClient: SupabaseClient<Database>;
  let clientA: SupabaseClient<Database>;
  let clientB: SupabaseClient<Database>;
  let intruderClient: SupabaseClient<Database>;
  const today = localDate(new Date(), 'America/Mexico_City');
  const createdPaths: string[] = [];

  beforeAll(async () => {
    expect(SUPABASE_URL).toMatch(/^https:\/\//);
    expect(SUPABASE_KEY.length).toBeGreaterThan(10);

    anonClient = newClient();
    clientA = newClient();
    clientB = newClient();
    intruderClient = newClient();

    const [a, b, i] = await Promise.all([
      clientA.auth.signInWithPassword({ email: 'test-a@fitapp.test', password: PW }),
      clientB.auth.signInWithPassword({ email: 'test-b@fitapp.test', password: PW }),
      intruderClient.auth.signInWithPassword({ email: 'intruder@fitapp.test', password: PW }),
    ]);
    expect(a.error).toBeNull();
    expect(b.error).toBeNull();
    expect(i.error).toBeNull();
  });

  afterAll(async () => {
    // Restaurar privacidad por defecto y limpiar registros de prueba del run.
    await clientA
      .from('privacy_settings')
      .update({
        share_body: false,
        share_food: false,
        share_health_notes: false,
        share_wellbeing: true,
      })
      .eq('user_id', USER_A);
    await clientA.from('body_weights').delete().eq('user_id', USER_A);
    await clientA.from('body_measurements').delete().eq('user_id', USER_A);
    await clientA.from('checkin_food').delete().eq('user_id', USER_A);
    await clientA.from('nutrition_settings').delete().eq('user_id', USER_A);
    await clientA.from('health_notes').delete().eq('user_id', USER_A);
    await clientA.from('survey_pains').delete().eq('user_id', USER_A);
    await clientA.from('checkin_wellbeing').delete().eq('user_id', USER_A);
    await clientA.from('favorites').delete().eq('user_id', USER_A);
    await clientA.from('push_subscriptions').delete().eq('user_id', USER_A);
    await clientA.from('message_views').delete().eq('recipient_id', USER_A);
    await clientA.from('motivation_messages').delete().eq('author_id', USER_A);
    await clientA.from('weekly_plans').delete().eq('user_id', USER_A);
    await clientA.from('weekly_surveys').delete().eq('user_id', USER_A);
    await clientA.from('wildcards').delete().eq('user_id', USER_A);
    await clientA.from('workout_sessions').delete().eq('user_id', USER_A);
    await clientA.from('sport_logs').delete().eq('user_id', USER_A);
    await clientA.from('feed_events').delete().eq('actor_id', USER_A);
    await clientA.from('exercises').delete().eq('owner_id', USER_A);
    if (createdPaths.length > 0) {
      await clientA.storage.from('photos').remove(createdPaths);
    }
    await Promise.all([
      clientA.auth.signOut(),
      clientB.auth.signOut(),
      intruderClient.auth.signOut(),
    ]);
  });

  it('RLS-01: anon is blocked from all public tables and save_week_plan RPC', async () => {
    const tables: (keyof Database['public']['Tables'])[] = [
      'couples',
      'profiles',
      'privacy_settings',
      'exercises',
      'sports',
      'weekly_surveys',
      'weekly_plans',
      'body_weights',
      'checkin_food',
      'health_notes',
      'push_log',
    ];
    for (const t of tables) {
      const { error, data } = await anonClient.from(t).select('*').limit(1);
      expect(error !== null || (data ?? []).length === 0, `anon read ${t}`).toBe(true);
    }
    const rpcRes = await anonClient.rpc('save_week_plan', {
      p: { week_start: '2026-12-21', days: [] },
    });
    expect(rpcRes.error).not.toBeNull();
  });

  it('RLS-02 & RLS-03: shared tables readable by partner, blocked for intruder & spoofed writes', async () => {
    const sportRes = await clientA
      .from('sport_logs')
      .insert({
        user_id: USER_A,
        sport_id: 'fut',
        date: today,
        minutes: 60,
        effort: 6,
        met: 7.78,
        kcal: 583.5,
      })
      .select()
      .single();
    expect(sportRes.error).toBeNull();

    // Partner reads shared record.
    const bRead = await clientB.from('sport_logs').select('id, kcal').eq('id', sportRes.data!.id);
    expect(bRead.data).toHaveLength(1);
    expect(Number(bRead.data![0]!.kcal)).toBe(583.5);

    // Intruder sees 0 rows even on shared tables.
    const iRead = await intruderClient.from('sport_logs').select('id').eq('id', sportRes.data!.id);
    expect(iRead.data).toHaveLength(0);

    // Partner cannot spoof write as USER_A.
    const spoof = await clientB.from('sport_logs').insert({
      user_id: USER_A,
      sport_id: 'fut',
      date: today,
      minutes: 30,
      effort: 5,
      met: 7,
      kcal: 200,
    });
    expect(spoof.error).not.toBeNull();

    // Partner cannot delete USER_A's row.
    const bDel = await clientB.from('sport_logs').delete().eq('id', sportRes.data!.id).select();
    expect(bDel.data ?? []).toHaveLength(0);
  });

  it('RLS-04: body_weights & body_measurements private by default and retroactive switch', async () => {
    const d1 = addDaysISO(today, -2);
    const d2 = addDaysISO(today, -1);
    await clientA.from('body_weights').insert([
      { user_id: USER_A, date: d1, weight_kg: 75.5, input_value: 75.5, input_unit: 'kg' },
      { user_id: USER_A, date: d2, weight_kg: 75.2, input_value: 75.2, input_unit: 'kg' },
      { user_id: USER_A, date: today, weight_kg: 75.0, input_value: 75.0, input_unit: 'kg' },
    ]);
    await clientA.from('body_measurements').insert({
      user_id: USER_A,
      date: today,
      waist_cm: 83.4,
    });

    // Default: share_body = false -> partner gets [].
    expect((await clientB.from('body_weights').select('*').eq('user_id', USER_A)).data).toEqual([]);
    expect((await clientB.from('body_measurements').select('*').eq('user_id', USER_A)).data).toEqual([]);

    // Partner cannot flip USER_A's privacy switch.
    const tamper = await clientB
      .from('privacy_settings')
      .update({ share_body: true })
      .eq('user_id', USER_A)
      .select();
    expect(tamper.data ?? []).toHaveLength(0);

    // Owner enables share_body -> all 3 historical rows become visible.
    expect(
      (await clientA.from('privacy_settings').update({ share_body: true }).eq('user_id', USER_A)).error
    ).toBeNull();
    expect((await clientB.from('body_weights').select('*').eq('user_id', USER_A)).data).toHaveLength(3);
    expect((await clientB.from('body_measurements').select('*').eq('user_id', USER_A)).data).toHaveLength(1);

    // Owner disables share_body -> hidden again immediately.
    await clientA.from('privacy_settings').update({ share_body: false }).eq('user_id', USER_A);
    expect((await clientB.from('body_weights').select('*').eq('user_id', USER_A)).data).toEqual([]);
  });

  it('RLS-05 & RLS-06 & RLS-07: food, health & wellbeing scoped privacy cycles', async () => {
    await clientA.from('checkin_food').insert({ user_id: USER_A, date: today, preset: 'en_meta' });
    await clientA.from('nutrition_settings').insert({ user_id: USER_A, kcal_goal: 2350 });
    await clientA.from('survey_pains').insert({ user_id: USER_A, week_start: '2026-12-21', zones: ['rodillas'] });
    await clientA.from('health_notes').insert({ user_id: USER_A, date: today, note: 'SECRETO_99' });
    await clientA.from('checkin_wellbeing').insert({ user_id: USER_A, date: today, energy: 'normal', water_ml: 500 });

    // Food & health private by default; wellbeing shared by default.
    expect((await clientB.from('checkin_food').select('*').eq('user_id', USER_A)).data).toEqual([]);
    expect((await clientB.from('nutrition_settings').select('*').eq('user_id', USER_A)).data).toEqual([]);
    expect((await clientB.from('survey_pains').select('*').eq('user_id', USER_A)).data).toEqual([]);
    expect((await clientB.from('health_notes').select('*').eq('user_id', USER_A)).data).toEqual([]);
    expect((await clientB.from('checkin_wellbeing').select('*').eq('user_id', USER_A)).data).toHaveLength(1);

    // Toggle all 3 switches.
    await clientA
      .from('privacy_settings')
      .update({ share_food: true, share_health_notes: true, share_wellbeing: false })
      .eq('user_id', USER_A);
    expect((await clientB.from('checkin_food').select('*').eq('user_id', USER_A)).data).toHaveLength(1);
    expect((await clientB.from('health_notes').select('*').eq('user_id', USER_A)).data).toHaveLength(1);
    expect((await clientB.from('checkin_wellbeing').select('*').eq('user_id', USER_A)).data).toEqual([]);
  });

  it('RLS-08 & RLS-09: owner-only (P4) and server-only push_log (P6)', async () => {
    await clientA.from('favorites').insert({ user_id: USER_A, exercise_id: 'hip-thrust' });
    await clientA.from('push_subscriptions').insert({
      user_id: USER_A,
      endpoint: `https://push.test/${crypto.randomUUID()}`,
      p256dh: 'key-p256dh',
      auth: 'key-auth',
    });
    const msg = await clientA
      .from('motivation_messages')
      .insert({ couple_id: COUPLE_AB, author_id: USER_A, context: 'cualquiera', body: '¡Dale!' })
      .select()
      .single();
    await clientA.from('message_views').insert({
      recipient_id: USER_A,
      message_id: msg.data!.id,
      shown_on: today,
    });

    expect((await clientB.from('favorites').select('*').eq('user_id', USER_A)).data).toEqual([]);
    expect((await clientB.from('push_subscriptions').select('*').eq('user_id', USER_A)).data).toEqual([]);
    expect((await clientB.from('message_views').select('*').eq('recipient_id', USER_A)).data).toEqual([]);

    const plSel = await clientA.from('push_log').select('*');
    expect(plSel.error).not.toBeNull();
  });

  it('limits reactions to one per member and post, including self reactions', async () => {
    const ref_id = crypto.randomUUID();
    const first = crypto.randomUUID();
    const second = crypto.randomUUID();
    const post = { couple_id: COUPLE_AB, actor_id: USER_A, ref_id };
    const { error } = await clientA.from('feed_events').insert([
      { ...post, id: first, type: 'goal_created' }, { ...post, id: second, type: 'goal_achieved' },
    ]);
    expect(error).toBeNull();
    const toggle = (client: typeof clientA, event: string, emoji: string) =>
      client.rpc('toggle_feed_reaction', { p_event_id: event, p_emoji: emoji }).maybeSingle();
    expect((await toggle(clientA, first, '⭐')).data).toEqual({ owner_id: USER_A, active: true });
    expect((await toggle(clientB, first, '🔥')).data?.active).toBe(true);
    expect((await toggle(clientB, first, '💪')).data?.active).toBe(true);
    expect((await toggle(clientB, second, '💜')).data?.active).toBe(true);
    for (const client of [clientA, clientB]) {
      const { data } = await client.from('feed_events').select('id, reactions(user_id, emoji)').in('id', [first, second]);
      const reactions = data?.find((post) => post.id === first)?.reactions;
      expect(reactions).toHaveLength(2);
      expect(reactions).toEqual(expect.arrayContaining([{ user_id: USER_A, emoji: '⭐' }, { user_id: USER_B, emoji: '💪' }]));
      expect(data?.find((post) => post.id === second)?.reactions).toEqual([{ user_id: USER_B, emoji: '💜' }]);
    }
    const other = await toggle(intruderClient, first, '⭐');
    expect(other.error).toBeNull();
    expect(other.data).toBeNull();
    expect((await toggle(anonClient, first, '⭐')).error).not.toBeNull();
    const notMine = await clientB.from('reactions').update({ emoji: '💪' }).eq('event_id', first).eq('user_id', USER_A).select();
    expect(notMine.data).toEqual([]);
    expect((await toggle(clientB, first, '💪')).data?.active).toBe(false);
    expect((await clientB.from('reactions').select('user_id, emoji').eq('event_id', first)).data)
      .toEqual([{ user_id: USER_A, emoji: '⭐' }]);
    await clientA.from('feed_events').delete().in('id', [first, second]);
    expect((await clientB.from('reactions').select('id').in('event_id', [first, second])).data).toEqual([]);
  });

  it('RLS-10, RLS-11 & RLS-12: column grants, unique accent color & immutable library', async () => {
    // Cannot mutate couple_id on profiles.
    const colErr = await clientA
      .from('profiles')
      .update({ couple_id: '22222222-2222-4222-8222-222222222222' })
      .eq('id', USER_A);
    expect(colErr.error).not.toBeNull();

    // Cannot pick partner's accent color.
    const colorErr = await clientB.from('profiles').update({ accent_color: 'coral' }).eq('id', USER_B);
    expect(colorErr.error).not.toBeNull();

    // Cannot mutate factory exercise.
    const libUpd = await clientA
      .from('exercises')
      .update({ name: 'Hackeado' })
      .eq('id', 'sentadilla-barra')
      .select();
    expect(libUpd.data ?? []).toHaveLength(0);

    // Can create and delete own custom exercise.
    const customId = crypto.randomUUID();
    const ins = await clientA.from('exercises').insert({
      id: customId,
      owner_id: USER_A,
      library_number: null,
      name: 'Prensa inclinada custom',
      pattern: 'rodilla',
      primary_muscle: 'cuadriceps',
      min_equipment: 'gym',
      load_type: 'ext',
    });
    expect(ins.error).toBeNull();
    const bDelCustom = await clientB.from('exercises').delete().eq('id', customId).select();
    expect(bDelCustom.data ?? []).toHaveLength(0);
    expect((await clientA.from('exercises').delete().eq('id', customId)).error).toBeNull();
  });

  it('RLS-13, RLS-14 & RLS-15: nudge, wildcard & team_goals triggers', async () => {
    // Nudges limit: 3 allowed, 4th blocked; self-nudge blocked.
    const self = await clientA.from('nudges').insert({
      couple_id: COUPLE_AB,
      from_id: USER_A,
      to_id: USER_A,
      body: 'Yo',
    });
    expect(self.error).not.toBeNull();

    // Count any nudges already sent today so same-day re-runs remain idempotent.
    const startOfToday = `${today}T00:00:00-06:00`;
    const { count: existingNudges } = await clientA
      .from('nudges')
      .select('id', { count: 'exact', head: true })
      .eq('from_id', USER_A)
      .gte('created_at', startOfToday);
    const toInsert = Math.max(0, 3 - (existingNudges ?? 0));
    for (let k = 0; k < toInsert; k++) {
      const ok = await clientA.from('nudges').insert({
        couple_id: COUPLE_AB,
        from_id: USER_A,
        to_id: USER_B,
        body: `Empujón ${k + 1}`,
      });
      expect(ok.error).toBeNull();
    }
    const fourth = await clientA.from('nudges').insert({
      couple_id: COUPLE_AB,
      from_id: USER_A,
      to_id: USER_B,
      body: 'Empujón 4',
    });
    expect(fourth.error).not.toBeNull();

    // Wildcards: today-2 and tomorrow rejected.
    expect(
      (await clientA.from('wildcards').insert({ user_id: USER_A, date: addDaysISO(today, -2) })).error
    ).not.toBeNull();
    expect(
      (await clientA.from('wildcards').insert({ user_id: USER_A, date: addDaysISO(today, 1) })).error
    ).not.toBeNull();

    // Team goals active limit: max 3.
    const goalIds: string[] = [];
    for (let k = 0; k < 3; k++) {
      const g = await clientA
        .from('team_goals')
        .insert({
          couple_id: COUPLE_AB,
          created_by: USER_A,
          metric: 'sesiones',
          target: 4,
          period_start: today,
          period_end: addDaysISO(today, 7),
          reward: `Premio ${k + 1}`,
        })
        .select('id')
        .single();
      expect(g.error).toBeNull();
      goalIds.push(g.data!.id);
    }
    const fourthGoal = await clientA.from('team_goals').insert({
      couple_id: COUPLE_AB,
      created_by: USER_A,
      metric: 'sesiones',
      target: 4,
      period_start: today,
      period_end: addDaysISO(today, 7),
      reward: 'Premio 4',
    });
    expect(fourthGoal.error).not.toBeNull();

    // Archive one -> 4th becomes allowed (and archive it too to keep couple clean).
    await clientA.from('team_goals').update({ status: 'archived' }).eq('id', goalIds[0]!);
    const replacement = await clientA
      .from('team_goals')
      .insert({
        couple_id: COUPLE_AB,
        created_by: USER_A,
        metric: 'sesiones',
        target: 4,
        period_start: today,
        period_end: addDaysISO(today, 7),
        reward: 'Premio reemplazo',
      })
      .select('id')
      .single();
    expect(replacement.error).toBeNull();
    for (const id of [...goalIds.slice(1), replacement.data!.id]) {
      await clientA.from('team_goals').update({ status: 'archived' }).eq('id', id);
    }
  });

  it('RLS-16: save_week_plan enforces RLS and rolls back on invalid exercise_id', async () => {
    const spoof = await clientA.rpc('save_week_plan', {
      p: { user_id: USER_B, week_start: '2026-12-21', days: [] },
    });
    expect(spoof.error).not.toBeNull();

    const valid = await clientA.rpc('save_week_plan', {
      p: {
        week_start: '2026-12-21',
        from_date: '2026-12-21',
        generator_version: '1.0.0',
        days: [
          {
            date: '2026-12-21',
            kind: 'descanso',
            exercises: [],
            cardio_blocks: [],
          },
        ],
      },
    });
    expect(valid.error).toBeNull();

    const bad = await clientA.rpc('save_week_plan', {
      p: {
        week_start: '2026-12-21',
        from_date: '2026-12-21',
        generator_version: '1.0.0',
        days: [
          {
            date: '2026-12-21',
            kind: 'fuerza',
            template: 'FB-A',
            title: 'Full Body A',
            exercises: [
              {
                position: 1,
                exercise_id: 'no-existe-jamas',
                slot_pattern: 'rodilla',
                slot_type: 'principal',
                sets: 3,
                reps_min: 8,
                reps_max: 10,
                rest_seconds: 90,
              },
            ],
            cardio_blocks: [],
          },
        ],
      },
    });
    expect(bad.error).not.toBeNull();

    // Verify rollback kept original 'descanso' day intact.
    const day = await clientA
      .from('plan_days')
      .select('kind')
      .eq('user_id', USER_A)
      .eq('date', '2026-12-21')
      .single();
    expect(day.data?.kind).toBe('descanso');
  });

  it('RLS-17, RLS-18 & RLS-19: private photos bucket policies, signed URLs & MIME/size limits', async () => {
    const okPath = `${COUPLE_AB}/${USER_A}/2026/${crypto.randomUUID()}.jpg`;
    const tinyJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9]);

    const up = await clientA.storage.from('photos').upload(okPath, tinyJpeg, {
      contentType: 'image/jpeg',
      upsert: false,
    });
    expect(up.error).toBeNull();
    createdPaths.push(okPath);

    // Partner reads via signed URL.
    const signed = await clientB.storage.from('photos').createSignedUrl(okPath, 60);
    expect(signed.error).toBeNull();
    const res = await fetch(signed.data!.signedUrl);
    expect(res.status).toBe(200);

    // Public unsigned URL rejected.
    const pubUrl = clientB.storage.from('photos').getPublicUrl(okPath).data.publicUrl;
    const pubRes = await fetch(pubUrl);
    expect(pubRes.status).toBeGreaterThanOrEqual(400);

    // Partner cannot upload under USER_A folder or delete USER_A's photo.
    const spoofUp = await clientB.storage.from('photos').upload(
      `${COUPLE_AB}/${USER_A}/2026/${crypto.randomUUID()}.jpg`,
      tinyJpeg,
      { contentType: 'image/jpeg' }
    );
    expect(spoofUp.error).not.toBeNull();

    const bDel = await clientB.storage.from('photos').remove([okPath]);
    expect(bDel.data ?? []).toHaveLength(0);

    // Intruder cannot sign or read.
    const iSign = await intruderClient.storage.from('photos').createSignedUrl(okPath, 60);
    expect(iSign.error).not.toBeNull();

    // Size > 2 MB & disallowed MIME rejected.
    const big = new Uint8Array(2_200_000);
    big[0] = 0xff;
    big[1] = 0xd8;
    const bigUp = await clientA.storage.from('photos').upload(
      `${COUPLE_AB}/${USER_A}/2026/${crypto.randomUUID()}.jpg`,
      big,
      { contentType: 'image/jpeg' }
    );
    expect(bigUp.error).not.toBeNull();

    const svgUp = await clientA.storage.from('photos').upload(
      `${COUPLE_AB}/${USER_A}/2026/${crypto.randomUUID()}.svg`,
      new TextEncoder().encode('<svg/>'),
      { contentType: 'image/svg+xml' }
    );
    expect(svgUp.error).not.toBeNull();
  });
});
