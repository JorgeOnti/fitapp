const CACHE_NAME = 'fitapp-shell-v3';
const PRECACHE_URLS = [
  '/offline',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
  '/sounds/rest-done.mp3',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() =>
        self.registration.navigationPreload
          ? self.registration.navigationPreload.enable().catch(() => {})
          : undefined
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Nunca cachear /api/*, Server Actions, RSC ni dominios externos (Supabase).
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  if (request.headers.get('Next-Action') || request.headers.get('RSC')) return;

  if (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/sounds/') ||
    url.pathname.startsWith('/splash/')
  ) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((res) => {
            if (res && res.status === 200) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return res;
          })
      )
    );
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const preloaded = await event.preloadResponse;
          if (preloaded) return preloaded;
          return await fetch(request);
        } catch {
          const offline = await caches.match('/offline');
          return offline || new Response('Sin conexión', { status: 503 });
        }
      })()
    );
  }
});

const LIVE_TAG = 'workout-live';

self.addEventListener('push', (event) => {
  if (!event.data) return;
  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { title: 'FitApp Dúo', body: event.data.text(), url: '/' };
  }
  const title = payload.title || 'FitApp Dúo';
  const tag = payload.tag || 'fitapp-general';
  const url = payload.url || '/';
  const isLive = tag === LIVE_TAG;
  const sessionMatch = /^\/entreno\/([0-9a-f-]{36})/.exec(url);
  const options = {
    body: payload.body || '',
    icon: payload.icon || '/icons/icon-192.png',
    badge: payload.badge || '/icons/icon-192.png',
    tag,
    renotify: Boolean(payload.renotify),
    requireInteraction: Boolean(payload.requireInteraction),
    vibrate: payload.vibrate || undefined,
    data: { url, sessionId: sessionMatch ? sessionMatch[1] : null, kind: isLive ? LIVE_TAG : 'general' },
  };
  if (isLive && sessionMatch) {
    options.actions = [
      { action: 'complete-set', title: '✓ Serie hecha' },
      { action: 'open', title: 'Abrir' },
    ];
  }
  event.waitUntil(
    self.registration.showNotification(title, options).then(() =>
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
        for (const client of clients) {
          if (client.visibilityState === 'visible') {
            client.postMessage({ type: 'fitapp:push-received', kind: isLive ? LIVE_TAG : 'general' });
          }
        }
      })
    )
  );
});

// ---------- IndexedDB mínimo (mismas bases que idb-keyval en la app) ----------
function idbOpen(name, store) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(store)) req.result.createObjectStore(store);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function idbReq(db, store, mode, fn) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req ? req.result : undefined);
    tx.onerror = () => reject(tx.error);
  });
}
const idbGet = (db, store, key) => idbReq(db, store, 'readonly', (s) => s.get(key));
const idbSet = (db, store, key, value) => idbReq(db, store, 'readwrite', (s) => s.put(value, key));
const idbDel = (db, store, key) => idbReq(db, store, 'readwrite', (s) => s.delete(key));

function setLabel(ex, s, unit) {
  if (ex.loadType === 'tiempo') return (s.seconds ?? s.ghostSeconds ?? ex.repsMin) + ' s';
  const reps = s.reps ?? s.ghostReps ?? ex.repsMin;
  const w = s.weightInput ?? s.ghostWeight;
  if (ex.loadType === 'ext' && w !== null && w !== undefined && w > 0) return w + ' ' + unit + ' × ' + reps;
  return reps + ' reps';
}

function findNext(session) {
  for (const ex of session.exercises) {
    const idx = ex.sets.findIndex((s) => !s.completed);
    if (idx === -1) continue;
    const s = ex.sets[idx];
    const work = ex.sets.filter((x) => !x.isWarmup);
    const which = s.isWarmup ? 'Calentamiento' : 'Serie ' + (work.indexOf(s) + 1) + ' de ' + work.length;
    return { ex, s, text: ex.name + ' · ' + which + ' · ' + setLabel(ex, s, session.viewerUnit) };
  }
  return null;
}

function formatDuration(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m === 0) return rem + ' s';
  if (rem === 0) return m + ' min';
  return m + ' min ' + rem + ' s';
}

/** Marca la siguiente serie pendiente desde la notificación, sin abrir la app. */
async function completeNextSet(sessionId) {
  const db = await idbOpen('fitapp-workout', 'sessions');
  const session = await idbGet(db, 'sessions', sessionId);
  if (!session) return null;
  const target = findNext(session);
  if (!target) return { done: true, session };
  const { ex, s } = target;
  const lt = ex.loadType;
  const weightInput = lt === 'tiempo' ? null : (s.weightInput ?? s.ghostWeight ?? (lt === 'ext' ? 0 : null));
  const reps = lt === 'tiempo' ? null : (s.reps ?? s.ghostReps ?? ex.repsMin);
  const seconds = lt === 'tiempo' ? (s.seconds ?? s.ghostSeconds ?? ex.repsMin) : null;
  const completedAt = new Date().toISOString();
  Object.assign(s, {
    weightInput,
    unit: weightInput !== null ? session.viewerUnit : null,
    reps,
    seconds,
    completed: true,
    completedAt,
  });
  // Igual que en la app: el peso usado pasa como sugerencia a las siguientes series.
  if (!s.isWarmup && weightInput !== null) {
    const from = ex.sets.indexOf(s);
    ex.sets.forEach((x, i) => {
      if (i > from && !x.completed && !x.isWarmup && x.weightInput === null) x.ghostWeight = weightInput;
    });
  }
  if (session.warmup && (session.warmup.status === 'pending' || session.warmup.status === 'running')) {
    session.warmup = { status: 'skipped', endsAtMs: null };
  }
  session.updatedAt = Date.now();
  await idbSet(db, 'sessions', sessionId, session);

  const rest = s.isWarmup ? Math.min(60, ex.restSeconds) : ex.restSeconds;
  const endsAtMs = Date.now() + Math.max(5, rest) * 1000;
  await idbSet(db, 'sessions', '__rest_timer__', { sessionId, endsAtMs, totalSeconds: rest });

  const op = {
    op: 'upsert_set',
    id: s.id,
    sessionExerciseId: ex.id,
    sessionId,
    setIndex: s.setIndex,
    weightInput,
    unit: weightInput !== null ? session.viewerUnit : null,
    reps,
    seconds,
    isWarmup: Boolean(s.isWarmup),
    completedAt,
  };
  const key = 'upsert_set:' + s.id;
  try {
    const odb = await idbOpen('fitapp-outbox', 'ops');
    await idbSet(odb, 'ops', key, { key, op, createdAt: Date.now() });
    const res = await fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ ops: [op] }),
    });
    if (res.ok) {
      const json = await res.json();
      if (json.results && json.results[0] && json.results[0].ok) await idbDel(odb, 'ops', key);
    }
  } catch {
    // Sin conexión: queda en la cola y la app lo sincroniza al volver.
  }

  const next = findNext(session);
  const nextText = next ? next.text : 'Todo listo · toca para terminar';
  try {
    await fetch('/api/rest-timer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({
        action: 'schedule',
        endsAtMs,
        title: '⏰ ¡Se acabó el descanso!',
        body: ('Siguiente: ' + nextText).slice(0, 200),
        url: '/entreno/' + sessionId,
      }),
    });
  } catch {
    // ignore
  }
  return { done: false, endsAtMs, restSeconds: Math.max(5, rest), nextText, hasNext: Boolean(next) };
}

function openUrl(targetUrl) {
  return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
    for (const client of clients) {
      if ('focus' in client) {
        client.navigate(targetUrl).catch(() => {});
        return client.focus();
      }
    }
    if (self.clients.openWindow) {
      return self.clients.openWindow(targetUrl);
    }
    return undefined;
  });
}

self.addEventListener('notificationclick', (event) => {
  const data = event.notification.data || {};
  const targetUrl = data.url || '/';
  event.notification.close();

  if (event.action === 'complete-set' && data.sessionId) {
    event.waitUntil(
      completeNextSet(data.sessionId)
        .then((result) => {
          self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
            clients.forEach((c) => c.postMessage({ type: 'fitapp:workout-updated' }));
          });
          if (!result) return openUrl(targetUrl);
          const title = result.done || !result.hasNext
            ? '✅ ¡Terminaste todas las series!'
            : '✓ Serie hecha · ' + formatDuration(result.restSeconds) + ' de descanso';
          return self.registration.showNotification(title, {
            body: result.done ? 'Toca para ver el resumen' : 'Siguiente: ' + result.nextText,
            tag: LIVE_TAG,
            icon: '/icons/icon-192.png',
            badge: '/icons/icon-192.png',
            silent: true,
            requireInteraction: true,
            data,
            actions: result.done || !result.hasNext
              ? [{ action: 'open', title: 'Abrir' }]
              : [
                  { action: 'complete-set', title: '✓ Serie hecha' },
                  { action: 'open', title: 'Abrir' },
                ],
          });
        })
        .catch(() => openUrl(targetUrl))
    );
    return;
  }

  event.waitUntil(openUrl(targetUrl));
});
