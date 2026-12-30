'use client';

import { BarChart3, Calendar, Dumbbell, Heart, Home, Plus, Scale, Sofa, Timer } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { ToastProvider, useToast } from '@/components/ui/Toast';
import { LiveWorkoutBanner, type ActiveSessionInfo } from '@/components/workout/LiveWorkoutBanner';
import { undoWildcard, useWildcard as applyWildcardAction } from '@/server/actions/daily-social';
import { startSession } from '@/server/actions/workout';

const BottomSlotContext = createContext<HTMLDivElement | null>(null);
const ModalSlotContext = createContext<HTMLDivElement | null>(null);

export function AppBottomSlot({ children }: { children: ReactNode }) {
  const slot = useContext(BottomSlotContext);
  return slot ? createPortal(children, slot) : null;
}

export function useModalSlot(): HTMLDivElement | null {
  return useContext(ModalSlotContext);
}

interface AppShellProps {
  today: string;
  activeSession?: ActiveSessionInfo | null;
  children: ReactNode;
}

function AppShellInner({ today, activeSession = null, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { showToast } = useToast();
  const [quickOpen, setQuickOpen] = useState(false);
  const [optimisticNav, setOptimisticNav] = useState<{ from: string; to: string } | null>(null);
  const [bottomSlotEl, setBottomSlotEl] = useState<HTMLDivElement | null>(null);
  const [modalSlotEl, setModalSlotEl] = useState<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [pathname]);

  useEffect(() => {
    let lastRefresh = 0;
    const refreshOnReturn = () => {
      if (document.hidden || !navigator.onLine || Date.now() - lastRefresh < 1000) return;
      lastRefresh = Date.now();
      router.refresh();
    };
    document.addEventListener('visibilitychange', refreshOnReturn);
    window.addEventListener('focus', refreshOnReturn);
    window.addEventListener('online', refreshOnReturn);
    return () => {
      document.removeEventListener('visibilitychange', refreshOnReturn);
      window.removeEventListener('focus', refreshOnReturn);
      window.removeEventListener('online', refreshOnReturn);
    };
  }, [router]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const resetViewport = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        const tag = document.activeElement?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
          if (window.scrollY !== 0 || window.scrollX !== 0) {
            window.scrollTo(0, 0);
          }
        }
      }, 80);
    };
    document.addEventListener('focusout', resetViewport);
    window.visualViewport?.addEventListener('resize', resetViewport, { passive: true });
    return () => {
      if (timer) clearTimeout(timer);
      document.removeEventListener('focusout', resetViewport);
      window.visualViewport?.removeEventListener('resize', resetViewport);
    };
  }, []);

  const hideNav =
    pathname.startsWith('/onboarding') ||
    (pathname.startsWith('/entreno/') && !pathname.endsWith('/resumen'));

  async function handleFreeWorkout() {
    setQuickOpen(false);
    if (activeSession) {
      router.push(`/entreno/${activeSession.id}`);
      return;
    }
    const res = await startSession({ planDayId: null, light: false, includeGhosts: false });
    if (res.ok) {
      if (!res.data.resumed && typeof window !== 'undefined') {
        window.sessionStorage.setItem('fitapp:countdown', res.data.sessionId);
      }
      router.push(`/entreno/${res.data.sessionId}`);
    } else {
      showToast({ message: res.error.message });
    }
  }

  async function handleQuickWildcard() {
    setQuickOpen(false);
    const res = await applyWildcardAction(today);
    if (res.ok) {
      showToast({
        message: `+1 día de racha 🛋️ · Quedan ${res.data.remaining} comodines`,
        onUndo: async () => {
          await undoWildcard(today);
          router.refresh();
        },
      });
      router.refresh();
    } else {
      showToast({ message: res.error.message });
    }
  }

  const effectivePath = optimisticNav?.from === pathname ? optimisticNav.to : pathname;
  const navItems = [
    { href: '/', label: 'Hoy', icon: Home, active: effectivePath === '/' },
    { href: '/plan', label: 'Plan', icon: Calendar, active: effectivePath.startsWith('/plan') || effectivePath.startsWith('/encuesta') },
  ];
  const rightItems = [
    { href: '/progreso', label: 'Progreso', icon: BarChart3, active: effectivePath.startsWith('/progreso') },
    { href: '/pareja', label: 'Pareja', icon: Heart, active: effectivePath.startsWith('/pareja') },
  ];

  return (
    <ModalSlotContext.Provider value={modalSlotEl}>
      <BottomSlotContext.Provider value={bottomSlotEl}>
        <div className="h-full w-full flex flex-col overflow-hidden bg-[var(--bg)] text-[var(--text)]">
        <div className="shrink-0 bg-[var(--bg)]" style={{ height: 'env(safe-area-inset-top)' }} />

        <div
          ref={scrollRef}
          className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          <div className="mx-auto w-full max-w-md px-4 pt-3 pb-6">
            <LiveWorkoutBanner activeSession={activeSession} pathname={pathname} />
            {children}
          </div>
        </div>

        <div ref={setBottomSlotEl} className="shrink-0 mx-auto w-full max-w-md empty:hidden" />

        {!hideNav ? (
          <nav
            aria-label="Navegación principal"
            className="shrink-0 z-40 w-full border-t border-[var(--border)] bg-[var(--surface)]"
            style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
          >
          <div className="mx-auto max-w-md grid grid-cols-5 items-center">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={true}
                  onClick={() => {
                    if (pathname !== item.href) setOptimisticNav({ from: pathname, to: item.href });
                  }}
                  className={`min-h-[56px] flex flex-col items-center justify-center gap-0.5 text-xs transition-colors ${
                    item.active ? 'text-[var(--accent)] font-bold' : 'text-[var(--text-muted)] font-medium'
                  }`}
                >
                  <Icon className="w-5 h-5" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}

            <button
              type="button"
              aria-label="Registro rápido"
              onClick={() => setQuickOpen(true)}
              className="min-h-[56px] flex items-center justify-center cursor-pointer"
            >
              <span className="w-12 h-12 rounded-2xl bg-[var(--accent)] text-[var(--accent-fg)] inline-flex items-center justify-center shadow-lg active:scale-95 transition-transform">
                <Plus className="w-6 h-6" strokeWidth={2.5} aria-hidden="true" />
              </span>
            </button>

            {rightItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={true}
                  onClick={() => {
                    if (pathname !== item.href) setOptimisticNav({ from: pathname, to: item.href });
                  }}
                  className={`min-h-[56px] flex flex-col items-center justify-center gap-0.5 text-xs transition-colors ${
                    item.active ? 'text-[var(--accent)] font-bold' : 'text-[var(--text-muted)] font-medium'
                  }`}
                >
                  <Icon className="w-5 h-5" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      ) : null}

      <BottomSheet open={quickOpen} onClose={() => setQuickOpen(false)} title="Registro rápido">
        <div className="grid grid-cols-1 gap-2.5">
          <button
            type="button"
            onClick={() => void handleFreeWorkout()}
            className="min-h-[56px] w-full rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] px-4 flex items-center gap-3 text-left font-semibold cursor-pointer active:scale-[0.99]"
          >
            <Dumbbell className="w-5 h-5 text-[var(--accent)]" aria-hidden="true" />
            <span>{activeSession ? 'Volver a mi entreno en curso' : 'Entreno libre'}</span>
          </button>
          <Link
            href="/registrar/deporte"
            prefetch={true}
            onClick={() => setQuickOpen(false)}
            className="min-h-[56px] w-full rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] px-4 flex items-center gap-3 font-semibold"
          >
            <span className="text-xl" aria-hidden="true">⚽</span>
            <span>Deporte o clase</span>
          </Link>
          <Link
            href={activeSession ? `/entreno/${activeSession.id}` : '/registrar/cardio'}
            prefetch={true}
            onClick={() => setQuickOpen(false)}
            className="min-h-[56px] w-full rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] px-4 flex items-center gap-3 font-semibold"
          >
            <Timer className="w-5 h-5 text-[var(--partner-accent)]" aria-hidden="true" />
            <span>{activeSession ? 'Cardio (se agrega a tu entreno)' : 'Cardio'}</span>
          </Link>
          <Link
            href="/registrar/peso"
            prefetch={true}
            onClick={() => setQuickOpen(false)}
            className="min-h-[56px] w-full rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] px-4 flex items-center gap-3 font-semibold"
          >
            <Scale className="w-5 h-5 text-[var(--pr-gold)]" aria-hidden="true" />
            <span>Pesaje y medidas</span>
          </Link>
          <button
            type="button"
            onClick={() => void handleQuickWildcard()}
            className="min-h-[56px] w-full rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] px-4 flex items-center gap-3 text-left font-semibold cursor-pointer active:scale-[0.99]"
          >
            <Sofa className="w-5 h-5 text-[var(--warning)]" aria-hidden="true" />
            <span>Usar comodín hoy</span>
          </button>
        </div>
      </BottomSheet>
      </div>
      </BottomSlotContext.Provider>
      <div ref={setModalSlotEl} />
    </ModalSlotContext.Provider>
  );
}

export function AppShell(props: AppShellProps) {
  return (
    <ToastProvider>
      <AppShellInner {...props} />
    </ToastProvider>
  );
}
