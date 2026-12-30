import { TZDate } from '@date-fns/tz';
import {
  addDays,
  format,
  getISOWeek,
  getISOWeekYear,
  lastDayOfMonth,
  parseISO,
  startOfISOWeek,
} from 'date-fns';
import type { IsoDow } from './types';

const MS_PER_DAY = 86_400_000;
const dateFormatters = new Map<string, Intl.DateTimeFormat>();
const timeFormatters = new Map<string, Intl.DateTimeFormat>();

function parseDatePartsUtcMs(dateStr: string): number {
  const year = Number(dateStr.slice(0, 4));
  const month = Number(dateStr.slice(5, 7));
  const day = Number(dateStr.slice(8, 10));
  // Usar mediodía UTC evita saltos de DST al operar sobre fechas calendario puras.
  return Date.UTC(year, month - 1, day, 12, 0, 0);
}

function getDateFormatter(timezone: string): Intl.DateTimeFormat {
  let fmt = dateFormatters.get(timezone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    dateFormatters.set(timezone, fmt);
  }
  return fmt;
}

function getTimeFormatter(timezone: string): Intl.DateTimeFormat {
  let fmt = timeFormatters.get(timezone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    timeFormatters.set(timezone, fmt);
  }
  return fmt;
}

export function localDate(instant: Date | string, timezone: string): string {
  const date = typeof instant === 'string' ? new Date(instant) : instant;
  try {
    const parts = getDateFormatter(timezone).formatToParts(date);
    let y = '';
    let m = '';
    let d = '';
    for (const part of parts) {
      if (part.type === 'year') y = part.value;
      else if (part.type === 'month') m = part.value;
      else if (part.type === 'day') d = part.value;
    }
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback con TZDate para zonas no soportadas por Intl.
  }
  const tzDate = new TZDate(date.getTime(), timezone);
  return format(tzDate, 'yyyy-MM-dd');
}

export function localTimeHHMM(instant: Date | string, timezone: string): string {
  const date = typeof instant === 'string' ? new Date(instant) : instant;
  try {
    const parts = getTimeFormatter(timezone).formatToParts(date);
    let h = '';
    let min = '';
    for (const part of parts) {
      if (part.type === 'hour') h = part.value;
      else if (part.type === 'minute') min = part.value;
    }
    if (h && min) return `${h}:${min}`;
  } catch {
    // Fallback con TZDate para zonas no soportadas por Intl.
  }
  const tzDate = new TZDate(date.getTime(), timezone);
  return format(tzDate, 'HH:mm');
}

export function addDaysISO(dateStr: string, delta: number): string {
  const ms = parseDatePartsUtcMs(dateStr) + delta * MS_PER_DAY;
  return new Date(ms).toISOString().slice(0, 10);
}

export function isoDow(dateStr: string): IsoDow {
  const day = new Date(parseDatePartsUtcMs(dateStr)).getUTCDay();
  return (day === 0 ? 7 : day) as IsoDow;
}

export function weekStartOf(dateStr: string): string {
  const ms = parseDatePartsUtcMs(dateStr);
  const utcDay = new Date(ms).getUTCDay();
  const offset = utcDay === 0 ? 6 : utcDay - 1;
  return new Date(ms - offset * MS_PER_DAY).toISOString().slice(0, 10);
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
  const ms = parseDatePartsUtcMs(toDate) - parseDatePartsUtcMs(fromDate);
  return Math.round(ms / MS_PER_DAY);
}

export function monthKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export function monthEndISO(month: string): string {
  return format(lastDayOfMonth(parseISO(`${month}-01`)), 'yyyy-MM-dd');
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
