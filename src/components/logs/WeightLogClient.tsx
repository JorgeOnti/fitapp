'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BigButton } from '@/components/ui/BigButton';
import { Chip } from '@/components/ui/Chip';
import { Stepper } from '@/components/ui/Stepper';
import { useToast } from '@/components/ui/Toast';
import { formatWeight, fromKg } from '@/domain/units';
import { logBodyWeight, logMeasurements } from '@/server/actions/daily-social';

export function WeightLogClient({
  date,
  unit,
  shared,
  lastWeightKg,
}: {
  date: string;
  unit: 'kg' | 'lb';
  shared: boolean;
  lastWeightKg: number | null;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const initialVal = lastWeightKg !== null ? fromKg(lastWeightKg, unit) : unit === 'kg' ? 70 : 154;
  const [value, setValue] = useState(initialVal);
  const [showMeasurements, setShowMeasurements] = useState(false);
  const [waist, setWaist] = useState(80);
  const [hip, setHip] = useState(95);
  const [arm, setArm] = useState(32);
  const [thigh, setThigh] = useState(55);
  const [pending, setPending] = useState(false);

  const mUnit = unit === 'kg' ? 'cm' : 'in';

  async function handleSave() {
    setPending(true);
    const res = await logBodyWeight({ date, value, unit });
    if (res.ok && showMeasurements) {
      await logMeasurements({ date, waist, hip, arm, thigh, unit: mUnit });
    }
    setPending(false);
    if (res.ok) {
      showToast({ message: `Peso guardado: ${formatWeight(res.data.weightKg, unit)}` });
      router.push('/');
    } else {
      showToast({ message: res.error.message });
    }
  }

  return (
    <main className="space-y-4">
      <h1 className="text-2xl font-extrabold font-heading">Pesaje y medidas</h1>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-5 space-y-4 text-center">
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          {shared ? 'Compartido con tu pareja' : '🔒 Privado'}
        </p>
        <Stepper
          value={value}
          min={unit === 'kg' ? 25 : 55}
          max={unit === 'kg' ? 300 : 660}
          step={unit === 'kg' ? 0.1 : 0.2}
          suffix={unit}
          label="Peso corporal"
          onChange={setValue}
          className="w-full"
        />
        {lastWeightKg !== null ? (
          <Chip onClick={() => setValue(fromKg(lastWeightKg, unit))}>
            Igual que la última ({formatWeight(lastWeightKg, unit)})
          </Chip>
        ) : null}
      </section>

      <Chip onClick={() => setShowMeasurements((v) => !v)} selected={showMeasurements}>
        ＋ Medidas corporales ({mUnit})
      </Chip>

      {showMeasurements ? (
        <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
          {([
            ['Cintura', waist, setWaist],
            ['Cadera', hip, setHip],
            ['Brazo', arm, setArm],
            ['Muslo', thigh, setThigh],
          ] as const).map(([lbl, val, setter]) => (
            <div key={lbl} className="flex items-center justify-between">
              <span className="text-sm font-semibold">{lbl}</span>
              <Stepper
                value={val}
                min={10}
                max={200}
                step={0.5}
                suffix={mUnit}
                label={lbl}
                onChange={setter}
              />
            </div>
          ))}
        </section>
      ) : null}

      <BigButton disabled={pending} onClick={() => void handleSave()}>
        {pending ? 'Guardando…' : 'Guardar peso'}
      </BigButton>
    </main>
  );
}
