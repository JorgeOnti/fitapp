'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BigButton } from '@/components/ui/BigButton';
import { Chip } from '@/components/ui/Chip';
import { ChipGroup } from '@/components/ui/ChipGroup';
import { EffortSlider } from '@/components/ui/EffortSlider';
import { NoteToggle } from '@/components/ui/NoteToggle';
import { Stepper } from '@/components/ui/Stepper';
import { useToast } from '@/components/ui/Toast';
import { kcal, metSport, roundKcal } from '@/domain/calories';
import { logSport } from '@/server/actions/workout';

export function SportLogClient({
  date,
  sports,
  initialSportId,
  bodyWeightKg,
}: {
  date: string;
  sports: { id: string; name: string; emoji: string; met_min: number; met_max: number }[];
  initialSportId: string;
  bodyWeightKg: number | null;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [sportId, setSportId] = useState(initialSportId || sports[0]?.id || 'fut');
  const [minutes, setMinutes] = useState(60);
  const [effort, setEffort] = useState(6);
  const [note, setNote] = useState('');
  const [pending, setPending] = useState(false);

  const selected = sports.find((s) => s.id === sportId);
  const estKcal =
    selected && bodyWeightKg
      ? roundKcal(
          kcal(
            metSport({ metMin: Number(selected.met_min), metMax: Number(selected.met_max) }, effort),
            bodyWeightKg,
            minutes
          )
        )
      : null;

  async function handleSave() {
    setPending(true);
    const res = await logSport({
      sportId,
      date,
      minutes,
      effort,
      note: note.trim() || null,
    });
    setPending(false);
    if (res.ok) {
      showToast({ message: `Registrado · ${res.data.kcal ? `≈ ${res.data.kcal} kcal` : '¡Bien!'}` });
      router.push('/');
      router.refresh();
    } else {
      showToast({ message: res.error.message });
    }
  }

  return (
    <main className="space-y-4">
      <h1 className="text-2xl font-extrabold font-heading">Check-in deportivo</h1>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-2.5">
        <h2 className="text-sm font-bold">¿Qué jugaste o hiciste?</h2>
        <ChipGroup role="radiogroup" label="Deporte">
          {sports.map((sp) => (
            <Chip key={sp.id} radio selected={sportId === sp.id} onClick={() => setSportId(sp.id)}>
              {sp.emoji} {sp.name}
            </Chip>
          ))}
        </ChipGroup>
      </section>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
        <h2 className="text-sm font-bold">Duración</h2>
        <ChipGroup role="radiogroup" label="Duración rápida">
          {[30, 45, 60, 90, 120].map((m) => (
            <Chip key={m} radio selected={minutes === m} onClick={() => setMinutes(m)}>
              {m} min
            </Chip>
          ))}
        </ChipGroup>
        <Stepper value={minutes} min={5} max={300} step={5} suffix="min" label="Duración" onChange={setMinutes} />
      </section>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-2.5">
        <h2 className="text-sm font-bold">Esfuerzo</h2>
        <EffortSlider value={effort} onChange={setEffort} />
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
