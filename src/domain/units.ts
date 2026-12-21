import type { WeightUnit } from './types';

export const LB_PER_KG = 2.20462;
export const CM_PER_IN = 2.54;

export function toKg(value: number, unit: WeightUnit): number {
  const raw = unit === 'kg' ? value : value / LB_PER_KG;
  return Math.round(raw * 1000) / 1000;
}

export function fromKg(kg: number, unit: WeightUnit): number {
  if (unit === 'kg') return Math.round(kg * 2) / 2;
  return Math.round(kg * LB_PER_KG);
}

export function formatNumberCompact(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 10) / 10);
}

export function formatWeight(
  kg: number,
  displayUnit: WeightUnit,
  captured?: { value: number; unit: WeightUnit } | null
): string {
  if (captured && captured.unit === displayUnit) {
    return `${formatNumberCompact(captured.value)} ${displayUnit}`;
  }
  const converted = fromKg(kg, displayUnit);
  return `${formatNumberCompact(converted)} ${displayUnit}`;
}

export function inToCm(inches: number): number {
  return Math.round(inches * CM_PER_IN * 10) / 10;
}

export function cmToIn(cm: number): number {
  return Math.round((cm / CM_PER_IN) * 10) / 10;
}
