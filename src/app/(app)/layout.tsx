import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/AppShell';
import { localDate } from '@/domain/dates';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext } from '@/server/context';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const ctx = await getDefaultServerContext();
  const authRes = await requireUser(ctx);
  if (!authRes.ok) {
    redirect('/login');
  }
  const auth = authRes.data;
  const today = localDate(ctx.now(), auth.couple.timezone);

  // Entreno en curso (para el banner "volver al entreno"). Ignora sesiones viejas olvidadas.
  const { data: active } = await ctx.supabase
    .from('workout_sessions')
    .select('id, title, started_at')
    .eq('user_id', auth.userId)
    .eq('status', 'in_progress')
    .gte('started_at', new Date(ctx.now().getTime() - 12 * 60 * 60 * 1000).toISOString())
    .order('started_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  return (
    <div
      data-theme={auth.profile.theme}
      data-accent={auth.profile.accent_color}
      data-partner-accent={auth.partner?.accent_color ?? 'menta'}
      className="min-h-dvh bg-[var(--bg)] text-[var(--text)]"
    >
      <AppShell
        today={today}
        activeSession={active ? { id: active.id, title: active.title, startedAt: active.started_at } : null}
      >
        {children}
      </AppShell>
    </div>
  );
}
