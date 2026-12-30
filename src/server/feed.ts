import 'server-only';
import { z } from 'zod';
import type { Database, Json, Tables } from '@/types/database';

type FeedType = Database['public']['Enums']['feed_type'];

export interface FeedPost extends Tables<'feed_events'> {
  reactions: Pick<Tables<'reactions'>, 'user_id' | 'emoji'>[];
}

export const FORBIDDEN_PRIVATE_KEYS = new Set<string>([
  'weight_kg',
  'waist_cm',
  'hip_cm',
  'arm_cm',
  'thigh_cm',
  'kcal_goal',
  'preset',
  'zones',
  'health_note',
  'body_weight',
]);

export function assertSafeSharedObject(value: unknown, path = 'root'): void {
  if (value === null || value === undefined || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    value.forEach((item, idx) => assertSafeSharedObject(item, `${path}[${idx}]`));
    return;
  }
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (FORBIDDEN_PRIVATE_KEYS.has(key)) {
      throw new Error(`Clave privada prohibida detectada en payload compartido: ${path}.${key}`);
    }
    assertSafeSharedObject(val, `${path}.${key}`);
  }
}

const sessionCompletedSchema = z
  .object({
    title: z.string().min(1).max(80),
    active_minutes: z.number().int().min(0).max(300),
    kcal: z.number().min(0).max(10000).nullable(),
    volume_kg: z.number().min(0).max(1000000),
    pr_count: z.number().int().min(0).max(50),
    is_light: z.boolean().optional(),
    auto_closed: z.boolean().optional(),
    has_photo: z.boolean().optional(),
  })
  .strict();

const sportLoggedSchema = z
  .object({
    sport_id: z.string().min(1).max(60),
    sport_name: z.string().min(1).max(40),
    sport_emoji: z.string().min(1).max(16),
    minutes: z.number().int().min(5).max(300),
    effort: z.number().int().min(1).max(10),
    kcal: z.number().min(0).max(10000).nullable(),
  })
  .strict();

const cardioLoggedSchema = z
  .object({
    cardio_type: z.enum(['caminata', 'trote', 'bici', 'eliptica', 'escalera', 'remo', 'cuerda', 'hiit']),
    minutes: z.number().int().min(1).max(300),
    intensity: z.enum(['suave', 'moderada', 'intensa']),
    distance_km: z.number().positive().max(500).nullable().optional(),
    kcal: z.number().min(0).max(10000).nullable(),
  })
  .strict();

const prSchema = z
  .object({
    exercise_id: z.string().min(1).max(80),
    exercise_name: z.string().min(1).max(80),
    kind: z.enum(['peso', 'e1rm', 'volumen', 'reps', 'tiempo']),
    value: z.number().positive().max(100000),
  })
  .strict();

const wildcardUsedSchema = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
  .strict();

const goalSchema = z
  .object({
    metric: z.enum([
      'sesiones',
      'dias_activos',
      'minutos_activos',
      'km_cardio',
      'sesiones_juntos',
      'racha_compartida',
    ]),
    target: z.number().positive().max(100000),
    reward: z.string().min(1).max(60),
  })
  .strict();

const achievementSchema = z
  .object({
    code: z.string().min(1).max(60),
    label: z.string().min(1).max(60),
    emoji: z.string().min(1).max(16),
  })
  .strict();

const SCHEMA_BY_TYPE: Record<FeedType, z.ZodTypeAny> = {
  session_completed: sessionCompletedSchema,
  sport_logged: sportLoggedSchema,
  cardio_logged: cardioLoggedSchema,
  pr: prSchema,
  wildcard_used: wildcardUsedSchema,
  goal_created: goalSchema,
  goal_achieved: goalSchema,
  achievement: achievementSchema,
};

export function buildFeedPayload(type: FeedType, data: Record<string, unknown>): NonNullable<Json> {
  assertSafeSharedObject(data, type);
  const parsed = SCHEMA_BY_TYPE[type].parse(data);
  return parsed as NonNullable<Json>;
}
