'use client';

import { Check } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';

export interface ChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  selected?: boolean;
  children: ReactNode;
  variant?: 'default' | 'accent' | 'partner' | 'warning';
  radio?: boolean;
  showCheck?: boolean;
}

export function Chip({
  selected = false,
  children,
  variant = 'accent',
  radio = false,
  showCheck = true,
  className = '',
  disabled,
  ...rest
}: ChipProps) {
  const selectedStyles =
    variant === 'partner'
      ? 'bg-[var(--partner-accent)] text-[#0F1115] border-transparent font-bold'
      : variant === 'warning'
        ? 'bg-[var(--warning)] text-[#0F1115] border-transparent font-bold'
        : 'bg-[var(--accent)] text-[var(--accent-fg)] border-transparent font-bold';

  const baseStyles = selected
    ? selectedStyles
    : 'bg-[var(--surface-2)] text-[var(--text)] border-[var(--border)] font-medium hover:border-[var(--text-muted)]';

  return (
    <button
      type="button"
      role={radio ? 'radio' : undefined}
      aria-checked={radio ? selected : undefined}
      aria-pressed={radio ? undefined : selected}
      disabled={disabled}
      className={`min-h-[44px] px-3.5 rounded-full border inline-flex items-center justify-center gap-1.5 text-sm leading-tight whitespace-nowrap transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none select-none cursor-pointer ${baseStyles} ${className}`}
      {...rest}
    >
      {selected && showCheck ? (
        <Check className="w-4 h-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
      ) : null}
      <span>{children}</span>
    </button>
  );
}
