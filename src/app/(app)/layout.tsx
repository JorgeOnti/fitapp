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

  return (
    <div
      data-theme={auth.profile.theme}
      data-accent={auth.profile.accent_color}
      data-partner-accent={auth.partner?.accent_color ?? 'menta'}
      className="min-h-dvh bg-[var(--bg)] text-[var(--text)]"
    >
      <AppShell today={today}>{children}</AppShell>
    </div>
  );
}
