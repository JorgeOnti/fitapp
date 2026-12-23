'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';

export interface ToastItem {
  id: number;
  message: string;
  undoLabel?: string;
  onUndo?: () => void | Promise<void>;
  durationMs?: number;
}

interface ToastContextValue {
  showToast: (item: Omit<ToastItem, 'id'>) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastItem | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextId = useRef(1);

  const dismiss = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback(
    (item: Omit<ToastItem, 'id'>) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      const id = nextId.current++;
      setToast({ ...item, id });
      const duration = item.durationMs ?? 5000;
      timerRef.current = setTimeout(() => {
        setToast((cur) => (cur?.id === id ? null : cur));
      }, duration);
    },
    []
  );

  useEffect(() => dismiss, [dismiss]);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-3 right-3 z-50 mx-auto max-w-md rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] shadow-2xl px-4 py-2.5 flex items-center justify-between gap-3 animate-toast-in"
          style={{ bottom: 'calc(5.25rem + env(safe-area-inset-bottom))' }}
        >
          <span className="text-sm font-medium text-[var(--text)]">{toast.message}</span>
          {toast.onUndo ? (
            <button
              type="button"
              onClick={() => {
                const fn = toast.onUndo;
                dismiss();
                void fn?.();
              }}
              className="min-h-[44px] px-3 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-sm font-bold shrink-0 cursor-pointer"
            >
              {toast.undoLabel ?? 'Deshacer'}
            </button>
          ) : null}
        </div>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      showToast: () => {},
    };
  }
  return ctx;
}
