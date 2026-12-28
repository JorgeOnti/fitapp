'use client';

import { ArrowLeft, ChevronLeft, ChevronRight, Sparkles, Trophy } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Confetti } from '@/components/ui/Confetti';
import { PartnerAvatar } from '@/components/ui/PartnerAvatar';
import type { WeeklyWrappedData } from '@/server/queries/wrapped';

export function WeeklyWrappedClient({ data }: { data: WeeklyWrappedData }) {
  const [slideIdx, setSlideIdx] = useState(0);

  const hasCouple = Boolean(data.couple);
  const totalSlides = hasCouple ? 6 : 5;
  const clampedIdx = Math.min(slideIdx, totalSlides - 1);

  const next = () => setSlideIdx((i) => Math.min(totalSlides - 1, i + 1));
  const prev = () => setSlideIdx((i) => Math.max(0, i - 1));

  // Map slide index cleanly when couple slide is absent
  const slideKey = (() => {
    if (clampedIdx === 0) return 'cover';
    if (clampedIdx === 1) return 'numbers';
    if (clampedIdx === 2) return 'strength';
    if (clampedIdx === 3) return 'prs';
    if (hasCouple && clampedIdx === 4) return 'couple';
    return 'recap';
  })();

  const headline =
    data.me.activeDays >= Math.max(3, data.me.plannedDays)
      ? '¡Semana imparable! 🔥'
      : data.me.activeDays > 0
        ? '¡Buen paso esta semana! 💪'
        : 'Semana de recarga 😌';

  return (
    <main className="space-y-4">
      <Confetti show={slideKey === 'prs' && data.me.prs.length > 0} />

      {/* Navegación de semana */}
      <header className="flex items-center justify-between gap-2">
        <Link
          href="/progreso"
          aria-label="Volver a progreso"
          className="min-w-[44px] min-h-[44px] rounded-full bg-[var(--surface-2)] inline-flex items-center justify-center shrink-0"
        >
          <ArrowLeft className="w-5 h-5" aria-hidden="true" />
        </Link>
        <div className="flex items-center gap-1 min-w-0">
          <Link
            href={`/progreso/wrapped?semana=${data.prevWeekStart}`}
            aria-label="Semana anterior"
            onClick={() => setSlideIdx(0)}
            className="min-w-[40px] min-h-[40px] rounded-full bg-[var(--surface-2)] inline-flex items-center justify-center shrink-0"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </Link>
          <div className="text-center px-1 min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
              Wrapped semanal
            </p>
            <p className="text-xs text-[var(--text-muted)] tabular-nums truncate">
              {data.weekStart} · {data.weekEnd.slice(5)}
            </p>
          </div>
          {data.canGoNext ? (
            <Link
              href={`/progreso/wrapped?semana=${data.nextWeekStart}`}
              aria-label="Semana siguiente"
              onClick={() => setSlideIdx(0)}
              className="min-w-[40px] min-h-[40px] rounded-full bg-[var(--surface-2)] inline-flex items-center justify-center shrink-0"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          ) : (
            <span className="w-[40px] h-[40px] shrink-0" />
          )}
        </div>
        <span className="w-[44px] shrink-0" />
      </header>

      {/* Tarjeta de historias */}
      <section className="relative rounded-[28px] bg-gradient-to-br from-[var(--accent)]/20 via-[var(--surface)] to-[var(--partner-accent)]/20 border border-[var(--border)] p-5 min-h-[62dvh] flex flex-col justify-between overflow-hidden">
        {/* Barras de progreso superiores */}
        <div className="flex gap-1.5" role="tablist" aria-label="Diapositivas del resumen">
          {Array.from({ length: totalSlides }, (_, idx) => (
            <button
              key={idx}
              type="button"
              role="tab"
              aria-selected={idx === clampedIdx}
              aria-label={`Diapositiva ${idx + 1} de ${totalSlides}`}
              onClick={() => setSlideIdx(idx)}
              className="h-1.5 flex-1 rounded-full bg-[var(--surface-2)] overflow-hidden cursor-pointer"
            >
              <span
                className={`block h-full rounded-full transition-all duration-300 ${
                  idx <= clampedIdx ? 'bg-[var(--accent)] w-full' : 'w-0'
                }`}
              />
            </button>
          ))}
        </div>

        {/* Contenido principal con transición */}
        <div
          key={`${data.weekStart}-${slideKey}`}
          className="flex-1 flex flex-col justify-center py-6 space-y-5 animate-card-rise"
          onClick={(e) => {
            const target = e.target as HTMLElement;
            if (target.closest('a, button')) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
            if (relX < 0.33) prev();
            else next();
          }}
        >
          {slideKey === 'cover' ? (
            <div className="text-center space-y-4">
              <div className="flex justify-center">
                <PartnerAvatar
                  emoji={data.me.avatarEmoji}
                  photoUrl={data.me.avatarUrl}
                  alt={data.me.displayName}
                  color={data.me.accentColor}
                  size="lg"
                />
              </div>
              <div className="space-y-2">
                <p className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)]/15 border border-[var(--accent)]/40 px-3 py-1 text-xs font-bold text-[var(--accent)]">
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  Tu semana en resumen
                </p>
                <h1 className="text-3xl font-extrabold font-heading leading-tight">{headline}</h1>
                <p className="text-sm text-[var(--text-muted)]">
                  {data.me.displayName}, estuviste activo{' '}
                  <span className="font-bold text-[var(--text)] tabular-nums">
                    {data.me.activeDays}
                    {data.me.plannedDays > 0 ? ` de ${data.me.plannedDays}` : ''}
                  </span>{' '}
                  días.
                </p>
              </div>
            </div>
          ) : null}

          {slideKey === 'numbers' ? (
            <div className="space-y-4">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--accent)] text-center">
                En números
              </p>
              <div className="grid grid-cols-2 gap-3 tabular-nums">
                <div className="rounded-2xl bg-[var(--surface)]/80 border border-[var(--border)] p-4 text-center">
                  <p className="text-3xl font-extrabold font-heading">{data.me.totalMinutes}</p>
                  <p className="text-xs text-[var(--text-muted)]">minutos activos</p>
                </div>
                <div className="rounded-2xl bg-[var(--surface)]/80 border border-[var(--border)] p-4 text-center">
                  <p className="text-3xl font-extrabold font-heading">{data.me.totalKcal}</p>
                  <p className="text-xs text-[var(--text-muted)]">kcal estimadas</p>
                </div>
                <div className="rounded-2xl bg-[var(--surface)]/80 border border-[var(--border)] p-4 text-center">
                  <p className="text-3xl font-extrabold font-heading">{data.me.workSets}</p>
                  <p className="text-xs text-[var(--text-muted)]">series de trabajo</p>
                </div>
                <div className="rounded-2xl bg-[var(--surface)]/80 border border-[var(--border)] p-4 text-center">
                  <p className="text-2xl font-extrabold font-heading">{data.me.totalVolumeLabel}</p>
                  <p className="text-xs text-[var(--text-muted)]">volumen levantado</p>
                </div>
              </div>
              <p className="text-xs text-center text-[var(--text-muted)] tabular-nums">
                {data.me.strengthSessions} pesas · {data.me.cardioCount} cardio · {data.me.sportCount} deportes
              </p>
            </div>
          ) : null}

          {slideKey === 'strength' ? (
            <div className="space-y-4 text-center">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
                Tu punto fuerte
              </p>
              <div className="space-y-3">
                <div className="rounded-2xl bg-[var(--surface)]/80 border border-[var(--border)] p-4">
                  <p className="text-xs text-[var(--text-muted)]">Músculo más trabajado</p>
                  <p className="text-2xl font-extrabold font-heading mt-0.5">
                    {data.me.topMuscle ? data.me.topMuscle.label : '—'}
                  </p>
                  {data.me.topMuscle ? (
                    <p className="text-xs text-[var(--text-muted)] tabular-nums">
                      {data.me.topMuscle.sets} series efectivas
                    </p>
                  ) : null}
                </div>
                <div className="rounded-2xl bg-[var(--surface)]/80 border border-[var(--border)] p-4">
                  <p className="text-xs text-[var(--text-muted)]">Ejercicio favorito</p>
                  <p className="text-lg font-extrabold font-heading mt-0.5">
                    {data.me.favoriteExercise ? data.me.favoriteExercise.name : '—'}
                  </p>
                  {data.me.favoriteExercise ? (
                    <p className="text-xs text-[var(--text-muted)] tabular-nums">
                      {data.me.favoriteExercise.sets} series
                    </p>
                  ) : null}
                </div>
                {data.me.bestDay ? (
                  <p className="text-sm text-[var(--text-muted)]">
                    Tu mejor día fue el{' '}
                    <span className="font-bold text-[var(--text)]">{data.me.bestDay.label}</span> (
                    {data.me.bestDay.minutes} min).
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}

          {slideKey === 'prs' ? (
            <div className="space-y-4">
              <div className="text-center space-y-1">
                <Trophy className="w-8 h-8 text-[var(--pr-gold)] mx-auto" aria-hidden="true" />
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--pr-gold)]">
                  Récords y constancia
                </p>
                <h2 className="text-2xl font-extrabold font-heading">
                  {data.me.prs.length > 0
                    ? `${data.me.prs.length} ${data.me.prs.length === 1 ? 'nuevo récord' : 'nuevos récords'}`
                    : `Racha actual: ${data.me.myStreakCurrent} 🔥`}
                </h2>
              </div>
              {data.me.prs.length > 0 ? (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {data.me.prs.slice(0, 6).map((pr) => (
                    <div
                      key={pr.id}
                      className="rounded-2xl bg-[var(--surface)]/80 border border-[var(--pr-gold)]/40 px-4 py-2.5 flex items-center justify-between gap-2 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-bold truncate">{pr.exerciseName}</p>
                        <p className="text-[11px] text-[var(--text-muted)]">{pr.kindLabel}</p>
                      </div>
                      <span className="font-extrabold text-[var(--pr-gold)] tabular-nums shrink-0">
                        {pr.valueLabel}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-center text-[var(--text-muted)]">
                  Cada sesión construye base para el siguiente récord. ¡Sigue así!
                </p>
              )}
            </div>
          ) : null}

          {slideKey === 'couple' && data.couple ? (
            <div className="space-y-5 text-center">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--partner-accent)]">
                En pareja 💞
              </p>
              <div className="flex items-center justify-center gap-3">
                <PartnerAvatar
                  emoji={data.me.avatarEmoji}
                  photoUrl={data.me.avatarUrl}
                  alt={data.me.displayName}
                  color={data.me.accentColor}
                  size="lg"
                />
                <span className="text-2xl" aria-hidden="true">💞</span>
                <PartnerAvatar
                  emoji={data.couple.partnerEmoji}
                  photoUrl={data.couple.partnerAvatarUrl}
                  alt={data.couple.partnerName}
                  color={data.couple.partnerColor}
                  size="lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3 tabular-nums">
                <div className="rounded-2xl bg-[var(--surface)]/80 border border-[var(--border)] p-3.5">
                  <p className="text-2xl font-extrabold font-heading">{data.couple.combinedMinutes}</p>
                  <p className="text-xs text-[var(--text-muted)]">min combinados</p>
                </div>
                <div className="rounded-2xl bg-[var(--surface)]/80 border border-[var(--border)] p-3.5">
                  <p className="text-2xl font-extrabold font-heading">{data.couple.combinedKcal}</p>
                  <p className="text-xs text-[var(--text-muted)]">kcal juntos</p>
                </div>
                <div className="rounded-2xl bg-[var(--surface)]/80 border border-[var(--border)] p-3.5">
                  <p className="text-2xl font-extrabold font-heading">{data.couple.togetherDays}</p>
                  <p className="text-xs text-[var(--text-muted)]">días coincidiendo</p>
                </div>
                <div className="rounded-2xl bg-[var(--surface)]/80 border border-[var(--border)] p-3.5">
                  <p className="text-2xl font-extrabold font-heading">
                    {data.couple.sharedStreakCurrent}
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">racha en pareja</p>
                </div>
              </div>
            </div>
          ) : null}

          {slideKey === 'recap' ? (
            <div className="space-y-4">
              <div className="text-center space-y-1">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
                  Resumen final
                </p>
                <h2 className="text-2xl font-extrabold font-heading">
                  {data.weekStart} → {data.weekEnd.slice(5)}
                </h2>
              </div>
              <div className="rounded-2xl bg-[var(--surface)]/85 border border-[var(--border)] p-4 space-y-2 text-sm tabular-nums">
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Días activos</span>
                  <span className="font-bold">{data.me.activeDays}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Tiempo total</span>
                  <span className="font-bold">{data.me.totalMinutes} min</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Kcal estimadas</span>
                  <span className="font-bold">{data.me.totalKcal} kcal</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Récords nuevos</span>
                  <span className="font-bold text-[var(--pr-gold)]">{data.me.prs.length}</span>
                </div>
                {data.couple ? (
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">En pareja</span>
                    <span className="font-bold">
                      {data.couple.combinedMinutes} min · 💞 {data.couple.sharedStreakCurrent}
                    </span>
                  </div>
                ) : null}
              </div>
              <div className="space-y-2">
                {data.isWeekend && !data.hasNextWeekSurvey ? (
                  <Link
                    href={`/encuesta?semana=${data.nextWeekStart}`}
                    className="min-h-[48px] w-full rounded-2xl bg-[var(--accent)] text-[var(--accent-fg)] font-bold inline-flex items-center justify-center text-sm"
                  >
                    Armar plan de la próxima semana →
                  </Link>
                ) : null}
                <Link
                  href="/progreso"
                  className="min-h-[44px] w-full rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] font-semibold inline-flex items-center justify-center text-sm"
                >
                  Volver a Progreso
                </Link>
              </div>
            </div>
          ) : null}
        </div>

        {/* Controles inferiores */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={clampedIdx === 0}
            onClick={prev}
            className="min-h-[44px] px-4 rounded-full bg-[var(--surface-2)] border border-[var(--border)] text-sm font-semibold disabled:opacity-30 cursor-pointer"
          >
            Anterior
          </button>
          <span className="text-xs text-[var(--text-muted)] tabular-nums">
            {clampedIdx + 1} / {totalSlides}
          </span>
          <button
            type="button"
            disabled={clampedIdx === totalSlides - 1}
            onClick={next}
            className="min-h-[44px] px-4 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-sm font-bold disabled:opacity-30 cursor-pointer"
          >
            Siguiente
          </button>
        </div>
      </section>
    </main>
  );
}
