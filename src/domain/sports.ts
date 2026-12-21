import type { Sport, SportImpact } from './types';

export const DEFAULT_SPORTS: readonly Sport[] = [
  {
    id: 'fut',
    ownerId: null,
    name: 'Fut',
    emoji: '⚽',
    impact: 'alto',
    category: 'deporte',
    metMin: 5.0,
    metMax: 10.0,
  },
  {
    id: 'volley',
    ownerId: null,
    name: 'Volley',
    emoji: '🏐',
    impact: 'alto',
    category: 'deporte',
    metMin: 3.0,
    metMax: 8.0,
  },
  {
    id: 'cardio',
    ownerId: null,
    name: 'Cardio',
    emoji: '🏃',
    impact: 'moderado',
    category: 'cardio',
    metMin: 4.0,
    metMax: 10.0,
  },
  {
    id: 'clase',
    ownerId: null,
    name: 'Clase',
    emoji: '🧘',
    impact: 'moderado',
    category: 'deporte',
    metMin: 3.0,
    metMax: 8.5,
  },
];

export const IMPACT_WEIGHT: Record<SportImpact, number> = {
  alto: 2,
  moderado: 1,
  bajo: 0.5,
};

export function metRangeForImpact(impact: SportImpact): { metMin: number; metMax: number } {
  switch (impact) {
    case 'alto':
      return { metMin: 5.0, metMax: 10.0 };
    case 'moderado':
      return { metMin: 4.0, metMax: 8.0 };
    case 'bajo':
      return { metMin: 2.5, metMax: 5.0 };
  }
}

export function findSportById(id: string, extra: readonly Sport[] = []): Sport | undefined {
  return DEFAULT_SPORTS.find((s) => s.id === id) ?? extra.find((s) => s.id === id);
}
