'use client';

export interface RestTimerState {
  sessionId: string;
  endsAtMs: number;
  totalSeconds: number;
}

const STORAGE_KEY = 'fitapp-rest-timer';

export function readRestTimer(): RestTimerState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RestTimerState>;
    if (
      typeof parsed.sessionId === 'string' &&
      typeof parsed.endsAtMs === 'number' &&
      typeof parsed.totalSeconds === 'number'
    ) {
      return parsed as RestTimerState;
    }
    return null;
  } catch {
    return null;
  }
}

export function startRestTimer(sessionId: string, seconds: number, nowMs = Date.now()): RestTimerState {
  const safe = Math.max(5, Math.round(seconds));
  const state: RestTimerState = {
    sessionId,
    endsAtMs: nowMs + safe * 1000,
    totalSeconds: safe,
  };
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }
  return state;
}

export function adjustRestTimer(deltaSeconds: number, nowMs = Date.now()): RestTimerState | null {
  const current = readRestTimer();
  if (!current) return null;
  const remaining = Math.max(0, Math.round((current.endsAtMs - nowMs) / 1000));
  const nextRemaining = Math.max(0, remaining + deltaSeconds);
  if (nextRemaining <= 0) {
    clearRestTimer();
    return null;
  }
  const next: RestTimerState = {
    sessionId: current.sessionId,
    endsAtMs: nowMs + nextRemaining * 1000,
    totalSeconds: Math.max(current.totalSeconds, nextRemaining),
  };
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }
  return next;
}

export function clearRestTimer(): void {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(STORAGE_KEY);
  }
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
