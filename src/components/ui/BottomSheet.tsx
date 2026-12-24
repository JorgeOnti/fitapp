'use client';

import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useModalSlot } from '@/components/AppShell';

export interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}

export function BottomSheet({ open, onClose, title, children }: BottomSheetProps) {
  const modalSlot = useModalSlot();
  if (!open) return null;
  const target = modalSlot ?? (typeof document !== 'undefined' ? document.body : null);
  if (!target) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/70 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="w-full max-w-md max-h-[85dvh] overflow-y-auto overscroll-y-contain rounded-t-[24px] bg-[var(--surface)] border-t border-[var(--border)] px-5 pt-4 pb-8 shadow-2xl animate-sheet-up"
        style={{ paddingBottom: 'max(2rem, env(safe-area-inset-bottom))' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--border)]" />
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold font-heading">{title}</h2>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-full inline-flex items-center justify-center bg-[var(--surface-2)] text-[var(--text-muted)] cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    target
  );
}
