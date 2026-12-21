'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BigButton } from '@/components/ui/BigButton';
import { Chip } from '@/components/ui/Chip';
import { ChipGroup } from '@/components/ui/ChipGroup';
import { Stepper } from '@/components/ui/Stepper';
import { useToast } from '@/components/ui/Toast';
import { addDaysISO } from '@/domain/dates';
import { createGoal } from '@/server/actions/daily-social';
import type { Database } from '@/types/database';

type GoalMetric = Database['public']['Enums']['goal_metric'];

const METRICS: readonly [GoalMetric, string][] = [
  ['sesiones', 'Sesiones'],
  ['dias_activos', 'Días activos'],
  ['minutos_activos', 'Minutos'],
  ['km_cardio', 'Km cardio'],
  ['sesiones_juntos', 'Juntos 💞'],
  ['racha_compartida', 'Racha compartida'],
];

const REWARDS = [
  'Cena fuera 🍣',
  'Masaje 💆',
  'Peli y palomitas 🍿',
  'Escapada ✈️',
  'Ropa deportiva 👟',
  'Postre 🍰',
];

export function NewGoalClient({ today }: { today: string }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [metric, setMetric] = useState<GoalMetric>('sesiones');
  const [target, setTarget] = useState(8);
  const [days, setDays] = useState(14);
  const [reward, setReward] = useState(REWARDS[0]!);
  const [pending, setPending] = useState(false);

  async function handleCreate() {
    setPending(true);
    const res = await createGoal({
      metric,
      target,
      periodStart: today,
      periodEnd: addDaysISO(today, days),
      reward,
    });
    setPending(false);
    if (res.ok) {
      router.push('/pareja/metas');
      router.refresh();
    } else {
      showToast({ message: res.error.message });
    }
  }

  return (
    <main className="space-y-4">
      <h1 className="text-2xl font-extrabold font-heading">Nueva meta en equipo</h1>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-2.5">
        <h2 className="text-sm font-bold">Métrica</h2>
        <ChipGroup role="radiogroup" label="Métrica">
          {METRICS.map(([val, lbl]) => (
            <Chip key={val} radio selected={metric === val} onClick={() => setMetric(val)}>
              {lbl}
            </Chip>
          ))}
        </ChipGroup>
      </section>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 flex items-center justify-between">
        <span className="text-sm font-bold">Objetivo</span>
        <Stepper
          value={target}
          min={1}
          max={1000}
          step={metric === 'minutos_activos' ? 30 : 1}
          label="Objetivo"
          onChange={setTarget}
        />
      </section>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-2.5">
        <h2 className="text-sm font-bold">Período</h2>
        <ChipGroup role="radiogroup" label="Período">
          {([
            [7, 'Esta semana'],
            [14, '2 semanas'],
            [30, 'Este mes'],
          ] as const).map(([d, lbl]) => (
            <Chip key={d} radio selected={days === d} onClick={() => setDays(d)}>
              {lbl}
            </Chip>
          ))}
        </ChipGroup>
      </section>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-2.5">
        <h2 className="text-sm font-bold">Premio</h2>
        <ChipGroup role="radiogroup" label="Premio">
          {REWARDS.map((r) => (
            <Chip key={r} radio selected={reward === r} onClick={() => setReward(r)}>
              {r}
            </Chip>
          ))}
        </ChipGroup>
      </section>

      <BigButton disabled={pending} onClick={() => void handleCreate()}>
        {pending ? 'Creando…' : 'Crear meta 🏆'}
      </BigButton>
    </main>
  );
}
