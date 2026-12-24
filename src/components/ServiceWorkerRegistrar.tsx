'use client';

import { useEffect } from 'react';
import { playPushChime, playRestChime } from '@/lib/haptics';
import { ensureAutoFlushListeners, flushOutbox } from '@/lib/outbox';

export function ServiceWorkerRegistrar() {
  useEffect(() => {
    ensureAutoFlushListeners();
    const flushTimer = window.setTimeout(() => {
      void flushOutbox();
    }, 600);

    let regTimer: number | null = null;
    const registerSw = () => {
      if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
      navigator.serviceWorker
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .catch(() => {
          // Silently ignore SW errors in unsupported environments.
        });
    };

    const onLoad = () => {
      registerSw();
    };

    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      if (document.readyState === 'complete') {
        regTimer = window.setTimeout(registerSw, 1200);
      } else {
        window.addEventListener('load', onLoad, { once: true });
      }

      const onSwMessage = (e: MessageEvent) => {
        const msg = e.data as { type?: string; kind?: string } | null;
        if (msg?.type !== 'fitapp:push-received') return;
        if (document.visibilityState !== 'visible') return;
        if (msg.kind === 'workout-live') playRestChime();
        else playPushChime();
      };
      navigator.serviceWorker.addEventListener('message', onSwMessage);
      return () => {
        window.clearTimeout(flushTimer);
        if (regTimer !== null) window.clearTimeout(regTimer);
        window.removeEventListener('load', onLoad);
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      };
    }
    return () => {
      window.clearTimeout(flushTimer);
    };
  }, []);

  return null;
}
