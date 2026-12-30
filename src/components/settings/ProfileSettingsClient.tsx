'use client';

import { Camera, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { BigButton } from '@/components/ui/BigButton';
import { Chip } from '@/components/ui/Chip';
import { ChipGroup } from '@/components/ui/ChipGroup';
import { PartnerAvatar } from '@/components/ui/PartnerAvatar';
import { Stepper } from '@/components/ui/Stepper';
import { useToast } from '@/components/ui/Toast';
import { compressWorkoutImage } from '@/lib/image';
import { createSupabaseBrowserClient } from '@/lib/supabase/browser';
import { updateNutritionGoal, updateProfile } from '@/server/actions/profile';
import type { Database } from '@/types/database';

type Accent = Database['public']['Enums']['accent_color'];
const COLORS: readonly Accent[] = ['coral', 'ambar', 'menta', 'cielo', 'lavanda', 'rosa'];
const AVATAR_EMOJIS = ['🦁', '🐯', '🐻', '🦊', '🐰', '🐼', '🐨', '🐸', '🦋', '⚡', '🔥', '💪'];

export function ProfileSettingsClient({
  coupleId,
  userId,
  initialAvatarUrl,
  initialAvatarPath,
  initial,
  partnerColor,
  initialKcalGoal,
  shareFood,
}: {
  coupleId: string;
  userId: string;
  initialAvatarUrl: string | null;
  initialAvatarPath: string | null;
  initial: {
    displayName: string;
    avatarEmoji: string;
    accentColor: Accent;
    weightUnit: 'kg' | 'lb';
    theme: 'dark' | 'light';
    waterGoalMl: number;
    autoCardio: boolean;
  };
  partnerColor: Accent | null;
  initialKcalGoal: number | null;
  shareFood: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [displayName, setDisplayName] = useState(initial.displayName);
  const [avatarEmoji, setAvatarEmoji] = useState(initial.avatarEmoji);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialAvatarUrl);
  const [hasAvatarPath, setHasAvatarPath] = useState(Boolean(initialAvatarPath));
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [accentColor, setAccentColor] = useState<Accent>(initial.accentColor);
  const [weightUnit, setWeightUnit] = useState<'kg' | 'lb'>(initial.weightUnit);
  const [theme, setTheme] = useState<'dark' | 'light'>(initial.theme);
  const [waterGoalMl, setWaterGoalMl] = useState(initial.waterGoalMl);
  const [autoCardio, setAutoCardio] = useState(initial.autoCardio);
  const [kcalGoal, setKcalGoal] = useState(initialKcalGoal ?? 2000);
  const [useKcalGoal, setUseKcalGoal] = useState(initialKcalGoal !== null);
  const [pending, setPending] = useState(false);

  async function handleAvatarPick(file: File | null) {
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const compressed = await compressWorkoutImage(file, 512, 0.85);
      const path = `${coupleId}/${userId}/avatar/${crypto.randomUUID()}.jpg`;
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.storage
        .from('photos')
        .upload(path, compressed, { contentType: 'image/jpeg', upsert: false });
      if (error) {
        showToast({ message: 'No pudimos subir tu foto.' });
        return;
      }
      const res = await updateProfile({ avatarPath: path });
      if (!res.ok) {
        await supabase.storage.from('photos').remove([path]);
        showToast({ message: res.error.message });
        return;
      }
      setAvatarUrl(URL.createObjectURL(compressed));
      setHasAvatarPath(true);
      showToast({ message: 'Foto de perfil actualizada' });
      router.refresh();
    } catch {
      showToast({ message: 'Error al procesar la foto.' });
    } finally {
      setUploadingPhoto(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function handleRemoveAvatar() {
    setUploadingPhoto(true);
    const res = await updateProfile({ avatarPath: null });
    setUploadingPhoto(false);
    if (res.ok) {
      setAvatarUrl(null);
      setHasAvatarPath(false);
      showToast({ message: 'Foto eliminada' });
      router.refresh();
    } else {
      showToast({ message: res.error.message });
    }
  }

  async function save() {
    setPending(true);
    const res = await updateProfile({
      displayName: displayName.trim() || initial.displayName,
      avatarEmoji,
      accentColor,
      weightUnit,
      theme,
      waterGoalMl,
      autoCardio,
    });
    await updateNutritionGoal(useKcalGoal ? kcalGoal : null);
    setPending(false);
    if (res.ok) {
      showToast({ message: 'Perfil guardado' });
      router.refresh();
    } else {
      showToast({ message: res.error.message });
    }
  }

  return (
    <main className="space-y-4">
      <h1 className="text-2xl font-extrabold font-heading">Perfil y unidades</h1>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
        <h2 className="text-sm font-bold">Foto de perfil</h2>
        <div className="flex items-center gap-3">
          <PartnerAvatar
            emoji={avatarEmoji}
            photoUrl={avatarUrl}
            alt={displayName}
            color={accentColor}
            size="lg"
          />
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void handleAvatarPick(e.target.files?.[0] ?? null)}
            />
            <Chip
              disabled={uploadingPhoto}
              onClick={() => fileRef.current?.click()}
            >
              <Camera className="w-4 h-4 inline mr-1" aria-hidden="true" />
              {uploadingPhoto ? 'Subiendo…' : hasAvatarPath ? 'Cambiar foto' : 'Subir foto'}
            </Chip>
            {hasAvatarPath ? (
              <Chip disabled={uploadingPhoto} onClick={() => void handleRemoveAvatar()}>
                <Trash2 className="w-4 h-4 inline mr-1 text-[var(--danger)]" aria-hidden="true" />
                Quitar foto
              </Chip>
            ) : null}
          </div>
        </div>
        <div className="space-y-1.5 pt-1">
          <p className="text-xs text-[var(--text-muted)]">Emoji de respaldo</p>
          <div className="flex flex-wrap gap-1.5">
            {AVATAR_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                aria-label={`Emoji ${em}`}
                aria-pressed={avatarEmoji === em}
                onClick={() => setAvatarEmoji(em)}
                className={`min-w-[44px] min-h-[44px] rounded-full border text-lg inline-flex items-center justify-center cursor-pointer ${
                  avatarEmoji === em
                    ? 'bg-[var(--accent)]/20 border-[var(--accent)]'
                    : 'bg-[var(--surface-2)] border-[var(--border)]'
                }`}
              >
                {em}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
        <label htmlFor="profName" className="text-sm font-bold">Nombre</label>
        <input
          id="profName"
          type="text"
          maxLength={30}
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          className="w-full min-h-[48px] rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] px-4"
        />
      </section>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-2.5">
        <h2 className="text-sm font-bold">Color</h2>
        <ChipGroup role="radiogroup" label="Color">
          {COLORS.map((c) => (
            <Chip
              key={c}
              radio
              disabled={partnerColor === c}
              selected={accentColor === c}
              onClick={() => setAccentColor(c)}
            >
              {c}
            </Chip>
          ))}
        </ChipGroup>
      </section>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
        <h2 className="text-sm font-bold">Unidad y tema</h2>
        <ChipGroup role="radiogroup" label="Unidad">
          <Chip radio selected={weightUnit === 'kg'} onClick={() => setWeightUnit('kg')}>kg</Chip>
          <Chip radio selected={weightUnit === 'lb'} onClick={() => setWeightUnit('lb')}>lb</Chip>
        </ChipGroup>
        <ChipGroup role="radiogroup" label="Tema">
          <Chip radio selected={theme === 'dark'} onClick={() => setTheme('dark')}>Oscuro</Chip>
          <Chip radio selected={theme === 'light'} onClick={() => setTheme('light')}>Claro</Chip>
        </ChipGroup>
        <Chip selected={autoCardio} onClick={() => setAutoCardio((v) => !v)}>
          Cardio automático en planes
        </Chip>
      </section>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-bold">Meta de agua</span>
          <Stepper value={waterGoalMl} min={1000} max={4000} step={250} suffix="ml" label="Meta de agua" onChange={setWaterGoalMl} />
        </div>
        <Chip selected={useKcalGoal} onClick={() => setUseKcalGoal((v) => !v)}>
          Usar meta calórica ({shareFood ? 'compartida' : 'privada'})
        </Chip>
        {useKcalGoal ? (
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold">Meta kcal</span>
            <Stepper value={kcalGoal} min={1200} max={4000} step={50} suffix="kcal" label="Meta kcal" onChange={setKcalGoal} />
          </div>
        ) : null}
      </section>

      <BigButton disabled={pending} onClick={() => void save()}>
        {pending ? 'Guardando…' : 'Guardar perfil'}
      </BigButton>
    </main>
  );
}
