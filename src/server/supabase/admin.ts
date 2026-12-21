import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';

let cachedAdmin: SupabaseClient<Database> | null = null;

/**
 * Cliente con SUPABASE_SECRET_KEY.
 * Solo puede importarse desde src/server/push.ts y src/app/api/cron/survey-reminder/route.ts (regla ST-03).
 */
export function getAdminSupabaseClient(): SupabaseClient<Database> | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secretKey) {
    return null;
  }
  if (!cachedAdmin) {
    cachedAdmin = createClient<Database>(url, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cachedAdmin;
}
