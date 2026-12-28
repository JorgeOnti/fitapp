import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BigButton } from '@/components/ui/BigButton';
import { PartnerAvatar } from '@/components/ui/PartnerAvatar';
import { signOut } from '@/server/actions/auth';
import { requireUser } from '@/server/auth';
import { getDefaultServerContext } from '@/server/context';

const LINKS = [
  ['/ajustes/perfil', '👤', 'Perfil y unidades'],
  ['/ajustes/privacidad', '🔒', 'Privacidad'],
  ['/ajustes/notificaciones', '🔔', 'Notificaciones'],
  ['/ajustes/reacciones-y-mensajes', '💬', 'Reacciones y mensajes'],
  ['/ajustes/gustos', '👍', 'Mis ejercicios (gustos)'],
  ['/ajustes/ejercicios', '🏋️', 'Ejercicios personalizados'],
  ['/ajustes/equipo', '💞', 'Equipo y comodines'],
] as const;

export default async function SettingsPage() {
  const ctx = await getDefaultServerContext();
  const authRes = await requireUser(ctx);
  if (!authRes.ok) redirect('/login');
  const { profile, avatarUrl, couple } = authRes.data;

  return (
    <main className="space-y-4">
      <header className="flex items-center gap-3">
        <PartnerAvatar
          emoji={profile.avatar_emoji}
          photoUrl={avatarUrl}
          color={profile.accent_color}
          size="lg"
        />
        <div>
          <h1 className="text-2xl font-extrabold font-heading">{profile.display_name}</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Equipo {couple.name} · {profile.weight_unit}
          </p>
        </div>
      </header>

      <div className="space-y-2">
        {LINKS.map(([href, emoji, label]) => (
          <Link
            key={href}
            href={href}
            className="min-h-[56px] rounded-[20px] bg-[var(--surface)] border border-[var(--border)] px-4 flex items-center justify-between font-semibold text-sm"
          >
            <span className="inline-flex items-center gap-2.5">
              <span aria-hidden="true">{emoji}</span>
              {label}
            </span>
            <ChevronRight className="w-5 h-5 text-[var(--text-muted)]" aria-hidden="true" />
          </Link>
        ))}
      </div>

      <form action={signOut}>
        <BigButton type="submit" variant="secondary">
          Cerrar sesión
        </BigButton>
      </form>
    </main>
  );
}
