'use client';

import { Plus, RotateCcw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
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
  };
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
  const [pending, setPending] = useState(false);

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
    });
    setPending(false);
    if (res.ok) {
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
