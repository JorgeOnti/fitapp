'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { BigButton } from '@/components/ui/BigButton';
import { signIn } from '@/server/actions/auth';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    const res = await signIn({ email, password });
    setPending(false);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    router.replace(res.data.redirectTo);
    router.refresh();
  }

  return (
    <main
      className="h-full overflow-y-auto flex items-center justify-center p-5 bg-[var(--bg)] text-[var(--text)]"
      style={{
        paddingTop: 'max(1.25rem, env(safe-area-inset-top))',
        paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))',
      }}
    >
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center space-y-2">
          <div className="text-5xl" aria-hidden="true">💞</div>
          <h1 className="text-3xl font-extrabold font-heading tracking-tight">FitApp Dúo</h1>
          <p className="text-sm text-[var(--text-muted)]">Tu espacio privado para entrenar en pareja</p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-5 space-y-4"
        >
          <div className="space-y-1.5">
            <label htmlFor="email" className="text-sm font-medium text-[var(--text-muted)]">
              Correo
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tu@correo.com"
              className="w-full min-h-[48px] rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] px-4 text-base text-[var(--text)] placeholder:text-[var(--ghost)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="password" className="text-sm font-medium text-[var(--text-muted)]">
              Contraseña
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••"
              className="w-full min-h-[48px] rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] px-4 text-base text-[var(--text)] placeholder:text-[var(--ghost)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          {error ? (
            <p role="alert" className="text-sm text-[var(--danger)] font-medium">
              {error}
            </p>
          ) : null}

          <BigButton type="submit" disabled={pending}>
            {pending ? 'Entrando…' : 'Entrar'}
          </BigButton>
        </form>
      </div>
    </main>
  );
}
