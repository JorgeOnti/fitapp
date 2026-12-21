import 'server-only';
import type { Database, Tables } from '@/types/database';
import type { ServerContext } from './context';
import { fail, type ActionResult } from './types';

export type CoupleRow = Tables<'couples'>;
export type ProfileRow = Tables<'profiles'>;
export type PrivacyRow = Tables<'privacy_settings'>;

export interface AuthenticatedContext {
  userId: string;
  profile: ProfileRow;
  couple: CoupleRow;
  privacy: PrivacyRow;
  partner: ProfileRow | null;
  partnerPrivacy: PrivacyRow | null;
}

export async function requireUser(
  ctx: ServerContext
): Promise<ActionResult<AuthenticatedContext>> {
  const { data: claimsData, error: claimsErr } = await ctx.supabase.auth.getClaims();
  const sub = claimsData?.claims?.sub;
  if (claimsErr || !sub) {
    return fail('UNAUTHENTICATED', 'Inicia sesión para continuar.');
  }

  const { data: profiles, error: profErr } = await ctx.supabase
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: true });

  if (profErr || !profiles) {
    return fail('INTERNAL', 'No pudimos cargar tu perfil.');
  }

  const profile = profiles.find((p) => p.id === sub);
  if (!profile) {
    return fail('FORBIDDEN', 'Tu cuenta no está vinculada a ninguna pareja.');
  }

  const partner = profiles.find((p) => p.id !== sub) ?? null;

  const [coupleRes, privacyRes] = await Promise.all([
    ctx.supabase.from('couples').select('*').eq('id', profile.couple_id).single(),
    ctx.supabase.from('privacy_settings').select('*'),
  ]);

  if (coupleRes.error || !coupleRes.data) {
    return fail('INTERNAL', 'No pudimos cargar tu equipo.');
  }

  const privacyRows = privacyRes.data ?? [];
  const privacy = privacyRows.find((r) => r.user_id === sub) ?? {
    user_id: sub,
    share_body: false,
    share_food: false,
    share_health_notes: false,
    share_wellbeing: true,
    updated_at: profile.created_at,
  };
  const partnerPrivacy = partner
    ? (privacyRows.find((r) => r.user_id === partner.id) ?? null)
    : null;

  return {
    ok: true,
    data: {
      userId: sub,
      profile,
      couple: coupleRes.data,
      privacy,
      partner,
      partnerPrivacy,
    },
  };
}

export type _DbCheck = Database;
