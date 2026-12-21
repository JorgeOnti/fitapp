'use client';

import type { ReactNode } from 'react';

export interface ChipGroupProps {
  label?: string;
  children: ReactNode;
  role?: 'group' | 'radiogroup';
  className?: string;
}

export function ChipGroup({ label, children, role = 'group', className = '' }: ChipGroupProps) {
  return (
    <div
      role={role}
      aria-label={label}
      className={`flex flex-wrap gap-2 ${className}`}
    >
      {children}
    </div>
  );
}
