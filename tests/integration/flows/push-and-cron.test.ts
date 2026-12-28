import { describe, expect, it } from 'vitest';
import { runStreakReminderJob } from '@/app/api/cron/streak-reminder/route';
import { runSurveyReminderJob } from '@/app/api/cron/survey-reminder/route';
import { sendToUser, type PushDeps, type PushRecipientRecord, type PushSubscriptionRecord } from '@/server/push';

interface MemoryPushState {
  recipient: PushRecipientRecord;
  subs: PushSubscriptionRecord[];
  logs: { toUser: string; type: string; refId: string | null; sentAtIso: string; delivered: boolean }[];
  sentCalls: { endpoint: string; payload: string; urgency: string }[];
  failStatusCode?: number;
}

function makeDeps(state: MemoryPushState, nowIso: string): PushDeps {
  return {
    now: () => new Date(nowIso),
    store: {
      async getRecipient() {
        return state.recipient;
      },
      async getSubscriptions() {
        return [...state.subs];
      },
      async deleteSubscription(id) {
        state.subs = state.subs.filter((s) => s.id !== id);
      },
      async hasRecentPush(toUser, type, refId, sinceIso) {
        return state.logs.some(
          (l) => l.toUser === toUser && l.type === type && l.refId === refId && l.sentAtIso >= sinceIso
        );
      },
      async logPush(toUser, type, refId, sentAtIso, delivered) {
        state.logs.push({ toUser, type, refId, sentAtIso, delivered });
      },
    },
    async send(sub, payload, options) {
      if (state.failStatusCode) {
        const err = Object.assign(new Error('Push error'), { statusCode: state.failStatusCode });
        throw err;
      }
      state.sentCalls.push({ endpoint: sub.endpoint, payload, urgency: options.urgency });
    },
  };
}

function baseState(): MemoryPushState {
  return {
    recipient: {
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      timezone: 'America/Mexico_City',
      quietStart: '22:00',
      quietEnd: '07:00',
      notifyPartnerDone: true,
      notifyReactions: true,
      notifyNudges: true,
      notifyGoals: true,
      notifySurvey: true,
    },
    subs: [
      { id: 'sub-1', endpoint: 'https://push.example/1', p256dh: 'k1', auth: 'a1' },
    ],
    logs: [],
    sentCalls: [],
  };
}

describe('IT-PUSH-01: Web Push rules & weekly cron', () => {
  it('envía push partner_done a las 14:00 local sin datos privados', async () => {
    const state = baseState();
    // 14:00 CST (UTC-6) = 20:00Z
    const deps = makeDeps(state, '2026-12-20T20:00:00Z');
    const res = await sendToUser(
      state.recipient.id,
      { title: '💪 A terminó Pierna A', body: '48 min · 1 PR', url: '/pareja', tag: 'partner_done:1' },
      'partner_done',
      '11111111-1111-4111-8111-111111111111',
      deps
    );
    expect(res.sent).toBe(1);
    expect(state.sentCalls.length).toBe(1);
    expect(state.sentCalls[0]!.payload).not.toContain('weight_kg');
  });

  it('omite push en horas silenciosas (23:15 local)', async () => {
    const state = baseState();
    // 23:15 CST (UTC-6) = 05:15Z del día siguiente
    const deps = makeDeps(state, '2026-12-21T05:15:00Z');
    const res = await sendToUser(
      state.recipient.id,
      { title: 'Tarde', body: 'Test', url: '/pareja', tag: 'partner_done:2' },
      'partner_done',
      null,
      deps
    );
    expect(res.sent).toBe(0);
    expect(res.skipped).toBe('quiet_hours');
    expect(state.sentCalls.length).toBe(0);
  });

  it('deduplica 3 reacciones al mismo entreno dentro de 10 min en 1 solo push', async () => {
    const state = baseState();
    const targetId = '22222222-2222-4222-8222-222222222222';

    const r1 = await sendToUser(
      state.recipient.id,
      { title: 'Reacción 🔥', body: 'Ver', url: '/pareja', tag: `r:${targetId}` },
      'reaction',
      targetId,
      makeDeps(state, '2026-12-20T20:00:00Z')
    );
    const r2 = await sendToUser(
      state.recipient.id,
      { title: 'Reacción ❤️', body: 'Ver', url: '/pareja', tag: `r:${targetId}` },
      'reaction',
      targetId,
      makeDeps(state, '2026-12-20T20:01:00Z')
    );
    const r3 = await sendToUser(
      state.recipient.id,
      { title: 'Reacción 👏', body: 'Ver', url: '/pareja', tag: `r:${targetId}` },
      'reaction',
      targetId,
      makeDeps(state, '2026-12-20T20:02:00Z')
    );
    expect(r1.sent).toBe(1);
    expect(r2.skipped).toBe('dedup_reaction');
    expect(r3.skipped).toBe('dedup_reaction');
    expect(state.sentCalls.length).toBe(1);
  });

  it('borra suscripción automáticamente ante respuesta 410', async () => {
    const state = baseState();
    state.failStatusCode = 410;
    const res = await sendToUser(
      state.recipient.id,
      { title: 'Empujón', body: 'Vamos', url: '/', tag: 'nudge:1' },
      'nudge',
      null,
      makeDeps(state, '2026-12-20T20:00:00Z')
    );
    expect(res.sent).toBe(0);
    expect(res.deleted).toBe(1);
    expect(state.subs.length).toBe(0);
  });

  it('POST /api/cron/survey-reminder exige Bearer CRON_SECRET y no duplica', async () => {
    const unauth = await runSurveyReminderJob(
      new Request('https://fitapp.local/api/cron/survey-reminder', { method: 'POST' }),
      { cronSecret: 'secret-123' }
    );
    expect(unauth.status).toBe(401);

    const state = baseState();
    const deps = {
      cronSecret: 'secret-123',
      now: () => new Date('2026-12-21T01:00:00Z'), // Domingo 19:00 CST
      listCandidates: async () => [{ userId: state.recipient.id, nextWeekStart: '2026-12-21' }],
      pushDeps: makeDeps(state, '2026-12-21T01:00:00Z'),
    };

    const run1 = await runSurveyReminderJob(
      new Request('https://fitapp.local/api/cron/survey-reminder', {
        method: 'POST',
        headers: { authorization: 'Bearer secret-123' },
      }),
      deps
    );
    const run2 = await runSurveyReminderJob(
      new Request('https://fitapp.local/api/cron/survey-reminder', {
        method: 'POST',
        headers: { authorization: 'Bearer secret-123' },
      }),
      deps
    );
    expect(run1.status).toBe(200);
    expect(run1.body.sent).toBe(1);
    expect(run2.status).toBe(200);
    expect(run2.body.sent).toBe(0);
  });

  it('POST /api/cron/streak-reminder exige Bearer CRON_SECRET, deduplica por hora y vuelve a avisar la siguiente hora', async () => {
    const unauth = await runStreakReminderJob(
      new Request('https://fitapp.local/api/cron/streak-reminder', { method: 'POST' }),
      { cronSecret: 'secret-123' }
    );
    expect(unauth.status).toBe(401);

    const state = baseState();
    const makeReq = () =>
      new Request('https://fitapp.local/api/cron/streak-reminder', {
        method: 'POST',
        headers: { authorization: 'Bearer secret-123' },
      });

    // 19:00 CST = 01:00Z del día siguiente
    const run19a = await runStreakReminderJob(makeReq(), {
      cronSecret: 'secret-123',
      now: () => new Date('2026-12-28T01:00:00Z'),
      listCandidates: async () => [
        {
          userId: state.recipient.id,
          date: '2026-12-27',
          hourLocal: 19,
          reason: 'rest_visit',
          myStreak: 6,
          coupleStreak: 6,
        },
      ],
      pushDeps: makeDeps(state, '2026-12-28T01:00:00Z'),
    });
    const run19b = await runStreakReminderJob(makeReq(), {
      cronSecret: 'secret-123',
      now: () => new Date('2026-12-28T01:15:00Z'),
      listCandidates: async () => [
        {
          userId: state.recipient.id,
          date: '2026-12-27',
          hourLocal: 19,
          reason: 'rest_visit',
          myStreak: 6,
          coupleStreak: 6,
        },
      ],
      pushDeps: makeDeps(state, '2026-12-28T01:15:00Z'),
    });
    // 20:00 CST = 02:00Z
    const run20 = await runStreakReminderJob(makeReq(), {
      cronSecret: 'secret-123',
      now: () => new Date('2026-12-28T02:00:00Z'),
      listCandidates: async () => [
        {
          userId: state.recipient.id,
          date: '2026-12-27',
          hourLocal: 20,
          reason: 'workout',
          myStreak: 6,
          coupleStreak: 6,
        },
      ],
      pushDeps: makeDeps(state, '2026-12-28T02:00:00Z'),
    });

    expect(run19a.status).toBe(200);
    expect(run19a.body.sent).toBe(1);
    expect(run19b.status).toBe(200);
    expect(run19b.body.sent).toBe(0);
    expect(run20.status).toBe(200);
    expect(run20.body.sent).toBe(1);
    expect(state.sentCalls).toHaveLength(2);
  });
});
