'use client';

import { createStore, del, entries, set } from 'idb-keyval';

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
      cardioType: 'caminata' | 'trote' | 'bici' | 'eliptica' | 'remo' | 'cuerda' | 'hiit';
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
let flushing = false;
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

async function notify() {
  const ops = await listOutboxOps();
  for (const fn of listeners) fn(ops.length);
}

export function subscribeOutbox(fn: (pendingCount: number) => void): () => void {
  listeners.add(fn);
  void listOutboxOps().then((ops) => fn(ops.length));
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
  const all = await listOutboxOps();
  await Promise.all(all.map((e) => del(e.key, outboxStore)));
  await notify();
}

export function scheduleFlush(delayMs = 1000): void {
  if (typeof window === 'undefined') return;
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = setTimeout(() => {
    void flushOutbox();
  }, delayMs);
}

export async function flushOutbox(): Promise<{ flushed: number; remaining: number; ok: boolean }> {
  if (!outboxStore || flushing) {
    const ops = await listOutboxOps();
    return { flushed: 0, remaining: ops.length, ok: true };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const ops = await listOutboxOps();
    return { flushed: 0, remaining: ops.length, ok: false };
  }

  flushing = true;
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
    for (const r of results) {
      if (r.ok && batch[r.index]) {
        await del(batch[r.index]!.key, outboxStore);
        flushed += 1;
      }
    }

    backoffMs = 1000;
    const rest = await listOutboxOps();
    await notify();
    if (rest.length > 0 && flushed > 0) {
      scheduleFlush(200);
    }
    return { flushed, remaining: rest.length, ok: rest.length === 0 };
  } catch {
    scheduleFlush(backoffMs);
    backoffMs = Math.min(60_000, backoffMs * 2);
    const rest = await listOutboxOps();
    return { flushed, remaining: rest.length, ok: false };
  } finally {
    flushing = false;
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
