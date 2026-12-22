import {
  CURATED_BY_TARGET,
  CURATED_ORDER,
  EQUIPMENT_RANK,
  EXERCISE_LIBRARY,
  FALLBACK_CHAINS,
  exerciseTargets,
} from '../library';
import type {
  EquipmentLevel,
  Exercise,
  MovementPattern,
  MuscleTarget,
  PainZone,
  PriorityMuscle,
  SlotType,
  SurveyDuration,
  TemplateId,
} from '../types';

export interface TemplateSlot {
  pattern: MovementPattern;
  slotType: SlotType;
  /** Músculo objetivo fino opcional (p. ej. glúteo dentro de "cadera"). */
  target?: MuscleTarget;
}

const ACCESSORY_PATTERNS = new Set<MovementPattern>([
  'hombro_acc',
  'biceps',
  'triceps',
  'gemelos',
  'core',
]);

function makeSlot(
  pattern: MovementPattern,
  isPrincipal = false,
  opts: { target?: MuscleTarget; accessory?: boolean } = {}
): TemplateSlot {
  const slotType: SlotType = isPrincipal
    ? 'principal'
    : opts.accessory || ACCESSORY_PATTERNS.has(pattern)
      ? 'accesorio'
      : 'secundario';
  return opts.target ? { pattern, slotType, target: opts.target } : { pattern, slotType };
}

/** Principal / secundario / accesorio con objetivo opcional. */
const P = (pattern: MovementPattern, target?: MuscleTarget) => makeSlot(pattern, true, { target });
const S = (pattern: MovementPattern, target?: MuscleTarget) => makeSlot(pattern, false, { target });
const A = (pattern: MovementPattern, target?: MuscleTarget) =>
  makeSlot(pattern, false, { target, accessory: true });

export const TEMPLATE_SLOTS: Record<TemplateId, readonly TemplateSlot[]> = {
  'FB-A': [
    makeSlot('rodilla', true),
    makeSlot('empuje_h', true),
    makeSlot('tiron_h'),
    makeSlot('cadera'),
    makeSlot('empuje_v'),
    makeSlot('core'),
    makeSlot('biceps'),
  ],
  'FB-B': [
    makeSlot('cadera', true),
    makeSlot('empuje_v', true),
    makeSlot('tiron_v'),
    makeSlot('rodilla'),
    makeSlot('empuje_h'),
    makeSlot('core'),
    makeSlot('triceps'),
  ],
  'FB-C': [
    makeSlot('rodilla', true),
    makeSlot('tiron_v', true),
    makeSlot('empuje_h'),
    makeSlot('cadera'),
    makeSlot('hombro_acc'),
    makeSlot('core'),
    makeSlot('gemelos'),
  ],
  'TORSO-A': [
    makeSlot('empuje_h', true),
    makeSlot('tiron_h', true),
    makeSlot('empuje_v'),
    makeSlot('tiron_v'),
    makeSlot('hombro_acc'),
    makeSlot('biceps'),
    makeSlot('triceps'),
  ],
  'TORSO-B': [
    makeSlot('tiron_v', true),
    makeSlot('empuje_v', true),
    makeSlot('tiron_h'),
    makeSlot('empuje_h'),
    makeSlot('hombro_acc'),
    makeSlot('triceps'),
    makeSlot('biceps'),
  ],
  'PIERNA-A': [
    makeSlot('rodilla', true),
    makeSlot('cadera', true),
    makeSlot('rodilla'),
    makeSlot('cadera'),
    makeSlot('gemelos'),
    makeSlot('core'),
    makeSlot('core'),
  ],
  'PIERNA-B': [
    makeSlot('cadera', true),
    makeSlot('rodilla', true),
    makeSlot('cadera'),
    makeSlot('rodilla'),
    makeSlot('core'),
    makeSlot('gemelos'),
    makeSlot('core'),
  ],
  EMPUJE: [
    makeSlot('empuje_h', true),
    makeSlot('empuje_v', true),
    makeSlot('empuje_h'),
    makeSlot('hombro_acc'),
    makeSlot('triceps'),
    makeSlot('core'),
    makeSlot('hombro_acc'),
  ],
  TIRON: [
    makeSlot('tiron_v', true),
    makeSlot('tiron_h', true),
    makeSlot('tiron_v'),
    makeSlot('hombro_acc'),
    makeSlot('biceps'),
    makeSlot('core'),
    makeSlot('tiron_h'),
  ],
  // ---- Días por grupo muscular (v2) ----
  'PECHO-ESPALDA': [
    P('empuje_h', 'pecho'),
    P('tiron_v', 'espalda'),
    S('empuje_h', 'pecho'),
    S('tiron_h', 'espalda'),
    A('empuje_h', 'pecho'),
    A('tiron_v', 'espalda'),
    A('core'),
  ],
  'PECHO-TRICEPS': [
    P('empuje_h', 'pecho'),
    S('empuje_h', 'pecho'),
    S('empuje_v'),
    A('empuje_h', 'pecho'),
    A('triceps'),
    A('triceps'),
    A('core'),
  ],
  'HOMBRO-TRICEPS': [
    P('empuje_v'),
    A('hombro_acc'),
    A('triceps'),
    A('hombro_acc'),
    A('triceps'),
    A('hombro_acc'),
    A('core'),
  ],
  'HOMBRO-BRAZOS': [
    P('empuje_v'),
    A('hombro_acc'),
    A('biceps'),
    A('triceps'),
    A('hombro_acc'),
    A('biceps'),
    A('triceps'),
  ],
  'ESPALDA-HOMBRO': [
    P('tiron_v', 'espalda'),
    P('empuje_v'),
    S('tiron_h', 'espalda'),
    A('hombro_acc'),
    S('tiron_v', 'espalda'),
    A('hombro_acc'),
    A('biceps'),
  ],
  BRAZOS: [
    A('biceps'),
    A('triceps'),
    A('biceps'),
    A('triceps'),
    A('hombro_acc'),
    A('biceps'),
    A('core'),
  ],
  'GLUTEO-CUAD': [
    P('rodilla', 'cuadriceps'),
    P('cadera', 'gluteos'),
    S('rodilla', 'gluteos'),
    A('rodilla', 'cuadriceps'),
    A('cadera', 'gluteos'),
    A('cadera', 'gluteos'),
    A('gemelos'),
  ],
  'GLUTEO-FEMORAL': [
    P('cadera', 'femorales'),
    P('cadera', 'gluteos'),
    S('cadera', 'femorales'),
    S('rodilla', 'gluteos'),
    A('cadera', 'gluteos'),
    A('cadera', 'gluteos'),
    A('core'),
  ],
  GLUTEO: [
    P('cadera', 'gluteos'),
    P('rodilla', 'gluteos'),
    S('cadera', 'gluteos'),
    A('cadera', 'gluteos'),
    A('cadera', 'gluteos'),
    S('cadera', 'femorales'),
    A('core'),
  ],
};

const PATTERN_MUSCLES: Record<MovementPattern, readonly MuscleTarget[]> = {
  rodilla: ['cuadriceps'],
  cadera: ['gluteos', 'femorales'],
  empuje_h: ['pecho'],
  empuje_v: ['hombros'],
  tiron_h: ['espalda'],
  tiron_v: ['espalda'],
  hombro_acc: ['hombros'],
  biceps: ['biceps'],
  triceps: ['triceps'],
  gemelos: ['gemelos'],
  core: ['core'],
};

/** Músculos que trabaja un slot (su objetivo, o los típicos de su patrón). */
export function slotMuscles(slot: { pattern: MovementPattern; target?: MuscleTarget }): readonly MuscleTarget[] {
  return slot.target ? [slot.target] : PATTERN_MUSCLES[slot.pattern];
}

export function priorityCovers(priority: PriorityMuscle, muscle: MuscleTarget): boolean {
  if (priority === 'brazos') return muscle === 'biceps' || muscle === 'triceps';
  return priority === muscle;
}

const PRIORITY_EXTRA: Record<PriorityMuscle, TemplateSlot> = {
  pecho: S('empuje_h', 'pecho'),
  espalda: S('tiron_h', 'espalda'),
  hombros: A('hombro_acc'),
  brazos: A('biceps'),
  gluteos: A('cadera', 'gluteos'),
  cuadriceps: A('rodilla', 'cuadriceps'),
  femorales: S('cadera', 'femorales'),
  core: A('core'),
};

const MAX_PRIORITY_EXTRAS = 2;

/**
 * Slots del día con las prioridades aplicadas: por cada músculo prioritario que el día ya
 * trabaja se inserta un ejercicio extra justo después de los principales (máx. 2). Como el
 * recorte por duración quita del final, lo prioritario sobrevive y lo demás cede.
 */
export function buildTemplateSlots(
  template: TemplateId,
  priorities: readonly PriorityMuscle[] = []
): TemplateSlot[] {
  const base = [...TEMPLATE_SLOTS[template]];
  if (priorities.length === 0) return base;
  const extras: TemplateSlot[] = [];
  for (const pm of priorities) {
    if (extras.length >= MAX_PRIORITY_EXTRAS) break;
    const trainedToday = base.some((s) => slotMuscles(s).some((m) => priorityCovers(pm, m)));
    if (!trainedToday) continue;
    let extra = PRIORITY_EXTRA[pm];
    if (pm === 'brazos' && !base.some((s) => s.pattern === 'biceps')) extra = A('triceps');
    extras.push(extra);
  }
  if (extras.length === 0) return base;
  const principalCount = base.filter((s) => s.slotType === 'principal').length;
  return [...base.slice(0, principalCount), ...extras, ...base.slice(principalCount)];
}

export function slotsCountForDuration(durationMin: SurveyDuration): number {
  switch (durationMin) {
    case 30:
      return 4;
    case 45:
      return 5;
    case 60:
      return 6;
    case 75:
      return 7;
  }
}

export function hasMediumStress(exercise: Exercise, pains: readonly PainZone[]): boolean {
  return pains.some((zone) => exercise.stress[zone] === 'M');
}

export function hasHighStress(exercise: Exercise, pains: readonly PainZone[]): boolean {
  return pains.some((zone) => exercise.stress[zone] === 'A');
}

export interface SlotFillContext {
  equipment: EquipmentLevel;
  pains: readonly PainZone[];
  customExercises: readonly Exercise[];
  favorites: ReadonlySet<string>;
  /** Ejercicios que el usuario marcó como "no me gusta": nunca se eligen. */
  dislikes?: ReadonlySet<string>;
  previousWeekSlotMap: ReadonlyMap<string, string>; // key: `${template}:${slotIndex}` -> exerciseId
  usedInWeek: ReadonlySet<string>;
}

export interface FilledSlot {
  position: number;
  exercise: Exercise;
  slotPattern: MovementPattern;
  slotType: SlotType;
  slotTarget?: MuscleTarget;
  mediumStress: boolean;
}

function curatedRank(exercise: Exercise, pattern: MovementPattern, equipment: EquipmentLevel): number {
  if (exercise.libraryNumber === null) return 50; // personalizados no favoritos tras favoritos/continuidad
  const list = CURATED_ORDER[pattern][equipment];
  const idx = list.indexOf(exercise.libraryNumber);
  return idx === -1 ? 100 + exercise.libraryNumber : idx;
}

function targetRank(
  exercise: Exercise,
  pattern: MovementPattern,
  target: MuscleTarget,
  equipment: EquipmentLevel
): number {
  const list = CURATED_BY_TARGET[target]?.[equipment];
  if (!list || exercise.libraryNumber === null) return curatedRank(exercise, pattern, equipment);
  const idx = list.indexOf(exercise.libraryNumber);
  return idx === -1 ? 200 + curatedRank(exercise, pattern, equipment) : idx;
}

export function candidatesFor(
  pattern: MovementPattern,
  template: TemplateId,
  slotIndex: number,
  ctx: SlotFillContext,
  usedInSession: ReadonlySet<string>,
  target?: MuscleTarget,
  preferIsolation = false
): Exercise[] {
  const userRank = EQUIPMENT_RANK[ctx.equipment];
  const pool = [...EXERCISE_LIBRARY, ...ctx.customExercises];
  const prevExerciseId = ctx.previousWeekSlotMap.get(`${template}:${slotIndex}`);
  const dislikes = ctx.dislikes;

  const eligible = pool.filter(
    (ex) =>
      ex.pattern === pattern &&
      EQUIPMENT_RANK[ex.minEquipment] <= userRank &&
      !hasHighStress(ex, ctx.pains) &&
      !usedInSession.has(ex.id) &&
      !(dislikes?.has(ex.id) ?? false) &&
      (target === undefined || exerciseTargets(ex).includes(target))
  );

  const nonRepeatedWeek = eligible.filter((ex) => !ctx.usedInWeek.has(ex.id));
  const finalPool = nonRepeatedWeek.length > 0 ? nonRepeatedWeek : eligible;

  const rank = (ex: Exercise) =>
    target ? targetRank(ex, pattern, target, ctx.equipment) : curatedRank(ex, pattern, ctx.equipment);

  return [...finalPool].sort((a, b) => {
    const favA = ctx.favorites.has(a.id) ? 0 : 1;
    const favB = ctx.favorites.has(b.id) ? 0 : 1;
    if (favA !== favB) return favA - favB;

    const prevA = a.id === prevExerciseId ? 0 : 1;
    const prevB = b.id === prevExerciseId ? 0 : 1;
    if (prevA !== prevB) return prevA - prevB;

    const medA = hasMediumStress(a, ctx.pains) ? 1 : 0;
    const medB = hasMediumStress(b, ctx.pains) ? 1 : 0;
    if (medA !== medB) return medA - medB;

    if (preferIsolation) {
      const isoA = exerciseTargets(a).length === 1 ? 0 : 1;
      const isoB = exerciseTargets(b).length === 1 ? 0 : 1;
      if (isoA !== isoB) return isoA - isoB;
    }

    return rank(a) - rank(b);
  });
}

export function fillSlots(
  template: TemplateId,
  durationMin: SurveyDuration,
  ctx: SlotFillContext,
  weekUsedMutable: Set<string>,
  priorities: readonly PriorityMuscle[] = []
): FilledSlot[] {
  const k = slotsCountForDuration(durationMin);
  const templateSlots = buildTemplateSlots(template, priorities).slice(0, k);
  const usedInSession = new Set<string>();
  const filled: FilledSlot[] = [];

  for (let i = 0; i < templateSlots.length; i++) {
    const slot = templateSlots[i]!;
    const searchOrder: { pattern: MovementPattern; target?: MuscleTarget }[] = [];
    if (slot.target) searchOrder.push({ pattern: slot.pattern, target: slot.target });
    searchOrder.push({ pattern: slot.pattern });
    for (const pat of FALLBACK_CHAINS[slot.pattern]) searchOrder.push({ pattern: pat });
    if (!searchOrder.some((s) => s.pattern === 'core')) searchOrder.push({ pattern: 'core' });

    let picked: Exercise | undefined;
    for (const step of searchOrder) {
      const cands = candidatesFor(
        step.pattern,
        template,
        i,
        { ...ctx, usedInWeek: weekUsedMutable },
        usedInSession,
        step.target,
        // En slots accesorios de patrones compuestos se prefiere un ejercicio aislado
        // (p. ej. extensión de cuádriceps o aperturas en vez de otra sentadilla/press).
        slot.slotType === 'accesorio' && step.pattern === slot.pattern && !ACCESSORY_PATTERNS.has(slot.pattern)
      );
      if (cands[0]) {
        picked = cands[0];
        break;
      }
    }

    if (!picked) {
      // Si la cadena se agotó por completo (sin candidatos no usados en la sesión), se elimina el slot.
      continue;
    }

    usedInSession.add(picked.id);
    weekUsedMutable.add(picked.id);
    filled.push({
      position: filled.length + 1,
      exercise: picked,
      slotPattern: slot.pattern,
      slotType: slot.slotType,
      ...(slot.target ? { slotTarget: slot.target } : {}),
      mediumStress: hasMediumStress(picked, ctx.pains),
    });
  }

  return filled;
}