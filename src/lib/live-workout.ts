'use client';

import { formatClockTime, type RestTimerState } from './rest-timer';
import type { LocalExerciseState, LocalSessionState, LocalSetState } from './workout-store';

const LIVE_TAG = 'workout-live';
const LIVE_EVENT = 'fitapp:live-workout';

export interface LiveSetInfo {
  exerciseName: string;
  /** Número de serie de trabajo (1..N) o null si es de calentamiento. */
  setNumber: number | null;
  setTotal: number;
  label: string;
}

export interface LiveWorkoutSnapshot {
  sessionId: string;
  sessionTitle: string;
  startedAt: string;
  current: LiveSetInfo | null;
  restEndsAtMs: number | null;
  restTotalSeconds: number | null;
}

function setLabel(ex: LocalExerciseState, s: LocalSetState, unit: 'kg' | 'lb'): string {
  if (ex.loadType === 'tiempo') {
    const secs = s.seconds ?? s.ghostSeconds ?? ex.repsMin;
    return `${secs} s`;
  }
  const reps = s.reps ?? s.ghostReps ?? ex.repsMin;
  const w = s.weightInput ?? s.ghostWeight;
  if (ex.loadType === 'ext' && w !== null && w > 0) return `${w} ${unit} × ${reps}`;
  return `${reps} reps`;
}

export function nextPendingSet(session: LocalSessionState): LiveSetInfo | null {
  for (const ex of session.exercises) {
    const workSets = ex.sets.filter((s) => !s.isWarmup);
    const idx = ex.sets.findIndex((s) => !s.completed);
    if (idx === -1) continue;
    const s = ex.sets[idx]!;
    return {
      exerciseName: ex.name,
      setNumber: s.isWarmup ? null : workSets.indexOf(s) + 1,
      setTotal: workSets.length,
      label: setLabel(ex, s, session.viewerUnit),
    };
  }
  return null;
}

export function buildSnapshot(session: LocalSessionState, timer: RestTimerState | null): LiveWorkoutSnapshot {
  const activeTimer = timer && timer.sessionId === session.sessionId && timer.endsAtMs > Date.now() ? timer : null;
  return {
    sessionId: session.sessionId,
    sessionTitle: session.title,
    startedAt: session.startedAt,
    current: nextPendingSet(session),
    restEndsAtMs: activeTimer?.endsAtMs ?? null,
    restTotalSeconds: activeTimer?.totalSeconds ?? null,
  };
}

// ---------- Estado compartido entre la pantalla del entreno y el resto de la app ----------
let currentSnapshot: LiveWorkoutSnapshot | null = null;

export function publishLiveWorkout(snapshot: LiveWorkoutSnapshot | null): void {
  currentSnapshot = snapshot;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(LIVE_EVENT));
  }
}

export function getLiveWorkout(): LiveWorkoutSnapshot | null {
  return currentSnapshot;
}

export function subscribeLiveWorkout(fn: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(LIVE_EVENT, fn);
  return () => window.removeEventListener(LIVE_EVENT, fn);
}

export function describeSet(info: LiveSetInfo | null): string {
  if (!info) return 'Todo listo · toca para terminar';
  const which = info.setNumber === null ? 'Calentamiento' : `Serie ${info.setNumber} de ${info.setTotal}`;
  return `${info.exerciseName} · ${which} · ${info.label}`;
}

// ---------- Notificación en la pantalla de bloqueo ----------
export function notificationsAllowed(): boolean {
  return typeof Notification !== 'undefined' && Notification.permission === 'granted';
}

async function getRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    return (await navigator.serviceWorker.getRegistration()) ?? null;
  } catch {
    return null;
  }
}

type LiveNotificationOptions = NotificationOptions & {
  renotify?: boolean;
  actions?: { action: string; title: string }[];
};

/** Muestra (o reemplaza) la notificación fija del entreno en curso. */
export async function showLiveNotification(snapshot: LiveWorkoutSnapshot): Promise<void> {
  if (!notificationsAllowed()) return;
  const reg = await getRegistration();
  if (!reg) return;
  const resting = snapshot.restEndsAtMs !== null && snapshot.restEndsAtMs > Date.now();
  const title = resting
    ? `⏸ Descanso · termina ${formatClockTime(snapshot.restEndsAtMs!)}`
    : snapshot.current
      ? `🏋️ ${snapshot.current.exerciseName}`
      : `✅ ${snapshot.sessionTitle}`;
  const body = resting
    ? `Siguiente: ${describeSet(snapshot.current)}`
    : snapshot.current
      ? `${describeSet(snapshot.current)} · marca ✓ al terminar`
      : 'Todo listo · toca para terminar';
  const options: LiveNotificationOptions = {
    body,
    tag: LIVE_TAG,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    silent: true,
    requireInteraction: true,
    data: { url: `/entreno/${snapshot.sessionId}`, sessionId: snapshot.sessionId, kind: LIVE_TAG },
    actions: snapshot.current
      ? [
          { action: 'complete-set', title: '✓ Serie hecha' },
          { action: 'open', title: 'Abrir' },
        ]
      : [{ action: 'open', title: 'Abrir' }],
  };
  try {
    await reg.showNotification(title, options);
  } catch {
    // Algunos navegadores no permiten acciones; no es crítico.
  }
}

export async function clearLiveNotification(): Promise<void> {
  const reg = await getRegistration();
  if (!reg) return;
  try {
    const list = await reg.getNotifications({ tag: LIVE_TAG });
    for (const n of list) n.close();
  } catch {
    // ignore
  }
}

// ---------- Aviso push al terminar el descanso (funciona con la app en segundo plano) ----------
let pushScheduled = false;

export function scheduleRestPush(snapshot: LiveWorkoutSnapshot): void {
  if (!notificationsAllowed() || !snapshot.restEndsAtMs || snapshot.restEndsAtMs <= Date.now() + 3000) return;
  pushScheduled = true;
  void fetch('/api/rest-timer', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    keepalive: true,
    body: JSON.stringify({
      action: 'schedule',
      endsAtMs: snapshot.restEndsAtMs,
      title: '⏰ ¡Se acabó el descanso!',
      body: `Siguiente: ${describeSet(snapshot.current)}`.slice(0, 200),
      url: `/entreno/${snapshot.sessionId}`,
    }),
  }).catch(() => {});
}

export function cancelRestPush(force = false): void {
  if (!pushScheduled && !force) return;
  pushScheduled = false;
  void fetch('/api/rest-timer', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    keepalive: true,
    body: JSON.stringify({ action: 'cancel' }),
  }).catch(() => {});
}

// ---------- Mantener la pantalla encendida ----------
interface WakeLockSentinelLike {
  release(): Promise<void>;
  addEventListener(type: 'release', fn: () => void): void;
}
interface WakeLockLike {
  request(type: 'screen'): Promise<WakeLockSentinelLike>;
}

export function wakeLockSupported(): boolean {
  return typeof navigator !== 'undefined' && 'wakeLock' in navigator;
}

export async function requestWakeLock(): Promise<WakeLockSentinelLike | null> {
  if (!wakeLockSupported()) return null;
  try {
    return await (navigator as unknown as { wakeLock: WakeLockLike }).wakeLock.request('screen');
  } catch {
    return null;
  }
}

const WAKE_PREF_KEY = 'fitapp-keep-awake';
export function readKeepAwakePref(): boolean {
  if (typeof window === 'undefined') return true;
  return window.localStorage.getItem(WAKE_PREF_KEY) !== '0';
}
export function writeKeepAwakePref(on: boolean): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(WAKE_PREF_KEY, on ? '1' : '0');
}