'use client';

import { Camera, CheckCircle2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { BigButton } from '@/components/ui/BigButton';
import { Chip } from '@/components/ui/Chip';
import { ChipGroup } from '@/components/ui/ChipGroup';
import { Confetti } from '@/components/ui/Confetti';
import { NoteToggle } from '@/components/ui/NoteToggle';
import { StreakFlame } from '@/components/ui/StreakFlame';
import { useToast } from '@/components/ui/Toast';
import { formatWeight } from '@/domain/units';
import { vibrate } from '@/lib/haptics';
import { compressWorkoutImage } from '@/lib/image';
import { cancelRestPush, clearLiveNotification, getLiveWorkout, publishLiveWorkout } from '@/lib/live-workout';
import { discardSessionOutboxOps, flushOutbox } from '@/lib/outbox';
import { createSupabaseBrowserClient } from '@/lib/supabase/browser';
import { removeLocalSession } from '@/lib/workout-store';
import { attachPhoto, cancelSession, finishSession } from '@/server/actions/workout';
import type { SessionForSummaryView } from '@/server/queries/workout';

export function WorkoutSummaryClient({
  view,
  coupleId,
  userId,
  initialStreaks = { myCurrent: 0, sharedCurrent: 0 },
}: {
  view: SessionForSummaryView;
  coupleId: string;
  userId: string;
  initialStreaks?: { myCurrent: number; sharedCurrent: number };
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const alreadyDone =
    view.session.status === 'completed' || view.session.status === 'auto_closed';

  const [effort, setEffort] = useState<'suave' | 'normal' | 'intensa'>(
    view.session.effort ?? 'normal'
  );
  const [note, setNote] = useState(view.session.note ?? '');
  const [photoUploading, setPhotoUploading] = useState(false);
  const [hasPhoto, setHasPhoto] = useState(Boolean(view.session.photo_path));
  const [saving, setSaving] = useState(false);
  const [justFinished, setJustFinished] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [doneData, setDoneData] = useState<{
    activeMinutes: number;
    volumeKg: number;
    kcal: number | null;
    prCount: number;
    myStreak: number;
    sharedStreak: number;
  } | null>(
    alreadyDone
      ? {
          activeMinutes: view.session.active_minutes ?? 0,
          volumeKg: Number(view.session.volume_kg ?? 0),
          kcal: view.session.kcal !== null ? Math.round(Number(view.session.kcal)) : null,
          prCount: view.prsCount,
          myStreak: initialStreaks.myCurrent,
          sharedStreak: initialStreaks.sharedCurrent,
        }
      : null
  );

  function endLiveWorkout() {
    if (getLiveWorkout()?.sessionId === view.session.id) publishLiveWorkout(null);
    cancelRestPush(true);
    void clearLiveNotification();
  }

  useEffect(() => {
    if (alreadyDone) {
      endLiveWorkout();
      void removeLocalSession(view.session.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alreadyDone]);

  async function handlePhotoPick(file: File | null) {
    if (!file) return;
    setPhotoUploading(true);
    try {
      const compressed = await compressWorkoutImage(file, 1600, 0.84);
      const year = new Date().getFullYear();
      const path = `${coupleId}/${userId}/${year}/${crypto.randomUUID()}.jpg`;
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.storage
        .from('photos')
        .upload(path, compressed, { contentType: 'image/jpeg', upsert: false });
      if (error) {
        showToast({ message: 'No pudimos subir la foto.' });
      } else {
        await attachPhoto({ target: 'session', id: view.session.id, path });
        setHasPhoto(true);
        showToast({ message: 'Foto agregada 📷' });
      }
    } catch {
      showToast({ message: 'Error al procesar la foto.' });
    } finally {
      setPhotoUploading(false);
    }
  }

  async function handleFinish() {
    setSaving(true);
    await flushOutbox();
    const res = await finishSession({
      sessionId: view.session.id,
      effort,
      note: note.trim() || null,
    });
    setSaving(false);
    if (!res.ok) {
      showToast({ message: res.error.message });
      return;
    }
    await removeLocalSession(view.session.id);
    endLiveWorkout();
    setJustFinished(true);
    vibrate([30, 50, 40, 50, 70]);
    setDoneData({
      activeMinutes: res.data.activeMinutes,
      volumeKg: res.data.volumeKg,
      kcal: res.data.kcal,
      prCount: res.data.prs.length,
      myStreak: res.data.myStreak ?? initialStreaks.myCurrent,
      sharedStreak: res.data.sharedStreak ?? initialStreaks.sharedCurrent,
    });
    router.refresh();
  }

  async function handleDiscard() {
    setDiscarding(true);
    endLiveWorkout();
    await discardSessionOutboxOps(view.session.id);
    await removeLocalSession(view.session.id);
    const res = await cancelSession(view.session.id);
    setDiscarding(false);
    if (!res.ok) {
      showToast({ message: res.error.message });
      return;
    }
    showToast({ message: 'Rutina cancelada' });
    router.push('/');
    router.refresh();
  }

  const myDelta = doneData ? doneData.myStreak - initialStreaks.myCurrent : 0;
  const sharedDelta = doneData ? doneData.sharedStreak - initialStreaks.sharedCurrent : 0;

  return (
    <main className="space-y-5 py-4">
      <Confetti show={Boolean(doneData && (justFinished || doneData.prCount > 0))} />

      <header className="text-center space-y-2">
        <div
          className={`text-4xl inline-block ${justFinished ? 'animate-streak-ignite' : ''}`}
          aria-hidden="true"
        >
          {doneData ? '🎉' : '💪'}
        </div>
        <h1 className="text-2xl font-extrabold font-heading">{view.session.title}</h1>
        <p className="text-sm text-[var(--text-muted)]">
          {doneData ? '¡Entreno guardado!' : '¿Cómo estuvo la sesión?'}
        </p>
      </header>

      {doneData ? (
        <>
          <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--accent)]/40 p-4 flex flex-col items-center gap-2.5 text-center animate-card-rise">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
              {myDelta > 0 ? '¡Racha en llamas!' : 'Tu racha sigue viva'}
            </p>
            <div className="flex items-center justify-center gap-2.5 flex-wrap">
              <div className="inline-flex items-center gap-1.5">
                <StreakFlame
                  count={doneData.myStreak}
                  className={
                    justFinished ? 'animate-streak-ignite text-base px-4 py-2' : 'text-base px-4 py-2'
                  }
                />
                {justFinished && myDelta > 0 ? (
                  <span className="rounded-full bg-[var(--success)]/15 border border-[var(--success)]/40 px-2 py-0.5 text-xs font-extrabold text-[var(--success)] tabular-nums animate-check-pop">
                    +{myDelta}
                  </span>
                ) : null}
              </div>
              {doneData.sharedStreak > 0 ? (
                <div className="inline-flex items-center gap-1.5">
                  <StreakFlame
                    count={doneData.sharedStreak}
                    shared
                    className={
                      justFinished ? 'animate-heart-pop text-base px-4 py-2' : 'text-base px-4 py-2'
                    }
                  />
                  {justFinished && sharedDelta > 0 ? (
                    <span className="rounded-full bg-[var(--success)]/15 border border-[var(--success)]/40 px-2 py-0.5 text-xs font-extrabold text-[var(--success)] tabular-nums animate-check-pop">
                      +{sharedDelta}
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>
            <p className="text-xs text-[var(--text-muted)] tabular-nums">
              {doneData.myStreak} {doneData.myStreak === 1 ? 'día activo seguido' : 'días activos seguidos'}
            </p>
          </section>

          <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-5 grid grid-cols-3 gap-2 text-center tabular-nums">
            <div className="animate-card-rise" style={{ animationDelay: '60ms' }}>
              <p className="text-xs text-[var(--text-muted)]">Tiempo</p>
              <p className="text-lg font-extrabold">{doneData.activeMinutes} m</p>
            </div>
            <div className="animate-card-rise" style={{ animationDelay: '120ms' }}>
              <p className="text-xs text-[var(--text-muted)]">Volumen</p>
              <p className="text-lg font-extrabold">
                {formatWeight(doneData.volumeKg, view.viewerUnit)}
              </p>
            </div>
            <div className="animate-card-rise" style={{ animationDelay: '180ms' }}>
              <p className="text-xs text-[var(--text-muted)]">Kcal</p>
              <p className="text-lg font-extrabold">
                {doneData.kcal !== null ? `≈${doneData.kcal}` : '—'}
              </p>
            </div>
          </section>
        </>
      ) : (
        <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
          <h2 className="text-sm font-bold">Esfuerzo percibido</h2>
          <ChipGroup role="radiogroup" label="Esfuerzo">
            {([
              ['suave', 'Suave'],
              ['normal', 'Normal'],
              ['intensa', 'Intensa'],
            ] as const).map(([val, lbl]) => (
              <Chip key={val} radio selected={effort === val} onClick={() => setEffort(val)}>
                {lbl}
              </Chip>
            ))}
          </ChipGroup>
        </section>
      )}

      {doneData && doneData.prCount > 0 ? (
        <section className="rounded-[20px] bg-[var(--pr-gold)]/15 border border-[var(--pr-gold)]/50 p-4 text-center animate-streak-ignite">
          <p className="text-base font-extrabold text-[var(--pr-gold)]">
            🏅 {doneData.prCount} {doneData.prCount === 1 ? 'nuevo PR' : 'nuevos PRs'}
          </p>
        </section>
      ) : null}

      <div className="flex items-center justify-between gap-2">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => void handlePhotoPick(e.target.files?.[0] ?? null)}
        />
        <Chip
          selected={hasPhoto}
          disabled={photoUploading}
          onClick={() => fileRef.current?.click()}
        >
          <Camera className="w-4 h-4 inline mr-1" aria-hidden="true" />
          {photoUploading ? 'Subiendo…' : hasPhoto ? 'Foto lista' : 'Agregar foto'}
        </Chip>
        <NoteToggle value={note} onChange={setNote} onSave={setNote} />
      </div>

      {doneData ? (
        <BigButton onClick={() => router.push('/')}>
          <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
          <span>Volver a Hoy</span>
        </BigButton>
      ) : (
        <div className="space-y-2.5">
          <BigButton disabled={saving || discarding} onClick={() => void handleFinish()}>
            {saving ? 'Guardando…' : 'Listo'}
          </BigButton>
          {confirmDiscard ? (
            <div className="grid grid-cols-2 gap-2">
              <BigButton
                variant="secondary"
                disabled={discarding}
                onClick={() => setConfirmDiscard(false)}
              >
                Volver
              </BigButton>
              <BigButton
                variant="danger"
                disabled={discarding}
                onClick={() => void handleDiscard()}
              >
                {discarding ? 'Descartando…' : 'Sí, descartar'}
              </BigButton>
            </div>
          ) : (
            <button
              type="button"
              disabled={saving || discarding}
              onClick={() => setConfirmDiscard(true)}
              className="w-full min-h-[44px] rounded-2xl text-sm font-semibold text-[var(--danger)] hover:bg-[var(--danger)]/10 transition-colors cursor-pointer"
            >
              Descartar rutina
            </button>
          )}
        </div>
      )}
    </main>
  );
}
