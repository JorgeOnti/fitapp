'use client';

import { clear, createStore, delMany, entries, keys, set } from 'idb-keyval';

export type SyncOp =
  | {
      op: 'upsert_session';
      id: string;
      planDayId: string | null;
      date: string;
      title: string;
      template: string | null;
      isLight: boolean;
      startedAt: string;
    }
  | {
      op: 'upsert_session_exercise';
      id: string;
      sessionId: string;
      exerciseId: string;
      position: number;
      plannedSets: number;
      repsMin: number;
      repsMax: number;
      restSeconds: number;
    }
  | {
      op: 'upsert_set';
      id: string;
      sessionExerciseId: string;
      sessionId: string;
      setIndex: number;
      weightInput: number | null;
      unit: 'kg' | 'lb' | null;
      reps: number | null;
      seconds: number | null;
      isWarmup: boolean;
      completedAt: string;
    }
  | { op: 'delete_set'; id: string }
  | { op: 'delete_session_exercise'; id: string }
  | {
      op: 'log_cardio';
      id: string;
      sessionId: string | null;
      date: string;
      cardioType: 'caminata' | 'trote' | 'bici' | 'eliptica' | 'escalera' | 'remo' | 'cuerda' | 'hiit';
      minutes: number;
      intensity: 'suave' | 'moderada' | 'intensa';
    }
  | { op: 'delete_cardio'; id: string };

interface StoredOutboxEntry {
  key: string;
  op: SyncOp;
  createdAt: number;
}

const outboxStore =
  typeof indexedDB !== 'undefined' ? createStore('fitapp-outbox', 'ops') : undefined;

const listeners = new Set<(pendingCount: number) => void>();
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let inFlightFlush: Promise<{ flushed: number; remaining: number; ok: boolean }> | null = null;
let backoffMs = 1000;
let listenersAttached = false;

function opKey(op: SyncOp): string {
  return `${op.op}:${op.id}`;
}

export async function listOutboxOps(): Promise<StoredOutboxEntry[]> {
  if (!outboxStore) return [];
  const all = await entries<string, StoredOutboxEntry>(outboxStore);
  return all.map(([, val]) => val).sort((a, b) => a.createdAt - b.createdAt);
}

async function countOutboxOps(): Promise<number> {
  if (!outboxStore) return 0;
  const allKeys = await keys(outboxStore);
  return allKeys.length;
}

async function notify() {
  const count = await countOutboxOps();
  for (const fn of listeners) fn(count);
}

export function subscribeOutbox(fn: (pendingCount: number) => void): () => void {
  listeners.add(fn);
  void countOutboxOps().then(fn);
  return () => {
    listeners.delete(fn);
  };
}

export async function enqueueOutboxOp(op: SyncOp, immediate = false): Promise<void> {
  if (!outboxStore) return;
  const key = opKey(op);
  await set(key, { key, op, createdAt: Date.now() } satisfies StoredOutboxEntry, outboxStore);
  await notify();
  ensureAutoFlushListeners();
  scheduleFlush(immediate ? 0 : 1000);
}

export async function clearOutboxOps(): Promise<void> {
  if (!outboxStore) return;
  await clear(outboxStore);
  await notify();
}

export async function discardSessionOutboxOps(sessionId: string): Promise<void> {
  if (!outboxStore) return;
  const all = await listOutboxOps();
  const keysToDelete = all
    .filter(
      (entry) =>
        (entry.op.op === 'upsert_session' && entry.op.id === sessionId) ||
        ('sessionId' in entry.op && entry.op.sessionId === sessionId)
    )
    .map((entry) => entry.key);
  if (keysToDelete.length > 0) {
    await delMany(keysToDelete, outboxStore);
    await notify();
  }
}

export function scheduleFlush(delayMs = 1000): void {
  if (typeof window === 'undefined') return;
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = setTimeout(() => {
    void flushOutbox();
  }, delayMs);
}

async function runSingleFlush(): Promise<{ flushed: number; remaining: number; ok: boolean }> {
  if (!outboxStore) {
    return { flushed: 0, remaining: 0, ok: true };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const remaining = await countOutboxOps();
    return { flushed: 0, remaining, ok: false };
  }

  let flushed = 0;
  try {
    const all = await listOutboxOps();
    if (all.length === 0) {
      backoffMs = 1000;
      return { flushed: 0, remaining: 0, ok: true };
    }

    const batch = all.slice(0, 200);
    const res = await fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ops: batch.map((e) => e.op) }),
    });

    if (!res.ok) {
      scheduleFlush(backoffMs);
      backoffMs = Math.min(60_000, backoffMs * 2);
      return { flushed: 0, remaining: all.length, ok: false };
    }

    const json = (await res.json()) as {
      results?: { index: number; ok: boolean }[];
    };
    const results = json.results ?? [];
    const keysToDelete: string[] = [];
    for (const r of results) {
      const entry = batch[r.index];
      if (r.ok && entry) {
        keysToDelete.push(entry.key);
      }
    }
    if (keysToDelete.length > 0) {
      await delMany(keysToDelete, outboxStore);
      flushed = keysToDelete.length;
    }

    backoffMs = 1000;
    const remaining = await countOutboxOps();
    for (const fn of listeners) fn(remaining);
    if (remaining > 0 && flushed > 0) {
      scheduleFlush(200);
    }
    return { flushed, remaining, ok: remaining === 0 };
  } catch {
    scheduleFlush(backoffMs);
    backoffMs = Math.min(60_000, backoffMs * 2);
    const remaining = await countOutboxOps();
    return { flushed, remaining, ok: false };
  }
}

export async function flushOutbox(): Promise<{ flushed: number; remaining: number; ok: boolean }> {
  if (!outboxStore) {
    return { flushed: 0, remaining: 0, ok: true };
  }
  if (inFlightFlush) {
    const prev = await inFlightFlush;
    const remaining = await countOutboxOps();
    if (remaining === 0 || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return { ...prev, remaining, ok: remaining === 0 && prev.ok };
    }
    return flushOutbox();
  }

  const promise = runSingleFlush();
  inFlightFlush = promise;
  try {
    return await promise;
  } finally {
    if (inFlightFlush === promise) {
      inFlightFlush = null;
    }
  }
}

export function ensureAutoFlushListeners(): void {
  if (typeof window === 'undefined' || listenersAttached) return;
  listenersAttached = true;
  window.addEventListener('online', () => {
    backoffMs = 1000;
    void flushOutbox();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void flushOutbox();
    }
  });
}
