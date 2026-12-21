'use client';

import { useRouter } from 'next/navigation';
import { useRef } from 'react';
import { Chip } from '@/components/ui/Chip';
import { useToast } from '@/components/ui/Toast';
import { sendNudge } from '@/server/actions/daily-social';

export function NudgeButton() {
  const router = useRouter();
  const { showToast } = useToast();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function trigger() {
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
    <Chip variant="partner" selected onClick={trigger}>
      👊 Empujón
    </Chip>
  );
}
