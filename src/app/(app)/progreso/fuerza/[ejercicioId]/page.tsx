import Link from 'next/link';
import { redirect } from 'next/navigation';
import { EmptyState } from '@/components/ui/EmptyState';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext } from '@/server/context';
import { getExerciseProgress } from '@/server/queries/stats';

export default async function ExerciseProgressPage({
  params,
  searchParams,
}: {
  params: Promise<{ ejercicioId: string }>;
  searchParams: Promise<{ u?: string }>;
}) {
  const ctx = await getDefaultServerContext();
  const authRes = await requireUser(ctx);
  if (!authRes.ok) redirect('/login');
  const auth = authRes.data;
  const { ejercicioId } = await params;
  const sp = await searchParams;
  const targetUserId = sp.u ?? auth.userId;

  const prog = await getExerciseProgress(ejercicioId, targetUserId, ctx);
  if (!prog || !prog.exercise) redirect('/progreso/fuerza');

  const maxE1rm = Math.max(1, ...prog.points.map((p) => p.e1rmDisplay ?? p.maxWeightDisplay ?? p.volume));

  return (
    <main className="space-y-4">
      <h1 className="text-xl font-extrabold font-heading">{prog.exercise.name}</h1>

      {auth.partner ? (
        <div className="flex gap-2">
          <Link
            href={`/progreso/fuerza/${ejercicioId}`}
            className={`min-h-[44px] flex-1 rounded-full border inline-flex items-center justify-center text-sm font-bold ${
              targetUserId === auth.userId
                ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-transparent'
                : 'bg-[var(--surface-2)] border-[var(--border)]'
            }`}
          >
            Yo
          </Link>
          <Link
            href={`/progreso/fuerza/${ejercicioId}?u=${auth.partner.id}`}
            className={`min-h-[44px] flex-1 rounded-full border inline-flex items-center justify-center text-sm font-bold ${
              targetUserId === auth.partner.id
                ? 'bg-[var(--partner-accent)] text-[#0F1115] border-transparent'
                : 'bg-[var(--surface-2)] border-[var(--border)]'
            }`}
          >
            {auth.partner.display_name}
          </Link>
        </div>
      ) : null}

      {prog.points.length === 0 ? (
        <EmptyState emoji="📈" title="Sin sesiones aún" />
      ) : (
        <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
          <h2 className="text-sm font-bold">Historial ({prog.viewerUnit})</h2>
          <div className="space-y-2">
            {prog.points.map((pt) => {
              const metric = pt.e1rmDisplay ?? pt.maxWeightDisplay ?? pt.volume;
              const pct = Math.max(8, Math.round((metric / maxE1rm) * 100));
              return (
                <div key={pt.sessionId} className="space-y-1">
                  <div className="flex justify-between text-xs tabular-nums">
                    <span className="text-[var(--text-muted)]">{pt.date}</span>
                    <span className="font-bold">
                      {pt.maxWeightLabel ?? `${pt.volume}`}
                      {pt.e1rmDisplay ? ` · e1RM ${pt.e1rmDisplay} ${prog.viewerUnit}` : ''}
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[var(--surface-2)] overflow-hidden">
                    <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {prog.prs.length > 0 ? (
        <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-2">
          <h2 className="text-sm font-bold">🏅 Récords personales</h2>
          {prog.prs.map((pr) => (
            <div key={pr.id} className="flex justify-between text-sm tabular-nums">
              <span className="text-[var(--text-muted)]">{pr.kind}</span>
              <span className="font-bold text-[var(--pr-gold)]">{pr.displayLabel}</span>
            </div>
          ))}
        </section>
      ) : null}
    </main>
  );
}
