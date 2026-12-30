import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { StreakFlame } from '@/components/ui/StreakFlame';
import { diffDaysISO } from '@/domain/dates';
import { getStatsSummary, getStreaks, type StatsRange } from '@/server/queries/stats';

export default async function ProgressPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  const sp = await searchParams;
  const range: StatsRange =
    sp.range === 'week' || sp.range === 'quarter' || sp.range === 'year' ? sp.range : 'month';

  const [summary, streaks] = await Promise.all([getStatsSummary(range), getStreaks()]);
  if (!summary || !streaks) redirect('/login');

  const rangeLabel = new Intl.DateTimeFormat('es-MX', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  }).formatRange(new Date(summary.fromDate), new Date(summary.toDate));
  const maxBar = Math.max(
    1,
    ...summary.weeklyBars.map((b) => b.pesasMin + b.cardioMin + b.deportesMin)
  );

  return (
    <main className="space-y-4">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold font-heading">Progreso</h1>
        <div className="flex items-center gap-1.5">
          <StreakFlame count={streaks.myCurrent} />
          <StreakFlame count={streaks.sharedCurrent} shared />
        </div>
      </header>

      <div className="grid grid-cols-3 gap-1.5">
        {([
          ['week', 'Semana'],
          ['month', 'Mes'],
          ['year', 'Año'],
        ] as const).map(([val, lbl]) => (
          <Link
            key={val}
            href={`/progreso?range=${val}`}
            className={`min-h-[44px] rounded-full border inline-flex items-center justify-center text-sm ${
              range === val
                ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-transparent font-bold'
                : 'bg-[var(--surface-2)] text-[var(--text)] border-[var(--border)] font-medium'
            }`}
          >
            {lbl}
          </Link>
        ))}
      </div>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 grid grid-cols-3 gap-2 text-center tabular-nums">
        <p className="col-span-3 text-xs text-[var(--text-muted)]">
          Últimos {diffDaysISO(summary.fromDate, summary.toDate) + 1} días · {rangeLabel}
        </p>
        <div>
          <p className="text-xs text-[var(--text-muted)]">Días activos</p>
          <p className="text-lg font-extrabold">{summary.activeDays}</p>
          <p className="text-xs text-[var(--text-muted)]">Planificados: {summary.plannedDays}</p>
        </div>
        <div>
          <p className="text-xs text-[var(--text-muted)]">Minutos</p>
          <p className="text-lg font-extrabold">{summary.breakdown.totalMinutes}</p>
        </div>
        <div>
          <p className="text-xs text-[var(--text-muted)]">Kcal</p>
          <p className="text-lg font-extrabold">{summary.breakdown.totalKcal}</p>
        </div>
        <details className="col-span-3 border-t border-[var(--border)] text-left text-xs text-[var(--text-muted)]">
          <summary className="min-h-[44px] leading-[44px] cursor-pointer font-semibold text-[var(--text)]">
            ¿Cómo se cuentan los días?
          </summary>
          <p>
            Cada fecha cuenta una sola vez si terminas un entreno con al menos una serie de trabajo,
            registras un deporte de 15 min o más, o acumulas 15 min de cardio (por ejemplo, 10 + 5).
          </p>
          <p className="mt-2">
            El plan cuenta los días de fuerza o deporte previstos. También puedes sumar días activos
            fuera del plan. Los comodines y las visitas en descanso suman a la racha, no a los días activos.
          </p>
        </details>
      </section>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
        <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span className="font-bold">Últimas 8 semanas</span>
          <span>Pesas · Cardio · Deporte</span>
        </div>
        <div className="grid grid-cols-8 gap-2 items-end h-28">
          {summary.weeklyBars.map((b) => {
            const total = b.pesasMin + b.cardioMin + b.deportesMin;
            const hPct = Math.round((total / maxBar) * 100);
            const pPct = total > 0 ? Math.round((b.pesasMin / total) * 100) : 0;
            const cPct = total > 0 ? Math.round((b.cardioMin / total) * 100) : 0;
            const dPct = Math.max(0, 100 - pPct - cPct);
            return (
              <div key={b.weekStart} className="flex flex-col items-center gap-1 h-full justify-end">
                <div
                  className="w-full rounded-lg overflow-hidden bg-[var(--surface-2)] flex flex-col justify-end"
                  style={{ height: `${Math.max(8, hPct)}%` }}
                  title={`${b.weekStart}: ${total} min`}
                >
                  {dPct > 0 ? (
                    <div className="bg-[var(--pr-gold)]" style={{ height: `${dPct}%` }} />
                  ) : null}
                  {cPct > 0 ? (
                    <div className="bg-[var(--partner-accent)]" style={{ height: `${cPct}%` }} />
                  ) : null}
                  {pPct > 0 ? (
                    <div className="bg-[var(--accent)]" style={{ height: `${pPct}%` }} />
                  ) : null}
                </div>
                <span className="text-[10px] text-[var(--text-muted)] tabular-nums">
                  {b.weekStart.slice(5)}
                </span>
              </div>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-3 text-xs tabular-nums">
          <span>● Pesas: {summary.breakdown.pesasMin}m</span>
          <span>● Cardio: {summary.breakdown.cardioMin}m</span>
          <span>● Deportes: {summary.breakdown.deportesMin}m</span>
        </div>
      </section>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 flex items-center justify-between text-sm tabular-nums">
        <span>Racha {streaks.myCurrent} · Mejor {streaks.myBest}</span>
        <span>🛋️ Comodines: {streaks.wildcardsRemaining}</span>
      </section>

      <Link
        href="/progreso/wrapped"
        prefetch={true}
        className="min-h-[56px] rounded-[20px] bg-gradient-to-r from-[var(--accent)]/20 via-[var(--surface)] to-[var(--partner-accent)]/20 border border-[var(--accent)]/40 px-4 flex items-center justify-between font-bold text-sm"
      >
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true">✨</span>
          Wrapped semanal
        </span>
        <ChevronRight className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
      </Link>

      <div className="grid grid-cols-2 gap-2.5">
        {([
          ['/progreso/fuerza', '💪', 'Fuerza'],
          ['/progreso/calendario', '🗓️', 'Calendario'],
          ['/progreso/balance', '⚖️', 'Balance'],
          ['/progreso/medallas', '🏅', 'Medallas'],
        ] as const).map(([href, emoji, label]) => (
          <Link
            key={href}
            href={href}
            prefetch={true}
            className="min-h-[56px] rounded-[20px] bg-[var(--surface)] border border-[var(--border)] px-4 flex items-center justify-between font-bold text-sm"
          >
            <span className="inline-flex items-center gap-2">
              <span aria-hidden="true">{emoji}</span>
              {label}
            </span>
            <ChevronRight className="w-4 h-4 text-[var(--text-muted)]" aria-hidden="true" />
          </Link>
        ))}
      </div>
    </main>
  );
}
