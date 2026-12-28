'use client';

import { ArrowRight, Play, RotateCcw, Sofa, Sparkles, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { BigButton } from '@/components/ui/BigButton';
import { Chip } from '@/components/ui/Chip';
import { ChipGroup } from '@/components/ui/ChipGroup';
import { NoteToggle } from '@/components/ui/NoteToggle';
import { PartnerAvatar } from '@/components/ui/PartnerAvatar';
import { PrivacyLock } from '@/components/ui/PrivacyLock';
import { ReactionBar } from '@/components/ui/ReactionBar';
import { StreakFlame } from '@/components/ui/StreakFlame';
import { useToast } from '@/components/ui/Toast';
import { addDaysISO } from '@/domain/dates';
import { formatWeight, fromKg } from '@/domain/units';
import { vibrate } from '@/lib/haptics';
import { saveTodayPlanSnapshot } from '@/lib/workout-store';
import {
  addWater,
  logBodyWeight,
  sendNudge,
  setFood,
  setHealthNote,
  setWellbeing,
  undoWildcard,
  useWildcard as applyWildcardAction,
} from '@/server/actions/daily-social';
import { proposeSharedDay, respondSharedDay } from '@/server/actions/plan';
import { repeatLastSurvey } from '@/server/actions/survey';
import { startSession } from '@/server/actions/workout';
import type { TodayData } from '@/server/queries/today';
import type { Database } from '@/types/database';

type ReactionTarget = Database['public']['Enums']['reaction_target'];

function feedToReactionTarget(type: Database['public']['Enums']['feed_type']): ReactionTarget | null {
  switch (type) {
    case 'session_completed':
      return 'session';
    case 'sport_logged':
      return 'sport';
    case 'cardio_logged':
      return 'cardio';
    case 'pr':
      return 'pr';
    case 'goal_created':
    case 'goal_achieved':
      return 'goal';
    default:
      return null;
  }
}

function formatPartnerLastEvent(
  ev: NonNullable<NonNullable<TodayData['partnerSummary']>['lastEvent']>
): string {
  const payload = (ev.payload ?? {}) as Record<string, unknown>;
  switch (ev.type) {
    case 'session_completed':
      return String(payload.title ?? 'Entreno');
    case 'sport_logged':
      return `${String(payload.sport_emoji ?? '')} ${String(payload.sport_name ?? 'Deporte')}`.trim();
    case 'cardio_logged':
      return `Cardio (${String(payload.cardio_type ?? 'sesión')})`;
    case 'wildcard_used':
      return 'Día off 🛋️';
    case 'goal_achieved':
      return `Meta lograda: ${String(payload.reward ?? '')}`.trim();
    case 'goal_created':
      return `Nueva meta: ${String(payload.reward ?? '')}`.trim();
    case 'achievement': {
      const emoji = payload.emoji ? `${String(payload.emoji)} ` : '🏅 ';
      return `${emoji}${String(payload.label ?? 'Logro desbloqueado')}`;
    }
    case 'pr':
      return 'Nuevo récord personal 🏆';
    default:
      return String(payload.label ?? ev.type);
  }
}

const WEIGHT_DISMISS_KEY = 'fitapp:weight-prompt-dismissed-until';
const weightDismissListeners = new Set<() => void>();

function subscribeWeightDismiss(cb: () => void): () => void {
  weightDismissListeners.add(cb);
  return () => {
    weightDismissListeners.delete(cb);
  };
}

function readWeightDismissUntil(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(WEIGHT_DISMISS_KEY) ?? '';
  } catch {
    return '';
  }
}

function dismissWeightPromptUntil(untilIso: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(WEIGHT_DISMISS_KEY, untilIso);
  } catch {
    // Ignore storage errors (private mode / quota).
  }
  for (const listener of weightDismissListeners) listener();
}

export function TodayClient({ data }: { data: TodayData }) {
  const router = useRouter();
  const { showToast } = useToast();
  const weightDismissedUntil = useSyncExternalStore(
    subscribeWeightDismiss,
    readWeightDismissUntil,
    () => ''
  );
  const weightDismissed = weightDismissedUntil > data.today;
  const [energy, setEnergy] = useState(data.wellbeing?.energy ?? null);
  const [sleep, setSleep] = useState(data.wellbeing?.sleep ?? null);
  const [body, setBody] = useState(data.wellbeing?.body ?? null);
  const [waterMl, setWaterMl] = useState(data.wellbeing?.water_ml ?? 0);
  const [food, setFoodState] = useState(data.food?.preset ?? null);
  const [healthNote, setHealthNoteState] = useState(data.healthNote?.note ?? '');
  const [wildcardToday, setWildcardToday] = useState(Boolean(data.todayWildcard));
  const [pendingStart, setPendingStart] = useState(false);
  const [quickWeightDone, setQuickWeightDone] = useState(false);
  const [waterPulse, setWaterPulse] = useState<{ delta: number; key: number } | null>(null);
  const [waterGoalHit, setWaterGoalHit] = useState<number | null>(null);
  const [nudgeBurst, setNudgeBurst] = useState<number | null>(null);
  const nudgeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const waterPulseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const waterGoalTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nudgeBurstTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (waterPulseTimerRef.current) clearTimeout(waterPulseTimerRef.current);
      if (waterGoalTimerRef.current) clearTimeout(waterGoalTimerRef.current);
      if (nudgeBurstTimerRef.current) clearTimeout(nudgeBurstTimerRef.current);
    };
  }, []);

  const suggestLight =
    body === 'muy_cansado' || (energy === 'baja' && sleep === 'menos_6');

  const checkinDots = [
    Boolean(energy),
    Boolean(sleep),
    Boolean(body),
    waterMl > 0,
    Boolean(food),
  ];

  const lastSavedPlanKeyRef = useRef<string | null>(null);
  useEffect(() => {
    const key = `${data.today}:${data.todayPlan?.id ?? ''}:${data.todayPlan?.exercisesCount ?? 0}:${data.todayPlan?.title ?? ''}:${data.profile.weight_unit}`;
    if (lastSavedPlanKeyRef.current === key) return;
    lastSavedPlanKeyRef.current = key;
    void saveTodayPlanSnapshot({
      date: data.today,
      planDay: data.todayPlan,
      unit: data.profile.weight_unit,
    });
  }, [data.today, data.todayPlan, data.profile.weight_unit]);

  useEffect(() => {
    if (data.autoGeneratedPlan) {
      showToast({ message: 'Usamos tu semana pasada · puedes cambiarla en Plan' });
    }
  }, [data.autoGeneratedPlan, showToast]);

  const unit = data.profile.weight_unit;
  const reactionsConfig = Array.isArray(data.profile.reactions)
    ? (data.profile.reactions as { emoji: string; label?: string }[])
    : undefined;

  async function handleStart(light: boolean) {
    setPendingStart(true);
    const res = await startSession({
      planDayId: data.todayPlan?.id ?? null,
      light,
      includeGhosts: false,
    });
    setPendingStart(false);
    if (res.ok) {
      if (!res.data.resumed && typeof window !== 'undefined') {
        window.sessionStorage.setItem('fitapp:countdown', res.data.sessionId);
      }
      router.push(`/entreno/${res.data.sessionId}`);
    } else {
      showToast({ message: res.error.message });
    }
  }

  async function handleRepeatSurvey() {
    const res = await repeatLastSurvey(data.weekStart);
    if (res.ok) {
      router.push('/plan');
    } else {
      showToast({ message: res.error.message });
    }
  }

  async function handleRepeatNextWeek() {
    const res = await repeatLastSurvey(data.nextWeekStart);
    if (res.ok) {
      router.push(`/plan/${data.nextWeekStart}`);
    } else {
      showToast({ message: res.error.message });
    }
  }

  async function handleUseWildcard() {
    const res = await applyWildcardAction(data.today);
    if (res.ok) {
      setWildcardToday(true);
      showToast({
        message: `Día off 🛋️ · Quedan ${res.data.remaining}`,
        onUndo: async () => {
          await undoWildcard(data.today);
          setWildcardToday(false);
          router.refresh();
        },
      });
      router.refresh();
    } else {
      showToast({ message: res.error.message });
    }
  }

  async function handleUndoWildcard() {
    await undoWildcard(data.today);
    setWildcardToday(false);
    router.refresh();
  }

  async function handleWater(delta: 250 | 500) {
    const next = Math.min(10000, waterMl + delta);
    const hitGoal = waterMl < data.profile.water_goal_ml && next >= data.profile.water_goal_ml;
    setWaterMl(next);
    setWaterPulse({ delta, key: Date.now() });
    if (waterPulseTimerRef.current) clearTimeout(waterPulseTimerRef.current);
    waterPulseTimerRef.current = setTimeout(() => setWaterPulse(null), 750);
    if (hitGoal) {
      setWaterGoalHit(Date.now());
      if (waterGoalTimerRef.current) clearTimeout(waterGoalTimerRef.current);
      waterGoalTimerRef.current = setTimeout(() => setWaterGoalHit(null), 1100);
      vibrate([25, 40, 25]);
    } else {
      vibrate(15);
    }
    const res = await addWater({ date: data.today, deltaMl: delta });
    if (res.ok) {
      setWaterMl(res.data.waterMl);
      showToast({
        message: hitGoal ? '💧 ¡Meta de agua alcanzada!' : `+${delta} ml de agua`,
        onUndo: async () => {
          const rev = await addWater({ date: data.today, deltaMl: delta === 250 ? -250 : -500 });
          if (rev.ok) setWaterMl(rev.data.waterMl);
        },
      });
    }
  }

  async function handleQuickWeight() {
    if (data.lastBodyWeightKg === null) return;
    const displayVal = fromKg(data.lastBodyWeightKg, unit);
    const res = await logBodyWeight({ date: data.today, value: displayVal, unit });
    if (res.ok) {
      setQuickWeightDone(true);
      showToast({
        message: `Peso registrado: ${formatWeight(res.data.weightKg, unit)}`,
        onUndo: () => setQuickWeightDone(false),
      });
      router.refresh();
    }
  }

  function handleNudge() {
    vibrate([30, 40, 30]);
    setNudgeBurst(Date.now());
    if (nudgeBurstTimerRef.current) clearTimeout(nudgeBurstTimerRef.current);
    nudgeBurstTimerRef.current = setTimeout(() => setNudgeBurst(null), 750);
    if (nudgeTimerRef.current) clearTimeout(nudgeTimerRef.current);
    nudgeTimerRef.current = setTimeout(() => {
      void sendNudge().then((res) => {
        if (!res.ok) showToast({ message: res.error.message });
      });
      nudgeTimerRef.current = null;
    }, 5000);
    showToast({
      message: 'Empujón enviado · Deshacer (5 s)',
      durationMs: 5000,
      onUndo: () => {
        if (nudgeTimerRef.current) {
          clearTimeout(nudgeTimerRef.current);
          nudgeTimerRef.current = null;
        }
      },
    });
  }

  const lastEvent = data.partnerSummary?.lastEvent ?? null;
  const lastEventTarget = lastEvent ? feedToReactionTarget(lastEvent.type) : null;
  const sessionDone =
    data.todaySession?.status === 'completed' || data.todaySession?.status === 'auto_closed';

  return (
    <main className="space-y-4">
      {/* Cabecera */}
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Link href="/ajustes" prefetch={true} aria-label="Ajustes" className="shrink-0">
            <PartnerAvatar
              emoji={data.profile.avatar_emoji}
              photoUrl={data.avatarUrl}
              color={data.profile.accent_color}
              size="md"
            />
          </Link>
          <div className="min-w-0">
            <h1 className="text-xl font-extrabold font-heading truncate">
              Hola, {data.profile.display_name}
            </h1>
            <p className="text-xs text-[var(--text-muted)] truncate">{data.today}</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <StreakFlame count={data.streaks.myCurrent} />
          <StreakFlame count={data.streaks.sharedCurrent} shared />
        </div>
      </header>

      {/* Mensaje motivacional */}
      <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] px-4 py-3 text-sm font-medium text-[var(--text)]">
        {data.motivationalMessage.text}
      </div>

      {/* Wrapped semanal (sábado en la noche y domingo) */}
      {data.showWeeklyWrapped ? (
        <Link
          href={`/progreso/wrapped?semana=${data.weekStart}`}
          className="block rounded-[20px] bg-gradient-to-r from-[var(--accent)]/20 via-[var(--surface)] to-[var(--partner-accent)]/20 border border-[var(--accent)]/40 p-4 transition-transform active:scale-[0.99]"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-extrabold font-heading flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
                <span>Tu resumen semanal ya está listo</span>
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Mira tus logros y lo que hicieron en pareja esta semana →
              </p>
            </div>
            <ArrowRight className="w-5 h-5 text-[var(--accent)] shrink-0" aria-hidden="true" />
          </div>
        </Link>
      ) : null}

      {/* Sugerencia de encuesta semanal (domingos) */}
      {data.isSunday && !data.hasNextWeekSurvey ? (
        <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--accent)]/45 p-4 space-y-3">
          <div className="space-y-0.5">
            <h2 className="text-base font-extrabold font-heading">🗓️ Planea tu próxima semana</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Responde la encuesta rápida para armar tu plan del lunes.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/encuesta?semana=${data.nextWeekStart}`}
              className="min-h-[44px] px-4 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] inline-flex items-center gap-1.5 text-sm font-bold"
            >
              <span>Hacer encuesta</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            <Chip onClick={() => void handleRepeatNextWeek()}>Repetir esta semana</Chip>
          </div>
        </section>
      ) : null}

      {/* Recordatorio de pesaje rápido (cada 7 días + descartable) */}
      {data.showWeightPrompt && data.lastBodyWeightKg !== null && !quickWeightDone && !weightDismissed ? (
        <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-3.5 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--text-muted)]">Pesaje semanal</p>
              <p className="text-sm font-bold tabular-nums">
                Último: {formatWeight(data.lastBodyWeightKg, unit)}
              </p>
            </div>
            <button
              type="button"
              aria-label="Omitir recordatorio de peso"
              onClick={() => dismissWeightPromptUntil(addDaysISO(data.today, 7))}
              className="min-w-[36px] min-h-[36px] rounded-full bg-[var(--surface-2)] text-[var(--text-muted)] inline-flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <Chip onClick={() => void handleQuickWeight()}>Igual que la última</Chip>
            <Link
              href="/registrar/peso"
              className="min-h-[44px] px-3 rounded-full bg-[var(--surface-2)] border border-[var(--border)] inline-flex items-center text-sm font-medium"
            >
              Registrar
            </Link>
          </div>
        </section>
      ) : null}

      {/* Tarjeta principal HOY */}
      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Hoy
          </span>
          {data.burnedKcalToday > 0 ? (
            <span className="text-xs font-semibold text-[var(--accent)] tabular-nums">
              ≈ {data.burnedKcalToday} kcal quemadas
            </span>
          ) : null}
        </div>

        {!data.hasSurveyThisWeek ? (
          <div className="space-y-3">
            <h2 className="text-lg font-bold font-heading">Tu semana en 10 segundos</h2>
            <p className="text-sm text-[var(--text-muted)]">
              Arma tu plan semanal con puros toques.
            </p>
            <BigButton onClick={() => void handleRepeatSurvey()}>
              <RotateCcw className="w-5 h-5" aria-hidden="true" />
              <span>Repetir semana pasada</span>
            </BigButton>
            <Link
              href="/encuesta"
              className="min-h-[44px] w-full rounded-full bg-[var(--surface-2)] border border-[var(--border)] inline-flex items-center justify-center gap-1.5 text-sm font-semibold"
            >
              <span>Personalizar encuesta</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        ) : wildcardToday ? (
          <div className="space-y-3">
            <h2 className="text-xl font-bold font-heading">🛋️ Día off</h2>
            <p className="text-sm text-[var(--text-muted)]">
              Tu racha está protegida. Quedan {data.streaks.wildcardsRemaining} comodines este mes.
            </p>
            <Chip onClick={() => void handleUndoWildcard()}>Deshacer comodín</Chip>
          </div>
        ) : sessionDone ? (
          <div className="space-y-2">
            <h2 className="text-xl font-bold font-heading">✅ Hecho · {data.todaySession?.title}</h2>
            <p className="text-sm text-[var(--text-muted)] tabular-nums">
              {data.todaySession?.active_minutes ?? 0} min · ≈ {Math.round(Number(data.todaySession?.kcal ?? 0))} kcal
            </p>
            <Link
              href={`/entreno/${data.todaySession?.id}/resumen`}
              className="min-h-[44px] px-4 rounded-full bg-[var(--surface-2)] border border-[var(--border)] inline-flex items-center text-sm font-semibold"
            >
              Ver resumen
            </Link>
          </div>
        ) : data.todayPlan?.kind === 'fuerza' ? (
          <div className="space-y-3">
            <div>
              <h2 className="text-xl font-extrabold font-heading">
                {data.todayPlan.title ?? data.todayPlan.template ?? 'Entreno de fuerza'}
              </h2>
              <p className="text-sm text-[var(--text-muted)] tabular-nums">
                {data.todayPlan.exercisesCount} ejercicios · ~{data.todayPlan.estimated_minutes} min
              </p>
            </div>

            {suggestLight ? (
              <div className="rounded-2xl bg-[var(--warning)]/15 border border-[var(--warning)]/40 p-3 space-y-2">
                <p className="text-xs font-semibold text-[var(--warning)]">
                  Hoy se nota pesado — ¿prefieres bajar un poco la carga?
                </p>
                <div className="flex flex-wrap gap-2">
                  <Chip variant="warning" selected onClick={() => void handleStart(true)}>
                    Versión ligera
                  </Chip>
                  <Chip onClick={() => void handleUseWildcard()}>🛋️ Usar comodín</Chip>
                </div>
              </div>
            ) : null}

            <BigButton disabled={pendingStart} onClick={() => void handleStart(false)}>
              <Play className="w-5 h-5" aria-hidden="true" />
              <span>{data.todaySession?.status === 'in_progress' ? 'Continuar' : 'Empezar'}</span>
            </BigButton>

            <div className="flex flex-wrap gap-2">
              {!suggestLight ? (
                <Chip onClick={() => void handleStart(true)}>Versión ligera</Chip>
              ) : null}
              <Link
                href={`/plan/${data.weekStart}/${data.today}/editar`}
                className="min-h-[44px] px-3.5 rounded-full bg-[var(--surface-2)] border border-[var(--border)] inline-flex items-center text-sm font-medium"
              >
                Mover / editar
              </Link>
              <Chip onClick={() => void handleUseWildcard()}>
                <Sofa className="w-4 h-4 inline mr-1" aria-hidden="true" />
                Off
              </Chip>
            </div>
          </div>
        ) : data.todayPlan?.kind === 'deporte' ? (
          <div className="space-y-3">
            <h2 className="text-xl font-bold font-heading">
              {data.todayPlan.title ?? 'Deporte o clase'}
            </h2>
            <Link
              href={`/registrar/deporte${data.todayPlan.sport_id ? `?sport=${data.todayPlan.sport_id}` : ''}`}
              className="min-h-[56px] w-full rounded-2xl bg-[var(--accent)] text-[var(--accent-fg)] font-bold inline-flex items-center justify-center"
            >
              Registrar deporte
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            <h2 className="text-xl font-bold font-heading">😌 Día de descanso</h2>
            <p className="text-sm text-[var(--text-muted)]">Recuperar también es parte del progreso.</p>
            <BigButton variant="secondary" disabled={pendingStart} onClick={() => void handleStart(false)}>
              Entreno libre
            </BigButton>
          </div>
        )}
      </section>

      {/* Propuesta / sugerencia de día juntos */}
      {data.pendingSharedDayProposals.length > 0 ? (
        <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--partner-accent)]/50 p-4 space-y-2.5">
          <p className="text-sm font-semibold">
            💞 {data.partnerSummary?.profile.displayName ?? 'Tu pareja'} quiere entrenar contigo el{' '}
            {data.pendingSharedDayProposals[0]!.date}
          </p>
          <div className="flex gap-2">
            <Chip
              variant="partner"
              selected
              onClick={() => {
                void respondSharedDay({
                  proposalId: data.pendingSharedDayProposals[0]!.id,
                  accept: true,
                }).then(() => router.refresh());
              }}
            >
              ¡Va!
            </Chip>
            <Chip
              onClick={() => {
                void respondSharedDay({
                  proposalId: data.pendingSharedDayProposals[0]!.id,
                  accept: false,
                }).then(() => router.refresh());
              }}
            >
              Ahora no
            </Chip>
          </div>
        </section>
      ) : data.sharedDaySuggestion ? (
        <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 flex items-center justify-between gap-2">
          <p className="text-sm font-medium">
            💞 Ambos coinciden el {data.sharedDaySuggestion.date}
          </p>
          <Chip
            variant="partner"
            selected
            onClick={() => {
              void proposeSharedDay(data.sharedDaySuggestion!.date).then(() => {
                showToast({ message: 'Invitación enviada 💞' });
                router.refresh();
              });
            }}
          >
            Entrenar juntos
          </Chip>
        </section>
      ) : null}

      {/* Check-in diario (0 botones Guardar, 5 toques totales) */}
      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Check-in de hoy
          </h2>
          <div className="flex items-center gap-1" aria-label={`Completado ${checkinDots.filter(Boolean).length} de 5`}>
            {checkinDots.map((done, i) => (
              <span
                key={i}
                className={`w-2.5 h-2.5 rounded-full transition-colors ${
                  done ? 'bg-[var(--accent)]' : 'bg-[var(--surface-2)] border border-[var(--border)]'
                } ${checkinDots.every(Boolean) ? 'animate-check-pop' : ''}`}
                style={checkinDots.every(Boolean) ? { animationDelay: `${i * 55}ms` } : undefined}
              />
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-[var(--text-muted)]">Energía</p>
          <ChipGroup role="radiogroup" label="Energía">
            {([
              ['baja', 'Baja'],
              ['normal', 'Normal'],
              ['a_tope', 'A tope'],
            ] as const).map(([val, lbl]) => (
              <Chip
                key={val}
                radio
                selected={energy === val}
                onClick={() => {
                  setEnergy(val);
                  void setWellbeing({ date: data.today, field: 'energy', value: val });
                }}
              >
                {lbl}
              </Chip>
            ))}
          </ChipGroup>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-[var(--text-muted)]">Sueño</p>
          <ChipGroup role="radiogroup" label="Sueño">
            {([
              ['menos_6', '<6h'],
              ['h6_7', '6-7h'],
              ['h7_8', '7-8h'],
              ['mas_8', '+8h'],
            ] as const).map(([val, lbl]) => (
              <Chip
                key={val}
                radio
                selected={sleep === val}
                onClick={() => {
                  setSleep(val);
                  void setWellbeing({ date: data.today, field: 'sleep', value: val });
                }}
              >
                {lbl}
              </Chip>
            ))}
          </ChipGroup>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-[var(--text-muted)]">Cuerpo</p>
          <ChipGroup role="radiogroup" label="Estado del cuerpo">
            {([
              ['fresco', 'Fresco'],
              ['cargado', 'Cargado'],
              ['muy_cansado', 'Muy cansado'],
            ] as const).map(([val, lbl]) => (
              <Chip
                key={val}
                radio
                selected={body === val}
                onClick={() => {
                  setBody(val);
                  void setWellbeing({ date: data.today, field: 'body', value: val });
                }}
              >
                {lbl}
              </Chip>
            ))}
          </ChipGroup>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--text-muted)]">Agua</p>
            <div className="relative overflow-visible">
              <span
                className={`text-xs font-semibold tabular-nums transition-colors ${
                  waterGoalHit ? 'text-[var(--accent)]' : ''
                }`}
              >
                {waterMl} / {data.profile.water_goal_ml} ml
              </span>
              {waterPulse ? (
                <span
                  key={waterPulse.key}
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-5 right-0 whitespace-nowrap text-xs font-bold text-[var(--accent)] animate-emoji-float"
                  style={{ '--dx': '0px' } as CSSProperties}
                >
                  +{waterPulse.delta} ml 💧
                </span>
              ) : null}
              {waterGoalHit ? (
                <>
                  {(['-20px', '0px', '20px'] as const).map((dx, i) => (
                    <span
                      key={`${waterGoalHit}-${i}`}
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-2 right-6 text-sm animate-emoji-float"
                      style={{ '--dx': dx, animationDelay: `${i * 70}ms` } as CSSProperties}
                    >
                      💧
                    </span>
                  ))}
                </>
              ) : null}
            </div>
          </div>
          <ChipGroup>
            <Chip onClick={() => void handleWater(250)}>+250 ml</Chip>
            <Chip onClick={() => void handleWater(500)}>+500 ml</Chip>
          </ChipGroup>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-[var(--text-muted)]">Comida</p>
          <ChipGroup role="radiogroup" label="Comida">
            {([
              ['ligero', 'Ligero'],
              ['en_meta', 'En meta'],
              ['extra', 'Extra'],
            ] as const).map(([val, lbl]) => (
              <Chip
                key={val}
                radio
                selected={food === val}
                onClick={() => {
                  setFoodState(val);
                  void setFood({ date: data.today, preset: val });
                }}
              >
                {lbl}
              </Chip>
            ))}
          </ChipGroup>
        </div>

        <div className="flex justify-end">
          <NoteToggle
            value={healthNote}
            label="Agregar nota"
            onSave={(note) => {
              setHealthNoteState(note);
              void setHealthNote({ date: data.today, note: note || null });
            }}
          />
        </div>
      </section>

      {/* Tarjeta de la pareja */}
      {data.partnerSummary ? (
        <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <PartnerAvatar
                emoji={data.partnerSummary.profile.avatarEmoji}
                photoUrl={data.partnerSummary.profile.avatarUrl}
                color={data.partnerSummary.profile.accentColor}
                size="sm"
              />
              <div className="min-w-0">
                <p className="text-sm font-bold truncate">
                  {data.partnerSummary.profile.displayName}{' '}
                  {data.partnerSummary.trainedToday
                    ? '· ✅ Hoy'
                    : data.partnerSummary.todayStatus === 'comodin'
                      ? '· 🛋️ día off'
                      : data.partnerSummary.todayStatus === 'descanso' ||
                          data.partnerSummary.todayStatus === 'descanso_visitado'
                        ? '· descanso'
                        : '· pendiente'}
                </p>
                {lastEvent ? (
                  <p className="text-xs text-[var(--text-muted)] truncate">
                    {formatPartnerLastEvent(lastEvent)}
                  </p>
                ) : null}
              </div>
            </div>
            <Chip
              variant="partner"
              onClick={handleNudge}
              className={`relative overflow-visible ${nudgeBurst ? 'animate-nudge-bump' : ''}`}
            >
              👊 Empujón
              {nudgeBurst ? (
                <>
                  <span
                    key={`nudge-f-${nudgeBurst}`}
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 text-base animate-emoji-float"
                    style={{ '--dx': '10px' } as CSSProperties}
                  >
                    👊
                  </span>
                  <span
                    key={`nudge-s-${nudgeBurst}`}
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-1 left-1/2 -translate-x-1/2 text-sm animate-emoji-float"
                    style={{ '--dx': '-14px', animationDelay: '70ms' } as CSSProperties}
                  >
                    ✨
                  </span>
                </>
              ) : null}
            </Chip>
          </div>

          {lastEvent && lastEventTarget && lastEvent.ref_id ? (
            <ReactionBar
              targetType={lastEventTarget}
              targetId={lastEvent.ref_id}
              myUserId={data.profile.id}
              initialReactions={data.partnerSummary.lastEventReactions}
              options={reactionsConfig}
            />
          ) : null}

          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
            {data.partnerSummary.food.locked ? (
              <PrivacyLock label="Privado" />
            ) : data.partnerSummary.food.data ? (
              <span className="rounded-full bg-[var(--surface-2)] px-2.5 py-1">
                Comida: {data.partnerSummary.food.data.preset}
              </span>
            ) : null}

            {data.partnerSummary.healthNote.locked ? (
              <PrivacyLock label="Privado" />
            ) : data.partnerSummary.healthNote.data ? (
              <span className="rounded-full bg-[var(--surface-2)] px-2.5 py-1">
                {data.partnerSummary.healthNote.data}
              </span>
            ) : null}
          </div>
        </section>
      ) : null}
    </main>
  );
}
