import { IMPACT_WEIGHT, findSportById } from '../sports';
import type {
  IsoDow,
  PartnerAvailability,
  Sport,
  SurveySportEntry,
  TemplateId,
  TrainingFocus,
} from '../types';

export const FOCUS_CAP: Record<TrainingFocus, number> = {
  fuerza: 4,
  hipertrofia: 5,
  mantenerme: 4,
  ligera: 3,
};

export const TEMPLATE_SPLITS: Record<number, readonly TemplateId[]> = {
  1: ['FB-A'],
  2: ['FB-A', 'FB-B'],
  3: ['FB-A', 'FB-B', 'FB-C'],
  4: ['TORSO-A', 'PIERNA-A', 'TORSO-B', 'PIERNA-B'],
  5: ['TORSO-A', 'PIERNA-A', 'EMPUJE', 'TIRON', 'PIERNA-B'],
};

export const TEMPLATE_TITLES: Record<TemplateId, string> = {
  'FB-A': 'Full Body A',
  'FB-B': 'Full Body B',
  'FB-C': 'Full Body C',
  'TORSO-A': 'Torso A',
  'TORSO-B': 'Torso B',
  'PIERNA-A': 'Pierna A',
  'PIERNA-B': 'Pierna B',
  EMPUJE: 'Empuje',
  TIRON: 'Tirón',
};

export type LegLoad = 'alta' | 'media' | 'ninguna';

export function templateLegLoad(template: TemplateId): LegLoad {
  if (template === 'PIERNA-A' || template === 'PIERNA-B') return 'alta';
  if (template === 'FB-A' || template === 'FB-B' || template === 'FB-C') return 'media';
  return 'ninguna';
}

export function sportDaysMap(
  entries: readonly SurveySportEntry[],
  customSports: readonly Sport[] = []
): Map<IsoDow, string> {
  const map = new Map<IsoDow, string>();
  for (const entry of entries) {
    if (!findSportById(entry.sportId, customSports)) continue;
    for (const day of entry.days) {
      if (!map.has(day)) {
        map.set(day, entry.sportId);
      }
    }
  }
  return map;
}

export function weeklyImpact(
  entries: readonly SurveySportEntry[],
  customSports: readonly Sport[] = []
): number {
  let total = 0;
  for (const entry of entries) {
    const sport = findSportById(entry.sportId, customSports);
    if (!sport) continue;
    total += entry.days.length * IMPACT_WEIGHT[sport.impact];
  }
  return total;
}

export function highImpactSportDays(
  entries: readonly SurveySportEntry[],
  customSports: readonly Sport[] = []
): Set<IsoDow> {
  const days = new Set<IsoDow>();
  for (const entry of entries) {
    const sport = findSportById(entry.sportId, customSports);
    if (sport?.impact === 'alto') {
      for (const d of entry.days) days.add(d);
    }
  }
  return days;
}

export function candidateDays(
  availableDays: readonly IsoDow[],
  sportDays: ReadonlySet<IsoDow>
): IsoDow[] {
  const unique = Array.from(new Set(availableDays)).sort((a, b) => a - b);
  return unique.filter((d) => !sportDays.has(d));
}

export function strengthSessionCount(
  focus: TrainingFocus,
  candidatesCount: number,
  sportDaysCount: number,
  impact: number
): number {
  let n = Math.min(FOCUS_CAP[focus], candidatesCount, 6 - sportDaysCount);
  if (n < 0) n = 0;
  if (impact >= 6) n = Math.min(n, 2);
  else if (impact >= 4) n = Math.min(n, 3);
  return n;
}

function combinations<T>(items: readonly T[], k: number): T[][] {
  if (k === 0) return [[]];
  if (k > items.length) return [];
  const results: T[][] = [];
  const current: T[] = [];
  function backtrack(start: number) {
    if (current.length === k) {
      results.push([...current]);
      return;
    }
    for (let i = start; i <= items.length - (k - current.length); i++) {
      const item = items[i];
      if (item === undefined) continue;
      current.push(item);
      backtrack(i + 1);
      current.pop();
    }
  }
  backtrack(0);
  return results;
}

function rotateLeft<T>(items: readonly T[], r: number): T[] {
  const n = items.length;
  if (n === 0) return [];
  const out: T[] = [];
  for (let i = 0; i < n; i++) {
    out.push(items[(i + r) % n]!);
  }
  return out;
}

function compareLex(a: readonly IsoDow[], b: readonly IsoDow[]): number {
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const diff = a[i]! - b[i]!;
    if (diff !== 0) return diff;
  }
  return a.length - b.length;
}

export interface DayAssignment {
  day: IsoDow;
  template: TemplateId;
}

export function scoreAssignment(
  assignments: readonly DayAssignment[],
  highImpactDays: ReadonlySet<IsoDow>,
  partner?: PartnerAvailability | null
): number {
  let score = 0;
  const sorted = [...assignments].sort((a, b) => a.day - b.day);

  // Consecutivos (-3 por par) y tramos >= 3 (-4 adicional por tramo).
  let runLen = 0;
  for (let i = 0; i < sorted.length; i++) {
    const cur = sorted[i]!;
    const prev = sorted[i - 1];
    if (prev && cur.day === prev.day + 1) {
      score -= 3;
      runLen += 1;
    } else {
      if (runLen >= 3) score -= 4;
      runLen = 1;
    }
  }
  if (runLen >= 3) score -= 4;

  // Adyacencia a deportes de impacto alto.
  for (const item of sorted) {
    const load = templateLegLoad(item.template);
    const adjacentToHighSport =
      highImpactDays.has((item.day - 1) as IsoDow) || highImpactDays.has((item.day + 1) as IsoDow);
    if (adjacentToHighSport) {
      if (load === 'alta') score -= 6;
      else if (load === 'media') score -= 2;
    }
  }

  // Pierna alta adyacente a otra sesión con carga de pierna (alta o media).
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i]!;
    const b = sorted[i + 1]!;
    if (b.day === a.day + 1) {
      const loadA = templateLegLoad(a.template);
      const loadB = templateLegLoad(b.template);
      const pairPenalized =
        (loadA === 'alta' && loadB !== 'ninguna') || (loadB === 'alta' && loadA !== 'ninguna');
      if (pairPenalized) score -= 2;
    }
  }

  // Coincidencia con día disponible de la pareja sin deporte (+2).
  if (partner) {
    const pAvail = new Set(partner.availableDays);
    const pSport = new Set(partner.sportDays);
    for (const item of sorted) {
      if (pAvail.has(item.day) && !pSport.has(item.day)) {
        score += 2;
      }
    }
  }

  return score;
}

export function assignDays(
  candidates: readonly IsoDow[],
  n: number,
  highImpactDays: ReadonlySet<IsoDow>,
  partner?: PartnerAvailability | null
): DayAssignment[] {
  if (n <= 0) return [];
  const split = TEMPLATE_SPLITS[n];
  if (!split) return [];

  const combos = combinations(candidates, n);
  let bestScore = -Infinity;
  let bestCombo: IsoDow[] = [];
  let bestRotation = Infinity;
  let bestAssignments: DayAssignment[] = [];

  for (const combo of combos) {
    for (let r = 0; r < split.length; r++) {
      const rotated = rotateLeft(split, r);
      const candidateAssignments: DayAssignment[] = combo.map((day, idx) => ({
        day,
        template: rotated[idx]!,
      }));
      const score = scoreAssignment(candidateAssignments, highImpactDays, partner);

      const isBetter =
        score > bestScore ||
        (score === bestScore && compareLex(combo, bestCombo) < 0) ||
        (score === bestScore && compareLex(combo, bestCombo) === 0 && r < bestRotation);

      if (isBetter) {
        bestScore = score;
        bestCombo = combo;
        bestRotation = r;
        bestAssignments = candidateAssignments;
      }
    }
  }

  return bestAssignments;
}
