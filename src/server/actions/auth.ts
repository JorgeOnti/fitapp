'use server';

import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '../supabase/server';
import { fail, type ActionResult } from '../types';

export async function signIn(input: {
  email: string;
  password: string;
}): Promise<ActionResult<{ redirectTo: string }>> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: input.email.trim().toLowerCase(),
    password: input.password,
  });
  if (error || !data.user) {
    return fail('UNAUTHENTICATED', 'Correo o contraseña incorrectos.');
  }
  const { data: profile } = await supabase
    .from('profiles')
    .select('onboarded_at')
    .eq('id', data.user.id)
    .maybeSingle();

  const redirectTo = profile?.onboarded_at ? '/' : '/onboarding';
  return { ok: true, data: { redirectTo } };
}

export async function signOut(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect('/login');
}
