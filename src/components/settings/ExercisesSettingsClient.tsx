'use client';

import { Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BigButton } from '@/components/ui/BigButton';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Chip } from '@/components/ui/Chip';
import { ChipGroup } from '@/components/ui/ChipGroup';
import { useToast } from '@/components/ui/Toast';
import { createCustomExercise, deleteCustomExercise } from '@/server/actions/plan';
import type { Database, Tables } from '@/types/database';

type Pattern = Database['public']['Enums']['movement_pattern'];
type Muscle = Database['public']['Enums']['muscle_group'];
type Equip = Database['public']['Enums']['equipment_level'];
type LoadType = Database['public']['Enums']['load_type'];

export function ExercisesSettingsClient({
  customExercises,
}: {
  customExercises: Tables<'exercises'>[];
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [name, setName] = useState('');
  const [pattern, setPattern] = useState<Pattern>('tiron_h');
  const [muscle, setMuscle] = useState<Muscle>('espalda');
  const [minEquipment, setMinEquipment] = useState<Equip>('gym');
  const [loadType, setLoadType] = useState<LoadType>('ext');
  const [confirmTarget, setConfirmTarget] = useState<Tables<'exercises'> | null>(null);

  async function add() {
    if (!name.trim()) return;
    const res = await createCustomExercise({
      name: name.trim(),
      pattern,
      primaryMuscle: muscle,
      secondaryMuscles: [],
      minEquipment,
      loadType,
      stressZones: [],
    });
    if (res.ok) {
      setName('');
      showToast({ message: 'Ejercicio creado' });
      router.refresh();
    } else {
      showToast({ message: res.error.message });
    }
  }

  async function confirmDelete() {
    if (!confirmTarget) return;
    const target = confirmTarget;
    setConfirmTarget(null);
    const res = await deleteCustomExercise(target.id);
    if (res.ok) {
      showToast({ message: 'Ejercicio eliminado' });
      router.refresh();
    } else {
      showToast({ message: res.error.message });
    }
  }

  return (
    <main className="space-y-4">
      <h1 className="text-2xl font-extrabold font-heading">Ejercicios personalizados</h1>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
        <input
          type="text"
          maxLength={60}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nombre del ejercicio"
          className="w-full min-h-[48px] rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] px-4"
        />
        <ChipGroup role="radiogroup" label="Patrón">
          {(['rodilla', 'cadera', 'empuje_h', 'tiron_h', 'core'] as const).map((p) => (
            <Chip key={p} radio selected={pattern === p} onClick={() => setPattern(p)}>{p}</Chip>
          ))}
        </ChipGroup>
        <ChipGroup role="radiogroup" label="Músculo">
          {(['pecho', 'espalda', 'cuadriceps', 'gluteos_femorales', 'core'] as const).map((m) => (
            <Chip key={m} radio selected={muscle === m} onClick={() => setMuscle(m)}>{m}</Chip>
          ))}
        </ChipGroup>
        <ChipGroup role="radiogroup" label="Equipo">
          {(['gym', 'mancuernas_ligas', 'casa'] as const).map((eq) => (
            <Chip key={eq} radio selected={minEquipment === eq} onClick={() => setMinEquipment(eq)}>{eq}</Chip>
          ))}
        </ChipGroup>
        <ChipGroup role="radiogroup" label="Carga">
          {(['ext', 'corp', 'liga', 'tiempo'] as const).map((lt) => (
            <Chip key={lt} radio selected={loadType === lt} onClick={() => setLoadType(lt)}>{lt}</Chip>
          ))}
        </ChipGroup>
        <BigButton onClick={() => void add()}>Crear ejercicio</BigButton>
      </section>

      <div className="space-y-2">
        {customExercises.map((ex) => (
          <div
            key={ex.id}
            className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-3.5 flex items-center justify-between gap-2"
          >
            <div className="min-w-0">
              <p className="font-bold text-sm truncate">{ex.name}</p>
              <p className="text-xs text-[var(--text-muted)]">
                {ex.pattern} · {ex.primary_muscle} · {ex.min_equipment}
              </p>
            </div>
            <button
              type="button"
              aria-label={`Eliminar ${ex.name}`}
              onClick={() => setConfirmTarget(ex)}
              className="min-w-[44px] min-h-[44px] rounded-full bg-[var(--surface-2)] text-[var(--danger)] inline-flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>

      <BottomSheet
        open={Boolean(confirmTarget)}
        onClose={() => setConfirmTarget(null)}
        title="¿Eliminar ejercicio?"
      >
        <div className="space-y-3">
          <p className="text-sm text-[var(--text-muted)]">
            Se eliminará <strong>{confirmTarget?.name}</strong> de tu catálogo personalizado.
          </p>
          <BigButton variant="danger" onClick={() => void confirmDelete()}>
            Eliminar
          </BigButton>
          <BigButton variant="secondary" onClick={() => setConfirmTarget(null)}>
            Cancelar
          </BigButton>
        </div>
      </BottomSheet>
    </main>
  );
}
