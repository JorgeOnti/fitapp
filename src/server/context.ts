import 'server-only';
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

export async function getDefaultServerContext(): Promise<ServerContext> {
  const supabase = await createSupabaseServerClient();
  return {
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
      try {
        // '/' se revalida a nivel layout para que el banner de "entreno en curso" se actualice.
        if (path === '/') revalidatePath('/', 'layout');
        else revalidatePath(path);
      } catch {
        // Fallback fuera de request Next.js.
      }
    },
  };
}
