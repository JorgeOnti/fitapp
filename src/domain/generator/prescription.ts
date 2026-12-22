import type {
  CardioBlock,
  Exercise,
  LoadType,
  PainZone,
  Prescription,
  SlotType,
  SurveyDuration,
  TemplateId,
  TrainingFocus,
} from '../types';

interface SchemeRow {
  sets: number;
  repsMin: number;
  repsMax: number;
  restSeconds: number;
}

const PRESCRIPTION_TABLE: Record<TrainingFocus, Record<SlotType, SchemeRow>> = {
  fuerza: {
    principal: { sets: 4, repsMin: 4, repsMax: 6, restSeconds: 180 },
    secundario: { sets: 3, repsMin: 6, repsMax: 8, restSeconds: 120 },
    accesorio: { sets: 3, repsMin: 8, repsMax: 12, restSeconds: 75 },
  },
  hipertrofia: {
    principal: { sets: 4, repsMin: 8, repsMax: 10, restSeconds: 120 },
    secundario: { sets: 3, repsMin: 10, repsMax: 12, restSeconds: 90 },
    accesorio: { sets: 3, repsMin: 12, repsMax: 15, restSeconds: 60 },
  },
  mantenerme: {
    principal: { sets: 3, repsMin: 6, repsMax: 10, restSeconds: 120 },
    secundario: { sets: 3, repsMin: 8, repsMax: 12, restSeconds: 90 },
    accesorio: { sets: 2, repsMin: 12, repsMax: 15, restSeconds: 60 },
  },
  ligera: {
    principal: { sets: 2, repsMin: 10, repsMax: 12, restSeconds: 90 },
    secundario: { sets: 2, repsMin: 12, repsMax: 15, restSeconds: 60 },
    accesorio: { sets: 2, repsMin: 12, repsMax: 15, restSeconds: 45 },
  },
};

export interface PrescribeContext {
  durationMin: SurveyDuration;
  weeklyImpact: number;
  template: TemplateId;
  mediumStress: boolean;
}

const LEG_PATTERNS = new Set(['rodilla', 'cadera', 'gemelos']);
const LEG_DAY_TEMPLATES = new Set<TemplateId>(['PIERNA-A', 'PIERNA-B', 'GLUTEO-CUAD', 'GLUTEO-FEMORAL', 'GLUTEO']);

/** Minutos de calentamiento incluidos en el tiempo estimado de cada sesión. */
export const WARMUP_MINUTES = 5;

export function prescribe(
  slotType: SlotType,
  focus: TrainingFocus,
  loadType: LoadType,
  exercise: Exercise,
  ctx: PrescribeContext
): Prescription {
  const base = PRESCRIPTION_TABLE[focus][slotType];
  let sets = base.sets;
  let repsMin = base.repsMin;
  let repsMax = base.repsMax;
  const restSeconds = base.restSeconds;
  let note: string | null = null;

  if (loadType === 'tiempo') {
    if (focus === 'ligera') {
      sets = 2;
      repsMin = 20;
      repsMax = 30;
    } else {
      sets = 3;
      repsMin = 30;
      repsMax = 45;
    }
  }

  // Duración 30 min: -1 serie en principales (mínimo 2).
  if (ctx.durationMin === 30 && slotType === 'principal') {
    sets = Math.max(2, sets - 1);
  }

  // Impacto deportivo semanal >= 4: -1 serie en rodilla/cadera/gemelos de días de pierna (mínimo 2).
  if (
    ctx.weeklyImpact >= 4 &&
    LEG_DAY_TEMPLATES.has(ctx.template) &&
    LEG_PATTERNS.has(exercise.pattern)
  ) {
    sets = Math.max(2, sets - 1);
  }

  // Estrés medio en zona marcada: mitad alta del rango (tope) + aviso genérico (sin mencionar zona).
  if (ctx.mediumStress) {
    repsMin = repsMax;
    note = '⚠ Rango cómodo, sin dolor';
  }

  return { sets, repsMin, repsMax, restSeconds, note };
}

export function estimateMinutes(items: readonly { sets: number; restSeconds: number }[]): number {
  const workSeconds = items.reduce((acc, item) => acc + item.sets * (45 + item.restSeconds), 0);
  return WARMUP_MINUTES + workSeconds / 60;
}

export function trimToDuration<T extends { sets: number; restSeconds: number }>(
  items: readonly T[],
  targetMinutes: SurveyDuration
): { items: T[]; estimatedMinutes: number } {
  const result = [...items];
  const limit = targetMinutes * 1.1;
  while (result.length > 3 && estimateMinutes(result) > limit) {
    result.pop();
  }
  return {
    items: result,
    estimatedMinutes: Math.round(estimateMinutes(result)),
  };
}

export function autoCardioBlock(
  enabled: boolean,
  durationMin: SurveyDuration,
  focus: TrainingFocus,
  pains: readonly PainZone[]
): CardioBlock | null {
  if (!enabled || durationMin === 30) return null;
  const hasKneePain = pains.includes('rodillas');
  const cardioType = hasKneePain ? 'bici' : 'caminata';

  if (focus === 'fuerza' || focus === 'hipertrofia') {
    return { cardioType, minutes: 10, intensity: 'suave', distanceKm: null, autoAdded: true };
  }
  if (focus === 'mantenerme') {
    return { cardioType, minutes: 15, intensity: 'moderada', distanceKm: null, autoAdded: true };
  }
  return { cardioType, minutes: 20, intensity: 'moderada', distanceKm: null, autoAdded: true };
}
