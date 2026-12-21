import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { expect, type Page } from '@playwright/test';
import { localDate, weekStartOf } from '@/domain/dates';
import type { Database } from '@/types/database';

export const USER_A_EMAIL = 'test-a@fitapp.test';
export const USER_B_EMAIL = 'test-b@fitapp.test';
export const TEST_PW = 'FitAppTest2026!';
export const USER_A_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
export const USER_B_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
export const TZ = 'America/Mexico_City';

function loadEnv(filename: string): Record<string, string> {
  const full = path.resolve(process.cwd(), filename);
  if (!fs.existsSync(full)) return {};
  const map: Record<string, string> = {};
  for (const line of fs.readFileSync(full, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq === -1) continue;
    map[t.slice(0, eq).trim()] = t.slice(eq + 1).trim();
  }
  return map;
}

export function getTestSupabase(): SupabaseClient<Database> {
  const env = { ...loadEnv('.env.test.local'), ...loadEnv('.env.local'), ...process.env };
  const url = env.TEST_SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  const key = env.TEST_SUPABASE_PUBLISHABLE_KEY ?? env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function loginAs(page: Page, email: string) {
  await page.goto('/login');
  await page.waitForLoadState('networkidle');
  const emailInput = page.locator('#email');
  const pwInput = page.locator('#password');
  await emailInput.fill(email);
  await pwInput.fill(TEST_PW);
  if ((await emailInput.inputValue()) !== email) {
    await emailInput.click();
    await emailInput.fill(email);
  }
  if ((await pwInput.inputValue()) !== TEST_PW) {
    await pwInput.click();
    await pwInput.fill(TEST_PW);
  }
  await expect(emailInput).toHaveValue(email);
  await expect(pwInput).toHaveValue(TEST_PW);
  await page.click('button[type="submit"]');
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20_000 });
}

export async function resetUserData(email: string, userId: string) {
  const client = getTestSupabase();
  const { error } = await client.auth.signInWithPassword({ email, password: TEST_PW });
  if (error) throw error;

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
  await client.from('checkin_wellbeing').delete().eq('user_id', userId);
  await client.from('checkin_food').delete().eq('user_id', userId);
  await client.from('health_notes').delete().eq('user_id', userId);
  await client.from('body_weights').delete().eq('user_id', userId);
  await client.from('body_measurements').delete().eq('user_id', userId);
  await client.from('nutrition_settings').delete().eq('user_id', userId);
  await client.from('feed_events').delete().eq('actor_id', userId);
  await client.from('profiles').update({ onboarded_at: new Date().toISOString() }).eq('id', userId);

  const today = localDate(new Date(), TZ);
  const weekStart = weekStartOf(today);
  await client.auth.signOut();
  return { today, weekStart };
}

export async function seedActivePlanForToday(email: string, userId: string) {
  const client = getTestSupabase();
  await client.auth.signInWithPassword({ email, password: TEST_PW });
  const today = localDate(new Date(), TZ);
  const weekStart = weekStartOf(today);

  const { data: surv } = await client
    .from('weekly_surveys')
    .upsert(
      {
        user_id: userId,
        week_start: weekStart,
        available_days: [1, 2, 3, 4, 5, 6, 7],
        equipment: 'gym',
        duration_min: 60,
        sports: [],
        focus: 'hipertrofia',
        auto_generated: false,
      },
      { onConflict: 'user_id,week_start' }
    )
    .select('id')
    .single();

  const { data: plan } = await client
    .from('weekly_plans')
    .upsert(
      {
        user_id: userId,
        week_start: weekStart,
        survey_id: surv?.id ?? null,
        generator_version: '1.0.0',
      },
      { onConflict: 'user_id,week_start' }
    )
    .select('id')
    .single();

  const { data: day } = await client
    .from('plan_days')
    .upsert(
      {
        plan_id: plan!.id,
        user_id: userId,
        date: today,
        kind: 'fuerza',
        template: 'FB-A',
        title: 'Full Body A',
        estimated_minutes: 45,
      },
      { onConflict: 'user_id,date' }
    )
    .select('id')
    .single();

  await client.from('plan_exercises').delete().eq('plan_day_id', day!.id);
  await client.from('plan_exercises').insert({
    plan_day_id: day!.id,
    user_id: userId,
    position: 1,
    exercise_id: 'press-banca-barra',
    slot_pattern: 'empuje_h',
    slot_type: 'principal',
    sets: 3,
    reps_min: 8,
    reps_max: 12,
    rest_seconds: 120,
  });

  await client.auth.signOut();
  return { today, weekStart, planDayId: day!.id };
}
