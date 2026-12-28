'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { vibrate } from '@/lib/haptics';
import { toggleReaction } from '@/server/actions/daily-social';
import type { Database } from '@/types/database';

type ReactionTarget = Database['public']['Enums']['reaction_target'];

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
  targetType,
  targetId,
  myUserId,
  initialReactions,
  options = DEFAULT_REACTIONS,
}: {
  targetType: ReactionTarget;
  targetId: string;
  myUserId: string;
  initialReactions: { user_id: string; emoji: string }[];
  options?: readonly ReactionOption[];
}) {
  const [items, setItems] = useState(initialReactions);
  const [burst, setBurst] = useState<{ emoji: string; key: number } | null>(null);
  const burstTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const burstSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      if (burstTimerRef.current) clearTimeout(burstTimerRef.current);
    };
  }, []);

  const handleToggle = async (emoji: string) => {
    const prev = items;
    const exists = prev.some((r) => r.user_id === myUserId && r.emoji === emoji);
    const next = exists
      ? prev.filter((r) => r.user_id !== myUserId)
      : [...prev.filter((r) => r.user_id !== myUserId), { user_id: myUserId, emoji }];
    setItems(next);
    if (!exists) {
      vibrate(15);
      burstSeqRef.current += 1;
      setBurst({ emoji, key: burstSeqRef.current });
      if (burstTimerRef.current) clearTimeout(burstTimerRef.current);
      burstTimerRef.current = setTimeout(() => setBurst(null), 750);
    }
    const res = await toggleReaction({ targetType, targetId, emoji });
    if (!res.ok) setItems(prev);
  };

  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Reacciones">
      {options.slice(0, 6).map((opt) => {
        const count = items.filter((r) => r.emoji === opt.emoji).length;
        const mine = items.some((r) => r.user_id === myUserId && r.emoji === opt.emoji);
        const isBursting = burst?.emoji === opt.emoji;
        return (
          <button
            key={opt.emoji}
            type="button"
            aria-pressed={mine}
            aria-label={`Reaccionar ${opt.label ?? opt.emoji}`}
            onClick={() => void handleToggle(opt.emoji)}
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
