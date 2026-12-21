import 'server-only';
import { localDate } from '@/domain/dates';
import { goalProgress, type GoalActivityRecord, type GoalProgressResult } from '@/domain/goals';
import type { Tables } from '@/types/database';
import { requireUser } from '../auth';
import { getDefaultServerContext, type ServerContext } from '../context';
import { loadSharedStreakSummary } from '../services/goals';

export interface FeedEventView extends Tables<'feed_events'> {
  actor: {
    id: string;
    displayName: string;
    avatarEmoji: string;
    accentColor: Tables<'profiles'>['accent_color'];
  };
  photoUrl: string | null;
  reactions: Tables<'reactions'>[];
}

export interface FeedPage {
  items: FeedEventView[];
  nextCursor: string | null;
}

export async function getFeed(
  cursor?: string | null,
  ctxOverride?: ServerContext
): Promise<FeedPage | null> {
  const ctx = ctxOverride ?? (await getDefaultServerContext());
  const authRes = await requireUser(ctx);
  if (!authRes.ok) return null;
  const auth = authRes.data;

  const pageSize = 20;
  let query = ctx.supabase
    .from('feed_events')
    .select('*')
    .eq('couple_id', auth.couple.id)
    .order('created_at', { ascending: false })
    .limit(pageSize + 1);

  if (cursor) {
    query = query.lt('created_at', cursor);
  }

  const { data: rows } = await query;
  const events = rows ?? [];
  const hasMore = events.length > pageSize;
  const slice = hasMore ? events.slice(0, pageSize) : events;
  if (slice.length === 0) return { items: [], nextCursor: null };

  const refIds = slice.map((e) => e.ref_id).filter((id): id is string => Boolean(id));
  const sessIds = slice.filter((e) => e.type === 'session_completed' && e.ref_id).map((e) => e.ref_id!);
  const sportIds = slice.filter((e) => e.type === 'sport_logged' && e.ref_id).map((e) => e.ref_id!);
  const cardioIds = slice.filter((e) => e.type === 'cardio_logged' && e.ref_id).map((e) => e.ref_id!);

  const [reactRes, sessPhotosRes, sportPhotosRes, cardioPhotosRes] = await Promise.all([
    refIds.length > 0
      ? ctx.supabase.from('reactions').select('*').in('target_id', refIds)
      : Promise.resolve({ data: [] as Tables<'reactions'>[] }),
    sessIds.length > 0
      ? ctx.supabase.from('workout_sessions').select('id, photo_path').in('id', sessIds)
      : Promise.resolve({ data: [] as { id: string; photo_path: string | null }[] }),
    sportIds.length > 0
      ? ctx.supabase.from('sport_logs').select('id, photo_path').in('id', sportIds)
      : Promise.resolve({ data: [] as { id: string; photo_path: string | null }[] }),
    cardioIds.length > 0
      ? ctx.supabase.from('cardio_logs').select('id, photo_path').in('id', cardioIds)
      : Promise.resolve({ data: [] as { id: string; photo_path: string | null }[] }),
  ]);

  const photoPathByRef = new Map<string, string>();
  for (const r of sessPhotosRes.data ?? []) if (r.photo_path) photoPathByRef.set(r.id, r.photo_path);
  for (const r of sportPhotosRes.data ?? []) if (r.photo_path) photoPathByRef.set(r.id, r.photo_path);
  for (const r of cardioPhotosRes.data ?? []) if (r.photo_path) photoPathByRef.set(r.id, r.photo_path);

  const uniquePaths = Array.from(new Set(photoPathByRef.values()));
  const signedByPath = new Map<string, string>();
  if (uniquePaths.length > 0) {
    const { data: signed } = await ctx.supabase.storage
      .from('photos')
      .createSignedUrls(uniquePaths, 3600);
    for (const s of signed ?? []) {
      if (s.path && s.signedUrl) signedByPath.set(s.path, s.signedUrl);
    }
  }

  const reactionsByTarget = new Map<string, Tables<'reactions'>[]>();
  for (const r of reactRes.data ?? []) {
    const arr = reactionsByTarget.get(r.target_id) ?? [];
    arr.push(r);
    reactionsByTarget.set(r.target_id, arr);
  }

  const actorMap = new Map<string, FeedEventView['actor']>();
  actorMap.set(auth.profile.id, {
    id: auth.profile.id,
    displayName: auth.profile.display_name,
    avatarEmoji: auth.profile.avatar_emoji,
    accentColor: auth.profile.accent_color,
  });
  if (auth.partner) {
    actorMap.set(auth.partner.id, {
      id: auth.partner.id,
      displayName: auth.partner.display_name,
      avatarEmoji: auth.partner.avatar_emoji,
      accentColor: auth.partner.accent_color,
    });
  }

  const items: FeedEventView[] = slice.map((e) => {
    const path = e.ref_id ? photoPathByRef.get(e.ref_id) : undefined;
    return {
      ...e,
      actor: actorMap.get(e.actor_id) ?? {
        id: e.actor_id,
        displayName: 'Pareja',
        avatarEmoji: '🙂',
        accentColor: 'coral',
      },
      photoUrl: path ? (signedByPath.get(path) ?? null) : null,
      reactions: e.ref_id ? (reactionsByTarget.get(e.ref_id) ?? []) : [],
    };
  });

  return {
    items,
    nextCursor: hasMore ? slice[slice.length - 1]!.created_at : null,
  };
}

export interface GoalView extends Tables<'team_goals'> {
  progress: GoalProgressResult;
}

export async function getGoals(ctxOverride?: ServerContext): Promise<GoalView[] | null> {
  const ctx = ctxOverride ?? (await getDefaultServerContext());
  const authRes = await requireUser(ctx);
  if (!authRes.ok) return null;
  const auth = authRes.data;

  const today = localDate(ctx.now(), auth.couple.timezone);
  const memberIds = auth.partner ? [auth.userId, auth.partner.id] : [auth.userId];
  const partnerId = auth.partner?.id ?? auth.userId;

  const [goalsRes, sessRes, sportRes, cardioRes, propRes, streakInfo] = await Promise.all([
    ctx.supabase
      .from('team_goals')
      .select('*')
      .eq('couple_id', auth.couple.id)
      .order('created_at', { ascending: false }),
    ctx.supabase
      .from('workout_sessions')
      .select('user_id, date, active_minutes')
      .in('user_id', memberIds)
      .in('status', ['completed', 'auto_closed']),
    ctx.supabase.from('sport_logs').select('user_id, date, minutes').in('user_id', memberIds),
    ctx.supabase
      .from('cardio_logs')
      .select('user_id, date, minutes, distance_km')
      .in('user_id', memberIds),
    ctx.supabase
      .from('shared_day_proposals')
      .select('date')
      .eq('couple_id', auth.couple.id)
      .eq('status', 'accepted'),
    loadSharedStreakSummary(ctx, auth, today),
  ]);

  const acceptedDates = new Set((propRes.data ?? []).map((p) => p.date));
  const activities: GoalActivityRecord[] = [];
  for (const s of sessRes.data ?? []) {
    activities.push({
      userId: s.user_id,
      date: s.date,
      kind: 'strength',
      minutes: s.active_minutes ?? 0,
      distanceKm: 0,
      isActiveDay: true,
      isSharedDayAccepted: acceptedDates.has(s.date),
    });
  }
  for (const sl of sportRes.data ?? []) {
    activities.push({
      userId: sl.user_id,
      date: sl.date,
      kind: 'sport',
      minutes: sl.minutes,
      distanceKm: 0,
      isActiveDay: sl.minutes >= 15,
      isSharedDayAccepted: acceptedDates.has(sl.date),
    });
  }
  for (const cl of cardioRes.data ?? []) {
    activities.push({
      userId: cl.user_id,
      date: cl.date,
      kind: 'cardio',
      minutes: cl.minutes,
      distanceKm: cl.distance_km !== null ? Number(cl.distance_km) : 0,
      isActiveDay: cl.minutes >= 15,
      isSharedDayAccepted: acceptedDates.has(cl.date),
    });
  }

  return (goalsRes.data ?? []).map((g) => ({
    ...g,
    progress: goalProgress(
      {
        metric: g.metric,
        target: Number(g.target),
        periodStart: g.period_start,
        periodEnd: g.period_end,
      },
      activities,
      auth.userId,
      partnerId,
      streakInfo.sharedCurrent
    ),
  }));
}
