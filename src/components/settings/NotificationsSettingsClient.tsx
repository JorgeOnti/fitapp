'use client';

import { useState } from 'react';
import { BigButton } from '@/components/ui/BigButton';
import { Chip } from '@/components/ui/Chip';
import { useToast } from '@/components/ui/Toast';
import { subscribeWebPush, unsubscribeWebPush } from '@/lib/push-client';
import { updateNotificationSettings } from '@/server/actions/profile';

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
  const [state, setState] = useState(initial);
  const [subsCount, setSubsCount] = useState(initialSubsCount);

  async function toggle(key: 'notifyPartnerDone' | 'notifyReactions' | 'notifyNudges' | 'notifyGoals' | 'notifySurvey') {
    const next = { ...state, [key]: !state[key] };
    setState(next);
    const res = await updateNotificationSettings(next);
    if (!res.ok) setState(state);
  }

  async function enablePush() {
    const res = await subscribeWebPush(vapidPublicKey);
    if (res.ok) {
      setSubsCount((c) => c + 1);
      showToast({ message: 'Notificaciones activadas 🔔' });
    } else {
      showToast({ message: res.reason ?? 'No se pudo activar push.' });
    }
  }

  return (
    <main className="space-y-4">
      <h1 className="text-2xl font-extrabold font-heading">Notificaciones</h1>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
        <p className="text-sm text-[var(--text-muted)]">
          Dispositivos activos: <strong className="text-[var(--text)]">{subsCount}</strong>
        </p>
        <BigButton onClick={() => void enablePush()}>Activar avisos en este dispositivo</BigButton>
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
      </section>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-2.5">
        <h2 className="text-sm font-bold">Tipos de aviso</h2>
        <div className="flex flex-wrap gap-2">
          <Chip selected={state.notifyPartnerDone} onClick={() => void toggle('notifyPartnerDone')}>Pareja terminó</Chip>
          <Chip selected={state.notifyReactions} onClick={() => void toggle('notifyReactions')}>Reacciones</Chip>
          <Chip selected={state.notifyNudges} onClick={() => void toggle('notifyNudges')}>Empujones</Chip>
          <Chip selected={state.notifyGoals} onClick={() => void toggle('notifyGoals')}>Metas logradas</Chip>
          <Chip selected={state.notifySurvey} onClick={() => void toggle('notifySurvey')}>Encuesta dominical</Chip>
        </div>
        <p className="text-xs text-[var(--text-muted)] pt-2">
          Horas silenciosas: {state.quietStart.slice(0, 5)} – {state.quietEnd.slice(0, 5)}
        </p>
      </section>
    </main>
  );
}
