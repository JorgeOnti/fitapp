'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BigButton } from '@/components/ui/BigButton';
import { Chip } from '@/components/ui/Chip';
import { ChipGroup } from '@/components/ui/ChipGroup';
import { Stepper } from '@/components/ui/Stepper';
import { useToast } from '@/components/ui/Toast';
import { updateNutritionGoal, updateProfile } from '@/server/actions/profile';
import type { Database } from '@/types/database';

type Accent = Database['public']['Enums']['accent_color'];
const COLORS: readonly Accent[] = ['coral', 'ambar', 'menta', 'cielo', 'lavanda', 'rosa'];

export function ProfileSettingsClient({
  initial,
  partnerColor,
  initialKcalGoal,
}: {
  initial: {
    displayName: string;
    avatarEmoji: string;
    accentColor: Accent;
    weightUnit: 'kg' | 'lb';
    theme: 'dark' | 'light';
    waterGoalMl: number;
    autoCardio: boolean;
  };
  partnerColor: Accent | null;
  initialKcalGoal: number | null;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [displayName, setDisplayName] = useState(initial.displayName);
  const [accentColor, setAccentColor] = useState<Accent>(initial.accentColor);
  const [weightUnit, setWeightUnit] = useState<'kg' | 'lb'>(initial.weightUnit);
  const [theme, setTheme] = useState<'dark' | 'light'>(initial.theme);
  const [waterGoalMl, setWaterGoalMl] = useState(initial.waterGoalMl);
  const [autoCardio, setAutoCardio] = useState(initial.autoCardio);
  const [kcalGoal, setKcalGoal] = useState(initialKcalGoal ?? 2000);
  const [useKcalGoal, setUseKcalGoal] = useState(initialKcalGoal !== null);
  const [pending, setPending] = useState(false);

  async function save() {
    setPending(true);
    const res = await updateProfile({
      displayName: displayName.trim() || initial.displayName,
      accentColor,
      weightUnit,
      theme,
      waterGoalMl,
      autoCardio,
    });
    await updateNutritionGoal(useKcalGoal ? kcalGoal : null);
    setPending(false);
    if (res.ok) {
      showToast({ message: 'Perfil guardado' });
      router.refresh();
    } else {
      showToast({ message: res.error.message });
    }
  }

  return (
    <main className="space-y-4">
      <h1 className="text-2xl font-extrabold font-heading">Perfil y unidades</h1>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
        <label htmlFor="profName" className="text-sm font-bold">Nombre</label>
        <input
          id="profName"
          type="text"
          maxLength={30}
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          className="w-full min-h-[48px] rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] px-4"
        />
      </section>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-2.5">
        <h2 className="text-sm font-bold">Color</h2>
        <ChipGroup role="radiogroup" label="Color">
          {COLORS.map((c) => (
            <Chip
              key={c}
              radio
              disabled={partnerColor === c}
              selected={accentColor === c}
              onClick={() => setAccentColor(c)}
            >
              {c}
            </Chip>
          ))}
        </ChipGroup>
      </section>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
        <h2 className="text-sm font-bold">Unidad y tema</h2>
        <ChipGroup role="radiogroup" label="Unidad">
          <Chip radio selected={weightUnit === 'kg'} onClick={() => setWeightUnit('kg')}>kg</Chip>
          <Chip radio selected={weightUnit === 'lb'} onClick={() => setWeightUnit('lb')}>lb</Chip>
        </ChipGroup>
        <ChipGroup role="radiogroup" label="Tema">
          <Chip radio selected={theme === 'dark'} onClick={() => setTheme('dark')}>Oscuro</Chip>
          <Chip radio selected={theme === 'light'} onClick={() => setTheme('light')}>Claro</Chip>
        </ChipGroup>
        <Chip selected={autoCardio} onClick={() => setAutoCardio((v) => !v)}>
          Cardio automático en planes
        </Chip>
      </section>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-bold">Meta de agua</span>
          <Stepper value={waterGoalMl} min={1000} max={4000} step={250} suffix="ml" label="Meta de agua" onChange={setWaterGoalMl} />
        </div>
        <Chip selected={useKcalGoal} onClick={() => setUseKcalGoal((v) => !v)}>
          Usar meta calórica (privada)
        </Chip>
        {useKcalGoal ? (
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold">Meta kcal</span>
            <Stepper value={kcalGoal} min={1200} max={4000} step={50} suffix="kcal" label="Meta kcal" onChange={setKcalGoal} />
          </div>
        ) : null}
      </section>

      <BigButton disabled={pending} onClick={() => void save()}>
        {pending ? 'Guardando…' : 'Guardar perfil'}
      </BigButton>
    </main>
  );
}
