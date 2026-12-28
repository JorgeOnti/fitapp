'use server';

import { getDefaultServerContext } from '../context';
import {
  attachPhotoService,
  cancelSessionService,
  deletePhotoService,
  finishSessionService,
  startSessionService,
} from '../services/workout';
import { deleteLogService, logCardioService, logSportService } from '../services/logs';
import { requireUser } from '../auth';
import { loadLastPerformanceForExercises } from '../services/helpers';
import { fromKg } from '@/domain/units';

export async function startSession(input: Parameters<typeof startSessionService>[1]) {
  return startSessionService(await getDefaultServerContext(), input);
}
export async function finishSession(input: Parameters<typeof finishSessionService>[1]) {
  return finishSessionService(await getDefaultServerContext(), input);
}
export async function cancelSession(sessionId: string) {
  return cancelSessionService(await getDefaultServerContext(), sessionId);
}
export async function attachPhoto(input: Parameters<typeof attachPhotoService>[1]) {
  return attachPhotoService(await getDefaultServerContext(), input);
}
export async function deletePhoto(input: Parameters<typeof deletePhotoService>[1]) {
  return deletePhotoService(await getDefaultServerContext(), input);
}
export async function logSport(input: Parameters<typeof logSportService>[1]) {
  return logSportService(await getDefaultServerContext(), input);
}
export async function logCardio(input: Parameters<typeof logCardioService>[1]) {
  return logCardioService(await getDefaultServerContext(), input);
}
export async function deleteLog(input: Parameters<typeof deleteLogService>[1]) {
  return deleteLogService(await getDefaultServerContext(), input);
}

/** Series de la última vez de un ejercicio (para prellenar uno agregado a mitad del entreno). */
export async function getExerciseGhosts(exerciseId: string): Promise<
  { weight: number | null; reps: number | null; seconds: number | null; isWarmup: boolean }[]
> {
  if (typeof exerciseId !== 'string' || exerciseId.length === 0 || exerciseId.length > 80) return [];
  const ctx = await getDefaultServerContext();
  const auth = await requireUser(ctx);
  if (!auth.ok) return [];
  const unit = auth.data.profile.weight_unit;
  const [entry] = await loadLastPerformanceForExercises(ctx, auth.data.userId, [exerciseId]);
  return (entry?.sets ?? []).map((s) => ({
    weight: s.weightKg !== null ? fromKg(s.weightKg, unit) : null,
    reps: s.reps,
    seconds: s.seconds,
    isWarmup: s.isWarmup,
  }));
}
