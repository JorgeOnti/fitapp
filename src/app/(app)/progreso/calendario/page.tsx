import Link from 'next/link';
import { redirect } from 'next/navigation';
import { HeatmapGrid } from '@/components/ui/HeatmapGrid';
import { localDate } from '@/domain/dates';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext } from '@/server/context';
import { getHeatmap, getStreaks } from '@/server/queries/stats';

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  const ctx = await getDefaultServerContext();
  const authRes = await requireUser(ctx);
  if (!authRes.ok) redirect('/login');
  const sp = await searchParams;
  const mode: 'me' | 'partner' | 'together' =
    sp.mode === 'partner' || sp.mode === 'together' ? sp.mode : 'me';

  const year = Number(localDate(ctx.now(), authRes.data.couple.timezone).slice(0, 4));
  const [cells, streaks] = await Promise.all([
    getHeatmap(year, mode, ctx),
    getStreaks(ctx),
  ]);

  return (
    <main className="space-y-4">
      <h1 className="text-2xl font-extrabold font-heading">Calendario {year}</h1>

      <div className="grid grid-cols-3 gap-1.5">
        {([
          ['me', 'Yo'],
          ['partner', authRes.data.partner?.display_name ?? 'Pareja'],
          ['together', 'Juntos'],
        ] as const).map(([val, lbl]) => (
          <Link
            key={val}
            href={`/progreso/calendario?mode=${val}`}
            className={`min-h-[44px] rounded-full border inline-flex items-center justify-center text-sm ${
              mode === val
                ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-transparent font-bold'
                : 'bg-[var(--surface-2)] border-[var(--border)] font-medium'
            }`}
          >
            {lbl}
          </Link>
        ))}
      </div>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
        <HeatmapGrid cells={cells} mode={mode} />
      </section>

      {streaks ? (
        <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 grid grid-cols-3 gap-2 text-center tabular-nums">
          <div>
            <p className="text-xs text-[var(--text-muted)]">Mi racha</p>
            <p className="text-lg font-extrabold">🔥 {streaks.myCurrent}</p>
          </div>
          <div>
            <p className="text-xs text-[var(--text-muted)]">Juntos</p>
            <p className="text-lg font-extrabold">💞 {streaks.sharedCurrent}</p>
          </div>
          <div>
            <p className="text-xs text-[var(--text-muted)]">Comodines</p>
            <p className="text-lg font-extrabold">🛋️ {streaks.wildcardsRemaining}</p>
          </div>
        </section>
      ) : null}
    </main>
  );
}
