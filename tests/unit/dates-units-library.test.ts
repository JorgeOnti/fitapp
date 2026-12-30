import { describe, expect, it } from 'vitest';
import {
  daysOfWeek,
  isInQuietHours,
  isoWeekLabel,
  localDate,
  monthEndISO,
  weekStartFromIsoLabel,
  weekStartOf,
} from '@/domain/dates';
import { cmToIn, formatWeight, inToCm, toKg } from '@/domain/units';
import { CURATED_ORDER, EQUIPMENT_RANK, EXERCISE_LIBRARY, exerciseTargets } from '@/domain/library';
import type { EquipmentLevel, MovementPattern } from '@/domain/types';

describe('UT-DATE-* dates, ISO weeks & quiet hours', () => {
  it('UT-DATE-01: UTC 2026-12-21T03:30:00Z in America/Mexico_City is Sunday 2026-12-20', () => {
    const ld = localDate('2026-12-21T03:30:00Z', 'America/Mexico_City');
    expect(ld).toBe('2026-12-20');
    expect(weekStartOf(ld)).toBe('2026-12-14');
  });

  it('UT-DATE-02: UTC 2026-12-21T06:01:00Z in America/Mexico_City is Monday 2026-12-21', () => {
    const ld = localDate('2026-12-21T06:01:00Z', 'America/Mexico_City');
    expect(ld).toBe('2026-12-21');
    expect(weekStartOf(ld)).toBe('2026-12-21');
    const days = daysOfWeek('2026-12-21');
    expect(days).toHaveLength(7);
    expect(days[0]).toEqual({ date: '2026-12-21', dow: 1 });
    expect(days[6]).toEqual({ date: '2026-12-27', dow: 7 });
    expect(weekStartFromIsoLabel(isoWeekLabel('2026-12-21'))).toBe('2026-12-21');
    expect(weekStartFromIsoLabel('invalid')).toBeNull();
  });

  it('UT-DATE-03: quiet hours crossing midnight (22:00–07:00)', () => {
    expect(isInQuietHours('21:59', '22:00', '07:00')).toBe(false);
    expect(isInQuietHours('22:00', '22:00', '07:00')).toBe(true);
    expect(isInQuietHours('00:30', '22:00', '07:00')).toBe(true);
    expect(isInQuietHours('06:59', '22:00', '07:00')).toBe(true);
    expect(isInQuietHours('07:00', '22:00', '07:00')).toBe(false);
  });

  it('UT-DATE-04: quiet hours within same day (01:00–06:00)', () => {
    expect(isInQuietHours('00:59', '01:00', '06:00')).toBe(false);
    expect(isInQuietHours('01:00', '01:00', '06:00')).toBe(true);
    expect(isInQuietHours('05:59', '01:00', '06:00')).toBe(true);
    expect(isInQuietHours('06:00', '01:00', '06:00')).toBe(false);
    expect(isInQuietHours('03:00', '08:00', '08:00')).toBe(false);
  });

  it('ends monthly progress queries on a valid calendar date', () => {
    expect(monthEndISO('2026-02')).toBe('2026-02-28');
    expect(monthEndISO('2028-02')).toBe('2028-02-29');
    expect(monthEndISO('2026-11')).toBe('2026-11-30');
    expect(monthEndISO('2026-12')).toBe('2026-12-31');
  });
});

describe('UT-UNIT-* unit conversions & rounding', () => {
  it('UT-UNIT-01: toKg converts lb to kg with 3 decimals', () => {
    expect(toKg(135, 'lb')).toBe(61.235);
  });

  it('UT-UNIT-02: toKg keeps kg exact', () => {
    expect(toKg(62.5, 'kg')).toBe(62.5);
  });

  it('UT-UNIT-03: formatWeight avoids round-trip error in same captured unit', () => {
    expect(formatWeight(61.235, 'lb', { value: 135, unit: 'lb' })).toBe('135 lb');
  });

  it('UT-UNIT-04: formatWeight converts lb to kg rounded to 0.5', () => {
    expect(formatWeight(61.235, 'kg', { value: 135, unit: 'lb' })).toBe('61 kg');
  });

  it('UT-UNIT-05: formatWeight converts kg to lb rounded to 1', () => {
    expect(formatWeight(100, 'lb', { value: 100, unit: 'kg' })).toBe('220 lb');
    expect(formatWeight(62.5, 'lb', { value: 62.5, unit: 'kg' })).toBe('138 lb');
  });

  it('UT-UNIT-06: inches and cm conversion', () => {
    expect(inToCm(32)).toBe(81.3);
    expect(cmToIn(81.3)).toBe(32);
  });
});

describe('UT-LIB-* curated exercise library', () => {
  it('UT-LIB-01: has exactly 70 numbered exercises with unique slugs and tips', () => {
    expect(EXERCISE_LIBRARY).toHaveLength(70);
    const numbers = EXERCISE_LIBRARY.map((e) => e.libraryNumber).sort((a, b) => (a ?? 0) - (b ?? 0));
    expect(numbers).toEqual(Array.from({ length: 70 }, (_, i) => i + 1));
    expect(new Set(EXERCISE_LIBRARY.map((e) => e.id)).size).toBe(70);
    for (const ex of EXERCISE_LIBRARY) {
      expect(ex.techniqueTips.length).toBeGreaterThanOrEqual(2);
      expect(ex.techniqueTips.length).toBeLessThanOrEqual(3);
    }
  });

  it('UT-LIB-02: curated order respects equipment rank and matches D §8.2', () => {
    const patterns = Object.keys(CURATED_ORDER) as MovementPattern[];
    const levels: EquipmentLevel[] = ['casa', 'mancuernas_ligas', 'gym'];
    for (const pat of patterns) {
      for (const lvl of levels) {
        const list = CURATED_ORDER[pat][lvl];
        for (const num of list) {
          const ex = EXERCISE_LIBRARY.find((e) => e.libraryNumber === num);
          expect(ex).toBeDefined();
          expect(ex!.pattern).toBe(pat);
          expect(EQUIPMENT_RANK[ex!.minEquipment]).toBeLessThanOrEqual(EQUIPMENT_RANK[lvl]);
        }
      }
    }
    expect(CURATED_ORDER.tiron_v.casa).toEqual([]);
    expect(CURATED_ORDER.biceps.casa).toEqual([]);
    expect(CURATED_ORDER.triceps.casa).toEqual([52]);
  });

  it('UT-LIB-03: every exercise has fine-grained targets and leg exercises split glute vs hamstring', () => {
    for (const ex of EXERCISE_LIBRARY) {
      expect(exerciseTargets(ex).length).toBeGreaterThan(0);
    }
    const byId = (id: string) => EXERCISE_LIBRARY.find((e) => e.id === id)!;
    expect(exerciseTargets(byId('hip-thrust'))[0]).toBe('gluteos');
    expect(exerciseTargets(byId('curl-femoral-maquina'))[0]).toBe('femorales');
    expect(exerciseTargets(byId('extension-cuadriceps'))).toEqual(['cuadriceps']);
    expect(exerciseTargets({ primaryMuscle: 'gluteos_femorales', secondaryMuscles: [], pattern: 'cadera' })).toEqual([
      'gluteos',
      'femorales',
    ]);
  });
});
