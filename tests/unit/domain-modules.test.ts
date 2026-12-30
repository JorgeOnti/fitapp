import { describe, expect, it } from 'vitest';
import {
  computeSessionSummary,
  detectPRs,
  e1rm,
  exerciseVolume,
  sessionBestE1rm,
} from '@/domain/strength';
import {
  estimatedIntake,
  kcal,
  metCardio,
  metSport,
  metStrength,
  roundKcal,
  selectBodyWeightForDate,
  strengthActiveMinutes,
} from '@/domain/calories';
import {
  bestIndividualStreak,
  canUseWildcard,
  dayStatus,
  individualStreak,
  sharedStreak,
  streakTotals,
  wildcardsRemaining,
} from '@/domain/streaks';
import { activityCategory, heatmapLevel, periodSummary, togetherHeatmapLevel } from '@/domain/stats';
import { balanceWarnings, effectiveSetsByMuscle } from '@/domain/balance';
import { pickMessage, resolveContext } from '@/domain/motivation';
import { goalProgress } from '@/domain/goals';
import { evaluateAchievements } from '@/domain/achievements';
import { findExerciseById } from '@/domain/library';
import { findSportById } from '@/domain/sports';

describe('UT-STR-* strength, e1RM, volume & PRs', () => {
  it('UT-STR-01: Epley formula and rep boundaries', () => {
    expect(e1rm(100, 1)).toBe(100);
    expect(e1rm(60, 5)).toBe(70);
    expect(e1rm(50, 12)).toBe(70);
    expect(e1rm(50, 13)).toBeNull();
    expect(e1rm(null, 5)).toBeNull();
  });

  it('UT-STR-02: excludes warmup sets from volume and e1RM', () => {
    const sets = [
      { setIndex: 1, weightKg: 80, reps: 3, seconds: null, isWarmup: true },
      { setIndex: 2, weightKg: 60, reps: 5, seconds: null, isWarmup: false },
      { setIndex: 3, weightKg: 60, reps: 5, seconds: null, isWarmup: false },
      { setIndex: 4, weightKg: 60, reps: 5, seconds: null, isWarmup: false },
    ];
    expect(exerciseVolume(sets, 'ext')).toBe(900);
    expect(sessionBestE1rm(sets, 'ext')).toBe(70);
  });

  it('UT-STR-03: volume by loadType', () => {
    expect(
      exerciseVolume(
        [12, 10, 10].map((r, i) => ({ setIndex: i + 1, weightKg: null, reps: r, seconds: null, isWarmup: false })),
        'corp'
      )
    ).toBe(32);
    expect(
      exerciseVolume(
        [8, 8].map((r, i) => ({ setIndex: i + 1, weightKg: 10, reps: r, seconds: null, isWarmup: false })),
        'corp'
      )
    ).toBe(160);
    expect(
      exerciseVolume(
        [15, 15].map((r, i) => ({ setIndex: i + 1, weightKg: null, reps: r, seconds: null, isWarmup: false })),
        'liga'
      )
    ).toBe(30);
    expect(
      exerciseVolume(
        [45, 40].map((s, i) => ({ setIndex: i + 1, weightKg: null, reps: null, seconds: s, isWarmup: false })),
        'tiempo'
      )
    ).toBe(85);
  });

  it('UT-STR-04: first mark produces no PR medals', () => {
    const res = detectPRs(
      { id: 'hip-thrust', loadType: 'ext' },
      { hasHistory: false, maxWeightKg: null, maxE1rmKg: null, maxVolume: null, maxReps: null, maxSeconds: null },
      [{ setIndex: 1, weightKg: 60, reps: 10, seconds: null, isWarmup: false }]
    );
    expect(res).toEqual({ isFirstMark: true, prs: [] });
  });

  it('UT-STR-05: deduplicates max 1 PR per kind per exercise per session', () => {
    const res = detectPRs(
      { id: 'press-banca-barra', loadType: 'ext' },
      { hasHistory: true, maxWeightKg: 60, maxE1rmKg: 70, maxVolume: 1200, maxReps: null, maxSeconds: null },
      [
        { id: 'w', setIndex: 1, weightKg: 70, reps: 3, seconds: null, isWarmup: true },
        { id: 's1', setIndex: 2, weightKg: 62.5, reps: 5, seconds: null, isWarmup: false },
        { id: 's2', setIndex: 3, weightKg: 65, reps: 5, seconds: null, isWarmup: false },
        { id: 's3', setIndex: 4, weightKg: 60, reps: 6, seconds: null, isWarmup: false },
      ]
    );
    expect(res.prs).toHaveLength(2);
    expect(res.prs.find((p) => p.kind === 'peso')?.value).toBe(65);
    expect(res.prs.find((p) => p.kind === 'e1rm')?.value).toBe(75.833);
    expect(res.prs.find((p) => p.kind === 'volumen')).toBeUndefined();
  });

  it('UT-STR-06: PRs for corp/liga (reps, volume) and tiempo', () => {
    const pullup = detectPRs(
      { id: 'dominadas', loadType: 'corp' },
      { hasHistory: true, maxWeightKg: null, maxE1rmKg: null, maxVolume: 22, maxReps: 8, maxSeconds: null },
      [10, 8, 7].map((r, i) => ({ setIndex: i + 1, weightKg: null, reps: r, seconds: null, isWarmup: false }))
    );
    expect(pullup.prs.map((p) => ({ kind: p.kind, value: p.value }))).toEqual([
      { kind: 'reps', value: 10 },
      { kind: 'volumen', value: 25 },
    ]);

    const plank = detectPRs(
      { id: 'plancha', loadType: 'tiempo' },
      { hasHistory: true, maxWeightKg: null, maxE1rmKg: null, maxVolume: null, maxReps: null, maxSeconds: 45 },
      [{ setIndex: 1, weightKg: null, reps: null, seconds: 60, isWarmup: false }]
    );
    expect(plank.prs).toEqual([{ exerciseId: 'plancha', kind: 'tiempo', value: 60, setId: null, setIndex: 1 }]);
  });

  it('UT-STR-07: recomputes PR when edited set drops below previous best', () => {
    const summary = computeSessionSummary([
      {
        exercise: { id: 'press-banca-barra', loadType: 'ext' },
        history: { hasHistory: true, maxWeightKg: 60, maxE1rmKg: 70, maxVolume: 1200, maxReps: null, maxSeconds: null },
        sets: [
          { id: 's1', setIndex: 1, weightKg: 62.5, reps: 5, seconds: null, isWarmup: false },
          { id: 's2', setIndex: 2, weightKg: 60, reps: 5, seconds: null, isWarmup: false },
          { id: 's3', setIndex: 3, weightKg: 60, reps: 6, seconds: null, isWarmup: false },
        ],
      },
    ]);
    expect(summary.prs.find((p) => p.kind === 'peso')?.setId).toBe('s1');
    expect(summary.prs.find((p) => p.kind === 'e1rm')?.value).toBe(72.917);
  });
});

describe('UT-CAL-* MET calories & categories', () => {
  it('UT-CAL-01: strength subtracts cardio minutes and caps at 180 min', () => {
    const activeMin = strengthActiveMinutes(52, 15);
    expect(activeMin).toBe(37);
    expect(roundKcal(kcal(metStrength('normal'), 75, activeMin))).toBe(230);
    expect(strengthActiveMinutes(240, 0)).toBe(180);
  });

  it('UT-CAL-02: cardio uses velocity table only for walk/run when distance given', () => {
    expect(roundKcal(kcal(metCardio('trote', 'suave'), 75, 30))).toBe(265);
    expect(roundKcal(kcal(metCardio('trote', 'suave', 5.0, 30), 75, 30))).toBe(370);
    expect(roundKcal(kcal(metCardio('bici', 'moderada', 15.0, 30), 75, 30))).toBe(265);
  });

  it('UT-CAL-03: sport MET linear interpolation (Fut example D §10.4)', () => {
    const fut = findSportById('fut')!;
    expect(roundKcal(kcal(metSport(fut, 1), 75, 60))).toBe(375);
    expect(roundKcal(kcal(metSport(fut, 6), 75, 60))).toBe(585);
    expect(roundKcal(kcal(metSport(fut, 10), 75, 60))).toBe(750);
  });

  it('UT-CAL-04: selects latest body weight on or before activity date', () => {
    const weights = [
      { date: '2026-12-01', weightKg: 80 },
      { date: '2026-12-18', weightKg: 76 },
    ];
    expect(selectBodyWeightForDate(weights, '2026-12-15')).toBe(80);
    expect(selectBodyWeightForDate([], '2026-12-15', null)).toBeNull();
  });

  it('UT-CAL-05: categorizes activities cleanly into Pesas/Cardio/Deportes', () => {
    expect(activityCategory('strength')).toBe('pesas');
    expect(activityCategory('cardio_log')).toBe('cardio');
    expect(activityCategory('sport_log', 'cardio')).toBe('cardio');
    expect(activityCategory('sport_log', 'deporte')).toBe('deportes');
    const summary = periodSummary(
      [
        { date: '2026-12-21', category: 'pesas', minutes: 45, kcal: 280 },
        { date: '2026-12-21', category: 'cardio', minutes: 15, kcal: 110 },
        { date: '2026-12-22', category: 'deportes', minutes: 60, kcal: 585 },
      ],
      '2026-12-21',
      '2026-12-27'
    );
    expect(summary.totalMinutes).toBe(120);
    expect(summary.pesasKcal).toBe(280);
    expect(summary.cardioKcal).toBe(110);
    expect(summary.deportesKcal).toBe(585);
  });

  it('UT-CAL-06: food intake estimation from goal and preset', () => {
    expect(estimatedIntake(2000, 'ligero')).toBe(1700);
    expect(estimatedIntake(2000, 'en_meta')).toBe(2000);
    expect(estimatedIntake(2000, 'extra')).toBe(2400);
    expect(estimatedIntake(null, 'en_meta')).toBeNull();
  });
});

describe('UT-STK-* / UT-BAL / UT-MOT / UT-HM / UT-GOAL', () => {
  it('UT-STK-01: active day thresholds', () => {
    expect(
      dayStatus(
        {
          date: '2026-12-21',
          hasPlan: true,
          plannedActive: true,
          completedStrengthWorkSets: 0,
          sportMinutesMax: 0,
          totalCardioMinutes: 0,
          hasWildcard: false,
        },
        '2026-12-22'
      )
    ).toBe('fallado');
    expect(
      dayStatus(
        {
          date: '2026-12-21',
          hasPlan: true,
          plannedActive: true,
          completedStrengthWorkSets: 0,
          sportMinutesMax: 14,
          totalCardioMinutes: 0,
          hasWildcard: false,
        },
        '2026-12-22'
      )
    ).toBe('fallado');
    expect(
      dayStatus(
        {
          date: '2026-12-21',
          hasPlan: true,
          plannedActive: false,
          completedStrengthWorkSets: 0,
          sportMinutesMax: 0,
          totalCardioMinutes: 15,
          hasWildcard: false,
        },
        '2026-12-22'
      )
    ).toBe('activo');
  });

  it('UT-STK-02 & UT-STK-03: individual and shared streaks', () => {
    const days = [
      { date: '2026-12-21', status: 'activo' as const },
      { date: '2026-12-22', status: 'descanso' as const },
      { date: '2026-12-23', status: 'comodin' as const },
      { date: '2026-12-24', status: 'activo' as const },
      { date: '2026-12-25', status: 'activo' as const },
      { date: '2026-12-26', status: 'pendiente' as const },
    ];
    expect(individualStreak(days, '2026-12-26')).toBe(4);
    expect(bestIndividualStreak(days)).toBe(4);

    const a = [
      { date: '2026-12-21', status: 'activo' as const },
      { date: '2026-12-22', status: 'comodin' as const },
      { date: '2026-12-23', status: 'descanso' as const },
      { date: '2026-12-24', status: 'activo' as const },
      { date: '2026-12-25', status: 'activo' as const },
      { date: '2026-12-26', status: 'pendiente' as const },
    ];
    const b = [
      { date: '2026-12-21', status: 'descanso' as const },
      { date: '2026-12-22', status: 'descanso' as const },
      { date: '2026-12-23', status: 'activo' as const },
      { date: '2026-12-24', status: 'fallado' as const },
      { date: '2026-12-25', status: 'activo' as const },
      { date: '2026-12-26', status: 'pendiente' as const },
    ];
    expect(sharedStreak(a, b, '2026-12-26')).toBe(1);
    const bFixed = b.map((d) => (d.date === '2026-12-24' ? { ...d, status: 'comodin' as const } : d));
    // Solo el jueves (actividad + comodín) y el viernes (dos actividades) cuentan para ambos.
    expect(sharedStreak(a, bFixed, '2026-12-26')).toBe(2);

    // Hoy: A ya activo y B pendiente -> espera (no suma hoy todavía)
    expect(
      sharedStreak(
        [{ date: '2026-12-22', status: 'activo' }],
        [{ date: '2026-12-22', status: 'pendiente' }],
        '2026-12-22'
      )
    ).toBe(0);
    expect(
      sharedStreak(
        [
          { date: '2026-12-21', status: 'activo' },
          { date: '2026-12-22', status: 'activo' },
        ],
        [
          { date: '2026-12-21', status: 'activo' },
          { date: '2026-12-22', status: 'pendiente' },
        ],
        '2026-12-22'
      )
    ).toBe(1);
    // Cuando B también completa -> suma +1
    expect(
      sharedStreak(
        [
          { date: '2026-12-21', status: 'activo' },
          { date: '2026-12-22', status: 'activo' },
        ],
        [
          { date: '2026-12-21', status: 'activo' },
          { date: '2026-12-22', status: 'activo' },
        ],
        '2026-12-22'
      )
    ).toBe(2);
    // Un descanso sin visita no aporta el día; un comodín sí.
    expect(
      sharedStreak(
        [{ date: '2026-12-22', status: 'activo' }],
        [{ date: '2026-12-22', status: 'descanso' }],
        '2026-12-22'
      )
    ).toBe(0);
    expect(
      sharedStreak(
        [{ date: '2026-12-22', status: 'activo' }],
        [{ date: '2026-12-22', status: 'comodin' }],
        '2026-12-22'
      )
    ).toBe(1);

    // La visita a un descanso programado también puede iniciar una racha nueva.
    expect(
      dayStatus(
        {
          date: '2026-12-25',
          hasPlan: true,
          plannedActive: false,
          completedStrengthWorkSets: 0,
          sportMinutesMax: 0,
          totalCardioMinutes: 0,
          hasWildcard: false,
          visited: true,
        },
        '2026-12-25'
      )
    ).toBe('descanso_visitado');
    expect(
      individualStreak(
        [
          { date: '2026-12-21', status: 'descanso_visitado' },
          { date: '2026-12-22', status: 'activo' },
          { date: '2026-12-23', status: 'descanso_visitado' },
          { date: '2026-12-24', status: 'descanso' },
        ],
        '2026-12-24'
      )
    ).toBe(3);
    expect(
      sharedStreak(
        [
          { date: '2026-12-21', status: 'activo' },
          { date: '2026-12-22', status: 'descanso_visitado' },
          { date: '2026-12-23', status: 'descanso_visitado' },
        ],
        [
          { date: '2026-12-21', status: 'activo' },
          { date: '2026-12-22', status: 'descanso_visitado' },
          { date: '2026-12-23', status: 'descanso' },
        ],
        '2026-12-23'
      )
    ).toBe(2);
    expect(
      sharedStreak(
        [
          { date: '2026-12-21', status: 'activo' },
          { date: '2026-12-22', status: 'fallado' },
          { date: '2026-12-23', status: 'descanso_visitado' },
        ],
        [
          { date: '2026-12-21', status: 'activo' },
          { date: '2026-12-22', status: 'activo' },
          { date: '2026-12-23', status: 'descanso_visitado' },
        ],
        '2026-12-23'
      )
    ).toBe(1);
    // (descanso_visitado, comodin) extiende racha activa; (comodin, descanso) no visitado queda neutro.
    expect(
      sharedStreak(
        [
          { date: '2026-12-21', status: 'activo' },
          { date: '2026-12-22', status: 'descanso_visitado' },
          { date: '2026-12-23', status: 'descanso' },
        ],
        [
          { date: '2026-12-21', status: 'activo' },
          { date: '2026-12-22', status: 'comodin' },
          { date: '2026-12-23', status: 'comodin' },
        ],
        '2026-12-23'
      )
    ).toBe(2);
  });

  it('credits one wildcard immediately and waits for the other member on that date', () => {
    const date = '2026-12-22';
    const mine = [{ date, status: 'comodin' as const }];
    expect(individualStreak([...mine, ...mine], date)).toBe(1);
    expect(sharedStreak(mine, [], date)).toBe(0);
    expect(sharedStreak(mine, [{ date, status: 'pendiente' }], date)).toBe(0);
    for (const status of ['activo', 'comodin', 'descanso_visitado'] as const) {
      expect(sharedStreak(mine, [{ date, status }], date)).toBe(1);
      expect(sharedStreak([{ date, status }], mine, date)).toBe(1);
    }
  });

  it('keeps the historical best, resets on either failure and ignores future dates', () => {
    const days = new Map([
      ['2026-12-23', 'activo'], ['2026-12-22', 'comodin'], ['2026-12-21', 'activo'],
      ['2026-12-24', 'descanso_visitado'], ['2026-12-25', 'activo'],
    ] as const);
    const other = new Map([...days, ['2026-12-23', 'fallado']] as const);
    expect(streakTotals(days, '2026-12-24')).toEqual({ current: 4, best: 4 });
    expect(streakTotals(other, '2026-12-24')).toEqual({ current: 1, best: 2 });
    expect(streakTotals(days, '2026-12-24', other)).toEqual({ current: 1, best: 2 });
    expect(streakTotals(days, '2026-12-24', new Map())).toEqual({ current: 0, best: 0 });
  });

  it('UT-STK-04: wildcard month reset and window rules', () => {
    const used = ['2026-12-10', '2026-12-20'];
    expect(wildcardsRemaining(used, '2027-01-01', 2)).toBe(2);
    expect(
      canUseWildcard({
        targetDate: '2027-01-01',
        today: '2027-01-01',
        plannedActive: true,
        isActive: false,
        usedDates: used,
        limitPerMonth: 2,
      }).allowed
    ).toBe(true);
    expect(
      canUseWildcard({
        targetDate: '2026-12-31',
        today: '2027-01-01',
        plannedActive: true,
        isActive: false,
        usedDates: used,
        limitPerMonth: 2,
      }).allowed
    ).toBe(false);
    expect(
      canUseWildcard({
        targetDate: '2026-12-30',
        today: '2027-01-01',
        plannedActive: true,
        isActive: false,
        usedDates: [],
        limitPerMonth: 2,
      }).allowed
    ).toBe(false);
  });

  it('UT-BAL-01: effective sets and monthly warnings only at >= 8 sessions', () => {
    const bench = findExerciseById('press-banca-barra')!;
    const row = findExerciseById('remo-polea')!;
    const sets = effectiveSetsByMuscle([{ exercise: bench, workSetsCount: 4 }]);
    expect(sets.pecho).toBe(4);
    expect(sets.triceps).toBe(2);
    expect(sets.hombros).toBe(2);

    const unbalanced = [
      { exercise: bench, workSetsCount: 30 },
      { exercise: row, workSetsCount: 10 },
    ];
    expect(balanceWarnings(unbalanced, 7)).toEqual([]);
    const warns = balanceWarnings(unbalanced, 8);
    expect(warns.some((w) => w.code === 'push_pull')).toBe(true);
    expect(warns.some((w) => w.code === 'low_legs')).toBe(true);
  });

  it('UT-MOT-01: context resolution, deterministic selection & 7-day rotation', () => {
    expect(
      resolveContext({
        myActiveToday: false,
        partnerActiveToday: true,
        plannedToday: true,
        wildcardUsedToday: false,
        hourLocal: 12,
        hadPrLast24h: false,
        daysSinceLastActive: 1,
        goalCloseToComplete: false,
      })
    ).toBe('pareja_ya_entreno');

    const picked = pickMessage(
      'pareja_ya_entreno',
      [
        { id: 'm1', context: 'pareja_ya_entreno', body: 'Vamos {pareja}!' },
        { id: 'm2', context: 'pareja_ya_entreno', body: 'Tú puedes 🔥' },
      ],
      [{ messageId: 'm1', shownOn: '2026-12-18' }],
      '2026-12-21',
      { pareja: 'Sofi', yo: 'Jorge', racha: 5, racha_juntos: 3 }
    );
    expect(picked.messageId).toBe('m2');
    expect(picked.text).toBe('Tú puedes 🔥');
    expect(
      pickMessage(
        'pareja_ya_entreno',
        [{ id: 'm1', context: 'pareja_ya_entreno', body: 'Hola {pareja}' }],
        [{ messageId: 'm1', shownOn: '2026-12-20' }],
        '2026-12-21',
        { pareja: 'Sofi', yo: 'Jorge', racha: 5, racha_juntos: 3 }
      ).text
    ).toBe('Sofi ya entrenó hoy. ¿Te sumas?');
  });

  it('UT-HM-01: heatmap intensity levels', () => {
    expect([0, 1, 29, 30, 59, 60, 89, 90, 140].map(heatmapLevel)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4]);
    expect(togetherHeatmapLevel(false, false)).toBe(0);
    expect(togetherHeatmapLevel(true, false)).toBe(1);
    expect(togetherHeatmapLevel(true, true)).toBe(2);
  });

  it('UT-GOAL-01: team goals and achievements', () => {
    const res = goalProgress(
      { metric: 'sesiones_juntos', target: 1, periodStart: '2026-12-21', periodEnd: '2026-12-27' },
      [
        { userId: 'a', date: '2026-12-26', kind: 'strength', minutes: 50, distanceKm: 0, isActiveDay: true, isSharedDayAccepted: true },
        { userId: 'b', date: '2026-12-26', kind: 'strength', minutes: 45, distanceKm: 0, isActiveDay: true, isSharedDayAccepted: true },
      ],
      'a',
      'b'
    );
    expect(res.achieved).toBe(true);
    expect(res.current).toBe(1);

    const earned = evaluateAchievements({
      completedSessionsCount: 1,
      togetherSessionsCount: 1,
      bestIndividualStreak: 7,
      bestSharedStreak: 0,
      achievedTeamGoalsCount: 0,
      hasPerfectWeek: true,
      hasEarlyMorningSession: true,
    });
    expect(earned).toContain('first_workout');
    expect(earned).toContain('first_together_session');
    expect(earned).toContain('streak_7');
    expect(earned).toContain('semana_perfecta');
    expect(earned).toContain('madrugador');
  });
});
