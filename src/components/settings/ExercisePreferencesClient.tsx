'use client';

import { ArrowLeft, ChevronDown, RefreshCw, ThumbsDown, ThumbsUp } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { AppBottomSlot } from '@/components/AppShell';
import { BigButton } from '@/components/ui/BigButton';
import { useToast } from '@/components/ui/Toast';
import { setExercisePreference } from '@/server/actions/preferences';
import { regenerateWeek } from '@/server/actions/survey';
import type { ExercisePreference, ExercisePreferencesView } from '@/server/services/preferences';

const EQUIPMENT_LABEL = { gym: 'Gym', mancuernas_ligas: 'Mancuernas/ligas', casa: 'Casa' } as const;

export function ExercisePreferencesClient({
  view,
  weekStart,
}: {
  view: ExercisePreferencesView;
  weekStart: string;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [prefs, setPrefs] = useState<Record<string, ExercisePreference>>(() => {
    const out: Record<string, ExercisePreference> = {};
    for (const id of view.likes) out[id] = 'like';
    for (const id of view.dislikes) out[id] = 'dislike';
    return out;
  });
  const [open, setOpen] = useState<string | null>(view.groups[0]?.target ?? null);
  const [dirty, setDirty] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  const counts = useMemo(() => {
    const map: Record<string, { likes: number; dislikes: number }> = {};
    for (const g of view.groups) {
      map[g.target] = {
        likes: g.exercises.filter((e) => prefs[e.id] === 'like').length,
        dislikes: g.exercises.filter((e) => prefs[e.id] === 'dislike').length,
      };
    }
    return map;
  }, [prefs, view.groups]);

  async function choose(exerciseId: string, next: ExercisePreference) {
    const prev = prefs[exerciseId] ?? 'none';
    const value: ExercisePreference = prev === next ? 'none' : next;
    setPrefs((p) => ({ ...p, [exerciseId]: value }));
    const res = await setExercisePreference({ exerciseId, preference: value });
    if (!res.ok) {
      setPrefs((p) => ({ ...p, [exerciseId]: prev }));
      showToast({ message: res.error.message });
      return;
    }
    setDirty(true);
  }

  async function handleRegenerate() {
    setRegenerating(true);
    const res = await regenerateWeek(weekStart);
    setRegenerating(false);
    if (res.ok) {
      setDirty(false);
      showToast({ message: 'Semana actualizada con tus gustos ✨' });
      router.push(`/plan/${weekStart}`);
      router.refresh();
    } else {
      showToast({ message: res.error.message });
    }
  }

  return (
    <main className="space-y-4 pb-4">
      <header className="flex items-center gap-2">
        <Link
          href="/ajustes"
          aria-label="Volver a ajustes"
          className="min-w-[44px] min-h-[44px] rounded-full bg-[var(--surface-2)] inline-flex items-center justify-center shrink-0"
        >
          <ArrowLeft className="w-5 h-5" aria-hidden="true" />
        </Link>
        <h1 className="text-2xl font-extrabold font-heading">Mis ejercicios</h1>
      </header>

      <p className="text-sm text-[var(--text-muted)]">
        Marca <strong className="text-[var(--text)]">👍 los que te gustan</strong> (se eligen primero) y{' '}
        <strong className="text-[var(--text)]">👎 los que no</strong> (nunca se programan). Puedes cambiarlos
        cuando quieras; se aplican al generar tu semana.
      </p>

      <div className="space-y-2.5">
        {view.groups.map((g) => {
          const isOpen = open === g.target;
          const c = counts[g.target] ?? { likes: 0, dislikes: 0 };
          return (
            <section key={g.target} className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] overflow-hidden">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : g.target)}
                className="w-full min-h-[56px] px-4 flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="font-bold text-sm">{g.label}</span>
                <span className="flex items-center gap-2 text-xs text-[var(--text-muted)] tabular-nums">
                  {c.likes > 0 ? <span>👍 {c.likes}</span> : null}
                  {c.dislikes > 0 ? <span>👎 {c.dislikes}</span> : null}
                  <ChevronDown className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
                </span>
              </button>
              {isOpen ? (
                <ul className="px-3 pb-3 space-y-1.5">
                  {g.exercises.map((ex) => {
                    const pref = prefs[ex.id] ?? 'none';
                    return (
                      <li
                        key={ex.id}
                        className={`rounded-2xl border px-3 py-2 flex items-center justify-between gap-2 ${
                          pref === 'like'
                            ? 'bg-[var(--success)]/10 border-[var(--success)]/40'
                            : pref === 'dislike'
                              ? 'bg-[var(--danger)]/10 border-[var(--danger)]/30 opacity-80'
                              : 'bg-[var(--surface-2)] border-[var(--border)]'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className={`text-sm font-semibold ${pref === 'dislike' ? 'line-through' : ''}`}>{ex.name}</p>
                          <p className="text-[11px] text-[var(--text-muted)]">
                            {EQUIPMENT_LABEL[ex.equipment]}
                            {ex.isCustom ? ' · personalizado' : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            aria-label={`Me gusta ${ex.name}`}
                            aria-pressed={pref === 'like'}
                            onClick={() => void choose(ex.id, 'like')}
                            className={`min-w-[44px] min-h-[44px] rounded-xl inline-flex items-center justify-center cursor-pointer ${
                              pref === 'like' ? 'bg-[var(--success)] text-[#0F1115]' : 'bg-[var(--surface)] text-[var(--text-muted)]'
                            }`}
                          >
                            <ThumbsUp className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label={`No me gusta ${ex.name}`}
                            aria-pressed={pref === 'dislike'}
                            onClick={() => void choose(ex.id, 'dislike')}
                            className={`min-w-[44px] min-h-[44px] rounded-xl inline-flex items-center justify-center cursor-pointer ${
                              pref === 'dislike' ? 'bg-[var(--danger)] text-white' : 'bg-[var(--surface)] text-[var(--text-muted)]'
                            }`}
                          >
                            <ThumbsDown className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </section>
          );
        })}
      </div>

      {dirty ? (
        <AppBottomSlot>
          <div className="border-t border-[var(--border)] bg-[var(--bg)]/95 px-3 py-2">
            <BigButton disabled={regenerating} onClick={() => void handleRegenerate()}>
              <RefreshCw className={`w-5 h-5 ${regenerating ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{regenerating ? 'Actualizando…' : 'Aplicar a mi semana (de hoy en adelante)'}</span>
            </BigButton>
          </div>
        </AppBottomSlot>
      ) : null}
    </main>
  );
}