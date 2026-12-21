import { redirect } from 'next/navigation';
import { localDate } from '@/domain/dates';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext } from '@/server/context';
import { getMuscleBalance } from '@/server/queries/stats';

export default async function BalancePage() {
  const ctx = await getDefaultServerContext();
  const authRes = await requireUser(ctx);
  if (!authRes.ok) redirect('/login');
  const month = localDate(ctx.now(), authRes.data.couple.timezone).slice(0, 7);
  const balance = await getMuscleBalance(month, authRes.data.userId, ctx);
  if (!balance) redirect('/login');

  const entries = Object.entries(balance.totals);
  const maxVal = Math.max(1, ...entries.map(([, v]) => v));

  return (
    <main className="space-y-4">
      <header>
        <h1 className="text-2xl font-extrabold font-heading">Balance muscular</h1>
        <p className="text-xs text-[var(--text-muted)]">
          {month} · {balance.sessionsCount} sesiones
        </p>
      </header>

      {balance.warnings.map((w) => (
        <div
          key={w.code}
          className="rounded-2xl bg-[var(--warning)]/15 border border-[var(--warning)]/40 px-4 py-3 text-sm font-semibold text-[var(--warning)]"
        >
          {w.message}
        </div>
      ))}

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
        {entries.map(([muscle, val]) => (
          <div key={muscle} className="space-y-1">
            <div className="flex justify-between text-sm tabular-nums">
              <span className="capitalize">{muscle.replaceAll('_', ' / ')}</span>
              <span className="font-bold">{val}</span>
            </div>
            <div className="h-2.5 rounded-full bg-[var(--surface-2)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--accent)]"
                style={{ width: `${Math.round((val / maxVal) * 100)}%` }}
              />
            </div>
          </div>
        ))}
      </section>
    </main>
  );
}
