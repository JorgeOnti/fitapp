'use client';

import { Chip } from './Chip';
import { ChipGroup } from './ChipGroup';

export interface EffortSliderProps {
  value: number; // 1..10
  onChange: (value: number) => void;
  className?: string;
}

const PRESETS = [
  { label: 'Suave', value: 3 },
  { label: 'Medio', value: 6 },
  { label: 'Duro', value: 9 },
] as const;

export function EffortSlider({ value, onChange, className = '' }: EffortSliderProps) {
  return (
    <div className={`space-y-3 ${className}`}>
      <ChipGroup label="Esfuerzo rápido" role="radiogroup">
        {PRESETS.map((p) => {
          const isSelected =
            (p.value === 3 && value <= 4) ||
            (p.value === 6 && value >= 5 && value <= 7) ||
            (p.value === 9 && value >= 8);
          return (
            <Chip
              key={p.label}
              radio
              selected={isSelected}
              onClick={() => onChange(p.value)}
            >
              {p.label}
            </Chip>
          );
        })}
      </ChipGroup>
      <div className="flex items-center gap-3">
        <span className="text-xs text-[var(--text-muted)] tabular-nums">1</span>
        <input
          type="range"
          min={1}
          max={10}
          step={1}
          value={value}
          aria-label="Nivel de esfuerzo"
          onChange={(e) => onChange(Number(e.target.value))}
          className="flex-1 h-2 rounded-full accent-[var(--accent)] cursor-pointer"
        />
        <span className="text-sm font-bold tabular-nums min-w-[24px] text-right">{value}</span>
      </div>
    </div>
  );
}
