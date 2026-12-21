import { describe, expect, it } from 'vitest';
import { localTimeHHMM } from '@/domain/dates';
import { findExerciseById } from '@/domain/library';
import { metRangeForImpact } from '@/domain/sports';
import { metCardio } from '@/domain/calories';
import { goalProgress } from '@/domain/goals';
import { pickMessage, resolveContext } from '@/domain/motivation';
import { prescribe, autoCardioBlock } from '@/domain/generator/prescription';
import { suggestLoad } from '@/domain/generator/progression';
import { balanceWarnings } from '@/domain/balance';
import { canUseWildcard } from '@/domain/streaks';
import { computeSessionSummary } from '@/domain/strength';

describe('UT-* edge cases & full branch coverage', () => {
  it('covers localTimeHHMM and metRangeForImpact', () => {
    expect(localTimeHHMM('2026-12-21T03:30:00Z', 'America/Mexico_City')).toBe('21:30');
    expect(metRangeForImpact('alto')).toEqual({ metMin: 5.0, metMax: 10.0 });
    expect(metRangeForImpact('moderado')).toEqual({ metMin: 4.0, metMax: 8.0 });
    expect(metRangeForImpact('bajo')).toEqual({ metMin: 2.5, metMax: 5.0 });
  });

  it('covers walk & run speed MET brackets', () => {
    expect(metCardio('caminata', 'suave', 1.5, 30)).toBe(2.8);
    expect(metCardio('caminata', 'suave', 2.4, 30)).toBe(3.5);
    expect(metCardio('caminata', 'suave', 3.0, 30)).toBe(4.3);
    expect(metCardio('caminata', 'suave', 3.5, 30)).toBe(5.0);
    expect(metCardio('trote', 'suave', 3.5, 30)).toBe(7.0);
    expect(metCardio('trote', 'suave', 4.5, 30)).toBe(8.3);
    expect(metCardio('trote', 'suave', 5.0, 30)).toBe(9.8);
    expect(metCardio('trote', 'suave', 6.0, 30)).toBe(11.0);
    expect(metCardio('trote', 'suave', 7.0, 30)).toBe(11.8);
  });

  it('covers all goal metrics', () => {
    const base = { periodStart: '2026-12-21', periodEnd: '2026-12-27' };
    const acts = [
      { userId: 'a', date: '2026-12-21', kind: 'strength' as const, minutes: 50, distanceKm: 0, isActiveDay: true, isSharedDayAccepted: false },
      { userId: 'b', date: '2026-12-21', kind: 'cardio' as const, minutes: 30, distanceKm: 4.5, isActiveDay: true, isSharedDayAccepted: false },
      { userId: 'a', date: '2026-12-22', kind: 'cardio' as const, minutes: 20, distanceKm: 2.5, isActiveDay: true, isSharedDayAccepted: false },
      { userId: 'b', date: '2026-12-22', kind: 'strength' as const, minutes: 40, distanceKm: 0, isActiveDay: true, isSharedDayAccepted: false },
    ];
    expect(goalProgress({ ...base, metric: 'sesiones', target: 2 }, acts, 'a', 'b').current).toBe(2);
    expect(goalProgress({ ...base, metric: 'dias_activos', target: 4 }, acts, 'a', 'b').current).toBe(4);
    expect(goalProgress({ ...base, metric: 'minutos_activos', target: 140 }, acts, 'a', 'b').current).toBe(140);
    expect(goalProgress({ ...base, metric: 'km_cardio', target: 7 }, acts, 'a', 'b').current).toBe(7);
    expect(goalProgress({ ...base, metric: 'racha_compartida', target: 5 }, acts, 'a', 'b', 5).achieved).toBe(true);
  });

  it('covers remaining motivation contexts and cualquier fallback', () => {
    const base = {
      myActiveToday: false,
      partnerActiveToday: false,
      plannedToday: false,
      wildcardUsedToday: false,
      hourLocal: 10,
      hadPrLast24h: false,
      daysSinceLastActive: null,
      goalCloseToComplete: false,
    };
    expect(resolveContext({ ...base, myActiveToday: true, partnerActiveToday: true })).toBe('ambos_entrenaron');
    expect(resolveContext({ ...base, hadPrLast24h: true })).toBe('despues_de_pr');
    expect(resolveContext({ ...base, wildcardUsedToday: true })).toBe('comodin_usado');
    expect(resolveContext({ ...base, goalCloseToComplete: true })).toBe('meta_cerca');
    expect(resolveContext({ ...base, plannedToday: true, hourLocal: 19 })).toBe('racha_en_riesgo');
    expect(resolveContext({ ...base, daysSinceLastActive: 4 })).toBe('regreso');
    expect(resolveContext({ ...base, plannedToday: true })).toBe('dia_entreno_pendiente');
    expect(resolveContext(base)).toBe('dia_descanso');

    const anyMsg = pickMessage(
      'dia_descanso',
      [{ id: 'any1', context: 'cualquiera', body: 'Descansa {yo} ({racha_juntos})' }],
      [],
      '2026-12-21',
      { pareja: 'Sofi', yo: 'Jorge', racha: 2, racha_juntos: 4 }
    );
    expect(anyMsg.text).toBe('Descansa Jorge (4)');

    const stable = pickMessage(
      'dia_descanso',
      [{ id: 'any1', context: 'cualquiera', body: 'Descansa {yo}' }],
      [{ messageId: 'any1', shownOn: '2026-12-21' }],
      '2026-12-21',
      { pareja: 'Sofi', yo: 'Jorge', racha: 2, racha_juntos: 4 }
    );
    expect(stable.messageId).toBe('any1');
  });

  it('covers progression, prescription, wildcard & balance edge cases', () => {
    const plank = findExerciseById('plancha')!;
    expect(prescribe('accesorio', 'ligera', 'tiempo', plank, {
      durationMin: 60,
      weeklyImpact: 0,
      template: 'FB-A',
      mediumStress: false,
    })).toMatchObject({ sets: 2, repsMin: 20, repsMax: 30 });

    const squat = findExerciseById('sentadilla-barra')!;
    expect(prescribe('principal', 'hipertrofia', 'ext', squat, {
      durationMin: 60,
      weeklyImpact: 4,
      template: 'PIERNA-A',
      mediumStress: false,
    }).sets).toBe(3);

    expect(autoCardioBlock(true, 60, 'mantenerme', [])?.minutes).toBe(15);

    const pushup = findExerciseById('lagartijas')!;
    expect(
      suggestLoad(
        {
          exerciseId: pushup.id,
          sets: [{ setIndex: 1, weightKg: null, reps: 15, seconds: null, isWarmup: false }],
        },
        { repsMin: 10, repsMax: 15 },
        pushup
      ).progressionHint
    ).toBe('+1–2 reps');

    const bench = findExerciseById('press-banca-barra')!;
    expect(
      suggestLoad(
        {
          exerciseId: bench.id,
          sets: [{ setIndex: 1, weightKg: null, reps: 10, seconds: null, isWarmup: false }],
        },
        { repsMin: 8, repsMax: 10 },
        bench
      )
    ).toEqual({ suggestedWeightKg: null, progressionHint: null });

    expect(
      suggestLoad(
        {
          exerciseId: bench.id,
          sets: [{ setIndex: 1, weightKg: 60, reps: 10, seconds: null, isWarmup: true }],
        },
        { repsMin: 8, repsMax: 10 },
        bench
      )
    ).toEqual({ suggestedWeightKg: null, progressionHint: null });

    expect(
      canUseWildcard({
        targetDate: '2026-12-21',
        today: '2026-12-21',
        plannedActive: false,
        isActive: false,
        usedDates: [],
        limitPerMonth: 2,
      }).allowed
    ).toBe(false);
    expect(
      canUseWildcard({
        targetDate: '2026-12-21',
        today: '2026-12-21',
        plannedActive: true,
        isActive: true,
        usedDates: [],
        limitPerMonth: 2,
      }).allowed
    ).toBe(false);
    expect(
      canUseWildcard({
        targetDate: '2026-12-21',
        today: '2026-12-21',
        plannedActive: true,
        isActive: false,
        usedDates: ['2026-12-21'],
        limitPerMonth: 2,
      }).allowed
    ).toBe(false);

    expect(
      balanceWarnings(
        [
          { exercise: bench, workSetsCount: 10 },
          { exercise: squat, workSetsCount: 10 },
        ],
        8
      ).some((w) => w.code === 'knee_hip' || w.code === 'push_pull')
    ).toBe(true);

    const summary = computeSessionSummary([
      {
        exercise: { id: 'dominadas', loadType: 'corp' },
        history: { hasHistory: false, maxWeightKg: null, maxE1rmKg: null, maxVolume: null, maxReps: null, maxSeconds: null },
        sets: [{ setIndex: 1, weightKg: 10, reps: 8, seconds: null, isWarmup: false }],
      },
    ]);
    expect(summary.volumeKg).toBe(80);
    expect(summary.firstMarks).toEqual(['dominadas']);
  });
});
