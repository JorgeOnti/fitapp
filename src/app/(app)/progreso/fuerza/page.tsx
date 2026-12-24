import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { EmptyState } from '@/components/ui/EmptyState';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext } from '@/server/context';

export default async function StrengthListPage() {
  const ctx = await getDefaultServerContext();
  const authRes = await requireUser(ctx);
  if (!authRes.ok) redirect('/login');

  const { data: seRows } = await ctx.supabase
    .from('session_exercises')
    .select('exercise_id, created_at, exercises(id, name, primary_muscle)')
    .eq('user_id', authRes.data.userId)
    .order('created_at', { ascending: false })
    .limit(100);

  const unique = new Map<string, { id: string; name: string; primary_muscle: string }>();
  for (const r of seRows ?? []) {
    const ex = r.exercises as unknown as { id: string; name: string; primary_muscle: string } | null;
    if (ex && !unique.has(ex.id)) unique.set(ex.id, ex);
  }
  const items = Array.from(unique.values());

  return (
    <main className="space-y-4">
      <h1 className="text-2xl font-extrabold font-heading">Progreso de fuerza</h1>
      {items.length === 0 ? (
        <EmptyState emoji="💪" title="Aún no hay registros" description="Completa tu primer entreno para ver tus marcas." />
      ) : (
        <div className="space-y-2">
          {items.map((ex) => (
            <Link
              key={ex.id}
              href={`/progreso/fuerza/${ex.id}`}
              className="cv-auto min-h-[56px] rounded-[20px] bg-[var(--surface)] border border-[var(--border)] px-4 py-3 flex items-center justify-between"
            >
              <div>
                <p className="font-bold text-sm">{ex.name}</p>
                <p className="text-xs text-[var(--text-muted)]">{ex.primary_muscle}</p>
              </div>
              <ChevronRight className="w-5 h-5 text-[var(--text-muted)]" aria-hidden="true" />
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
