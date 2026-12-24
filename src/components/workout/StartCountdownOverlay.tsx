'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useModalSlot } from '@/components/AppShell';
import { vibrate } from '@/lib/haptics';

export function StartCountdownOverlay({
  title,
  onDone,
}: {
  title: string;
  onDone: () => void;
}) {
  const modalSlot = useModalSlot();
  const [step, setStep] = useState<3 | 2 | 1 | 'go'>(3);
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    vibrate(20);
    const t1 = setTimeout(() => {
      setStep(2);
      vibrate(20);
    }, 600);
    const t2 = setTimeout(() => {
      setStep(1);
      vibrate(20);
    }, 1200);
    const t3 = setTimeout(() => {
      setStep('go');
      vibrate([30, 45, 60]);
    }, 1800);
    const t4 = setTimeout(() => {
      onDoneRef.current();
    }, 2300);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
    };
  }, []);

  const target = modalSlot ?? (typeof document !== 'undefined' ? document.body : null);
  if (!target) return null;

  return createPortal(
    <div
      role="status"
      aria-live="assertive"
      aria-label={step === 'go' ? '¡A darle!' : `Iniciando en ${step}`}
      onClick={onDone}
      className="fixed inset-0 z-[110] flex flex-col items-center justify-center bg-[var(--bg)]/96 px-6 text-center select-none cursor-pointer animate-fade-in"
    >
      <p className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)] mb-6 max-w-xs truncate">
        {title}
      </p>

      <div className="relative flex items-center justify-center w-36 h-36">
        <span
          key={`ring-${step}`}
          aria-hidden="true"
          className="absolute inset-0 rounded-full border-4 border-[var(--accent)] animate-countdown-ring"
        />
        <span
          key={`val-${step}`}
          className={
            step === 'go'
              ? 'text-4xl font-extrabold font-heading text-[var(--accent)] whitespace-nowrap animate-countdown-pop'
              : 'text-7xl font-extrabold font-heading tabular-nums text-[var(--text)] animate-countdown-pop'
          }
        >
          {step === 'go' ? '🔥 ¡A darle!' : step}
        </span>
      </div>

      <p className="text-xs text-[var(--text-muted)] mt-10">Toca para saltar</p>
    </div>,
    target
  );
}
