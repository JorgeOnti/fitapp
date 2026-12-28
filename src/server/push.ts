import 'server-only';
import { sendNotification, setVapidDetails } from 'web-push';
import { isInQuietHours, localTimeHHMM } from '@/domain/dates';
import type { Database } from '@/types/database';
import { assertSafeSharedObject } from './feed';
import { getAdminSupabaseClient } from './supabase/admin';

type PushType = Database['public']['Enums']['push_type'];

export interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag: string;
  icon?: string;
  badge?: string;
}

export interface PushRecipientRecord {
  id: string;
  timezone: string;
  quietStart: string;
  quietEnd: string;
  notifyPartnerDone: boolean;
  notifyReactions: boolean;
  notifyNudges: boolean;
  notifyGoals: boolean;
  notifySurvey: boolean;
}

export interface PushSubscriptionRecord {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushStore {
  getRecipient(userId: string): Promise<PushRecipientRecord | null>;
  getSubscriptions(userId: string): Promise<PushSubscriptionRecord[]>;
  deleteSubscription(id: string): Promise<void>;
  hasRecentPush(toUser: string, type: PushType, refId: string, sinceIso: string): Promise<boolean>;
  logPush(toUser: string, type: PushType, refId: string | null, sentAtIso: string, delivered: boolean): Promise<void>;
}

export interface PushDeps {
  store: PushStore;
  send: (
    sub: { endpoint: string; keys: { p256dh: string; auth: string } },
    payload: string,
    options: { TTL: number; urgency: 'normal' | 'high' }
  ) => Promise<void>;
  now: () => Date;
}

export interface SendPushResult {
  sent: number;
  deleted: number;
  skipped?: 'no_admin' | 'no_recipient' | 'disabled_pref' | 'quiet_hours' | 'dedup_reaction' | 'dedup_survey' | 'dedup_streak' | 'no_subs';
}

function createSupabasePushStore(): PushStore | null {
  const admin = getAdminSupabaseClient();
  if (!admin) return null;

  return {
    async getRecipient(userId) {
      const { data: prof } = await admin
        .from('profiles')
        .select(
          'id, couple_id, quiet_start, quiet_end, notify_partner_done, notify_reactions, notify_nudges, notify_goals, notify_survey'
        )
        .eq('id', userId)
        .single();
      if (!prof) return null;

      const { data: couple } = await admin
        .from('couples')
        .select('timezone')
        .eq('id', prof.couple_id)
        .single();

      return {
        id: prof.id,
        timezone: couple?.timezone ?? 'America/Mexico_City',
        quietStart: prof.quiet_start.slice(0, 5),
        quietEnd: prof.quiet_end.slice(0, 5),
        notifyPartnerDone: prof.notify_partner_done,
        notifyReactions: prof.notify_reactions,
        notifyNudges: prof.notify_nudges,
        notifyGoals: prof.notify_goals,
        notifySurvey: prof.notify_survey,
      };
    },

    async getSubscriptions(userId) {
      const { data } = await admin
        .from('push_subscriptions')
        .select('id, endpoint, p256dh, auth')
        .eq('user_id', userId);
      return data ?? [];
    },

    async deleteSubscription(id) {
      await admin.from('push_subscriptions').delete().eq('id', id);
    },

    async hasRecentPush(toUser, type, refId, sinceIso) {
      const { count } = await admin
        .from('push_log')
        .select('id', { count: 'exact', head: true })
        .eq('to_user', toUser)
        .eq('type', type)
        .eq('ref_id', refId)
        .gte('sent_at', sinceIso);
      return (count ?? 0) > 0;
    },

    async logPush(toUser, type, refId, sentAtIso, delivered) {
      await admin.from('push_log').insert({
        to_user: toUser,
        type,
        ref_id: refId,
        sent_at: sentAtIso,
        delivered,
      });
    },
  };
}

let vapidConfigured = false;
function ensureVapid(): boolean {
  if (vapidConfigured) return true;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT ?? 'mailto:ontiverosc.jorge@gmail.com';
  if (!pub || !priv) return false;
  setVapidDetails(subject, pub, priv);
  vapidConfigured = true;
  return true;
}

function prefEnabled(recipient: PushRecipientRecord, type: PushType): boolean {
  switch (type) {
    case 'partner_done':
      return recipient.notifyPartnerDone;
    case 'reaction':
      return recipient.notifyReactions;
    case 'nudge':
      return recipient.notifyNudges;
    case 'goal_achieved':
      return recipient.notifyGoals;
    case 'survey_reminder':
      return recipient.notifySurvey;
    case 'streak_reminder':
      return true;
  }
}

/**
 * Push directo e inmediato para avisos que el propio usuario pidió (fin de descanso).
 * No aplica preferencias, horas de silencio ni registro en push_log.
 */
export async function sendDirectPush(
  userId: string,
  payload: PushPayload & { renotify?: boolean; requireInteraction?: boolean; vibrate?: number[] },
  options: { ttlSeconds: number } = { ttlSeconds: 60 }
): Promise<SendPushResult> {
  const store = createSupabasePushStore();
  if (!store) return { sent: 0, deleted: 0, skipped: 'no_admin' };
  const subs = await store.getSubscriptions(userId);
  if (subs.length === 0) return { sent: 0, deleted: 0, skipped: 'no_subs' };
  if (!ensureVapid()) return { sent: 0, deleted: 0, skipped: 'no_admin' };

  const bodyStr = JSON.stringify({
    ...payload,
    icon: payload.icon ?? '/icons/icon-192.png',
    badge: payload.badge ?? '/icons/icon-192.png',
  });
  let sent = 0;
  let deleted = 0;
  for (const sub of subs) {
    try {
      await sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        bodyStr,
        { TTL: options.ttlSeconds, urgency: 'high' }
      );
      sent += 1;
    } catch (err: unknown) {
      const pushErr = err as { statusCode?: number; message?: string };
      console.error('[push] direct send failed', {
        statusCode: pushErr?.statusCode ?? null,
        message: pushErr?.message ?? 'unknown',
      });
      if (pushErr?.statusCode === 404 || pushErr?.statusCode === 410) {
        await store.deleteSubscription(sub.id);
        deleted += 1;
      }
    }
  }
  return { sent, deleted };
}

export async function sendToUser(
  userId: string,
  payload: PushPayload,
  type: PushType,
  refId: string | null = null,
  deps?: PushDeps,
  options?: { ignoreQuietHours?: boolean }
): Promise<SendPushResult> {
  assertSafeSharedObject(payload, 'push_payload');

  const store = deps?.store ?? createSupabasePushStore();
  if (!store) return { sent: 0, deleted: 0, skipped: 'no_admin' };

  const now = deps?.now() ?? new Date();
  const recipient = await store.getRecipient(userId);
  if (!recipient) return { sent: 0, deleted: 0, skipped: 'no_recipient' };

  if (!options?.ignoreQuietHours && !prefEnabled(recipient, type)) {
    return { sent: 0, deleted: 0, skipped: 'disabled_pref' };
  }

  const hhmm = localTimeHHMM(now, recipient.timezone);
  if (
    !options?.ignoreQuietHours &&
    isInQuietHours(hhmm, recipient.quietStart, recipient.quietEnd)
  ) {
    return { sent: 0, deleted: 0, skipped: 'quiet_hours' };
  }

  if (type === 'reaction' && refId) {
    const tenMinAgo = new Date(now.getTime() - 10 * 60_000).toISOString();
    const recentlySent = await store.hasRecentPush(userId, 'reaction', refId, tenMinAgo);
    if (recentlySent) {
      return { sent: 0, deleted: 0, skipped: 'dedup_reaction' };
    }
  }

  if (type === 'survey_reminder' && refId) {
    const sixDaysAgo = new Date(now.getTime() - 6 * 86_400_000).toISOString();
    const alreadySent = await store.hasRecentPush(userId, 'survey_reminder', refId, sixDaysAgo);
    if (alreadySent) {
      return { sent: 0, deleted: 0, skipped: 'dedup_survey' };
    }
  }

  if (type === 'streak_reminder' && refId) {
    const fiftyMinAgo = new Date(now.getTime() - 50 * 60_000).toISOString();
    const alreadySent = await store.hasRecentPush(userId, 'streak_reminder', refId, fiftyMinAgo);
    if (alreadySent) {
      return { sent: 0, deleted: 0, skipped: 'dedup_streak' };
    }
  }

  const subs = await store.getSubscriptions(userId);
  if (subs.length === 0) return { sent: 0, deleted: 0, skipped: 'no_subs' };

  const bodyStr = JSON.stringify({
    ...payload,
    icon: payload.icon ?? '/icons/icon-192.png',
    badge: payload.badge ?? '/icons/icon-192.png',
  });
  const urgency: 'normal' | 'high' =
    type === 'nudge' || type === 'streak_reminder' ? 'high' : 'normal';
  const sender =
    deps?.send ??
    (async (sub, data, opts) => {
      if (!ensureVapid()) {
        throw new Error('VAPID keys missing');
      }
      await sendNotification(sub, data, opts);
    });

  let sent = 0;
  let deleted = 0;
  for (const sub of subs) {
    try {
      await sender(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        bodyStr,
        { TTL: 43_200, urgency }
      );
      sent += 1;
    } catch (err: unknown) {
      const pushErr = err as { statusCode?: number; message?: string; body?: string };
      console.error('[push] send failed', {
        type,
        statusCode: pushErr?.statusCode ?? null,
        message: pushErr?.message ?? 'unknown',
      });
      if (pushErr?.statusCode === 404 || pushErr?.statusCode === 410) {
        await store.deleteSubscription(sub.id);
        deleted += 1;
      }
    }
  }

  await store.logPush(userId, type, refId, now.toISOString(), sent > 0);
  return { sent, deleted };
}
