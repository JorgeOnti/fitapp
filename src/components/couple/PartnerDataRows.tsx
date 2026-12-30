import { PrivacyLock } from '@/components/ui/PrivacyLock';
import type { PainZone, WeightUnit } from '@/domain/types';
import { cmToIn, formatWeight } from '@/domain/units';
import type { PartnerData } from '@/server/queries/partner';

const SLEEP = { menos_6: '<6 h', h6_7: '6–7 h', h7_8: '7–8 h', mas_8: '+8 h' };
const FOOD = { ligero: 'Ligero', en_meta: 'En meta', extra: 'Extra' };
const PAINS = { rodillas: 'Rodillas', espalda_baja: 'Espalda baja', hombros: 'Hombros', munecas: 'Muñecas' };

export function describePains(zones: readonly PainZone[] | null): string {
  if (!zones) return 'Sin registro';
  return zones.map((zone) => PAINS[zone]).join(', ') || 'Sin molestias';
}

function Row({ label, locked, value }: { label: string; locked: boolean; value: string | null }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2">
      <dt className="shrink-0 font-medium text-[var(--text-muted)]">{label}</dt>
      <dd className="min-w-0 text-right break-words whitespace-pre-wrap tabular-nums">
        {locked ? <PrivacyLock /> : value || 'Sin registro'}
      </dd>
    </div>
  );
}

export function PartnerDataRows({ data, unit }: { data: PartnerData; unit: WeightUnit }) {
  const { wellbeing, food, healthNote, details } = data;
  const checkin = wellbeing.data;
  const wellness = checkin ? [
    checkin.energy && `Energía: ${checkin.energy.replace('_', ' ')}`,
    checkin.sleep && `Sueño: ${SLEEP[checkin.sleep]}`,
    checkin.body && `Cuerpo: ${checkin.body.replace('_', ' ')}`,
    `Agua: ${checkin.water_ml} ml`,
  ].filter(Boolean).join(' · ') : null;
  const goal = details?.kcalGoal.data;
  const nutrition = [
    food.data && FOOD[food.data.preset],
    goal != null && `Meta: ${goal} kcal`,
  ].filter(Boolean).join(' · ');
  const weight = details?.body.data?.weight;
  const measurements = details?.body.data?.measurements;
  const measure = (cm: number) => unit === 'kg' ? `${cm} cm` : `${cmToIn(cm)} in`;
  const sizes = measurements ? [
    measurements.waist_cm != null && `Cintura: ${measure(measurements.waist_cm)}`,
    measurements.hip_cm != null && `Cadera: ${measure(measurements.hip_cm)}`,
    measurements.arm_cm != null && `Brazo: ${measure(measurements.arm_cm)}`,
    measurements.thigh_cm != null && `Muslo: ${measure(measurements.thigh_cm)}`,
  ].filter(Boolean).join(' · ') : null;

  return (
    <dl className="divide-y divide-[var(--border)] text-xs">
      <Row label="Bienestar de hoy" locked={wellbeing.locked} value={wellness} />
      <Row label="Alimentación" locked={food.locked} value={nutrition} />
      <Row label="Nota de hoy" locked={healthNote.locked} value={healthNote.data} />
      {details ? (
        <>
          <Row label="Molestias de la semana" locked={details.pains.locked} value={describePains(details.pains.data)} />
          <Row
            label="Último peso"
            locked={details.body.locked}
            value={weight ? `${formatWeight(weight.weight_kg, unit, { value: weight.input_value, unit: weight.input_unit })} · ${weight.date}` : null}
          />
          <Row label="Medidas" locked={details.body.locked} value={sizes ? `${sizes} · ${measurements?.date}` : null} />
        </>
      ) : null}
    </dl>
  );
}