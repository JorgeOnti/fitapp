'use client';

import { useEffect } from 'react';
import { ensureAutoFlushListeners, flushOutbox } from '@/lib/outbox';

export function ServiceWorkerRegistrar() {
  useEffect(() => {
    ensureAutoFlushListeners();
    void flushOutbox();

    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .catch(() => {
          // Silently ignore SW errors in unsupported environments.
        });
    }
  }, []);

  return null;
}
