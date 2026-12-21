import { redirect } from 'next/navigation';
import { EmptyState } from '@/components/ui/EmptyState';
import { ACHIEVEMENT_META } from '@/domain/achievements';
import { formatWeight, fromKg } from '@/domain/units';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext } from '@/server/context';

export default async function MedalsPage() {
  const ctx = await getDefaultServerContext();
  const authRes = await requireUser(ctx);
  if (!authRes.ok) redirect('/login');
  const auth = authRes.data;
  const unit = auth.profile.weight_unit;

  const [achRes, prRes] = await Promise.all([
    ctx.supabase.from('achievements').select('*').eq('user_id', auth.userId).order('achieved_at', { ascending: false }),
    ctx.supabase
      .from('personal_records')
      .select('id, kind, value, achieved_at, exercises(name)')
      .eq('user_id', auth.userId)
      .order('achieved_at', { ascending: false })
      .limit(30),
  ]);

  return (
    <main className="space-y-4">
      <h1 className="text-2xl font-extrabold font-heading">Medallas y PRs</h1>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
        <h2 className="text-sm font-bold">Logros</h2>
        {(achRes.data ?? []).length === 0 ? (
          <EmptyState emoji="🏅" title="Aún sin logros" description="Tu primer entreno desbloquea tu primera medalla." />
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {(achRes.data ?? []).map((a) => {
              const meta = ACHIEVEMENT_META[a.code] ?? { label: a.code, emoji: '🏅' };
              return (
                <div key={a.code} className="rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] p-3 text-center">
                  <div className="text-2xl">{meta.emoji}</div>
                  <p className="text-xs font-bold mt-1">{meta.label}</p>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-2.5">
        <h2 className="text-sm font-bold">Récords recientes</h2>
        {(prRes.data ?? []).length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">Aún no hay PRs registrados.</p>
        ) : (
          (prRes.data ?? []).map((pr) => {
            const ex = pr.exercises as unknown as { name: string } | null;
            const v = Number(pr.value);
            const label =
              pr.kind === 'peso' || pr.kind === 'e1rm'
                ? formatWeight(fromKg(v, 'kg'), unit)
                : pr.kind === 'tiempo'
                  ? `${v} s`
                  : `${v}`;
            return (
              <div key={pr.id} className="flex items-center justify-between text-sm tabular-nums">
                <span className="truncate">{ex?.name ?? 'Ejercicio'} · {pr.kind}</span>
                <span className="font-bold text-[var(--pr-gold)] shrink-0 ml-2">{label}</span>
              </div>
            );
          })
        )}
      </section>
    </main>
  );
}
