'use client';

import type { ButtonHTMLAttributes, ReactNode } from 'react';

export interface BigButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'partner';
  children: ReactNode;
}

export function BigButton({
  variant = 'primary',
  children,
  className = '',
  disabled,
  ...rest
}: BigButtonProps) {
  const styles: Record<NonNullable<BigButtonProps['variant']>, string> = {
    primary: 'bg-[var(--accent)] text-[var(--accent-fg)] hover:brightness-105',
    partner: 'bg-[var(--partner-accent)] text-[#0F1115] hover:brightness-105',
    secondary: 'bg-[var(--surface-2)] text-[var(--text)] border border-[var(--border)]',
    danger: 'bg-[var(--danger)] text-white',
    ghost: 'bg-transparent text-[var(--text-muted)] hover:text-[var(--text)]',
  };

  return (
    <button
      type="button"
      disabled={disabled}
      className={`min-h-[56px] w-full px-5 rounded-2xl font-bold text-base inline-flex items-center justify-center gap-2 transition-[transform,background-color,border-color,color,opacity] duration-150 active:scale-[0.98] disabled:opacity-45 disabled:pointer-events-none cursor-pointer select-none ${styles[variant]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
