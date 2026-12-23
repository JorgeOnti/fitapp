import 'server-only';
import { z } from 'zod';
import { EXERCISE_LIBRARY, MUSCLE_TARGET_LABELS, exerciseTargets } from '@/domain/library';
import type { MuscleTarget } from '@/domain/types';
import { requireUser } from '../auth';
import type { ServerContext } from '../context';
import { fail, ok, type ActionResult } from '../types';
import { loadCustomCatalog, loadExercisesCatalogRows, mapExerciseRow } from './helpers';

export type ExercisePreference = 'like' | 'dislike' | 'none';

const preferenceSchema = z.object({
  exerciseId: z.string().min(1).max(80),
  preference: z.enum(['like', 'dislike', 'none']),
});

export async function setExercisePreferenceService(
  ctx: ServerContext,
  input: z.infer<typeof preferenceSchema>
): Promise<ActionResult<{ exerciseId: string; preference: ExercisePreference }>> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return auth;
  const parsed = preferenceSchema.safeParse(input);
  if (!parsed.success) return fail('VALIDATION', 'Preferencia inválida.');
  const { exerciseId, preference } = parsed.data;
  const userId = auth.data.userId;

  const catalog = await loadCustomCatalog(ctx, userId);
  const ex = catalog.allExercises.get(exerciseId);
  if (!ex || (ex.ownerId !== null && ex.ownerId !== userId)) {
    return fail('NOT_FOUND', 'Ejercicio no disponible.');
  }

  // Me gusta y no me gusta son excluyentes.
  await Promise.all([
    ctx.supabase.from('favorites').delete().eq('user_id', userId).eq('exercise_id', exerciseId),
    ctx.supabase.from('exercise_dislikes').delete().eq('user_id', userId).eq('exercise_id', exerciseId),
  ]);

  if (preference === 'like') {
    const { error } = await ctx.supabase.from('favorites').insert({ user_id: userId, exercise_id: exerciseId });
    if (error) return fail('INTERNAL', 'No pudimos guardar tu preferencia.');
  } else if (preference === 'dislike') {
    const { error } = await ctx.supabase
      .from('exercise_dislikes')
      .insert({ user_id: userId, exercise_id: exerciseId });
    if (error) return fail('INTERNAL', 'No pudimos guardar tu preferencia.');
  }

  ctx.revalidate('/ajustes/gustos');
  return ok({ exerciseId, preference });
}

export interface PreferenceGroup {
  target: MuscleTarget;
  label: string;
  exercises: {
    id: string;
    name: string;
    equipment: 'casa' | 'mancuernas_ligas' | 'gym';
    isCustom: boolean;
  }[];
}

export interface ExercisePreferencesView {
  groups: PreferenceGroup[];
  likes: string[];
  dislikes: string[];
}

const GROUP_ORDER: MuscleTarget[] = [
  'gluteos',
  'femorales',
  'cuadriceps',
  'espalda',
  'pecho',
  'hombros',
  'biceps',
  'triceps',
  'gemelos',
  'core',
];

export async function getExercisePreferencesView(ctx: ServerContext): Promise<ExercisePreferencesView | null> {
  const auth = await requireUser(ctx);
  if (!auth.ok) return null;
  const userId = auth.data.userId;

  const [exRows, favRes, disRes] = await Promise.all([
    loadExercisesCatalogRows(ctx),
    ctx.supabase.from('favorites').select('exercise_id').eq('user_id', userId),
    ctx.supabase.from('exercise_dislikes').select('exercise_id').eq('user_id', userId),
  ]);

  const libById = new Map(EXERCISE_LIBRARY.map((e) => [e.id, e]));
  const byTarget = new Map<MuscleTarget, PreferenceGroup['exercises']>();
  for (const row of exRows) {
    if (row.owner_id !== null && row.owner_id !== userId) continue;
    const domainEx = libById.get(row.id) ?? mapExerciseRow(row);
    const primary = exerciseTargets(domainEx)[0] ?? 'core';
    const list = byTarget.get(primary) ?? [];
    list.push({ id: row.id, name: row.name, equipment: row.min_equipment, isCustom: row.owner_id !== null });
    byTarget.set(primary, list);
  }

  const groups: PreferenceGroup[] = GROUP_ORDER.filter((t) => byTarget.has(t)).map((target) => ({
    target,
    label: MUSCLE_TARGET_LABELS[target],
    exercises: (byTarget.get(target) ?? []).sort((a, b) => a.name.localeCompare(b.name, 'es')),
  }));

  return {
    groups,
    likes: (favRes.data ?? []).map((f) => f.exercise_id),
    dislikes: (disRes.data ?? []).map((d) => d.exercise_id),
  };
}