'use client';

import { useOptimistic, useTransition } from 'react';
import { Chip } from '@/components/ui/Chip';
import { useToast } from '@/components/ui/Toast';
import { updatePrivacy } from '@/server/actions/profile';

export function PrivacySettingsClient({
  initial,
}: {
  initial: {
    shareBody: boolean;
    shareFood: boolean;
    shareHealthNotes: boolean;
    shareWellbeing: boolean;
  };
}) {
  const { showToast } = useToast();
  const [pending, startTransition] = useTransition();
  const [state, setState] = useOptimistic(initial);

  function toggle(key: keyof typeof state) {
    const next = { ...state, [key]: !state[key] };
    startTransition(async () => {
      setState(next);
      try {
        const res = await updatePrivacy(next);
        showToast({ message: res.ok ? 'Privacidad actualizada' : res.error.message });
      } catch {
        showToast({ message: 'No pudimos actualizar la privacidad. Intenta de nuevo.' });
      }
    });
  }

  const rows: { key: keyof typeof state; title: string; desc: string }[] = [
    { key: 'shareBody', title: 'Peso corporal y medidas', desc: 'Pesajes y medidas de cintura, cadera, brazo y muslo.' },
    { key: 'shareFood', title: 'Alimentación y meta kcal', desc: 'Registro de comida y meta calórica.' },
    { key: 'shareHealthNotes', title: 'Notas de salud y molestias', desc: 'Nota del día y molestias de la encuesta semanal.' },
    { key: 'shareWellbeing', title: 'Bienestar diario', desc: 'Energía, sueño, estado del cuerpo y agua.' },
  ];

  return (
    <main className="space-y-4">
      <h1 className="text-2xl font-extrabold font-heading">Privacidad</h1>
      <p className="text-sm text-[var(--text-muted)]">
        Los cambios aplican al instante y son retroactivos. Los entrenos, rachas y deportes siempre se comparten.
      </p>
      <div className="space-y-2.5">
        {rows.map((r) => (
          <section
            key={r.key}
            className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="font-bold text-sm">{r.title}</p>
              <p className="text-xs text-[var(--text-muted)]">{r.desc}</p>
            </div>
            <Chip selected={state[r.key]} disabled={pending} onClick={() => toggle(r.key)}>
              {state[r.key] ? 'Compartido' : 'Privado'}
            </Chip>
          </section>
        ))}
      </div>
    </main>
  );
}
