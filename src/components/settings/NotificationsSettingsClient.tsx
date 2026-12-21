'use client';

import { useState } from 'react';
import { BigButton } from '@/components/ui/BigButton';
import { Chip } from '@/components/ui/Chip';
import { ChipGroup } from '@/components/ui/ChipGroup';
import { useToast } from '@/components/ui/Toast';
import { subscribeWebPush, unsubscribeWebPush } from '@/lib/push-client';
import { sendTestPush, updateNotificationSettings } from '@/server/actions/profile';

const QUIET_PRESETS = [
  { label: 'Sin silencio', start: '00:00', end: '00:00' },
  { label: '22:00–07:00', start: '22:00', end: '07:00' },
  { label: '23:00–07:00', start: '23:00', end: '07:00' },
  { label: '00:00–08:00', start: '00:00', end: '08:00' },
] as const;

export function NotificationsSettingsClient({
  vapidPublicKey,
  initialSubsCount,
  initial,
}: {
  vapidPublicKey: string;
  initialSubsCount: number;
  initial: {
    notifyPartnerDone: boolean;
    notifyReactions: boolean;
    notifyNudges: boolean;
    notifyGoals: boolean;
    notifySurvey: boolean;
    quietStart: string;
    quietEnd: string;
  };
}) {
  const { showToast } = useToast();
  const [state, setState] = useState({
    ...initial,
    quietStart: initial.quietStart.slice(0, 5),
    quietEnd: initial.quietEnd.slice(0, 5),
  });
  const [subsCount, setSubsCount] = useState(initialSubsCount);
  const [testing, setTesting] = useState(false);

  async function toggle(
    key: 'notifyPartnerDone' | 'notifyReactions' | 'notifyNudges' | 'notifyGoals' | 'notifySurvey'
  ) {
    const next = { ...state, [key]: !state[key] };
    setState(next);
    const res = await updateNotificationSettings(next);
    if (!res.ok) setState(state);
  }

  async function setQuietHours(start: string, end: string) {
    const prev = state;
    const next = { ...state, quietStart: start, quietEnd: end };
    setState(next);
    const res = await updateNotificationSettings({ quietStart: start, quietEnd: end });
    if (res.ok) {
      showToast({
        message:
          start === end
            ? 'Horas silenciosas desactivadas'
            : `Horas silenciosas: ${start}–${end}`,
      });
    } else {
      setState(prev);
      showToast({ message: res.error.message });
    }
  }

  async function enablePush() {
    const res = await subscribeWebPush(vapidPublicKey);
    if (res.ok) {
      setSubsCount((c) => Math.max(1, c + 1));
      showToast({ message: 'Notificaciones activadas 🔔' });
    } else {
      showToast({ message: res.reason ?? 'No se pudo activar push.' });
    }
  }

  async function handleTestPush() {
    setTesting(true);
    const res = await sendTestPush();
    setTesting(false);
    if (res.ok) {
      showToast({ message: `Push enviado a ${res.data.sent} dispositivo(s) 🔔` });
    } else {
      showToast({ message: res.error.message });
    }
  }

  const quietDisabled = state.quietStart === state.quietEnd;

  return (
    <main className="space-y-4">
      <h1 className="text-2xl font-extrabold font-heading">Notificaciones</h1>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
        <p className="text-sm text-[var(--text-muted)]">
          Dispositivos activos: <strong className="text-[var(--text)]">{subsCount}</strong>
        </p>
        <BigButton onClick={() => void enablePush()}>Activar avisos en este dispositivo</BigButton>
        <div className="flex flex-wrap gap-2">
          <Chip disabled={testing} onClick={() => void handleTestPush()}>
            {testing ? 'Enviando…' : 'Probar notificación'}
          </Chip>
          {subsCount > 0 ? (
            <Chip
              onClick={() => {
                void unsubscribeWebPush().then(() => {
                  setSubsCount(0);
                  showToast({ message: 'Avisos desactivados aquí' });
                });
              }}
            >
              Desactivar en este dispositivo
            </Chip>
          ) : null}
        </div>
      </section>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-2.5">
        <h2 className="text-sm font-bold">Tipos de aviso</h2>
        <div className="flex flex-wrap gap-2">
          <Chip selected={state.notifyPartnerDone} onClick={() => void toggle('notifyPartnerDone')}>
            Pareja terminó
          </Chip>
          <Chip selected={state.notifyReactions} onClick={() => void toggle('notifyReactions')}>
            Reacciones
          </Chip>
          <Chip selected={state.notifyNudges} onClick={() => void toggle('notifyNudges')}>
            Empujones
          </Chip>
          <Chip selected={state.notifyGoals} onClick={() => void toggle('notifyGoals')}>
            Metas logradas
          </Chip>
          <Chip selected={state.notifySurvey} onClick={() => void toggle('notifySurvey')}>
            Encuesta dominical
          </Chip>
        </div>
      </section>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-2.5">
        <h2 className="text-sm font-bold">Horas silenciosas</h2>
        <p className="text-xs text-[var(--text-muted)]">
          {quietDisabled
            ? 'Desactivadas: recibirás avisos a cualquier hora.'
            : `No se envían push entre ${state.quietStart} y ${state.quietEnd} (solo quedan en el feed).`}
        </p>
        <ChipGroup role="radiogroup" label="Horas silenciosas">
          {QUIET_PRESETS.map((p) => (
            <Chip
              key={p.label}
              radio
              selected={state.quietStart === p.start && state.quietEnd === p.end}
              onClick={() => void setQuietHours(p.start, p.end)}
            >
              {p.label}
            </Chip>
          ))}
        </ChipGroup>
      </section>
    </main>
  );
}
