import type { LoadType, PrKind, WeightUnit } from './types';
import { formatWeight, fromKg } from './units';

const SIDES = new Map<string, 'pierna' | 'brazo' | 'lado'>([
  ['zancada', 'pierna'],
  ['sentadilla-bulgara', 'pierna'],
  ['peso-muerto-rumano-una-pierna', 'pierna'],
  ['patada-gluteo-polea', 'pierna'],
  ['puente-gluteo-una-pierna', 'pierna'],
  ['patada-gluteo-cuadrupedia', 'pierna'],
  ['step-up', 'pierna'],
  ['remo-mancuerna', 'brazo'],
  ['elevacion-lateral-polea', 'brazo'],
  ['dead-bug', 'lado'],
  ['pallof', 'lado'],
  ['plancha-lateral', 'lado'],
]);

export function sideSuffix(exerciseId: string): string {
  const side = SIDES.get(exerciseId);
  return side ? ` por ${side}` : '';
}

export function formatExerciseTarget(
  exerciseId: string,
  loadType: LoadType | undefined,
  sets: number,
  min: number,
  max: number
): string {
  const range = min === max ? min : `${min}–${max}`;
  return `${sets} × ${range} ${loadType === 'tiempo' ? 's' : 'reps'}${sideSuffix(exerciseId)}`;
}

export function formatPersonalRecord(
  exerciseId: string,
  loadType: LoadType | undefined,
  kind: PrKind,
  value: number,
  unit: WeightUnit
) {
  const isWeight = kind === 'peso' || kind === 'e1rm' || (kind === 'volumen' && loadType === 'ext');
  const amount = isWeight ? formatWeight(value, unit) : `${value} ${kind === 'tiempo' ? 's' : 'reps'}`;
  return {
    displayValue: isWeight ? fromKg(value, unit) : value,
    displayLabel: amount + sideSuffix(exerciseId),
  };
}