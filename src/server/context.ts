import 'server-only';
import { cache } from 'react';
import { after } from 'next/server';
import { revalidatePath } from 'next/cache';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { createSupabaseServerClient } from './supabase/server';

export interface ServerContext {
  supabase: SupabaseClient<Database>;
  now: () => Date;
  scheduleAfter: (fn: () => Promise<void>) => void;
  revalidate: (path: string) => void;
}

const requestMemoMap = new WeakMap<ServerContext, Map<string, Promise<unknown>>>();

export function memoizeOnContext<T>(
  ctx: ServerContext,
  key: string,
  loader: () => Promise<T>
): Promise<T> {
  const store = requestMemoMap.get(ctx);
  if (!store) {
    return loader();
  }
  const hit = store.get(key);
  if (hit) {
    return hit as Promise<T>;
  }
  const promise = loader().catch((err) => {
    store.delete(key);
    throw err;
  });
  store.set(key, promise);
  return promise;
}

export function enableContextMemo(ctx: ServerContext): ServerContext {
  requestMemoMap.set(ctx, new Map());
  return ctx;
}

export function clearContextMemo(ctx: ServerContext): void {
  requestMemoMap.get(ctx)?.clear();
}

const getRequestScopedContext = cache(async (): Promise<ServerContext> => {
  const supabase = await createSupabaseServerClient();
  const ctx: ServerContext = {
    supabase,
    now: () => new Date(),
    scheduleAfter: (fn) => {
      try {
        after(fn);
      } catch {
        // Fallback si se invoca fuera de un ciclo de request Next.js.
        void fn();
      }
    },
    revalidate: (path) => {
      clearContextMemo(ctx);
      try {
        // '/(app)' invalida el layout raíz cuando cambian tema, acento, zona horaria o banner de entreno en curso.
        if (path === '/(app)') revalidatePath('/', 'layout');
        else if (path === '/') revalidatePath('/');
        else if (path === '/plan' || path === '/pareja' || path === '/progreso' || path === '/ajustes') {
          revalidatePath(path, 'layout');
        } else {
          revalidatePath(path);
        }
      } catch {
        // Fallback fuera de request Next.js.
      }
    },
  };
  return enableContextMemo(ctx);
});

export async function getDefaultServerContext(): Promise<ServerContext> {
  return getRequestScopedContext();
}
