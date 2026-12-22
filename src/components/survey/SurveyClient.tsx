'use client';

import { ArrowRight, Plus, RotateCcw, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { TEMPLATE_TITLES } from '@/domain/generator/days';
import type { PriorityMuscle, SplitMode, TemplateId } from '@/domain/types';
import { BigButton } from '@/components/ui/BigButton';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Chip } from '@/components/ui/Chip';
import { ChipGroup } from '@/components/ui/ChipGroup';
import { useToast } from '@/components/ui/Toast';
import { createCustomSport } from '@/server/actions/plan';
import { repeatLastSurvey, submitSurvey } from '@/server/actions/survey';
import type { Database } from '@/types/database';

type Equipment = Database['public']['Enums']['equipment_level'];
type Focus = Database['public']['Enums']['training_focus'];
type PainZone = Database['public']['Enums']['pain_zone'];

const DOW_LABELS = [
  [1, 'L'],
  [2, 'M'],
  [3, 'X'],
  [4, 'J'],
  [5, 'V'],
  [6, 'S'],
  [7, 'D'],
] as const;

const DAY_OPTIONS: readonly [TemplateId, string][] = [
  ['PECHO-ESPALDA', TEMPLATE_TITLES['PECHO-ESPALDA']],
  ['TIRON', TEMPLATE_TITLES.TIRON],
  ['EMPUJE', TEMPLATE_TITLES.EMPUJE],
  ['PECHO-TRICEPS', TEMPLATE_TITLES['PECHO-TRICEPS']],
  ['ESPALDA-HOMBRO', TEMPLATE_TITLES['ESPALDA-HOMBRO']],
  ['HOMBRO-TRICEPS', TEMPLATE_TITLES['HOMBRO-TRICEPS']],
  ['HOMBRO-BRAZOS', TEMPLATE_TITLES['HOMBRO-BRAZOS']],
  ['BRAZOS', TEMPLATE_TITLES.BRAZOS],
  ['TORSO-A', 'Torso completo'],
  ['GLUTEO-CUAD', TEMPLATE_TITLES['GLUTEO-CUAD']],
  ['GLUTEO-FEMORAL', TEMPLATE_TITLES['GLUTEO-FEMORAL']],
  ['GLUTEO', TEMPLATE_TITLES.GLUTEO],
  ['PIERNA-A', 'Pierna completa'],
  ['FB-A', 'Full body'],
];
const DAY_LABEL = new Map<TemplateId, string>(DAY_OPTIONS);

const PRESETS: readonly { label: string; days: TemplateId[] }[] = [
  { label: '3 días: pecho+espalda · pierna · hombro+brazos', days: ['PECHO-ESPALDA', 'PIERNA-A', 'HOMBRO-BRAZOS'] },
  { label: '4 días con 2 de glúteo', days: ['PECHO-ESPALDA', 'GLUTEO-CUAD', 'HOMBRO-BRAZOS', 'GLUTEO-FEMORAL'] },
  { label: '5 días (más espalda)', days: ['TIRON', 'GLUTEO-CUAD', 'EMPUJE', 'GLUTEO-FEMORAL', 'FB-A'] },
  { label: 'Full body ×3', days: ['FB-A', 'FB-A', 'FB-A'] },
];

const PRIORITY_OPTIONS: readonly [PriorityMuscle, string][] = [
  ['gluteos', 'Glúteo'],
  ['espalda', 'Espalda'],
  ['pecho', 'Pecho'],
  ['hombros', 'Hombros'],
  ['brazos', 'Brazos'],
  ['cuadriceps', 'Cuádriceps'],
  ['femorales', 'Femoral'],
  ['core', 'Core'],
];

export interface SurveySportOption {
  id: string;
  name: string;
  emoji: string;
  impact: 'alto' | 'moderado' | 'bajo';
}

export function SurveyClient({
  weekStart,
  sportsCatalog,
  initial,
  preferenceCounts,
  midWeek,
}: {
  weekStart: string;
  sportsCatalog: SurveySportOption[];
  initial: {
    availableDays: number[];
    equipment: Equipment;
    durationMin: 30 | 45 | 60 | 75;
    sports: { sportId: string; days: number[] }[];
    focus: Focus;
    pains: PainZone[];
    splitMode: SplitMode;
    dayFocuses: TemplateId[];
    priorityMuscles: PriorityMuscle[];
  };
  preferenceCounts: { likes: number; dislikes: number };
  /** Si la semana ya empezó: cuántos entrenos lleva (para avisar que no se pierden). */
  midWeek: { doneCount: number } | null;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [sports, setSports] = useState(sportsCatalog);
  const [availableDays, setAvailableDays] = useState<number[]>(initial.availableDays);
  const [equipment, setEquipment] = useState<Equipment>(initial.equipment);
  const [durationMin, setDurationMin] = useState<30 | 45 | 60 | 75>(initial.durationMin);
  const [selectedSports, setSelectedSports] = useState<{ sportId: string; days: number[] }[]>(
    initial.sports
  );
  const [focus, setFocus] = useState<Focus>(initial.focus);
  const [pains, setPains] = useState<PainZone[]>(initial.pains);
  const [splitMode, setSplitMode] = useState<SplitMode>(initial.splitMode);
  const [dayFocuses, setDayFocuses] = useState<TemplateId[]>(initial.dayFocuses);
  const [priorities, setPriorities] = useState<PriorityMuscle[]>(initial.priorityMuscles);
  const [pending, setPending] = useState(false);

  const sportDays = new Set(selectedSports.flatMap((s) => s.days));
  const freeDays = availableDays.filter((d) => !sportDays.has(d)).length;
  const maxSessions = Math.max(0, Math.min(freeDays, 6 - sportDays.size));

  function togglePriority(m: PriorityMuscle) {
    setPriorities((prev) => (prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]));
  }

  const [newSportOpen, setNewSportOpen] = useState(false);
  const [newSportName, setNewSportName] = useState('');
  const [newSportEmoji, setNewSportEmoji] = useState('🏅');
  const [newSportImpact, setNewSportImpact] = useState<'alto' | 'moderado' | 'bajo'>('moderado');

  function toggleDay(dow: number) {
    setAvailableDays((prev) =>
      prev.includes(dow)
        ? prev.length > 1
          ? prev.filter((d) => d !== dow)
          : prev
        : [...prev, dow].sort((a, b) => a - b)
    );
  }

  function toggleSport(sportId: string) {
    setSelectedSports((prev) => {
      const exists = prev.find((s) => s.sportId === sportId);
      if (exists) return prev.filter((s) => s.sportId !== sportId);
      return [...prev, { sportId, days: [2] }];
    });
  }

  function toggleSportDay(sportId: string, dow: number) {
    setSelectedSports((prev) =>
      prev.map((s) => {
        if (s.sportId !== sportId) return s;
        const has = s.days.includes(dow);
        if (has && s.days.length <= 1) return s;
        return {
          ...s,
          days: has ? s.days.filter((d) => d !== dow) : [...s.days, dow].sort((a, b) => a - b),
        };
      })
    );
  }

  function togglePain(zone: PainZone | 'ninguna') {
    if (zone === 'ninguna') {
      setPains([]);
      return;
    }
    setPains((prev) => (prev.includes(zone) ? prev.filter((z) => z !== zone) : [...prev, zone]));
  }

  async function handleRepeat() {
    setPending(true);
    const res = await repeatLastSurvey(weekStart);
    setPending(false);
    if (res.ok) {
      router.push(`/plan/${weekStart}`);
      router.refresh();
    } else {
      showToast({ message: res.error.message });
    }
  }

  async function handleSubmit() {
    setPending(true);
    const res = await submitSurvey({
      weekStart,
      availableDays,
      equipment,
      durationMin,
      sports: selectedSports,
      focus,
      pains,
      splitMode: splitMode === 'custom' && dayFocuses.length > 0 ? 'custom' : 'auto',
      dayFocuses,
      priorityMuscles: priorities,
    });
    setPending(false);
    if (res.ok) {
      if (res.data.message) showToast({ message: res.data.message, durationMs: 7000 });
      router.push(`/plan/${weekStart}`);
      router.refresh();
    } else {
      showToast({ message: res.error.message });
    }
  }

  async function handleCreateSport() {
    if (!newSportName.trim()) return;
    const res = await createCustomSport({
      name: newSportName.trim(),
      emoji: newSportEmoji,
      impact: newSportImpact,
    });
    if (res.ok) {
      const created: SurveySportOption = {
        id: res.data.sportId,
        name: newSportName.trim(),
        emoji: newSportEmoji,
        impact: newSportImpact,
      };
      setSports((prev) => [...prev, created]);
      setSelectedSports((prev) => [...prev, { sportId: created.id, days: [2] }]);
      setNewSportName('');
      setNewSportOpen(false);
    } else {
      showToast({ message: res.error.message });
    }
  }

  return (
    <main className="space-y-4">
      <header className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold font-heading">Encuesta semanal</h1>
          <p className="text-xs text-[var(--text-muted)]">Semana del {weekStart}</p>
        </div>
        <Chip onClick={() => void handleRepeat()} disabled={pending}>
          <RotateCcw className="w-4 h-4 inline mr-1" aria-hidden="true" />
          Repetir
        </Chip>
      </header>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-2.5">
        <h2 className="text-sm font-bold">Días disponibles</h2>
        <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Días disponibles">
          {DOW_LABELS.map(([dow, lbl]) => (
            <Chip
              key={dow}
              selected={availableDays.includes(dow)}
              showCheck={false}
              onClick={() => toggleDay(dow)}
              className="px-0 w-full"
            >
              {lbl}
            </Chip>
          ))}
        </div>
      </section>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-2.5">
        <h2 className="text-sm font-bold">Equipo o lugar</h2>
        <ChipGroup role="radiogroup" label="Equipo o lugar">
          {([
            ['gym', 'Gym completo'],
            ['mancuernas_ligas', 'Mancuernas/ligas'],
            ['casa', 'Casa sin equipo'],
          ] as const).map(([val, lbl]) => (
            <Chip key={val} radio selected={equipment === val} onClick={() => setEquipment(val)}>
              {lbl}
            </Chip>
          ))}
        </ChipGroup>
      </section>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-2.5">
        <h2 className="text-sm font-bold">Duración por sesión</h2>
        <ChipGroup role="radiogroup" label="Duración por sesión">
          {([
            [30, '30 min'],
            [45, '45 min'],
            [60, '60 min'],
            [75, '+60 min'],
          ] as const).map(([val, lbl]) => (
            <Chip key={val} radio selected={durationMin === val} onClick={() => setDurationMin(val)}>
              {lbl}
            </Chip>
          ))}
        </ChipGroup>
      </section>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
        <h2 className="text-sm font-bold">Deportes o clases fijas</h2>
        <ChipGroup label="Deportes o clases">
          {sports.map((sp) => (
            <Chip
              key={sp.id}
              selected={selectedSports.some((s) => s.sportId === sp.id)}
              onClick={() => toggleSport(sp.id)}
            >
              {sp.emoji} {sp.name}
            </Chip>
          ))}
          <Chip showCheck={false} onClick={() => setNewSportOpen(true)}>
            <Plus className="w-4 h-4 inline" aria-hidden="true" />
          </Chip>
        </ChipGroup>
        {selectedSports.map((sel) => {
          const sp = sports.find((s) => s.id === sel.sportId);
          return (
            <div key={sel.sportId} className="space-y-1.5 pt-1">
              <p className="text-xs text-[var(--text-muted)]">
                {sp?.emoji} {sp?.name}: ¿qué días?
              </p>
              <div className="grid grid-cols-7 gap-1">
                {DOW_LABELS.map(([dow, lbl]) => (
                  <Chip
                    key={dow}
                    selected={sel.days.includes(dow)}
                    showCheck={false}
                    onClick={() => toggleSportDay(sel.sportId, dow)}
                    className="px-0 w-full text-xs"
                  >
                    {lbl}
                  </Chip>
                ))}
              </div>
            </div>
          );
        })}
      </section>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-2.5">
        <h2 className="text-sm font-bold">Enfoque de la semana</h2>
        <ChipGroup role="radiogroup" label="Enfoque">
          {([
            ['fuerza', 'Fuerza'],
            ['hipertrofia', 'Hipertrofia'],
            ['mantenerme', 'Mantenerme'],
            ['ligera', 'Ligera'],
          ] as const).map(([val, lbl]) => (
            <Chip key={val} radio selected={focus === val} onClick={() => setFocus(val)}>
              {lbl}
            </Chip>
          ))}
        </ChipGroup>
      </section>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-2.5">
        <h2 className="text-sm font-bold">Zonas a evitar / molestias</h2>
        <ChipGroup label="Molestias">
          <Chip selected={pains.length === 0} onClick={() => togglePain('ninguna')}>
            Ninguna
          </Chip>
          {([
            ['rodillas', 'Rodillas'],
            ['espalda_baja', 'Espalda baja'],
            ['hombros', 'Hombros'],
            ['munecas', 'Muñecas'],
          ] as const).map(([val, lbl]) => (
            <Chip key={val} selected={pains.includes(val)} onClick={() => togglePain(val)}>
              {lbl}
            </Chip>
          ))}
        </ChipGroup>
      </section>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
        <div>
          <h2 className="text-sm font-bold">¿Qué toca cada día?</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Elige tú los grupos musculares o deja que la app arme la división.
          </p>
        </div>
        <ChipGroup role="radiogroup" label="División de la semana">
          <Chip radio selected={splitMode === 'auto'} onClick={() => setSplitMode('auto')}>
            Automático
          </Chip>
          <Chip radio selected={splitMode === 'custom'} onClick={() => setSplitMode('custom')}>
            Yo elijo por grupo muscular
          </Chip>
        </ChipGroup>

        {splitMode === 'custom' ? (
          <div className="space-y-3">
            {dayFocuses.length > 0 ? (
              <ol className="space-y-1.5" aria-label="Días de entreno elegidos">
                {dayFocuses.map((t, idx) => (
                  <li
                    key={`${t}-${idx}`}
                    className={`rounded-2xl border px-3 py-2 flex items-center justify-between gap-2 ${
                      idx < maxSessions
                        ? 'bg-[var(--surface-2)] border-[var(--border)]'
                        : 'bg-[var(--warning)]/10 border-[var(--warning)]/40'
                    }`}
                  >
                    <span className="text-sm font-semibold">
                      <span className="text-[var(--text-muted)] tabular-nums mr-2">Día {idx + 1}</span>
                      {DAY_LABEL.get(t) ?? t}
                    </span>
                    <button
                      type="button"
                      aria-label={`Quitar ${DAY_LABEL.get(t) ?? t}`}
                      onClick={() => setDayFocuses((prev) => prev.filter((_, i) => i !== idx))}
                      className="min-w-[40px] min-h-[40px] rounded-full bg-[var(--surface)] text-[var(--text-muted)] inline-flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-xs text-[var(--text-muted)]">Toca los días en el orden que quieres hacerlos.</p>
            )}
            {dayFocuses.length > maxSessions ? (
              <p className="text-xs font-semibold text-[var(--warning)]">
                Solo caben {maxSessions} entrenos con tus días disponibles (dejamos al menos 1 de descanso); los
                marcados en amarillo no se programarán.
              </p>
            ) : null}
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[var(--text-muted)]">Agregar día</p>
              <ChipGroup label="Tipos de día">
                {DAY_OPTIONS.map(([t, label]) => (
                  <Chip
                    key={t}
                    showCheck={false}
                    disabled={dayFocuses.length >= 7}
                    onClick={() => setDayFocuses((prev) => [...prev, t])}
                  >
                    + {label}
                  </Chip>
                ))}
              </ChipGroup>
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[var(--text-muted)]">Ideas rápidas</p>
              <div className="flex flex-col gap-1.5">
                {PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setDayFocuses(preset.days)}
                    className="min-h-[44px] rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] px-3 text-left text-sm cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">
              La app acomoda estos días en tus días disponibles en ese orden, separando los días de pierna/glúteo
              cuando se puede. Si repites Full body, Torso o Pierna, alterna variantes A/B/C.
            </p>
          </div>
        ) : null}
      </section>

      <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-2.5">
        <div>
          <h2 className="text-sm font-bold">Músculos prioritarios</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Les damos más ejercicios y series cuando ese día los trabaja (ideal 1–3).
          </p>
        </div>
        <ChipGroup label="Músculos prioritarios">
          {PRIORITY_OPTIONS.map(([m, label]) => (
            <Chip key={m} selected={priorities.includes(m)} onClick={() => togglePriority(m)}>
              {label}
            </Chip>
          ))}
        </ChipGroup>
      </section>

      <Link
        href="/ajustes/gustos"
        className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 flex items-center justify-between gap-3"
      >
        <div className="min-w-0">
          <p className="text-sm font-bold">👍 Mis ejercicios favoritos</p>
          <p className="text-xs text-[var(--text-muted)]">
            {preferenceCounts.likes + preferenceCounts.dislikes === 0
              ? 'Dinos cuáles te gustan y cuáles no, por grupo muscular.'
              : `${preferenceCounts.likes} me gustan · ${preferenceCounts.dislikes} no me gustan`}
          </p>
        </div>
        <ArrowRight className="w-5 h-5 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
      </Link>

      {midWeek ? (
        <div className="rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] px-4 py-3 text-xs text-[var(--text-muted)]">
          🔒 La semana ya empezó: solo se cambia <strong className="text-[var(--text)]">de hoy en adelante</strong>.
          {midWeek.doneCount > 0
            ? ` Tus ${midWeek.doneCount} ${midWeek.doneCount === 1 ? 'entreno' : 'entrenos'} de esta semana se conservan y el plan nuevo los complementa (no repite lo que ya hiciste).`
            : ' Los días pasados se conservan tal cual.'}
        </div>
      ) : null}

      <BigButton disabled={pending} onClick={() => void handleSubmit()}>
        {pending ? 'Generando…' : 'Generar mi semana ✨'}
      </BigButton>

      <BottomSheet open={newSportOpen} onClose={() => setNewSportOpen(false)} title="Nuevo deporte o clase">
        <div className="space-y-4">
          <input
            type="text"
            maxLength={30}
            value={newSportName}
            onChange={(e) => setNewSportName(e.target.value)}
            placeholder="Ej. Pádel, Natación…"
            className="w-full min-h-[48px] rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] px-4"
          />
          <ChipGroup role="radiogroup" label="Impacto">
            {(['bajo', 'moderado', 'alto'] as const).map((imp) => (
              <Chip key={imp} radio selected={newSportImpact === imp} onClick={() => setNewSportImpact(imp)}>
                {imp}
              </Chip>
            ))}
          </ChipGroup>
          <ChipGroup role="radiogroup" label="Emoji">
            {['🏅', '🎾', '🏊', '🚴', '🥊', '🧗', '💃'].map((em) => (
              <Chip key={em} radio selected={newSportEmoji === em} showCheck={false} onClick={() => setNewSportEmoji(em)}>
                {em}
              </Chip>
            ))}
          </ChipGroup>
          <BigButton onClick={() => void handleCreateSport()}>Guardar deporte</BigButton>
        </div>
      </BottomSheet>
    </main>
  );
}
