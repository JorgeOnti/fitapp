'use client';

import { Minus, Plus } from 'lucide-react';
import { useEffect, useRef } from 'react';

export interface StepperProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  label?: string;
  suffix?: string;
  formatValue?: (v: number) => string;
  onChange: (next: number) => void;
  className?: string;
}

export function Stepper({
  value,
  min = 0,
  max = 999,
  step = 1,
  label = 'Valor',
  suffix = '',
  formatValue,
  onChange,
  className = '',
}: StepperProps) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const valRef = useRef(value);
  useEffect(() => {
    valRef.current = value;
  }, [value]);

  const clamp = (n: number) => {
    const rounded = Math.round(n * 100) / 100;
    return Math.min(max, Math.max(min, rounded));
  };

  const stopRepeat = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const startRepeat = (dir: -1 | 1) => {
    const tick = (delay: number) => {
      valRef.current = clamp(valRef.current + dir * step);
      onChange(valRef.current);
      timerRef.current = setTimeout(() => tick(Math.max(55, delay * 0.78)), delay);
    };
    tick(280);
  };

  return (
    <div
      className={`inline-flex items-center justify-between gap-2 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] p-1 ${className}`}
    >
      <button
        type="button"
        aria-label={`Disminuir ${label}`}
        disabled={value <= min}
        onPointerDown={() => startRepeat(-1)}
        onPointerUp={stopRepeat}
        onPointerLeave={stopRepeat}
        onPointerCancel={stopRepeat}
        onClick={(e) => {
          if (e.detail === 0) onChange(clamp(value - step));
        }}
        className="min-w-[44px] min-h-[44px] rounded-xl bg-[var(--surface)] text-[var(--text)] inline-flex items-center justify-center active:scale-95 disabled:opacity-35 select-none cursor-pointer"
      >
        <Minus className="w-5 h-5" aria-hidden="true" />
      </button>
      <span className="min-w-[56px] text-center font-semibold text-base tabular-nums px-1">
        {formatValue ? formatValue(value) : value}
        {suffix ? <span className="text-[var(--text-muted)] text-xs ml-1">{suffix}</span> : null}
      </span>
      <button
        type="button"
        aria-label={`Aumentar ${label}`}
        disabled={value >= max}
        onPointerDown={() => startRepeat(1)}
        onPointerUp={stopRepeat}
        onPointerLeave={stopRepeat}
        onPointerCancel={stopRepeat}
        onClick={(e) => {
          if (e.detail === 0) onChange(clamp(value + step));
        }}
        className="min-w-[44px] min-h-[44px] rounded-xl bg-[var(--surface)] text-[var(--text)] inline-flex items-center justify-center active:scale-95 disabled:opacity-35 select-none cursor-pointer"
      >
        <Plus className="w-5 h-5" aria-hidden="true" />
      </button>
    </div>
  );
}
