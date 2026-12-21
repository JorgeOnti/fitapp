import { TZDate } from '@date-fns/tz';
import {
  addDays,
  format,
  getISODay,
  getISOWeek,
  getISOWeekYear,
  parseISO,
  startOfISOWeek,
} from 'date-fns';
import type { IsoDow } from './types';

function toUtcNoon(dateStr: string): Date {
  // Usar mediodía UTC evita saltos de DST al operar sobre fechas calendario puras.
  return new Date(`${dateStr}T12:00:00Z`);
}

export function localDate(instant: Date | string, timezone: string): string {
  const date = typeof instant === 'string' ? new Date(instant) : instant;
  const tzDate = new TZDate(date.getTime(), timezone);
  return format(tzDate, 'yyyy-MM-dd');
}

export function localTimeHHMM(instant: Date | string, timezone: string): string {
  const date = typeof instant === 'string' ? new Date(instant) : instant;
  const tzDate = new TZDate(date.getTime(), timezone);
  return format(tzDate, 'HH:mm');
}

export function addDaysISO(dateStr: string, delta: number): string {
  return format(addDays(toUtcNoon(dateStr), delta), 'yyyy-MM-dd');
}

export function isoDow(dateStr: string): IsoDow {
  return getISODay(toUtcNoon(dateStr)) as IsoDow;
}

export function weekStartOf(dateStr: string): string {
  return format(startOfISOWeek(toUtcNoon(dateStr)), 'yyyy-MM-dd');
}

export function daysOfWeek(weekStart: string): { date: string; dow: IsoDow }[] {
  return [1, 2, 3, 4, 5, 6, 7].map((d, idx) => ({
    date: addDaysISO(weekStart, idx),
    dow: d as IsoDow,
  }));
}

export function isoWeekLabel(weekStart: string): string {
  const d = parseISO(`${weekStart}T12:00:00Z`);
  const year = getISOWeekYear(d);
  const week = String(getISOWeek(d)).padStart(2, '0');
  return `${year}-W${week}`;
}

export function weekStartFromIsoLabel(label: string): string | null {
  const match = /^(\d{4})-W(\d{2})$/.exec(label);
  if (!match) return null;
  const year = Number(match[1]);
  const week = Number(match[2]);
  if (!Number.isInteger(year) || !Number.isInteger(week) || week < 1 || week > 53) return null;
  // 4 de enero siempre pertenece a la semana ISO 1.
  const jan4 = new Date(Date.UTC(year, 0, 4, 12, 0, 0));
  const w1Monday = startOfISOWeek(jan4);
  const target = addDays(w1Monday, (week - 1) * 7);
  return format(target, 'yyyy-MM-dd');
}

export function diffDaysISO(fromDate: string, toDate: string): number {
  const ms = toUtcNoon(toDate).getTime() - toUtcNoon(fromDate).getTime();
  return Math.round(ms / 86_400_000);
}

export function monthKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}

function parseMinutes(hhmm: string): number {
  const parts = hhmm.split(':');
  const h = Number(parts[0] ?? 0);
  const m = Number(parts[1] ?? 0);
  return h * 60 + m;
}

/**
 * Comprueba si `hhmm` cae dentro del rango `[quietStart, quietEnd)`.
 * Soporta rangos que cruzan medianoche (ej. 22:00 a 07:00).
 */
export function isInQuietHours(hhmm: string, quietStart: string, quietEnd: string): boolean {
  const current = parseMinutes(hhmm);
  const start = parseMinutes(quietStart);
  const end = parseMinutes(quietEnd);
  if (start === end) return false;
  if (start < end) {
    return current >= start && current < end;
  }
  return current >= start || current < end;
}
