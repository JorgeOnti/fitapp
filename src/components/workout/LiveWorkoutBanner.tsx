'use client';

import { ChevronRight, Dumbbell, Pause } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { playRestChime, playRestWarning, vibrate } from '@/lib/haptics';
import {
  buildSnapshot,
  cancelRestPush,
  clearLiveNotification,
  getLiveWorkout,
  publishLiveWorkout,
  scheduleRestPush,
  subscribeLiveWorkout,
  type LiveWorkoutSnapshot,
} from '@/lib/live-workout';
import { formatTimerMMSS, readRestTimer } from '@/lib/rest-timer';
import { getLocalSession } from '@/lib/workout-store';

export interface ActiveSessionInfo {
  id: string;
  title: string;
  startedAt: string;
}

/**
 * Vive en el layout (no se desmonta al navegar): avisa con sonido al acabar el descanso
 * aunque estés en otra pantalla, muestra la notificación del entreno al bloquear el celular
 * y pinta el banner "Entreno en curso" para volver con un toque.
 */
export function LiveWorkoutBanner({
  activeSession,
  pathname,
}: {
  activeSession: ActiveSessionInfo | null;
  pathname: string;
}) {
  const [snap, setSnap] = useState<LiveWorkoutSnapshot | null>(() => getLiveWorkout());
  const [now, setNow] = useState(() => Date.now());
  const warnedRef = useRef<number | null>(null);
  const endedRef = useRef<number | null>(null);

  useEffect(() => subscribeLiveWorkout(() => setSnap(getLiveWorkout())), []);

  // Al abrir la app con un entreno en curso, reconstruir el estado desde el dispositivo.
  useEffect(() => {
    if (!activeSession || getLiveWorkout()) return;
    void Promise.all([getLocalSession(activeSession.id), readRestTimer()]).then(([local, timer]) => {
      if (getLiveWorkout()) return;
      if (local) {
        publishLiveWorkout(buildSnapshot(local, timer));
      } else {
        publishLiveWorkout({
          sessionId: activeSession.id,
          sessionTitle: activeSession.title,
          startedAt: activeSession.startedAt,
          current: null,
          completedSets: 0,
          totalSets: 0,
          restEndsAtMs: timer?.sessionId === activeSession.id && timer.endsAtMs > Date.now() ? timer.endsAtMs : null,
          restTotalSeconds: timer?.totalSeconds ?? null,
        });
      }
    });
  }, [activeSession]);

  // Si el servidor ya no tiene entreno en curso (terminado en otro lado), limpiar.
  useEffect(() => {
    const current = getLiveWorkout();
    if (!activeSession && current && !pathname.startsWith(`/entreno/${current.sessionId}`)) {
      void getLocalSession(current.sessionId).then((local) => {
        if (!local) publishLiveWorkout(null);
      });
    }
  }, [activeSession, pathname]);

  const sessionId = snap?.sessionId ?? activeSession?.id ?? null;
  const bannerVisible =
    Boolean(sessionId) && !pathname.startsWith('/entreno/') && !pathname.startsWith('/onboarding');
  const endsAt = snap?.restEndsAtMs ?? null;
  const total = snap?.restTotalSeconds ?? 0;

  // Avisos exactos de descanso mediante setTimeout (cero polling y cero re-renders dentro de /entreno/[id]).
  useEffect(() => {
    if (!sessionId || endsAt === null) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const nowInit = Date.now();
    const msLeft = endsAt - nowInit;

    if (total >= 30 && msLeft > 7000 && warnedRef.current !== endsAt) {
      const warnDelay = Math.max(0, endsAt - 10_000 - nowInit);
      timers.push(
        setTimeout(() => {
          if (warnedRef.current === endsAt) return;
          warnedRef.current = endsAt;
          if (document.visibilityState === 'visible') {
            playRestWarning();
            vibrate(40);
          }
        }, warnDelay)
      );
    }

    if (endedRef.current !== endsAt) {
      const endDelay = Math.max(0, msLeft);
      timers.push(
        setTimeout(() => {
          if (endedRef.current === endsAt) return;
          endedRef.current = endsAt;
          if (document.visibilityState === 'visible') {
            playRestChime();
            vibrate([200, 100, 200, 100, 300]);
          }
        }, endDelay)
      );
    }

    return () => {
      for (const t of timers) clearTimeout(t);
    };
  }, [sessionId, endsAt, total]);

  // Reloj visual del banner: corre cada 1 s solo cuando el banner es visible.
  useEffect(() => {
    if (!sessionId || !bannerVisible) return;
    const syncTimer = setTimeout(() => setNow(Date.now()), 0);
    const id = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => {
      clearTimeout(syncTimer);
      clearInterval(id);
    };
  }, [sessionId, bannerVisible]);

  // Pantalla bloqueada / app en segundo plano: notificación fija + aviso push al terminar.
  useEffect(() => {
    const onSwMessage = (e: MessageEvent) => {
      if ((e.data as { type?: string } | null)?.type !== 'fitapp:workout-updated') return;
      const s = getLiveWorkout();
      if (!s || window.location.pathname.startsWith('/entreno/')) return;
      void Promise.all([getLocalSession(s.sessionId), readRestTimer()]).then(([local, timer]) => {
        if (local) publishLiveWorkout(buildSnapshot(local, timer));
      });
    };
    navigator.serviceWorker?.addEventListener('message', onSwMessage);
    const onHide = () => {
      const s = getLiveWorkout();
      if (!s) return;
      scheduleRestPush(s);
    };
    const onVis = () => {
      if (document.visibilityState === 'hidden') onHide();
      else {
        void clearLiveNotification();
        cancelRestPush();
        // Fuera de la pantalla del entreno, refrescar por si se marcó una serie desde la notificación.
        const s = getLiveWorkout();
        if (s && !window.location.pathname.startsWith('/entreno/')) {
          void Promise.all([getLocalSession(s.sessionId), readRestTimer()]).then(([local, timer]) => {
            if (local) publishLiveWorkout(buildSnapshot(local, timer));
          });
        }
      }
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', onHide);
      navigator.serviceWorker?.removeEventListener('message', onSwMessage);
    };
  }, []);

  if (!bannerVisible || !sessionId) return null;
  const title = snap?.sessionTitle ?? activeSession?.title ?? 'Entreno';
  const startedAt = snap?.startedAt ?? activeSession?.startedAt ?? null;
  const elapsed = startedAt ? Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 1000)) : 0;
  const restLeft = snap?.restEndsAtMs ? Math.max(0, Math.ceil((snap.restEndsAtMs - now) / 1000)) : 0;

  return (
    <Link
      href={`/entreno/${sessionId}`}
      className="sticky top-0 z-30 -mx-4 mb-3 px-4 py-2 flex items-center justify-between gap-2 bg-[var(--accent)] text-[var(--accent-fg)] shadow-lg"
      aria-label="Volver al entreno en curso"
    >
      <span className="flex items-center gap-2 min-w-0">
        <Dumbbell className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span className="text-sm font-bold truncate">
          Entreno en curso · {title}
          {snap && snap.totalSets > 0 ? ` · ${snap.completedSets}/${snap.totalSets}` : ''}
        </span>
      </span>
      <span className="flex items-center gap-2 shrink-0 text-xs font-bold tabular-nums">
        {restLeft > 0 ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-black/15 px-2 py-0.5">
            <Pause className="w-3 h-3" aria-hidden="true" />
            {formatTimerMMSS(restLeft)}
          </span>
        ) : snap?.restEndsAtMs ? (
          <span className="rounded-full bg-black/15 px-2 py-0.5">¡A darle!</span>
        ) : null}
        <span>{formatTimerMMSS(elapsed)}</span>
        <ChevronRight className="w-4 h-4" aria-hidden="true" />
      </span>
    </Link>
  );
}