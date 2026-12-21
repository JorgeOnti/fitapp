import Link from 'next/link';

export default function OfflinePage() {
  return (
    <main className="min-h-dvh flex items-center justify-center p-6 bg-[var(--bg)] text-[var(--text)]">
      <div className="w-full max-w-sm rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-6 text-center space-y-4">
        <div className="text-4xl" aria-hidden="true">📡</div>
        <h1 className="text-2xl font-bold font-heading">Sin conexión</h1>
        <p className="text-sm text-[var(--text-muted)]">
          No hay internet en este momento. Tus series en curso siguen guardadas en tu dispositivo y se sincronizarán al volver.
        </p>
        <Link
          href="/"
          className="min-h-[56px] w-full rounded-2xl bg-[var(--accent)] text-[var(--accent-fg)] font-bold inline-flex items-center justify-center"
        >
          Reintentar
        </Link>
      </div>
    </main>
  );
}
