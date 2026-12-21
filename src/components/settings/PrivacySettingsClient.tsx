'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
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
  const router = useRouter();
  const { showToast } = useToast();
  const [state, setState] = useState(initial);

  async function toggle(key: keyof typeof state) {
    const next = { ...state, [key]: !state[key] };
    setState(next);
    const res = await updatePrivacy(next);
    if (res.ok) {
      showToast({ message: 'Privacidad actualizada' });
      router.refresh();
    } else {
      setState(state);
      showToast({ message: res.error.message });
    }
  }

  const rows: { key: keyof typeof state; title: string; desc: string }[] = [
    { key: 'shareBody', title: 'Peso corporal y medidas', desc: 'Si está oculto, tu pareja solo ve 🔒 Privado.' },
    { key: 'shareFood', title: 'Alimentación y meta kcal', desc: 'Protege presets de comida y meta calórica.' },
    { key: 'shareHealthNotes', title: 'Notas de salud y molestias', desc: 'Las molestias siguen ajustando tu plan en privado.' },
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
            <Chip selected={state[r.key]} onClick={() => void toggle(r.key)}>
              {state[r.key] ? 'Compartido' : 'Privado'}
            </Chip>
          </section>
        ))}
      </div>
    </main>
  );
}
