'use client';

import { Pencil, X } from 'lucide-react';
import { useState } from 'react';

export interface NoteToggleProps {
  value: string;
  onSave?: (note: string) => void;
  onChange?: (note: string) => void;
  placeholder?: string;
  label?: string;
  className?: string;
}

/**
 * Icono discreto ✎. No renderiza <textarea> en el DOM hasta que el usuario lo abre (UX-RULE-01, UX-RULE-02).
 */
export function NoteToggle({
  value,
  onSave,
  onChange,
  placeholder = 'Escribe una nota opcional...',
  label = 'Agregar nota',
  className = '',
}: NoteToggleProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);

  if (!open) {
    return (
      <button
        type="button"
        aria-label={label}
        onClick={() => {
          setDraft(value);
          setOpen(true);
        }}
        className={`min-w-[44px] min-h-[44px] px-2.5 rounded-full inline-flex items-center justify-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer ${className}`}
      >
        <Pencil className="w-4 h-4" aria-hidden="true" />
        <span>{value ? 'nota ✓' : 'nota'}</span>
      </button>
    );
  }

  return (
    <div className={`w-full rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] p-3 space-y-2 ${className}`}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-[var(--text-muted)]">Nota opcional</span>
        <button
          type="button"
          aria-label="Cerrar nota"
          onClick={() => setOpen(false)}
          className="min-w-[36px] min-h-[36px] rounded-full inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
      <textarea
        value={draft}
        maxLength={500}
        rows={2}
        autoFocus
        placeholder={placeholder}
        onChange={(e) => {
          setDraft(e.target.value);
          onChange?.(e.target.value);
        }}
        className="w-full rounded-xl bg-[var(--surface)] border border-[var(--border)] px-3 py-2 text-sm text-[var(--text)] placeholder:text-[var(--ghost)] focus:outline-none focus:border-[var(--accent)]"
      />
      {onSave ? (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => {
              onSave(draft.trim());
              setOpen(false);
            }}
            className="min-h-[40px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-sm font-bold cursor-pointer"
          >
            Listo
          </button>
        </div>
      ) : null}
    </div>
  );
}
