'use client';

import { ChevronLeft, ChevronRight, Lock, Pencil } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { describePains } from '@/components/couple/PartnerDataRows';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { PrivacyLock } from '@/components/ui/PrivacyLock';
import { useToast } from '@/components/ui/Toast';
import { addDaysISO, isoDow } from '@/domain/dates';
import { proposeSharedDay, respondSharedDay } from '@/server/actions/plan';
import type { WeekPlanView } from '@/server/queries/plan';

const DOW_SHORT = ['', 'L', 'M', 'X', 'J', 'V', 'S', 'D'];

export function PlanViewClient({
  planView,
  today,
  myUserId,
  partnerId,
  partnerName,
}: {
  planView: WeekPlanView;
  today: string;
  myUserId: string;
  partnerId: string | null;
  partnerName: string | null;
}) {
  const isPastWeek = planView.weekEnd < today;
  const router = useRouter();
  const { showToast } = useToast();
  const prevWeek = addDaysISO(planView.weekStart, -7);
  const nextWeek = addDaysISO(planView.weekStart, 7);

  const pendingProposal = planView.sharedProposals.find((p) => p.status === 'proposed');

  return (
    <main className="space-y-4">
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Link
            href={`/plan/${prevWeek}`}
            aria-label="Semana anterior"
            className="min-w-[44px] min-h-[44px] rounded-full bg-[var(--surface-2)] inline-flex items-center justify-center"
          >
            <ChevronLeft className="w-5 h-5" aria-hidden="true" />
          </Link>
          <div className="text-center px-1">
            <h1 className="text-base font-extrabold font-heading">Semana</h1>
            <p className="text-xs text-[var(--text-muted)] tabular-nums">
              {planView.weekStart}
            </p>
          </div>
          <Link
            href={`/plan/${nextWeek}`}
            aria-label="Semana siguiente"
            className="min-w-[44px] min-h-[44px] rounded-full bg-[var(--surface-2)] inline-flex items-center justify-center"
          >
            <ChevronRight className="w-5 h-5" aria-hidden="true" />
          </Link>
        </div>

        {isPastWeek ? (
          <span className="min-h-[44px] px-3 rounded-full bg-[var(--surface-2)] border border-[var(--border)] inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Solo lectura</span>
          </span>
        ) : (
          <Link
            href={`/encuesta?semana=${planView.weekStart}`}
            prefetch={true}
            className="min-h-[44px] px-3.5 rounded-full bg-[var(--surface-2)] border border-[var(--border)] inline-flex items-center gap-1.5 text-sm font-semibold"
          >
            <Pencil className="w-4 h-4" aria-hidden="true" />
            <span>Encuesta</span>
          </Link>
        )}
      </header>

      {partnerId && partnerName ? (
        <div className="flex gap-2">
          <Link
            href={`/plan/${planView.weekStart}`}
            prefetch={true}
            className={`min-h-[44px] flex-1 rounded-full border inline-flex items-center justify-center text-sm font-bold ${
              planView.isOwnPlan
                ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-transparent'
                : 'bg-[var(--surface-2)] text-[var(--text)] border-[var(--border)]'
            }`}
          >
            Mi plan
          </Link>
          <Link
            href={`/plan/${planView.weekStart}?u=${partnerId}`}
            prefetch={true}
            className={`min-h-[44px] flex-1 rounded-full border inline-flex items-center justify-center text-sm font-bold ${
              !planView.isOwnPlan
                ? 'bg-[var(--partner-accent)] text-[#0F1115] border-transparent'
                : 'bg-[var(--surface-2)] text-[var(--text)] border-[var(--border)]'
            }`}
          >
            {partnerName}
          </Link>
        </div>
      ) : null}

      {!planView.isOwnPlan ? (
        <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)] px-1">
          <span>Molestias declaradas</span>
          {planView.pains.locked ? <PrivacyLock /> : (
            <span className="text-right">{describePains(planView.pains.data)}</span>
          )}
        </div>
      ) : null}

      {planView.isOwnPlan && pendingProposal && pendingProposal.proposed_by !== myUserId ? (
        <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--partner-accent)]/50 p-4 space-y-2.5">
          <p className="text-sm font-semibold">
            💞 {partnerName ?? 'Tu pareja'} propone entrenar juntos el {pendingProposal.date}
          </p>
          <div className="flex gap-2">
            <Chip
              variant="partner"
              selected
              onClick={() => {
                void respondSharedDay({ proposalId: pendingProposal.id, accept: true }).then(() =>
                  router.refresh()
                );
              }}
            >
              ¡Va!
            </Chip>
            <Chip
              onClick={() => {
                void respondSharedDay({ proposalId: pendingProposal.id, accept: false }).then(() =>
                  router.refresh()
                );
              }}
            >
              Ahora no
            </Chip>
          </div>
        </section>
      ) : planView.isOwnPlan && planView.sharedSuggestion ? (
        <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 flex items-center justify-between gap-2">
          <p className="text-sm font-medium">
            💞 Ambos pueden el {planView.sharedSuggestion.date}
          </p>
          <Chip
            variant="partner"
            selected
            onClick={() => {
              void proposeSharedDay(planView.sharedSuggestion!.date).then(() => {
                showToast({ message: 'Propuesta enviada 💞' });
                router.refresh();
              });
            }}
          >
            Entrenar juntos
          </Chip>
        </section>
      ) : null}

      {planView.days.length === 0 ? (
        <EmptyState
          emoji="🗓️"
          title="Sin plan esta semana"
          description="Responde la encuesta en 10 segundos para generar tu semana."
          action={
            <Link
              href={`/encuesta?semana=${planView.weekStart}`}
              className="min-h-[48px] px-5 rounded-2xl bg-[var(--accent)] text-[var(--accent-fg)] font-bold inline-flex items-center"
            >
              Ir a la encuesta
            </Link>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {planView.days.map((day) => {
            const dow = DOW_SHORT[isoDow(day.date)] ?? '';
            const dayNum = day.date.slice(8, 10);
            const isPast = day.date < today;
            const isOpenable = planView.isOwnPlan && (isPast || day.kind === 'fuerza');
            const cardBody = (
              <div className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-[var(--surface-2)] flex flex-col items-center justify-center shrink-0 tabular-nums">
                    <span className="text-[10px] font-bold text-[var(--text-muted)]">{dow}</span>
                    <span className="text-sm font-extrabold leading-none">{dayNum}</span>
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-sm truncate">
                      {day.kind === 'fuerza'
                        ? day.title ?? day.template ?? 'Fuerza'
                        : day.kind === 'deporte'
                          ? `${day.sport?.emoji ?? '⚽'} ${day.title ?? 'Deporte'}`
                          : '😌 Descanso'}
                      {day.isSharedAccepted ? ' 💞' : ''}
                    </p>
                    <p className="text-xs text-[var(--text-muted)] tabular-nums">
                      {day.kind === 'fuerza'
                        ? `${day.exercises.length} ejercicios · ~${day.estimated_minutes} min`
                        : day.kind === 'deporte'
                          ? 'Actividad fija'
                          : 'Recuperación'}
                      {day.cardioBlocks.length > 0 ? ` · + ${day.cardioBlocks.length} cardio` : ''}
                    </p>
                  </div>
                </div>
                {isOpenable ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isPast ? (
                      <span className="rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-muted)] inline-flex items-center gap-1">
                        <Lock className="w-3 h-3" aria-hidden="true" />
                        Ver
                      </span>
                    ) : null}
                    <ChevronRight className="w-5 h-5 text-[var(--text-muted)]" aria-hidden="true" />
                  </div>
                ) : null}
              </div>
            );

            return isOpenable ? (
              <Link
                key={day.id}
                href={`/plan/${planView.weekStart}/${day.date}/editar`}
                className="block"
              >
                {cardBody}
              </Link>
            ) : (
              <div key={day.id}>{cardBody}</div>
            );
          })}
        </div>
      )}
    </main>
  );
}
