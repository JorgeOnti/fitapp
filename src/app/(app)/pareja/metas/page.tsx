import Link from 'next/link';
import { redirect } from 'next/navigation';
import { GoalActions } from '@/components/couple/GoalActions';
import { EmptyState } from '@/components/ui/EmptyState';
import { getGoals } from '@/server/queries/couple';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext } from '@/server/context';

export default async function GoalsPage() {
  const ctx = await getDefaultServerContext();
  const authRes = await requireUser(ctx);
  if (!authRes.ok) redirect('/login');
  const auth = authRes.data;
  const goals = await getGoals(ctx);
  if (!goals) redirect('/login');

  return (
    <main className="space-y-4">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold font-heading">Metas en equipo</h1>
        <Link
          href="/pareja/metas/nueva"
          className="min-h-[44px] px-4 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] font-bold text-sm inline-flex items-center"
        >
          ＋ Nueva
        </Link>
      </header>

      {goals.length === 0 ? (
        <EmptyState emoji="🏆" title="Sin metas todavía" description="Creen una meta juntos con un premio real." />
      ) : (
        <div className="space-y-3">
          {goals.map((g) => {
            const pct = Math.min(100, Math.round((g.progress.current / Number(g.target)) * 100));
            return (
              <section
                key={g.id}
                className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-bold text-base">{g.reward}</h2>
                    <p className="text-xs text-[var(--text-muted)]">
                      {g.metric.replaceAll('_', ' ')} · {g.period_start} → {g.period_end}
                    </p>
                  </div>
                  <span className="text-sm font-extrabold tabular-nums">
                    {g.progress.current}/{Number(g.target)}
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-[var(--surface-2)] overflow-hidden">
                  <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${pct}%` }} />
                </div>
                <div className="flex items-center justify-between text-xs text-[var(--text-muted)] tabular-nums">
                  <span>Estado: {g.status}</span>
                  <span>
                    Tú: {g.progress.byUser[auth.userId] ?? 0} · Pareja:{' '}
                    {auth.partner ? (g.progress.byUser[auth.partner.id] ?? 0) : 0}
                  </span>
                </div>
                <GoalActions goalId={g.id} status={g.status} />
              </section>
            );
          })}
        </div>
      )}
    </main>
  );
}
