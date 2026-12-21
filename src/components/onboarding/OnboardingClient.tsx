'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BigButton } from '@/components/ui/BigButton';
import { Chip } from '@/components/ui/Chip';
import { ChipGroup } from '@/components/ui/ChipGroup';
import { Stepper } from '@/components/ui/Stepper';
import { completeOnboarding } from '@/server/actions/profile';
import type { Database } from '@/types/database';

type Accent = Database['public']['Enums']['accent_color'];

const AVATARS = ['🦊', '🐰', '🐻', '🐼', '🐯', '🦁', '🐨', '🐸', '🦄', '🐧', '🐙', '🐝'];
const COLORS: { id: Accent; label: string; hex: string }[] = [
  { id: 'coral', label: 'Coral', hex: '#ff6b6b' },
  { id: 'ambar', label: 'Ámbar', hex: '#ffb020' },
  { id: 'menta', label: 'Menta', hex: '#2ed3a0' },
  { id: 'cielo', label: 'Cielo', hex: '#4da3ff' },
  { id: 'lavanda', label: 'Lavanda', hex: '#a78bfa' },
  { id: 'rosa', label: 'Rosa', hex: '#ff5fa2' },
];

export function OnboardingClient({
  initialName,
  initialEmoji,
  initialColor,
  partnerColor,
  coupleName,
}: {
  initialName: string;
  initialEmoji: string;
  initialColor: Accent;
  partnerColor: Accent | null;
  coupleName: string;
}) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState(initialName);
  const [avatarEmoji, setAvatarEmoji] = useState(initialEmoji);
  const [accentColor, setAccentColor] = useState<Accent>(initialColor);
  const [weightUnit, setWeightUnit] = useState<'kg' | 'lb'>('kg');
  const [weightValue, setWeightValue] = useState(70);
  const [shareBody, setShareBody] = useState(false);
  const [shareFood, setShareFood] = useState(false);
  const [shareHealthNotes, setShareHealthNotes] = useState(false);
  const [shareWellbeing, setShareWellbeing] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setPending(true);
    setError(null);
    const res = await completeOnboarding({
      displayName: displayName.trim() || initialName,
      avatarEmoji,
      accentColor,
      weightUnit,
      weightValue,
      privacy: { shareBody, shareFood, shareHealthNotes, shareWellbeing },
    });
    setPending(false);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    router.replace('/encuesta');
    router.refresh();
  }

  return (
    <main className="space-y-5 py-4">
      <div className="space-y-1 text-center">
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
          Equipo {coupleName}
        </p>
        <h1 className="text-2xl font-extrabold font-heading">Personaliza tu perfil</h1>
      </div>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
        <label htmlFor="displayName" className="text-sm font-semibold">
          Tu nombre
        </label>
        <input
          id="displayName"
          type="text"
          maxLength={30}
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          className="w-full min-h-[48px] rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] px-4 text-base"
        />
      </section>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
        <h2 className="text-sm font-semibold">Elige tu avatar</h2>
        <div className="grid grid-cols-6 gap-2">
          {AVATARS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              aria-pressed={avatarEmoji === emoji}
              aria-label={`Avatar ${emoji}`}
              onClick={() => setAvatarEmoji(emoji)}
              className={`min-h-[48px] rounded-2xl text-2xl border cursor-pointer ${
                avatarEmoji === emoji
                  ? 'bg-[var(--accent)] border-transparent'
                  : 'bg-[var(--surface-2)] border-[var(--border)]'
              }`}
            >
              {emoji}
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
        <h2 className="text-sm font-semibold">Color de acento</h2>
        <ChipGroup role="radiogroup" label="Color de acento">
          {COLORS.map((c) => {
            const taken = partnerColor === c.id;
            return (
              <Chip
                key={c.id}
                radio
                disabled={taken}
                selected={accentColor === c.id}
                onClick={() => setAccentColor(c.id)}
              >
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: c.hex }} />
                  {c.label}
                  {taken ? ' (pareja)' : ''}
                </span>
              </Chip>
            );
          })}
        </ChipGroup>
      </section>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
        <h2 className="text-sm font-semibold">Unidad y peso inicial</h2>
        <ChipGroup role="radiogroup" label="Unidad">
          <Chip
            radio
            selected={weightUnit === 'kg'}
            onClick={() => {
              if (weightUnit !== 'kg') {
                setWeightUnit('kg');
                setWeightValue(Math.round((weightValue / 2.20462) * 10) / 10);
              }
            }}
          >
            kg
          </Chip>
          <Chip
            radio
            selected={weightUnit === 'lb'}
            onClick={() => {
              if (weightUnit !== 'lb') {
                setWeightUnit('lb');
                setWeightValue(Math.round(weightValue * 2.20462));
              }
            }}
          >
            lb
          </Chip>
        </ChipGroup>
        <Stepper
          value={weightValue}
          min={weightUnit === 'kg' ? 30 : 66}
          max={weightUnit === 'kg' ? 250 : 550}
          step={weightUnit === 'kg' ? 0.5 : 1}
          suffix={weightUnit}
          label="Peso inicial"
          onChange={setWeightValue}
          className="w-full"
        />
      </section>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
        <h2 className="text-sm font-semibold">Privacidad con tu pareja</h2>
        <p className="text-xs text-[var(--text-muted)]">
          Entrenos, rachas y deportes siempre se comparten. Elige qué más mostrar:
        </p>
        <ChipGroup>
          <Chip selected={shareWellbeing} onClick={() => setShareWellbeing((v) => !v)}>
            Bienestar diario
          </Chip>
          <Chip selected={shareBody} onClick={() => setShareBody((v) => !v)}>
            Peso y medidas
          </Chip>
          <Chip selected={shareFood} onClick={() => setShareFood((v) => !v)}>
            Comida y meta kcal
          </Chip>
          <Chip selected={shareHealthNotes} onClick={() => setShareHealthNotes((v) => !v)}>
            Notas y molestias
          </Chip>
        </ChipGroup>
      </section>

      {error ? <p className="text-sm text-[var(--danger)]">{error}</p> : null}

      <BigButton onClick={() => void submit()} disabled={pending}>
        {pending ? 'Guardando…' : 'Así está bien · Ir a mi encuesta'}
      </BigButton>
    </main>
  );
}
