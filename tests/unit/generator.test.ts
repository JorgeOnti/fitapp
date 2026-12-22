import { describe, expect, it } from 'vitest';
import { generateWeek } from '@/domain/generator';
import { findExerciseById } from '@/domain/library';
import { prescribe, autoCardioBlock, trimToDuration } from '@/domain/generator/prescription';
import { suggestLoad } from '@/domain/generator/progression';
import { suggestSharedDay } from '@/domain/generator/shared-day';
import { fillSlots } from '@/domain/generator/slots';
import type { LastPerformanceEntry, PlannedDay, WeeklySurveyInput } from '@/domain/types';

const BASE_SURVEY: WeeklySurveyInput = {
  weekStart: '2026-12-21',
  availableDays: [1, 2, 3, 5, 6],
  equipment: 'gym',
  durationMin: 60,
  sports: [{ sportId: 'fut', days: [2] }],
  focus: 'hipertrofia',
  pains: [],
};

describe('UT-GEN-* weekly generator', () => {
  it('UT-GEN-01: deterministic pure output across 50 runs', () => {
    const first = generateWeek({ survey: BASE_SURVEY });
    for (let i = 0; i < 50; i++) {
      expect(generateWeek({ survey: BASE_SURVEY })).toEqual(first);
    }
  });

  it('UT-GEN-02: reference case D §7.12 exact assignment', () => {
    const plan = generateWeek({ survey: BASE_SURVEY });
    expect(plan.strengthCount).toBe(4);
    expect(plan.days.map((d) => ({ dow: d.dow, kind: d.kind, template: d.template, sportId: d.sportId }))).toEqual([
      { dow: 1, kind: 'fuerza', template: 'TORSO-A', sportId: null },
      { dow: 2, kind: 'deporte', template: null, sportId: 'fut' },
      { dow: 3, kind: 'fuerza', template: 'PIERNA-A', sportId: null },
      { dow: 4, kind: 'descanso', template: null, sportId: null },
      { dow: 5, kind: 'fuerza', template: 'TORSO-B', sportId: null },
      { dow: 6, kind: 'fuerza', template: 'PIERNA-B', sportId: null },
      { dow: 7, kind: 'descanso', template: null, sportId: null },
    ]);
  });

  it('UT-GEN-03: avoids leg day next to Fut when rotation allows it', () => {
    const plan = generateWeek({
      survey: {
        ...BASE_SURVEY,
        availableDays: [1, 2, 4, 6, 7],
        sports: [{ sportId: 'fut', days: [1] }],
      },
    });
    expect(plan.days.map((d) => d.template ?? d.sportId ?? 'descanso')).toEqual([
      'fut',
      'TORSO-A',
      'descanso',
      'PIERNA-A',
      'descanso',
      'TORSO-B',
      'PIERNA-B',
    ]);
  });

  it('UT-GEN-04: focus caps and minimum 1 rest day', () => {
    const base = { ...BASE_SURVEY, availableDays: [1, 2, 3, 4, 5, 6, 7] as WeeklySurveyInput['availableDays'], sports: [] };
    expect(generateWeek({ survey: { ...base, focus: 'fuerza' } }).strengthCount).toBe(4);
    expect(generateWeek({ survey: { ...base, focus: 'hipertrofia' } }).strengthCount).toBe(5);
    expect(generateWeek({ survey: { ...base, focus: 'mantenerme' } }).strengthCount).toBe(4);
    expect(generateWeek({ survey: { ...base, focus: 'ligera' } }).strengthCount).toBe(3);

    const withTwoClasses = generateWeek({
      survey: { ...base, focus: 'hipertrofia', sports: [{ sportId: 'clase', days: [2, 4] }] },
    });
    expect(withTwoClasses.strengthCount).toBe(4);
    expect(withTwoClasses.days.filter((d) => d.kind === 'descanso')).toHaveLength(1);
  });

  it('UT-GEN-05: high weekly sport impact caps strength sessions', () => {
    const base = { ...BASE_SURVEY, availableDays: [1, 2, 3, 4, 5, 6, 7] as WeeklySurveyInput['availableDays'] };
    const impact4 = generateWeek({ survey: { ...base, sports: [{ sportId: 'fut', days: [2, 4] }] } });
    expect(impact4.weeklyImpact).toBe(4);
    expect(impact4.strengthCount).toBe(3);
    expect(impact4.days.filter((d) => d.kind === 'fuerza').map((d) => d.template)).toEqual([
      'FB-A',
      'FB-B',
      'FB-C',
    ]);

    const impact6 = generateWeek({
      survey: {
        ...base,
        sports: [
          { sportId: 'fut', days: [2, 4] },
          { sportId: 'volley', days: [6] },
        ],
      },
    });
    expect(impact6.weeklyImpact).toBe(6);
    expect(impact6.strengthCount).toBe(2);

    const allSports = generateWeek({
      survey: { ...base, sports: [{ sportId: 'clase', days: [1, 2, 3, 4, 5, 6] }] },
    });
    expect(allSports.strengthCount).toBe(0);
    expect(allSports.message).toBe('Esta semana tus deportes son tu entreno 💪');
  });

  it('UT-GEN-06: sport on non-available day is respected as fixed', () => {
    const plan = generateWeek({
      survey: { ...BASE_SURVEY, availableDays: [1, 3, 5], sports: [{ sportId: 'fut', days: [4] }] },
    });
    expect(plan.days.find((d) => d.dow === 4)?.kind).toBe('deporte');
    expect(plan.days.find((d) => d.dow === 4)?.sportId).toBe('fut');
    expect(plan.strengthCount).toBe(3);
  });

  it('UT-GEN-07: consecutive penalties and partner overlap bonus (+2)', () => {
    const noPartner = generateWeek({
      survey: { ...BASE_SURVEY, availableDays: [1, 2, 3, 5, 6], sports: [], focus: 'ligera' },
    });
    expect(noPartner.days.filter((d) => d.kind === 'fuerza').map((d) => d.dow)).toEqual([1, 3, 5]);

    const withPartner = generateWeek({
      survey: { ...BASE_SURVEY, availableDays: [1, 2, 3, 5, 6], sports: [], focus: 'ligera' },
      partner: { availableDays: [6], sportDays: [] },
    });
    expect(withPartner.days.filter((d) => d.kind === 'fuerza').map((d) => d.dow)).toEqual([1, 3, 6]);
  });

  it('UT-GEN-08: filters high stress (A), prefers non-M, and raises reps for medium stress (M)', () => {
    const filled = fillSlots(
      'TORSO-A',
      60,
      {
        equipment: 'gym',
        pains: ['espalda_baja', 'hombros'],
        customExercises: [],
        favorites: new Set(),
        previousWeekSlotMap: new Map(),
        usedInWeek: new Set(),
      },
      new Set()
    );
    const ids = filled.map((s) => s.exercise.id);
    expect(ids).not.toContain('press-militar-barra');
    expect(ids).not.toContain('press-hombro-mancuernas');
    expect(ids).not.toContain('pike-push-up');
    expect(ids).not.toContain('remo-barra');
    expect(filled[0]?.exercise.id).toBe('press-pecho-maquina');
    expect(filled[2]?.exercise.id).toBe('face-pull');

    const squat = findExerciseById('sentadilla-barra')!;
    const rx = prescribe('principal', 'hipertrofia', squat.loadType, squat, {
      durationMin: 60,
      weeklyImpact: 0,
      template: 'PIERNA-A',
      mediumStress: true,
    });
    expect(rx.repsMin).toBe(10);
    expect(rx.repsMax).toBe(10);
    expect(rx.note).toBe('⚠ Rango cómodo, sin dolor');
    expect(rx.note).not.toMatch(/rodilla/i);
  });

  it('UT-GEN-09: exhausted fallback drops slots without repeating exercises in session', () => {
    const filled = fillSlots(
      'TORSO-A',
      60,
      {
        equipment: 'casa',
        pains: ['munecas'],
        customExercises: [],
        favorites: new Set(),
        previousWeekSlotMap: new Map(),
        usedInWeek: new Set(),
      },
      new Set()
    );
    const ids = filled.map((s) => s.exercise.id);
    // Sin opciones de empuje/tirón vertical en casa con muñecas marcadas: cae a core sin repetir.
    expect(ids).toEqual(['plancha', 'remo-invertido', 'ytw-suelo', 'dead-bug', 'crunch', 'elevacion-piernas']);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain('lagartijas');
    expect(ids).not.toContain('fondos-banco');
  });

  it('UT-GEN-10: priority Favorite > Previous week slot > Curated', () => {
    const filled = fillSlots(
      'TORSO-A',
      60,
      {
        equipment: 'gym',
        pains: [],
        customExercises: [],
        favorites: new Set(['press-mancuernas']),
        previousWeekSlotMap: new Map([['TORSO-A:1', 'remo-mancuerna']]),
        usedInWeek: new Set(),
      },
      new Set()
    );
    expect(filled[0]?.exercise.id).toBe('press-mancuernas');
    expect(filled[1]?.exercise.id).toBe('remo-mancuerna');
  });

  it('UT-GEN-11: trims slots to target duration and applies 30 min principal reduction', () => {
    const torsoFuerza = [
      { sets: 4, restSeconds: 180 },
      { sets: 4, restSeconds: 180 },
      { sets: 3, restSeconds: 120 },
      { sets: 3, restSeconds: 120 },
      { sets: 3, restSeconds: 75 },
    ];
    const trimmed45 = trimToDuration(torsoFuerza, 45);
    expect(trimmed45.items).toHaveLength(3);
    expect(trimmed45.estimatedMinutes).toBe(43);

    const bench = findExerciseById('press-banca-barra')!;
    const rx30 = prescribe('principal', 'fuerza', 'ext', bench, {
      durationMin: 30,
      weeklyImpact: 0,
      template: 'FB-A',
      mediumStress: false,
    });
    expect(rx30.sets).toBe(3);

    const fb30 = [
      { sets: 3, restSeconds: 180 },
      { sets: 3, restSeconds: 180 },
      { sets: 3, restSeconds: 120 },
      { sets: 3, restSeconds: 120 },
    ];
    expect(trimToDuration(fb30, 30).items).toHaveLength(3);
  });

  it('UT-GEN-12: simple progression suggestions (suggestLoad)', () => {
    const bench = findExerciseById('press-banca-barra')!;
    const plank = findExerciseById('plancha')!;
    const rx = { repsMin: 8, repsMax: 10 };

    expect(suggestLoad(undefined, rx, bench)).toEqual({ suggestedWeightKg: null, progressionHint: null });

    const allTop: LastPerformanceEntry = {
      exerciseId: bench.id,
      sets: [1, 2, 3, 4].map((i) => ({ setIndex: i, weightKg: 60, reps: 10, seconds: null, isWarmup: false })),
    };
    expect(suggestLoad(allTop, rx, bench)).toEqual({ suggestedWeightKg: 62.5, progressionHint: '+2.5 kg' });

    const mixed: LastPerformanceEntry = {
      exerciseId: bench.id,
      sets: [10, 9, 8, 8].map((r, i) => ({ setIndex: i + 1, weightKg: 60, reps: r, seconds: null, isWarmup: false })),
    };
    expect(suggestLoad(mixed, rx, bench)).toEqual({ suggestedWeightKg: 60, progressionHint: null });

    const missed: LastPerformanceEntry = {
      exerciseId: bench.id,
      sets: [8, 7, 6, 6].map((r, i) => ({ setIndex: i + 1, weightKg: 60, reps: r, seconds: null, isWarmup: false })),
    };
    expect(suggestLoad(missed, rx, bench)).toEqual({ suggestedWeightKg: 60, progressionHint: 'mantener' });

    const plankTop: LastPerformanceEntry = {
      exerciseId: plank.id,
      sets: [1, 2, 3].map((i) => ({ setIndex: i, weightKg: null, reps: null, seconds: 45, isWarmup: false })),
    };
    expect(suggestLoad(plankTop, { repsMin: 30, repsMax: 45 }, plank)).toEqual({
      suggestedWeightKg: null,
      progressionHint: '+5 s',
    });
  });

  it('UT-GEN-13: optional auto cardio respects knees and 30 min duration', () => {
    expect(autoCardioBlock(true, 60, 'hipertrofia', [])).toEqual({
      cardioType: 'caminata',
      minutes: 10,
      intensity: 'suave',
      distanceKm: null,
      autoAdded: true,
    });
    expect(autoCardioBlock(true, 60, 'ligera', ['rodillas'])).toEqual({
      cardioType: 'bici',
      minutes: 20,
      intensity: 'moderada',
      distanceKm: null,
      autoAdded: true,
    });
    expect(autoCardioBlock(true, 30, 'hipertrofia', [])).toBeNull();
    expect(autoCardioBlock(false, 60, 'hipertrofia', [])).toBeNull();
  });

  it('UT-GEN-14: shared day suggestion prefers weekends and never mutates plans', () => {
    const mkDay = (date: string, dow: 1 | 2 | 3 | 4 | 5 | 6 | 7, kind: PlannedDay['kind']): PlannedDay => ({
      date,
      dow,
      kind,
      template: kind === 'fuerza' ? 'TORSO-A' : null,
      title: null,
      sportId: kind === 'deporte' ? 'fut' : null,
      estimatedMinutes: null,
      exercises: [],
      cardioBlocks: [],
    });

    const planA = [mkDay('2026-12-23', 3, 'fuerza'), mkDay('2026-12-26', 6, 'fuerza')];
    const planB = [mkDay('2026-12-23', 3, 'fuerza'), mkDay('2026-12-26', 6, 'fuerza')];
    expect(
      suggestSharedDay(
        planA,
        planB,
        { availableDays: [3, 6], sportDays: [] },
        { availableDays: [3, 6], sportDays: [] },
        '2026-12-21'
      )
    ).toEqual({ date: '2026-12-26', requiresMove: false });

    const planA2 = [mkDay('2026-12-24', 4, 'descanso'), mkDay('2026-12-26', 6, 'fuerza')];
    const planB2 = [mkDay('2026-12-24', 4, 'fuerza'), mkDay('2026-12-26', 6, 'descanso')];
    expect(
      suggestSharedDay(
        planA2,
        planB2,
        { availableDays: [4, 6], sportDays: [] },
        { availableDays: [4, 6], sportDays: [] },
        '2026-12-21'
      )
    ).toEqual({ date: '2026-12-26', requiresMove: true });

    expect(
      suggestSharedDay(
        [mkDay('2026-12-22', 2, 'fuerza')],
        [mkDay('2026-12-22', 2, 'deporte')],
        { availableDays: [2], sportDays: [] },
        { availableDays: [2], sportDays: [2] },
        '2026-12-21'
      )
    ).toBeNull();
  });

  it('UT-GEN-15: custom split keeps the chosen muscle-group order and spaces leg days', () => {
    const plan = generateWeek({
      survey: {
        ...BASE_SURVEY,
        availableDays: [1, 2, 3, 4, 5, 6],
        sports: [],
        splitMode: 'custom',
        dayFocuses: ['PECHO-ESPALDA', 'GLUTEO-CUAD', 'HOMBRO-BRAZOS', 'GLUTEO-FEMORAL'],
      },
    });
    const strength = plan.days.filter((d) => d.kind === 'fuerza');
    expect(strength.map((d) => d.template)).toEqual(['PECHO-ESPALDA', 'GLUTEO-CUAD', 'HOMBRO-BRAZOS', 'GLUTEO-FEMORAL']);
    expect(strength.map((d) => d.title)).toEqual(['Pecho y espalda', 'Glúteo y cuádriceps', 'Hombro y brazos', 'Glúteo y femoral']);
    expect(plan.strengthCount).toBe(4);
    // Glúteo y femoral incluye trabajo de femoral (curl o peso muerto rumano)
    const gf = strength[3]!.exercises.map((e) => e.exerciseId);
    expect(gf.some((id) => ['peso-muerto-rumano', 'curl-femoral-maquina'].includes(id))).toBe(true);
  });

  it('UT-GEN-16: custom split repeats alternate variants and is capped leaving one rest day', () => {
    const plan = generateWeek({
      survey: {
        ...BASE_SURVEY,
        availableDays: [1, 2, 3, 4, 5, 6, 7],
        sports: [],
        splitMode: 'custom',
        dayFocuses: ['FB-A', 'FB-A', 'FB-A', 'FB-A', 'FB-A', 'FB-A', 'FB-A'],
      },
    });
    const templates = plan.days.filter((d) => d.kind === 'fuerza').map((d) => d.template);
    expect(templates).toHaveLength(6);
    expect(templates.slice(0, 3)).toEqual(['FB-A', 'FB-B', 'FB-C']);
    expect(plan.message).toMatch(/solo caben 6/);
  });

  it('UT-GEN-17: disliked exercises are never scheduled and favorites win', () => {
    const plan = generateWeek({
      survey: { ...BASE_SURVEY, sports: [] },
      dislikes: ['press-banca-barra', 'sentadilla-barra'],
      favorites: ['hip-thrust'],
    });
    const ids = plan.days.flatMap((d) => d.exercises.map((e) => e.exerciseId));
    expect(ids).not.toContain('press-banca-barra');
    expect(ids).not.toContain('sentadilla-barra');
    expect(ids).toContain('hip-thrust');
  });

  it('UT-GEN-18: priority muscles add volume and turn auto leg days into glute days', () => {
    const plain = generateWeek({ survey: BASE_SURVEY });
    const prio = generateWeek({ survey: { ...BASE_SURVEY, priorityMuscles: ['gluteos', 'espalda'] } });
    expect(prio.days.filter((d) => d.kind === 'fuerza').map((d) => d.template)).toEqual([
      'TORSO-A',
      'GLUTEO-CUAD',
      'TORSO-B',
      'GLUTEO-FEMORAL',
    ]);
    const backSets = (p: typeof plain) =>
      p.days
        .filter((d) => d.template?.startsWith('TORSO'))
        .flatMap((d) => d.exercises)
        .filter((e) => e.slotPattern === 'tiron_h' || e.slotPattern === 'tiron_v')
        .reduce((s, e) => s + e.sets, 0);
    expect(backSets(prio)).toBeGreaterThan(backSets(plain));
  });

  it('UT-GEN-19: mid-week regeneration only plans remaining days and complements what was done', () => {
    const survey: WeeklySurveyInput = { ...BASE_SURVEY, availableDays: [1, 2, 3, 4, 5, 6], sports: [] };
    expect(generateWeek({ survey }).strengthCount).toBe(5);

    // Lunes ya hizo Torso A con press de banca; regenera el jueves.
    const regen = generateWeek({
      survey,
      progress: {
        fromDate: '2026-12-24',
        done: [{ date: '2026-12-21', template: 'TORSO-A' }],
        usedExerciseIds: ['press-banca-barra'],
      },
    });
    const planned = regen.days.filter((d) => d.kind === 'fuerza');
    expect(planned.every((d) => d.date >= '2026-12-24')).toBe(true);
    expect(planned.map((d) => d.template)).not.toContain('TORSO-A');
    expect(planned.length).toBe(Math.min(3, regen.strengthCount - 1));
    expect(planned.flatMap((d) => d.exercises.map((e) => e.exerciseId))).not.toContain('press-banca-barra');
    expect(regen.message).toMatch(/Ya llevas 1 entreno/);
  });
});
