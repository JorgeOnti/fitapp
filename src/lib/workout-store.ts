'use client';

import { createStore, del, get, set } from 'idb-keyval';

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
}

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
}

export async function saveTodayPlanSnapshot(snapshot: unknown): Promise<void> {
  if (!workoutStore) return;
  await set('__today_plan__', snapshot, workoutStore);
}

export async function getTodayPlanSnapshot<T>(): Promise<T | undefined> {
  if (!workoutStore) return undefined;
  return get<T>('__today_plan__', workoutStore);
}
