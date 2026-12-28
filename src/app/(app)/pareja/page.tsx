import Link from 'next/link';
import { redirect } from 'next/navigation';
import { NudgeButton } from '@/components/couple/NudgeButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { PartnerAvatar } from '@/components/ui/PartnerAvatar';
import { PrivacyLock } from '@/components/ui/PrivacyLock';
import { ReactionBar } from '@/components/ui/ReactionBar';
import { StreakFlame } from '@/components/ui/StreakFlame';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext } from '@/server/context';
import { getFeed, getGoals } from '@/server/queries/couple';
import { getStreaks } from '@/server/queries/stats';
import type { Database } from '@/types/database';

type ReactionTarget = Database['public']['Enums']['reaction_target'];

function feedToTarget(type: Database['public']['Enums']['feed_type']): ReactionTarget | null {
  switch (type) {
    case 'session_completed': return 'session';
    case 'sport_logged': return 'sport';
    case 'cardio_logged': return 'cardio';
    case 'pr': return 'pr';
    case 'goal_created':
    case 'goal_achieved': return 'goal';
    default: return null;
  }
}

export default async function CouplePage() {
  const ctx = await getDefaultServerContext();
  const authRes = await requireUser(ctx);
  if (!authRes.ok) redirect('/login');
  const auth = authRes.data;

  const [feed, goals, streaks] = await Promise.all([
    getFeed(null, ctx),
    getGoals(ctx),
    getStreaks(ctx),
  ]);

  const activeGoals = (goals ?? []).filter((g) => g.status === 'active');
  const reactionsConfig = Array.isArray(auth.profile.reactions)
    ? (auth.profile.reactions as { emoji: string; label?: string }[])
    : undefined;

  return (
    <main className="space-y-4">
      <header className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold font-heading">{auth.couple.name}</h1>
          <p className="text-xs text-[var(--text-muted)]">
            {auth.partner ? `Con ${auth.partner.display_name}` : 'Esperando pareja'}
          </p>
        </div>
        {streaks ? <StreakFlame count={streaks.sharedCurrent} shared /> : null}
      </header>

      <div className="flex items-center justify-between gap-2">
        <NudgeButton />
        <Link
          href="/pareja/metas"
          prefetch={true}
          className="min-h-[44px] px-4 rounded-full bg-[var(--surface-2)] border border-[var(--border)] inline-flex items-center text-sm font-semibold"
        >
          🏆 Metas ({activeGoals.length})
        </Link>
      </div>

      {activeGoals.length > 0 ? (
        <section className="space-y-2">
          {activeGoals.slice(0, 2).map((g) => {
            const pct = Math.min(100, Math.round((g.progress.current / Number(g.target)) * 100));
            return (
              <Link
                key={g.id}
                href="/pareja/metas"
                className="block rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-2"
              >
                <div className="flex justify-between text-sm font-bold">
                  <span>{g.reward}</span>
                  <span className="tabular-nums">
                    {g.progress.current}/{Number(g.target)}
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-[var(--surface-2)] overflow-hidden">
                  <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${pct}%` }} />
                </div>
              </Link>
            );
          })}
        </section>
      ) : null}

      <div className="flex items-center justify-between text-xs text-[var(--text-muted)] px-1">
        <span>Datos privados de tu pareja</span>
        <PrivacyLock label="Privado" />
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-bold">Actividad reciente</h2>
        {(feed?.items ?? []).length === 0 ? (
          <EmptyState emoji="💞" title="Aún no hay actividad" description="Completen un entreno o deporte para llenar el feed." />
        ) : (
          (feed?.items ?? []).map((ev, idx) => {
            const payload = (ev.payload ?? {}) as Record<string, unknown>;
            const target = feedToTarget(ev.type);
            return (
              <article
                key={ev.id}
                className="cv-auto rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-2.5"
              >
                <div className="flex items-center gap-2.5">
                  <PartnerAvatar
                    emoji={ev.actor.avatarEmoji}
                    photoUrl={ev.actor.avatarUrl}
                    color={ev.actor.accentColor}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate">
                      {ev.actor.displayName}{' '}
                      <span className="font-normal text-[var(--text-muted)]">
                        {ev.type === 'session_completed'
                          ? `terminó ${String(payload.title ?? 'entreno')}`
                          : ev.type === 'sport_logged'
                            ? `registró ${String(payload.sport_emoji ?? '')} ${String(payload.sport_name ?? 'deporte')}`
                            : ev.type === 'cardio_logged'
                              ? `hizo cardio (${String(payload.cardio_type ?? '')})`
                              : ev.type === 'wildcard_used'
                                ? 'se tomó un día off 🛋️'
                                : ev.type === 'goal_achieved'
                                  ? `logró meta: ${String(payload.reward ?? '')}`
                                  : ev.type === 'goal_created'
                                    ? `creó meta: ${String(payload.reward ?? '')}`
                                    : String(payload.label ?? ev.type)}
                      </span>
                    </p>
                    <p className="text-xs text-[var(--text-muted)] tabular-nums">
                      {payload.active_minutes ? `${payload.active_minutes} min` : ''}
                      {payload.minutes ? `${payload.minutes} min` : ''}
                      {payload.kcal ? ` · ≈${payload.kcal} kcal` : ''}
                    </p>
                  </div>
                </div>

                {ev.photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={ev.photoUrl}
                    alt="Foto del entreno"
                    loading={idx === 0 ? 'eager' : 'lazy'}
                    fetchPriority={idx === 0 ? 'high' : 'low'}
                    decoding="async"
                    className="w-full rounded-2xl object-cover max-h-72"
                  />
                ) : null}

                {target && ev.ref_id && ev.actor.id !== auth.userId ? (
                  <ReactionBar
                    targetType={target}
                    targetId={ev.ref_id}
                    myUserId={auth.userId}
                    initialReactions={ev.reactions}
                    options={reactionsConfig}
                  />
                ) : null}
              </article>
            );
          })
        )}
      </section>
    </main>
  );
}
