'use client';

import { loadStoredRestTimer, saveStoredRestTimer, type StoredRestTimer } from './workout-store';

export type RestTimerState = StoredRestTimer;

export function createRestTimer(sessionId: string, seconds: number, nowMs = Date.now()): RestTimerState {
  const safe = Math.max(5, Math.round(seconds));
  return { sessionId, endsAtMs: nowMs + safe * 1000, totalSeconds: safe };
}

export function adjustRestTimer(
  current: RestTimerState | null,
  deltaSeconds: number,
  nowMs = Date.now()
): RestTimerState | null {
  if (!current) return null;
  const remaining = Math.max(0, Math.round((current.endsAtMs - nowMs) / 1000));
  const nextRemaining = Math.max(0, remaining + deltaSeconds);
  if (nextRemaining <= 0) return null;
  return {
    sessionId: current.sessionId,
    endsAtMs: nowMs + nextRemaining * 1000,
    totalSeconds: Math.max(current.totalSeconds, nextRemaining),
  };
}

export async function persistRestTimer(timer: RestTimerState | null): Promise<void> {
  await saveStoredRestTimer(timer);
}

export async function readRestTimer(): Promise<RestTimerState | null> {
  return loadStoredRestTimer();
}

export function getRemainingRestSeconds(timer: RestTimerState | null, nowMs = Date.now()): number {
  if (!timer) return 0;
  return Math.max(0, Math.ceil((timer.endsAtMs - nowMs) / 1000));
}

export function formatTimerMMSS(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export function formatRemainingRest(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m === 0) return `${rem} s`;
  if (rem === 0) return `${m} min`;
  return `${m} min ${rem} s`;
}