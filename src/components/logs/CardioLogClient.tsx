'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BigButton } from '@/components/ui/BigButton';
import { Chip } from '@/components/ui/Chip';
import { ChipGroup } from '@/components/ui/ChipGroup';
import { NoteToggle } from '@/components/ui/NoteToggle';
import { Stepper } from '@/components/ui/Stepper';
import { useToast } from '@/components/ui/Toast';
import { kcal, metCardio, roundKcal } from '@/domain/calories';
import { logCardio } from '@/server/actions/workout';
import type { Database } from '@/types/database';

type CardioType = Database['public']['Enums']['cardio_type'];
type CardioIntensity = Database['public']['Enums']['cardio_intensity'];

const CARDIO_OPTIONS: readonly [CardioType, string][] = [
  ['caminata', '🚶 Caminata'],
  ['trote', '🏃 Trote'],
  ['bici', '🚴 Bici'],
  ['eliptica', '⚡ Elíptica'],
  ['escalera', '🪜 Escalera'],
  ['remo', '🚣 Remo'],
  ['cuerda', '🪢 Cuerda'],
  ['hiit', '🔥 HIIT'],
];

export function CardioLogClient({
  date,
  bodyWeightKg,
}: {
  date: string;
  bodyWeightKg: number | null;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [cardioType, setCardioType] = useState<CardioType>('caminata');
  const [minutes, setMinutes] = useState(30);
  const [intensity, setIntensity] = useState<CardioIntensity>('moderada');
  const [distanceKm, setDistanceKm] = useState(0);
  const [note, setNote] = useState('');
  const [pending, setPending] = useState(false);

  const estKcal =
    bodyWeightKg !== null
      ? roundKcal(
          kcal(
            metCardio(cardioType, intensity, distanceKm > 0 ? distanceKm : null, minutes),
            bodyWeightKg,
            minutes
          )
        )
      : null;

  async function handleSave() {
    setPending(true);
    const res = await logCardio({
      date,
      cardioType,
      minutes,
      intensity,
      distanceKm: distanceKm > 0 ? distanceKm : null,
      note: note.trim() || null,
    });
    setPending(false);
    if (res.ok) {
      showToast({ message: `Cardio guardado · ${res.data.kcal ? `≈ ${res.data.kcal} kcal` : '¡Bien!'}` });
      router.push('/');
    } else {
      showToast({ message: res.error.message });
    }
  }

  return (
    <main className="space-y-4">
      <h1 className="text-2xl font-extrabold font-heading">Registrar cardio</h1>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-2.5">
        <h2 className="text-sm font-bold">Tipo</h2>
        <ChipGroup role="radiogroup" label="Tipo de cardio">
          {CARDIO_OPTIONS.map(([val, lbl]) => (
            <Chip key={val} radio selected={cardioType === val} onClick={() => setCardioType(val)}>
              {lbl}
            </Chip>
          ))}
        </ChipGroup>
      </section>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
        <h2 className="text-sm font-bold">Tiempo</h2>
        <ChipGroup role="radiogroup" label="Tiempo">
          {[15, 20, 30, 45, 60].map((m) => (
            <Chip key={m} radio selected={minutes === m} onClick={() => setMinutes(m)}>
              {m} min
            </Chip>
          ))}
        </ChipGroup>
        <Stepper value={minutes} min={5} max={240} step={5} suffix="min" label="Tiempo" onChange={setMinutes} />
      </section>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-2.5">
        <h2 className="text-sm font-bold">Intensidad</h2>
        <ChipGroup role="radiogroup" label="Intensidad">
          {([
            ['suave', 'Suave'],
            ['moderada', 'Moderada'],
            ['intensa', 'Intensa'],
          ] as const).map(([val, lbl]) => (
            <Chip key={val} radio selected={intensity === val} onClick={() => setIntensity(val)}>
              {lbl}
            </Chip>
          ))}
        </ChipGroup>
      </section>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 flex items-center justify-between">
        <span className="text-sm font-bold">Distancia (opcional)</span>
        <Stepper
          value={distanceKm}
          min={0}
          max={100}
          step={0.5}
          suffix="km"
          label="Distancia"
          onChange={setDistanceKm}
        />
      </section>

      <div className="flex items-center justify-between px-1">
        <span className="text-sm font-bold tabular-nums text-[var(--accent)]">
          {estKcal !== null ? `≈ ${estKcal} kcal` : 'Registra tu peso para estimar kcal'}
        </span>
        <NoteToggle value={note} onChange={setNote} onSave={setNote} />
      </div>

      <BigButton disabled={pending} onClick={() => void handleSave()}>
        {pending ? 'Guardando…' : 'Guardar'}
      </BigButton>
    </main>
  );
}
