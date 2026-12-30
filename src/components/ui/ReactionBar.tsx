'use client';

import { useEffect, useOptimistic, useRef, useState, useTransition, type CSSProperties } from 'react';
import { useToast } from '@/components/ui/Toast';
import { vibrate } from '@/lib/haptics';
import { toggleReaction } from '@/server/actions/daily-social';

export interface ReactionOption {
  emoji: string;
  label?: string;
}

const DEFAULT_REACTIONS: readonly ReactionOption[] = [
  { emoji: '🔥', label: 'Fuego' },
  { emoji: '💪', label: 'Fuerte' },
  { emoji: '😍', label: 'Me encanta' },
  { emoji: '👏', label: 'Bravo' },
  { emoji: '🫶', label: 'Apoyo' },
  { emoji: '🐐', label: 'Crack' },
];

export function ReactionBar({
  eventId,
  myUserId,
  partnerName,
  reactions,
  options = DEFAULT_REACTIONS,
}: {
  eventId: string;
  myUserId: string;
  partnerName?: string;
  reactions: readonly { user_id: string; emoji: string }[];
  options?: readonly ReactionOption[];
}) {
  const { showToast } = useToast();
  const [pending, startTransition] = useTransition();
  const [myEmoji, setMyEmoji] = useOptimistic(reactions.find((r) => r.user_id === myUserId)?.emoji ?? null);
  const partnerEmoji = reactions.find((r) => r.user_id !== myUserId)?.emoji;
  const choices = new Map((options.length ? options : DEFAULT_REACTIONS).slice(0, 6).map((opt) => [opt.emoji, opt]));
  if (myEmoji && !choices.has(myEmoji)) choices.set(myEmoji, { emoji: myEmoji });
  const [burst, setBurst] = useState<{ emoji: string; key: number } | null>(null);
  const burstTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const burstSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      if (burstTimerRef.current) clearTimeout(burstTimerRef.current);
    };
  }, []);

  const handleToggle = (emoji: string) => {
    if (pending) return;
    const next = myEmoji === emoji ? null : emoji;
    if (next) {
      vibrate(15);
      burstSeqRef.current += 1;
      setBurst({ emoji, key: burstSeqRef.current });
      if (burstTimerRef.current) clearTimeout(burstTimerRef.current);
      burstTimerRef.current = setTimeout(() => setBurst(null), 750);
    }
    startTransition(async () => {
      setMyEmoji(next);
      try {
        const res = await toggleReaction({ eventId, emoji });
        if (!res.ok) showToast({ message: res.error.message });
      } catch {
        showToast({ message: 'No pudimos guardar tu reacción. Intenta de nuevo.' });
      }
    });
  };

  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Reacciones" aria-busy={pending}>
      {myEmoji || partnerEmoji ? (
        <div className="flex w-full flex-wrap gap-x-3 gap-y-1 text-xs font-semibold" aria-live="polite">
          {myEmoji ? <span className="text-[var(--accent)]">Tú: {myEmoji}</span> : null}
          {partnerEmoji ? (
            <span className="text-[var(--partner-accent)]">{partnerName ?? 'Tu pareja'}: {partnerEmoji}</span>
          ) : null}
        </div>
      ) : null}
      {[...choices.values()].map((opt) => {
        const mine = myEmoji === opt.emoji;
        const count = Number(mine) + Number(partnerEmoji === opt.emoji);
        const isBursting = burst?.emoji === opt.emoji;
        return (
          <button
            key={opt.emoji}
            type="button"
            aria-pressed={mine}
            aria-label={`${mine ? 'Quitar reacción' : 'Reaccionar'} ${opt.label || opt.emoji}`}
            disabled={pending}
            onClick={() => handleToggle(opt.emoji)}
            className={`relative overflow-visible min-h-[44px] min-w-[44px] px-2.5 rounded-full border inline-flex items-center justify-center gap-1 text-sm tabular-nums transition-[transform,background-color,border-color,color] duration-150 active:scale-95 cursor-pointer ${
              mine
                ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-transparent font-bold'
                : 'bg-[var(--surface-2)] text-[var(--text)] border-[var(--border)] font-medium'
            } ${isBursting ? 'animate-reaction-pop' : ''}`}
          >
            <span aria-hidden="true">{opt.emoji}</span>
            {count > 0 ? <span className="text-xs">{count}</span> : null}
            {isBursting ? (
              <>
                {(['-16px', '0px', '16px'] as const).map((dx, i) => (
                  <span
                    key={`${burst.key}-${i}`}
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-1 left-1/2 -translate-x-1/2 text-base animate-emoji-float"
                    style={{ '--dx': dx, animationDelay: `${i * 60}ms` } as CSSProperties}
                  >
                    {opt.emoji}
                  </span>
                ))}
              </>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
