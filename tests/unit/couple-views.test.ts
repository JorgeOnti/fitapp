import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PartnerDataRows } from '@/components/couple/PartnerDataRows';
import { ReactionBar } from '@/components/ui/ReactionBar';
import { requireUser, type AuthenticatedContext, type PrivacyRow } from '@/server/auth';
import type { ServerContext } from '@/server/context';
import { loadPartnerData } from '@/server/queries/partner';
import { completeOnboardingService, updatePrivacyService } from '@/server/services/profile';
import { toggleReactionService } from '@/server/services/social';

vi.mock('@/server/actions/daily-social', () => ({ toggleReaction: vi.fn() }));
vi.mock('@/server/auth', () => ({ requireUser: vi.fn() }));

const today = '2026-12-22';
const shared: PrivacyRow = {
  user_id: 'b', share_body: true, share_health_notes: true, share_wellbeing: true, share_food: true,
  updated_at: '2026-12-21T19:00:00Z',
};
const hidden = { ...shared, share_body: false, share_health_notes: false, share_wellbeing: false, share_food: false };
const auth = {
  userId: 'a', profile: { display_name: 'Ana' }, partner: { id: 'b' }, partnerPrivacy: shared,
} as AuthenticatedContext;

function context(db: object): ServerContext {
  return {
    supabase: db as ServerContext['supabase'], now: () => new Date('2026-12-22T18:00:00Z'),
    revalidate: vi.fn(), scheduleAfter: vi.fn(),
  };
}

function partnerDb(rows: Record<string, unknown> = {}) {
  const filters = vi.fn();
  const from = vi.fn((table: string) => {
    const query = {
      select: () => query,
      eq: (key: string, value: string) => { filters(table, key, value); return query; },
      lte: () => query,
      order: () => query,
      limit: () => query,
      maybeSingle: async () => ({ data: rows[table] ?? null, error: null }),
    };
    return query;
  });
  return { ctx: context({ from }), from, filters };
}

beforeEach(() => {
  vi.mocked(requireUser).mockResolvedValue({ ok: true, data: auth });
});

describe('Partner privacy', () => {
  it('never queries hidden scopes or trusts a different owner’s permissions', async () => {
    const { ctx, from } = partnerDb();
    expect(await loadPartnerData(ctx, { ...auth, partner: null }, today, 'couple')).toBeNull();
    const lock = { locked: true, data: null };
    for (const partnerPrivacy of [null, hidden, { ...shared, user_id: 'a' }]) {
      const data = await loadPartnerData(ctx, { ...auth, partnerPrivacy }, today, 'couple');
      expect(data).toEqual({
        wellbeing: lock, food: lock, healthNote: lock, details: { body: lock, kcalGoal: lock, pains: lock },
      });
      expect(renderToStaticMarkup(createElement(PartnerDataRows, { data: data!, unit: 'kg' }))).toContain('Privado');
    }
    expect(from).not.toHaveBeenCalled();
  });

  it('distinguishes shared but empty data from private data, even with mixed switches', async () => {
    const { ctx, from } = partnerDb();
    const partnerPrivacy = { ...hidden, share_food: true };
    const data = await loadPartnerData(ctx, { ...auth, partnerPrivacy }, today, 'couple');
    expect(from.mock.calls.map(([table]) => table).sort()).toEqual(['checkin_food', 'nutrition_settings']);
    expect(data?.food).toEqual({ locked: false, data: null });
    expect(data?.details?.kcalGoal).toEqual({ locked: false, data: null });
    const html = renderToStaticMarkup(createElement(PartnerDataRows, { data: data!, unit: 'kg' }));
    expect(html).toContain('Sin registro');
    expect(html).toContain('Privado');
  });

  it('renders shared values in viewer units and limits Hoy to the current check-in', async () => {
    const { ctx, from, filters } = partnerDb({
      checkin_wellbeing: { water_ml: 750, sleep: 'h7_8' }, checkin_food: { preset: 'en_meta' },
      health_notes: { note: 'Descansar' }, survey_pains: { zones: ['munecas'] },
      body_weights: { weight_kg: 100, input_value: 100, input_unit: 'kg', date: today },
      body_measurements: { waist_cm: 81.3, date: today }, nutrition_settings: { kcal_goal: 2150 },
    });
    const home = await loadPartnerData(ctx, auth, today, 'today');
    expect(home?.details).toBeNull();
    expect(from).toHaveBeenCalledTimes(3);
    const data = await loadPartnerData(ctx, auth, today, 'couple');
    for (const [table] of from.mock.calls) expect(filters).toHaveBeenCalledWith(table, 'user_id', 'b');
    expect(filters).toHaveBeenCalledWith('survey_pains', 'week_start', '2026-12-21');
    const html = renderToStaticMarkup(createElement(PartnerDataRows, { data: data!, unit: 'lb' }));
    expect(html).not.toContain('Privado');
    for (const label of ['750 ml', '7–8 h', 'En meta', '2150 kcal', 'Descansar', 'Muñecas', '220 lb', '32 in']) {
      expect(html).toContain(label);
    }
  });

  it('does not confirm an unsuccessful privacy update', async () => {
    const query = {
      update: () => query, eq: () => query, select: () => query,
      single: async () => ({ data: null, error: { code: 'PGRST116' } }),
    };
    const ctx = context({ from: () => query });
    const result = await updatePrivacyService(ctx, {
      shareBody: true, shareFood: true, shareHealthNotes: true, shareWellbeing: true,
    });
    expect(result).toMatchObject({ ok: false, error: { code: 'INTERNAL' } });
    expect(ctx.revalidate).not.toHaveBeenCalled();
  });

  it('does not store weight or finish onboarding before privacy is confirmed', async () => {
    const profileWrite = vi.fn(() => ({ eq: async () => ({ error: null }) }));
    const privacy = {
      update: () => privacy, eq: () => privacy, select: () => privacy,
      single: async () => ({ data: null, error: { code: 'PGRST116' } }),
    };
    const from = vi.fn((table: string) => table === 'profiles' ? { update: profileWrite } : privacy);
    const ctx = context({ from });
    const result = await completeOnboardingService(ctx, {
      displayName: 'Ana', accentColor: 'coral', avatarEmoji: '🦊', weightUnit: 'kg', weightValue: 70,
      privacy: { shareBody: false, shareFood: true, shareHealthNotes: false, shareWellbeing: true },
    });
    expect(result).toMatchObject({ ok: false, error: { code: 'INTERNAL' } });
    expect(from).not.toHaveBeenCalledWith('body_weights');
    expect(profileWrite).not.toHaveBeenCalledWith(expect.objectContaining({ onboarded_at: expect.any(String) }));
    expect(ctx.revalidate).not.toHaveBeenCalled();
  });
});

describe('Post reactions', () => {
  const eventId = '11111111-1111-4111-8111-111111111111';

  it('shows custom emoji for both members and attributes matching reactions separately', () => {
    const render = (emoji: string) => renderToStaticMarkup(createElement(ReactionBar, {
      eventId, myUserId: 'a', partnerName: 'Sofi', options: [{ emoji: '🔥' }],
      reactions: [{ user_id: 'b', emoji }, { user_id: 'a', emoji: '⭐' }],
    }));
    const html = render('💜');
    expect(html).toContain('Tú: ⭐');
    expect(html).toContain('Sofi: 💜');
    expect(html).toContain('Quitar reacción ⭐');
    expect(render('⭐')).toContain('>2</span>');
  });

  it('notifies only for an active reaction on the partner’s post', async () => {
    for (const [owner_id, active, pushes] of [['a', true, 0], ['b', true, 1], ['b', false, 0]] as const) {
      const rpc = vi.fn(() => ({ maybeSingle: async () => ({ data: { owner_id, active }, error: null }) }));
      const ctx = context({ rpc });
      const result = await toggleReactionService(ctx, { eventId, emoji: '🔥' });
      expect(result).toEqual({ ok: true, data: { active } });
      expect(rpc).toHaveBeenCalledWith('toggle_feed_reaction', { p_event_id: eventId, p_emoji: '🔥' });
      expect(ctx.scheduleAfter).toHaveBeenCalledTimes(pushes);
      expect(ctx.revalidate).toHaveBeenCalledWith('/pareja');
    }
  });

  it('rejects invalid input and does not announce an unavailable or failed reaction', async () => {
    const maybeSingle = vi.fn().mockResolvedValueOnce({ data: null, error: null }).mockResolvedValueOnce({ error: {} });
    const ctx = context({ rpc: () => ({ maybeSingle }) });
    for (const [emoji, code] of [[' ', 'VALIDATION'], ['💪', 'NOT_FOUND'], ['💪', 'INTERNAL']] as const) {
      expect(await toggleReactionService(ctx, { eventId, emoji })).toMatchObject({ ok: false, error: { code } });
    }
    expect(ctx.revalidate).not.toHaveBeenCalled();
    expect(ctx.scheduleAfter).not.toHaveBeenCalled();
  });
});