'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BigButton } from '@/components/ui/BigButton';
import { Stepper } from '@/components/ui/Stepper';
import { useToast } from '@/components/ui/Toast';
import { updateCoupleSettings } from '@/server/actions/profile';

export function TeamSettingsClient({
  initial,
}: {
  initial: { name: string; timezone: string; wildcardsPerMonth: number };
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [name, setName] = useState(initial.name);
  const [wildcardsPerMonth, setWildcardsPerMonth] = useState(initial.wildcardsPerMonth);
  const [pending, setPending] = useState(false);

  async function save() {
    setPending(true);
    const res = await updateCoupleSettings({ name: name.trim() || initial.name, wildcardsPerMonth });
    setPending(false);
    if (res.ok) {
      showToast({ message: 'Equipo actualizado' });
      router.refresh();
    } else {
      showToast({ message: res.error.message });
    }
  }

  return (
    <main className="space-y-4">
      <h1 className="text-2xl font-extrabold font-heading">Equipo y comodines</h1>
      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
        <label htmlFor="teamName" className="text-sm font-bold">Nombre del equipo</label>
        <input
          id="teamName"
          type="text"
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full min-h-[48px] rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] px-4"
        />
        <div className="flex items-center justify-between pt-2">
          <span className="text-sm font-bold">Comodines por mes</span>
          <Stepper
            value={wildcardsPerMonth}
            min={0}
            max={4}
            label="Comodines por mes"
            onChange={setWildcardsPerMonth}
          />
        </div>
        <p className="text-xs text-[var(--text-muted)]">Zona horaria: {initial.timezone}</p>
      </section>
      <BigButton disabled={pending} onClick={() => void save()}>
        {pending ? 'Guardando…' : 'Guardar cambios'}
      </BigButton>
    </main>
  );
}
