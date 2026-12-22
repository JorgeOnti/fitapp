import { daysOfWeek, isoDow } from '../dates';
import type {
  Exercise,
  IsoDow,
  LastPerformanceEntry,
  PartnerAvailability,
  PlannedDay,
  PlannedExercise,
  Sport,
  TemplateId,
  WeekProgress,
  WeeklySurveyInput,
} from '../types';
import {
  TEMPLATE_TITLES,
  assignDays,
  autoSplit,
  candidateDays,
  expandVariants,
  highImpactSportDays,
  removeDone,
  sportDaysMap,
  strengthSessionCount,
  weeklyImpact,
  type DayAssignment,
} from './days';
import { autoCardioBlock, prescribe, trimToDuration } from './prescription';
import { suggestLoad } from './progression';
import { fillSlots, priorityCovers, slotMuscles } from './slots';

export const GENERATOR_VERSION = '2.0.0';

export interface GeneratorInput {
  survey: WeeklySurveyInput;
  partner?: PartnerAvailability | null;
  customExercises?: readonly Exercise[];
  customSports?: readonly Sport[];
  favorites?: readonly string[];
  /** Ejercicios marcados como "no me gusta": nunca se programan. */
  dislikes?: readonly string[];
  previousWeekSlotMap?: ReadonlyMap<string, string>;
  lastPerformance?: readonly LastPerformanceEntry[];
  autoCardio?: boolean;
  /** Progreso de la semana en curso (al regenerar a media semana). */
  progress?: WeekProgress | null;
}

export interface GeneratedWeek {
  weekStart: string;
  generatorVersion: string;
  days: PlannedDay[];
  strengthCount: number;
  weeklyImpact: number;
  message: string | null;
}

const MAX_PRIORITY_SETS = 5;

export function generateWeek(input: GeneratorInput): GeneratedWeek {
  const survey = input.survey;
  const customExercises = input.customExercises ?? [];
  const customSports = input.customSports ?? [];
  const favSet = new Set(input.favorites ?? []);
  const dislikeSet = new Set(input.dislikes ?? []);
  const prevMap = input.previousWeekSlotMap ?? new Map<string, string>();
  const lastPerfMap = new Map((input.lastPerformance ?? []).map((p) => [p.exerciseId, p]));
  const priorities = survey.priorityMuscles ?? [];
  const progress = input.progress ?? null;

  const sportMap = sportDaysMap(survey.sports, customSports);
  const sportDaySet = new Set(sportMap.keys());
  const highDays = highImpactSportDays(survey.sports, customSports);
  const impact = weeklyImpact(survey.sports, customSports);
  const candidates = candidateDays(survey.availableDays, sportDaySet);
  const weekDates = daysOfWeek(survey.weekStart);

  // Días que ya no se pueden replanear: pasados o con un entreno registrado.
  const doneDates = new Set((progress?.done ?? []).map((d) => d.date));
  const blockedDows = new Set<IsoDow>(
    progress
      ? weekDates
          .filter(({ date }) => date < progress.fromDate || doneDates.has(date))
          .map(({ dow }) => dow)
      : []
  );
  const openCandidates = candidates.filter((d) => !blockedDows.has(d));
  const doneCount = progress?.done.length ?? 0;

  let message: string | null = null;
  let totalTarget: number;
  let planned: TemplateId[];
  let rotate: boolean;

  const customList = survey.splitMode === 'custom' ? (survey.dayFocuses ?? []) : [];
  if (customList.length > 0) {
    // El usuario decide qué toca cada día; solo se respeta al menos 1 día de descanso.
    const maxSessions = Math.max(0, Math.min(candidates.length, 6 - sportDaySet.size));
    const list = expandVariants(customList);
    totalTarget = Math.min(list.length, maxSessions);
    planned = list.slice(0, totalTarget);
    rotate = false;
    if (list.length > maxSessions) {
      message = `Elegiste ${list.length} días de entreno pero solo caben ${maxSessions}: usamos los primeros ${maxSessions}.`;
    }
  } else {
    totalTarget = strengthSessionCount(survey.focus, candidates.length, sportDaySet.size, impact);
    planned = autoSplit(totalTarget, priorities);
    rotate = true;
  }

  const remainingCount = Math.max(0, Math.min(openCandidates.length, totalTarget - doneCount));
  const remaining = removeDone(planned, (progress?.done ?? []).map((d) => d.template)).slice(0, remainingCount);

  // Las sesiones ya hechas cuentan para evitar, p. ej., pierna dos días seguidos.
  const fixed: DayAssignment[] = (progress?.done ?? [])
    .filter((d): d is { date: string; template: TemplateId } => d.template !== null)
    .map((d) => ({ day: isoDow(d.date), template: d.template }));

  const assignments = assignDays(openCandidates, remaining, highDays, input.partner, { rotate, fixed });
  const assignmentByDow = new Map(assignments.map((a) => [a.day, a.template]));

  const usedInWeek = new Set<string>(progress?.usedExerciseIds ?? []);
  const cardioBlock = autoCardioBlock(Boolean(input.autoCardio), survey.durationMin, survey.focus, survey.pains);

  const restDay = (date: string, dow: IsoDow): PlannedDay => ({
    date,
    dow,
    kind: 'descanso',
    template: null,
    title: null,
    sportId: null,
    estimatedMinutes: null,
    exercises: [],
    cardioBlocks: [],
  });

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
    if (!template) return restDay(date, dow);

    const filled = fillSlots(
      template,
      survey.durationMin,
      {
        equipment: survey.equipment,
        pains: survey.pains,
        customExercises,
        favorites: favSet,
        dislikes: dislikeSet,
        previousWeekSlotMap: prevMap,
        usedInWeek,
      },
      usedInWeek,
      priorities
    );

    const prescribed: PlannedExercise[] = filled.map((slot) => {
      const rx = prescribe(slot.slotType, survey.focus, slot.exercise.loadType, slot.exercise, {
        durationMin: survey.durationMin,
        weeklyImpact: impact,
        template,
        mediumStress: slot.mediumStress,
      });
      const isPriority =
        priorities.length > 0 &&
        slot.slotType !== 'accesorio' &&
        slot.exercise.loadType !== 'tiempo' &&
        slotMuscles({ pattern: slot.slotPattern, target: slot.slotTarget }).some((m) =>
          priorities.some((pm) => priorityCovers(pm, m))
        );
      const sets = isPriority ? Math.min(MAX_PRIORITY_SETS, rx.sets + 1) : rx.sets;
      const load = suggestLoad(lastPerfMap.get(slot.exercise.id), rx, slot.exercise);
      return {
        position: slot.position,
        exerciseId: slot.exercise.id,
        slotPattern: slot.slotPattern,
        slotType: slot.slotType,
        sets,
        repsMin: rx.repsMin,
        repsMax: rx.repsMax,
        restSeconds: rx.restSeconds,
        suggestedWeightKg: load.suggestedWeightKg,
        progressionHint: load.progressionHint,
        note: rx.note,
      };
    });

    const trimmed = trimToDuration(prescribed, survey.durationMin);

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

  if (!message && totalTarget === 0 && sportDaySet.size > 0) {
    message = 'Esta semana tus deportes son tu entreno 💪';
  }
  if (!message && progress && doneCount > 0 && remaining.length > 0) {
    message = `Ya llevas ${doneCount} ${doneCount === 1 ? 'entreno' : 'entrenos'} esta semana: el resto del plan los complementa.`;
  }

  return {
    weekStart: survey.weekStart,
    generatorVersion: GENERATOR_VERSION,
    days,
    strengthCount: totalTarget,
    weeklyImpact: impact,
    message,
  };
}