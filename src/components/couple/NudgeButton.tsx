'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Chip } from '@/components/ui/Chip';
import { useToast } from '@/components/ui/Toast';
import { vibrate } from '@/lib/haptics';
import { sendNudge } from '@/server/actions/daily-social';

export function NudgeButton() {
  const router = useRouter();
  const { showToast } = useToast();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const burstTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [nudgeBurst, setNudgeBurst] = useState<number | null>(null);

  useEffect(() => {
    return () => {
      if (burstTimerRef.current) clearTimeout(burstTimerRef.current);
    };
  }, []);

  function trigger() {
    vibrate([30, 40, 30]);
    setNudgeBurst(Date.now());
    if (burstTimerRef.current) clearTimeout(burstTimerRef.current);
    burstTimerRef.current = setTimeout(() => setNudgeBurst(null), 750);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      void sendNudge().then((res) => {
        if (!res.ok) showToast({ message: res.error.message });
        router.refresh();
      });
      timerRef.current = null;
    }, 5000);
    showToast({
      message: 'Empujón enviado · Deshacer (5 s)',
      durationMs: 5000,
      onUndo: () => {
        if (timerRef.current) {
          clearTimeout(timerRef.current);
          timerRef.current = null;
        }
      },
    });
  }

  return (
    <Chip
      variant="partner"
      selected
      onClick={trigger}
      className={`relative overflow-visible ${nudgeBurst ? 'animate-nudge-bump' : ''}`}
    >
      👊 Empujón
      {nudgeBurst ? (
        <>
          <span
            key={`nudge-f-${nudgeBurst}`}
            aria-hidden="true"
            className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 text-base animate-emoji-float"
            style={{ '--dx': '10px' } as CSSProperties}
          >
            👊
          </span>
          <span
            key={`nudge-s-${nudgeBurst}`}
            aria-hidden="true"
            className="pointer-events-none absolute -top-1 left-1/2 -translate-x-1/2 text-sm animate-emoji-float"
            style={{ '--dx': '-14px', animationDelay: '70ms' } as CSSProperties}
          >
            ✨
          </span>
        </>
      ) : null}
    </Chip>
  );
}
