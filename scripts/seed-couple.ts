import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { createClient } from '@supabase/supabase-js';

/**
 * Script interactivo local para crear la pareja real (2 usuarios) en Supabase.
 * Nunca guarda correos ni contraseñas en el repositorio.
 * Uso: npx tsx scripts/seed-couple.ts
 */
async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) {
    console.error('Define NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SECRET_KEY en tu entorno.');
    process.exit(1);
  }

  const admin = createClient(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const rl = readline.createInterface({ input, output });
  try {
    const coupleName = (await rl.question('Nombre del equipo [Nuestro equipo]: ')).trim() || 'Nuestro equipo';
    const emailA = (await rl.question('Correo usuario 1: ')).trim().toLowerCase();
    const nameA = (await rl.question('Nombre visible usuario 1: ')).trim();
    const pwA = (await rl.question('Contraseña usuario 1 (mín. 10 chars): ')).trim();
    const emailB = (await rl.question('Correo usuario 2: ')).trim().toLowerCase();
    const nameB = (await rl.question('Nombre visible usuario 2: ')).trim();
    const pwB = (await rl.question('Contraseña usuario 2 (mín. 10 chars): ')).trim();

    if (pwA.length < 10 || pwB.length < 10) {
      throw new Error('Las contraseñas deben tener al menos 10 caracteres.');
    }

    const { data: couple, error: cErr } = await admin
      .from('couples')
      .insert({ name: coupleName, timezone: 'America/Mexico_City', wildcards_per_month: 2 })
      .select('id')
      .single();
    if (cErr || !couple) throw cErr ?? new Error('No se pudo crear la pareja.');

    const uA = await admin.auth.admin.createUser({ email: emailA, password: pwA, email_confirm: true });
    if (uA.error || !uA.data.user) throw uA.error ?? new Error('Error creando usuario 1.');

    const uB = await admin.auth.admin.createUser({ email: emailB, password: pwB, email_confirm: true });
    if (uB.error || !uB.data.user) throw uB.error ?? new Error('Error creando usuario 2.');

    const { error: pErr } = await admin.from('profiles').insert([
      {
        id: uA.data.user.id,
        couple_id: couple.id,
        display_name: nameA,
        avatar_emoji: '🦊',
        accent_color: 'coral',
        weight_unit: 'kg',
      },
      {
        id: uB.data.user.id,
        couple_id: couple.id,
        display_name: nameB,
        avatar_emoji: '🐰',
        accent_color: 'menta',
        weight_unit: 'kg',
      },
    ]);
    if (pErr) throw pErr;

    console.log(`✅ Pareja "${coupleName}" creada con 2 cuentas (${emailA}, ${emailB}).`);
  } finally {
    rl.close();
  }
}

main().catch((err) => {
  console.error('Error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
