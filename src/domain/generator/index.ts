import { daysOfWeek } from '../dates';
import type {
  Exercise,
  LastPerformanceEntry,
  PartnerAvailability,
  PlannedDay,
  PlannedExercise,
  Sport,
  WeeklySurveyInput,
} from '../types';
import {
  TEMPLATE_TITLES,
  assignDays,
  candidateDays,
  highImpactSportDays,
  sportDaysMap,
  strengthSessionCount,
  weeklyImpact,
} from './days';
import { autoCardioBlock, prescribe, trimToDuration } from './prescription';
import { suggestLoad } from './progression';
import { fillSlots } from './slots';

export const GENERATOR_VERSION = '1.0.0';

export interface GeneratorInput {
  survey: WeeklySurveyInput;
  partner?: PartnerAvailability | null;
  customExercises?: readonly Exercise[];
  customSports?: readonly Sport[];
  favorites?: readonly string[];
  previousWeekSlotMap?: ReadonlyMap<string, string>;
  lastPerformance?: readonly LastPerformanceEntry[];
  autoCardio?: boolean;
}

export interface GeneratedWeek {
  weekStart: string;
  generatorVersion: string;
  days: PlannedDay[];
  strengthCount: number;
  weeklyImpact: number;
  message: string | null;
}

export function generateWeek(input: GeneratorInput): GeneratedWeek {
  const customExercises = input.customExercises ?? [];
  const customSports = input.customSports ?? [];
  const favSet = new Set(input.favorites ?? []);
  const prevMap = input.previousWeekSlotMap ?? new Map<string, string>();
  const lastPerfMap = new Map((input.lastPerformance ?? []).map((p) => [p.exerciseId, p]));

  const sportMap = sportDaysMap(input.survey.sports, customSports);
  const sportDaySet = new Set(sportMap.keys());
  const highDays = highImpactSportDays(input.survey.sports, customSports);
  const impact = weeklyImpact(input.survey.sports, customSports);
  const candidates = candidateDays(input.survey.availableDays, sportDaySet);
  const n = strengthSessionCount(input.survey.focus, candidates.length, sportDaySet.size, impact);

  const assignments = assignDays(candidates, n, highDays, input.partner);
  const assignmentByDow = new Map(assignments.map((a) => [a.day, a.template]));

  const usedInWeek = new Set<string>();
  const cardioBlock = autoCardioBlock(
    Boolean(input.autoCardio),
    input.survey.durationMin,
    input.survey.focus,
    input.survey.pains
  );

  const weekDates = daysOfWeek(input.survey.weekStart);
  const days: PlannedDay[] = weekDates.map(({ date, dow }) => {
    const sportId = sportMap.get(dow);
    if (sportId) {
      return {
        date,
        dow,
        kind: 'deporte',
        template: null,
        title: null,
        sportId,
        estimatedMinutes: null,
        exercises: [],
        cardioBlocks: [],
      };
    }

    const template = assignmentByDow.get(dow);
    if (!template) {
      return {
        date,
        dow,
        kind: 'descanso',
        template: null,
        title: null,
        sportId: null,
        estimatedMinutes: null,
        exercises: [],
        cardioBlocks: [],
      };
    }

    const filled = fillSlots(
      template,
      input.survey.durationMin,
      {
        equipment: input.survey.equipment,
        pains: input.survey.pains,
        customExercises,
        favorites: favSet,
        previousWeekSlotMap: prevMap,
        usedInWeek,
      },
      usedInWeek
    );

    const prescribed: PlannedExercise[] = filled.map((slot) => {
      const rx = prescribe(slot.slotType, input.survey.focus, slot.exercise.loadType, slot.exercise, {
        durationMin: input.survey.durationMin,
        weeklyImpact: impact,
        template,
        mediumStress: slot.mediumStress,
      });
      const load = suggestLoad(lastPerfMap.get(slot.exercise.id), rx, slot.exercise);
      return {
        position: slot.position,
        exerciseId: slot.exercise.id,
        slotPattern: slot.slotPattern,
        slotType: slot.slotType,
        sets: rx.sets,
        repsMin: rx.repsMin,
        repsMax: rx.repsMax,
        restSeconds: rx.restSeconds,
        suggestedWeightKg: load.suggestedWeightKg,
        progressionHint: load.progressionHint,
        note: rx.note,
      };
    });

    const trimmed = trimToDuration(prescribed, input.survey.durationMin);

    return {
      date,
      dow,
      kind: 'fuerza',
      template,
      title: TEMPLATE_TITLES[template],
      sportId: null,
      estimatedMinutes: trimmed.estimatedMinutes,
      exercises: trimmed.items.map((item, idx) => ({ ...item, position: idx + 1 })),
      cardioBlocks: cardioBlock ? [{ ...cardioBlock }] : [],
    };
  });

  const message =
    n === 0 && sportDaySet.size > 0 ? 'Esta semana tus deportes son tu entreno 💪' : null;

  return {
    weekStart: input.survey.weekStart,
    generatorVersion: GENERATOR_VERSION,
    days,
    strengthCount: n,
    weeklyImpact: impact,
    message,
  };
}
