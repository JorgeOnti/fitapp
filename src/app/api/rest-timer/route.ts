import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDefaultServerContext } from '@/server/context';
import { sendDirectPush } from '@/server/push';

// El aviso espera a que termine el descanso dentro de la misma invocación (Fluid compute:
// la espera no consume CPU). Descansos más largos que esto no reciben push.
export const maxDuration = 300;
const MAX_WAIT_MS = 285_000;

const bodySchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('schedule'),
    endsAtMs: z.number().int().positive(),
    title: z.string().min(1).max(120),
    body: z.string().max(200),
    url: z.string().startsWith('/').max(200),
  }),
  z.object({ action: z.literal('cancel') }),
]);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function POST(request: Request) {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'Datos inválidos.' }, { status: 400 });

  const ctx = await getDefaultServerContext();
  const { data: claimsData, error: claimsErr } = await ctx.supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (claimsErr || !userId) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });

  if (parsed.data.action === 'cancel') {
    await ctx.supabase.from('rest_timer_alerts').delete().eq('user_id', userId);
    return NextResponse.json({ cancelled: true });
  }

  const { endsAtMs, title, body, url } = parsed.data;
  const waitMs = endsAtMs - Date.now();
  if (waitMs <= 0 || waitMs > MAX_WAIT_MS) {
    return NextResponse.json({ scheduled: false });
  }

  const token = crypto.randomUUID();
  const { error } = await ctx.supabase
    .from('rest_timer_alerts')
    .upsert(
      { user_id: userId, token, ends_at: new Date(endsAtMs).toISOString(), updated_at: new Date().toISOString() },
      { onConflict: 'user_id' }
    );
  if (error) return NextResponse.json({ scheduled: false }, { status: 500 });

  ctx.scheduleAfter(async () => {
    await sleep(waitMs);
    // Si el usuario volvió a la app, saltó o ajustó el descanso, el token ya no coincide.
    const { data: row } = await ctx.supabase
      .from('rest_timer_alerts')
      .select('token')
      .eq('user_id', userId)
      .maybeSingle();
    if (!row || row.token !== token) return;
    await ctx.supabase.from('rest_timer_alerts').delete().eq('user_id', userId).eq('token', token);
    await sendDirectPush(
      userId,
      { title, body, url, tag: 'workout-live', renotify: true, requireInteraction: true, vibrate: [200, 100, 200, 100, 300] },
      { ttlSeconds: 90 }
    );
  });

  return NextResponse.json({ scheduled: true });
}