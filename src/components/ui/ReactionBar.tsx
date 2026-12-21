'use client';

import { useState } from 'react';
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

  const handleToggle = async (emoji: string) => {
    const exists = items.some((r) => r.user_id === myUserId && r.emoji === emoji);
    const next = exists
      ? items.filter((r) => !(r.user_id === myUserId && r.emoji === emoji))
      : [...items, { user_id: myUserId, emoji }];
    setItems(next);
    const res = await toggleReaction({ targetType, targetId, emoji });
    if (!res.ok) setItems(items);
  };

  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Reacciones">
      {options.slice(0, 6).map((opt) => {
        const count = items.filter((r) => r.emoji === opt.emoji).length;
        const mine = items.some((r) => r.user_id === myUserId && r.emoji === opt.emoji);
        return (
          <button
            key={opt.emoji}
            type="button"
            aria-pressed={mine}
            aria-label={`Reaccionar ${opt.label ?? opt.emoji}`}
            onClick={() => void handleToggle(opt.emoji)}
            className={`min-h-[44px] min-w-[44px] px-2.5 rounded-full border inline-flex items-center justify-center gap-1 text-sm tabular-nums transition-all active:scale-95 cursor-pointer ${
              mine
                ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-transparent font-bold'
                : 'bg-[var(--surface-2)] text-[var(--text)] border-[var(--border)] font-medium'
            }`}
          >
            <span aria-hidden="true">{opt.emoji}</span>
            {count > 0 ? <span className="text-xs">{count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
