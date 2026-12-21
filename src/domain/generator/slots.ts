import { CURATED_ORDER, EQUIPMENT_RANK, EXERCISE_LIBRARY, FALLBACK_CHAINS } from '../library';
import type {
  EquipmentLevel,
  Exercise,
  MovementPattern,
  PainZone,
  SlotType,
  SurveyDuration,
  TemplateId,
} from '../types';

export interface TemplateSlot {
  pattern: MovementPattern;
  slotType: SlotType;
}

const ACCESSORY_PATTERNS = new Set<MovementPattern>([
  'hombro_acc',
  'biceps',
  'triceps',
  'gemelos',
  'core',
]);

function makeSlot(pattern: MovementPattern, isPrincipal = false): TemplateSlot {
  if (isPrincipal) return { pattern, slotType: 'principal' };
  return {
    pattern,
    slotType: ACCESSORY_PATTERNS.has(pattern) ? 'accesorio' : 'secundario',
  };
}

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
};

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
  previousWeekSlotMap: ReadonlyMap<string, string>; // key: `${template}:${slotIndex}` -> exerciseId
  usedInWeek: ReadonlySet<string>;
}

export interface FilledSlot {
  position: number;
  exercise: Exercise;
  slotPattern: MovementPattern;
  slotType: SlotType;
  mediumStress: boolean;
}

function curatedRank(exercise: Exercise, pattern: MovementPattern, equipment: EquipmentLevel): number {
  if (exercise.libraryNumber === null) return 50; // personalizados no favoritos tras favoritos/continuidad
  const list = CURATED_ORDER[pattern][equipment];
  const idx = list.indexOf(exercise.libraryNumber);
  return idx === -1 ? 100 + exercise.libraryNumber : idx;
}

export function candidatesFor(
  pattern: MovementPattern,
  template: TemplateId,
  slotIndex: number,
  ctx: SlotFillContext,
  usedInSession: ReadonlySet<string>
): Exercise[] {
  const userRank = EQUIPMENT_RANK[ctx.equipment];
  const pool = [...EXERCISE_LIBRARY, ...ctx.customExercises];
  const prevExerciseId = ctx.previousWeekSlotMap.get(`${template}:${slotIndex}`);

  const eligible = pool.filter(
    (ex) =>
      ex.pattern === pattern &&
      EQUIPMENT_RANK[ex.minEquipment] <= userRank &&
      !hasHighStress(ex, ctx.pains) &&
      !usedInSession.has(ex.id)
  );

  const nonRepeatedWeek = eligible.filter((ex) => !ctx.usedInWeek.has(ex.id));
  const finalPool = nonRepeatedWeek.length > 0 ? nonRepeatedWeek : eligible;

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

    return curatedRank(a, pattern, ctx.equipment) - curatedRank(b, pattern, ctx.equipment);
  });
}

export function fillSlots(
  template: TemplateId,
  durationMin: SurveyDuration,
  ctx: SlotFillContext,
  weekUsedMutable: Set<string>
): FilledSlot[] {
  const k = slotsCountForDuration(durationMin);
  const templateSlots = TEMPLATE_SLOTS[template].slice(0, k);
  const usedInSession = new Set<string>();
  const filled: FilledSlot[] = [];

  for (let i = 0; i < templateSlots.length; i++) {
    const slot = templateSlots[i]!;
    const searchOrder: MovementPattern[] = [slot.pattern, ...FALLBACK_CHAINS[slot.pattern]];
    if (!searchOrder.includes('core')) searchOrder.push('core');

    let picked: Exercise | undefined;
    for (const pat of searchOrder) {
      const cands = candidatesFor(pat, template, i, { ...ctx, usedInWeek: weekUsedMutable }, usedInSession);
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
      mediumStress: hasMediumStress(picked, ctx.pains),
    });
  }

  return filled;
}
