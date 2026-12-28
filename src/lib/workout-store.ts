'use client';

import { createStore, del, get, keys, set } from 'idb-keyval';

export interface LocalSetState {
  id: string;
  setIndex: number;
  weightInput: number | null;
  unit: 'kg' | 'lb' | null;
  reps: number | null;
  seconds: number | null;
  isWarmup: boolean;
  completed: boolean;
  completedAt: string | null;
  ghostWeight: number | null;
  ghostReps: number | null;
  ghostSeconds: number | null;
}

export interface LocalExerciseState {
  id: string;
  exerciseId: string;
  name: string;
  loadType: 'ext' | 'corp' | 'liga' | 'tiempo';
  incrementKg: number | null;
  incrementLb: number | null;
  position: number;
  plannedSets: number;
  repsMin: number;
  repsMax: number;
  restSeconds: number;
  sets: LocalSetState[];
  /** Resumen de la última vez (p. ej. "40 kg × 10 · 10 · 8"). */
  lastSummary?: string | null;
  /** Peso sugerido por el plan (progresión) y su pista. */
  suggestedWeight?: number | null;
  progressionHint?: string | null;
}

export interface LocalCardioEntry {
  id: string;
  cardioType: 'caminata' | 'trote' | 'bici' | 'eliptica' | 'escalera' | 'remo' | 'cuerda' | 'hiit';
  minutes: number;
  intensity: 'suave' | 'moderada' | 'intensa';
}

export interface LocalWarmupState {
  status: 'pending' | 'running' | 'done' | 'skipped';
  endsAtMs: number | null;
}

export interface LocalSessionState {
  sessionId: string;
  planDayId: string | null;
  date: string;
  title: string;
  template: string | null;
  isLight: boolean;
  startedAt: string;
  viewerUnit: 'kg' | 'lb';
  exercises: LocalExerciseState[];
  pendingFinish: { effort: 'suave' | 'normal' | 'intensa'; note?: string | null } | null;
  updatedAt: number;
  warmup?: LocalWarmupState;
  cardio?: LocalCardioEntry[];
}

export interface StoredRestTimer {
  sessionId: string;
  endsAtMs: number;
  totalSeconds: number;
}

const REST_TIMER_KEY = '__rest_timer__';
const TODAY_PLAN_KEY = '__today_plan__';

const workoutStore =
  typeof indexedDB !== 'undefined' ? createStore('fitapp-workout', 'sessions') : undefined;

export async function saveLocalSession(session: LocalSessionState): Promise<void> {
  if (!workoutStore) return;
  await set(session.sessionId, { ...session, updatedAt: Date.now() }, workoutStore);
}

export async function getLocalSession(sessionId: string): Promise<LocalSessionState | undefined> {
  if (!workoutStore) return undefined;
  return get<LocalSessionState>(sessionId, workoutStore);
}

export async function removeLocalSession(sessionId: string): Promise<void> {
  if (!workoutStore) return;
  await del(sessionId, workoutStore);
  const timer = await loadStoredRestTimer();
  if (timer?.sessionId === sessionId) await saveStoredRestTimer(null);
}

export async function saveTodayPlanSnapshot(snapshot: unknown): Promise<void> {
  if (!workoutStore) return;
  await set(TODAY_PLAN_KEY, snapshot, workoutStore);
}

export async function getTodayPlanSnapshot<T>(): Promise<T | undefined> {
  if (!workoutStore) return undefined;
  return get<T>(TODAY_PLAN_KEY, workoutStore);
}

/** Sesiones guardadas localmente (para retomar un entreno en curso). */
export async function listLocalSessionIds(): Promise<string[]> {
  if (!workoutStore) return [];
  const all = await keys<string>(workoutStore);
  return all.filter((k) => typeof k === 'string' && !k.startsWith('__'));
}

// El temporizador vive en IndexedDB (no localStorage) para que el service worker pueda
// leerlo y actualizarlo cuando completas una serie desde la notificación.
export async function loadStoredRestTimer(): Promise<StoredRestTimer | null> {
  if (!workoutStore) return null;
  const value = await get<StoredRestTimer>(REST_TIMER_KEY, workoutStore);
  if (
    value &&
    typeof value.sessionId === 'string' &&
    typeof value.endsAtMs === 'number' &&
    typeof value.totalSeconds === 'number'
  ) {
    return value;
  }
  return null;
}

export async function saveStoredRestTimer(timer: StoredRestTimer | null): Promise<void> {
  if (!workoutStore) return;
  if (timer) await set(REST_TIMER_KEY, timer, workoutStore);
  else await del(REST_TIMER_KEY, workoutStore);
}