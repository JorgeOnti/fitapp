import { describe, expect, it } from 'vitest';
import { holdIntervalResult } from '@/components/workout/workout-helpers';
import { formatExerciseTarget, formatPersonalRecord, sideSuffix } from '@/domain/exercise-units';
import { EXERCISE_LIBRARY } from '@/domain/library';
import { activeDatesInRange } from '@/domain/stats';
import { streakTotals } from '@/domain/streaks';
import { buildMemberDayMap } from '@/server/services/day-status';

const today = '2026-12-27';
const row = (day: number, user_id = 'a') => ({ user_id, date: `2026-12-${day}` });
const empty: Parameters<typeof buildMemberDayMap>[2] = {
  planDays: [], sessions: [], sportLogs: [], cardioLogs: [], wildcards: [], visits: [],
  sportCategories: new Map([['fut', 'deporte'], ['run', 'cardio']]),
};

describe('Daily credit in the couple calendar', () => {
  it('waits for each visit on a scheduled rest and never counts an unscheduled visit', () => {
    const rows = {
      ...empty,
      planDays: ['a', 'b'].map((id) => ({ ...row(27, id), kind: 'descanso' as const })),
      visits: [row(26), row(27), row(27)],
    };
    const mine = buildMemberDayMap('a', today, rows);
    const before = buildMemberDayMap('b', today, rows);
    const after = buildMemberDayMap('b', today, { ...rows, visitedTodayUserId: 'b' });
    expect(streakTotals(mine).current).toBe(1);
    expect(streakTotals(before).current).toBe(0);
    expect(streakTotals(mine, today, before).current).toBe(0);
    expect(streakTotals(after).current).toBe(1);
    expect(streakTotals(mine, today, after).current).toBe(1);
    expect(activeDatesInRange(mine, row(26).date, today).size).toBe(0);
  });

  it('uses work sets, individual sport thresholds and accumulated cardio per member and date', () => {
    const days = buildMemberDayMap('a', today, {
      ...empty,
      planDays: [{ ...row(21), kind: 'fuerza' }, { ...row(22), kind: 'deporte' }, { ...row(27), kind: 'descanso' }],
      sessions: [
        { ...row(20), sets: [{ is_warmup: false }] },
        { ...row(21), sets: [{ is_warmup: true }] }, { ...row(21), sets: [] },
        { ...row(23), sets: [{ is_warmup: false }] }, { ...row(23), sets: [{ is_warmup: false }] },
      ],
      sportLogs: [
        { ...row(22), sport_id: 'fut', minutes: 10 }, { ...row(22), sport_id: 'fut', minutes: 5 },
        { ...row(23), sport_id: 'fut', minutes: 15 }, { ...row(24), sport_id: 'run', minutes: 5 },
        { ...row(27), sport_id: 'fut', minutes: 15 },
      ],
      cardioLogs: [
        { ...row(24), minutes: 10 }, { ...row(25), minutes: 7 }, { ...row(25), minutes: 8 },
        { ...row(26), minutes: 14 }, { ...row(26, 'b'), minutes: 1 }, { ...row(28), minutes: 15 },
      ],
      visits: [row(21), row(27)],
      wildcards: [row(22), row(24)],
    });
    expect(days.get(row(20).date)).toBe('activo');
    expect(days.get(row(21).date)).toBe('fallado');
    expect(days.get(row(22).date)).toBe('comodin');
    expect(days.has(row(28).date)).toBe(false);
    expect(activeDatesInRange(days, row(21).date, today)).toEqual(new Set([23, 24, 25, 27].map((d) => row(d).date)));
    expect(activeDatesInRange(days, row(24).date, row(25).date)).toEqual(new Set([row(24).date, row(25).date]));
    expect(streakTotals(days).current).toBe(5);
  });
});

describe('Unilateral targets and records', () => {
  it('identifies only the unilateral catalog entries, never name fragments', () => {
    const ids = (side: string) => EXERCISE_LIBRARY.filter((ex) => sideSuffix(ex.id) === side).map((ex) => ex.libraryNumber);
    expect(ids(' por pierna')).toEqual([5, 6, 12, 37, 39, 40, 43]);
    expect(ids(' por brazo')).toEqual([21, 65]);
    expect(ids(' por lado')).toEqual([35, 68, 69]);
    expect(sideSuffix('prensa-pierna')).toBe('');
    expect(sideSuffix('otro-remo-mancuerna')).toBe('');
  });

  it('preserves one amount per limb, including time and converted weights', () => {
    expect(formatExerciseTarget('zancada', 'corp', 3, 10, 10)).toBe('3 × 10 reps por pierna');
    expect(formatExerciseTarget('remo-mancuerna', 'ext', 3, 8, 12)).toBe('3 × 8–12 reps por brazo');
    expect(formatExerciseTarget('plancha-lateral', 'tiempo', 2, 30, 45)).toBe('2 × 30–45 s por lado');
    expect(formatExerciseTarget('plancha', 'tiempo', 1, 30, 30)).toBe('1 × 30 s');
    expect(formatPersonalRecord('step-up', 'corp', 'reps', 10, 'kg').displayLabel).toBe('10 reps por pierna');
    expect(formatPersonalRecord('plancha-lateral', 'tiempo', 'tiempo', 30, 'kg').displayLabel).toBe('30 s por lado');
    expect(formatPersonalRecord('remo-mancuerna', 'ext', 'volumen', 100, 'lb')).toEqual({
      displayValue: 220, displayLabel: '220 lb por brazo',
    });
  });

  it('saves one hold only after the second side, using the duration completed on both', () => {
    expect(holdIntervalResult('plancha', null, 30)).toEqual({ complete: true, seconds: 30 });
    expect(holdIntervalResult('plancha-lateral', null, 30)).toEqual({ complete: false, seconds: 30 });
    expect(holdIntervalResult('plancha-lateral', 30, 24)).toEqual({ complete: true, seconds: 24 });
    expect(holdIntervalResult('plancha-lateral', 30, 30)).toEqual({ complete: true, seconds: 30 });
  });
});