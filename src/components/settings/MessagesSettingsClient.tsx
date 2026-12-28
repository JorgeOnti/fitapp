'use client';

import { RefreshCw, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BigButton } from '@/components/ui/BigButton';
import { Chip } from '@/components/ui/Chip';
import { ChipGroup } from '@/components/ui/ChipGroup';
import { useToast } from '@/components/ui/Toast';
import { deleteMotivationMessage, saveMotivationMessage } from '@/server/actions/daily-social';
import type { Database, Tables } from '@/types/database';

type MessageContext = Database['public']['Enums']['message_context'];

export interface MessageSettingsItem extends Tables<'motivation_messages'> {
  isCurrentWeek: boolean;
}

export function MessagesSettingsClient({
  initialMessages,
}: {
  initialMessages: MessageSettingsItem[];
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [body, setBody] = useState('');
  const [context, setContext] = useState<MessageContext>('cualquiera');

  async function add() {
    if (!body.trim()) return;
    const res = await saveMotivationMessage({ context, body: body.trim() });
    if (res.ok) {
      setBody('');
      showToast({ message: 'Mensaje guardado para esta semana' });
      router.refresh();
    } else {
      showToast({ message: res.error.message });
    }
  }

  async function reuseThisWeek(m: MessageSettingsItem) {
    const res = await saveMotivationMessage({ context: m.context, body: m.body });
    if (res.ok) {
      await deleteMotivationMessage(m.id);
      showToast({ message: 'Mensaje reactivado para esta semana' });
      router.refresh();
    } else {
      showToast({ message: res.error.message });
    }
  }

  return (
    <main className="space-y-4">
      <div className="space-y-1">
        <h1 className="text-2xl font-extrabold font-heading">Mensajes para tu pareja</h1>
        <p className="text-xs text-[var(--text-muted)]">
          Los mensajes se muestran durante la semana actual (lunes a domingo) y dejan de salir al terminar la semana.
        </p>
      </div>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
        <input
          type="text"
          maxLength={140}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Ej. ¡Hoy la rompes, {pareja}!"
          className="w-full min-h-[48px] rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] px-4"
        />
        <ChipGroup role="radiogroup" label="Contexto">
          {([
            ['cualquiera', 'Cualquiera'],
            ['dia_entreno_pendiente', 'Entreno pendiente'],
            ['pareja_ya_entreno', 'Ya entrené'],
            ['despues_de_pr', 'Después de PR'],
          ] as const).map(([val, lbl]) => (
            <Chip key={val} radio selected={context === val} onClick={() => setContext(val)}>
              {lbl}
            </Chip>
          ))}
        </ChipGroup>
        <BigButton onClick={() => void add()}>Guardar mensaje</BigButton>
      </section>

      <div className="space-y-2">
        {initialMessages.map((m) => (
          <div
            key={m.id}
            className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-3.5 flex items-center justify-between gap-2"
          >
            <div className="min-w-0 space-y-1">
              <p className={`text-sm font-medium ${m.isCurrentWeek ? '' : 'text-[var(--text-muted)]'}`}>
                {m.body}
              </p>
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)]">
                <span>{m.context}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    m.isCurrentWeek
                      ? 'bg-[var(--success)]/15 text-[var(--success)]'
                      : 'bg-[var(--surface-2)] text-[var(--text-muted)]'
                  }`}
                >
                  {m.isCurrentWeek ? 'Activa esta semana' : 'Expirada'}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {!m.isCurrentWeek ? (
                <button
                  type="button"
                  aria-label="Reutilizar esta semana"
                  title="Reutilizar esta semana"
                  onClick={() => void reuseThisWeek(m)}
                  className="min-w-[44px] min-h-[44px] rounded-full bg-[var(--surface-2)] text-[var(--accent)] inline-flex items-center justify-center cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" aria-hidden="true" />
                </button>
              ) : null}
              <button
                type="button"
                aria-label="Borrar mensaje"
                onClick={() => {
                  void deleteMotivationMessage(m.id).then(() => router.refresh());
                }}
                className="min-w-[44px] min-h-[44px] rounded-full bg-[var(--surface-2)] text-[var(--danger)] inline-flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
