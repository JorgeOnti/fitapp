'use client';

export interface HeatmapCellView {
  date: string;
  level: 0 | 1 | 2 | 3 | 4;
  minutes: number;
}

export function HeatmapGrid({
  cells,
  mode,
  onSelectDate,
}: {
  cells: HeatmapCellView[];
  mode: 'me' | 'partner' | 'together';
  onSelectDate?: (cell: HeatmapCellView) => void;
}) {
  const base = mode === 'partner' ? 'var(--partner-accent)' : 'var(--accent)';
  const levelBg =
    mode === 'together'
      ? [
          'var(--surface-2)',
          'color-mix(in srgb, var(--accent) 55%, var(--surface-2))',
          'linear-gradient(135deg, var(--accent), var(--partner-accent))',
          'linear-gradient(135deg, var(--accent), var(--partner-accent))',
          'linear-gradient(135deg, var(--accent), var(--partner-accent))',
        ]
      : [
          'var(--surface-2)',
          `color-mix(in srgb, ${base} 30%, var(--surface-2))`,
          `color-mix(in srgb, ${base} 55%, var(--surface-2))`,
          `color-mix(in srgb, ${base} 78%, var(--surface-2))`,
          `color-mix(in srgb, ${base} 100%, var(--surface-2))`,
        ];

  return (
    <div className="overflow-x-auto pb-2">
      <div
        className="grid grid-flow-col gap-1 w-max"
        style={{ gridTemplateRows: 'repeat(7, 12px)', contain: 'content' }}
        role="grid"
        aria-label="Mapa de calor anual"
      >
        {cells.map((cell) => (
          <button
            key={cell.date}
            type="button"
            title={`${cell.date}: ${cell.minutes} min`}
            aria-label={`${cell.date}: ${cell.minutes} minutos activos`}
            onClick={() => onSelectDate?.(cell)}
            className="w-3 h-3 rounded-[3px] cursor-pointer transition-transform active:scale-125"
            style={{ background: levelBg[cell.level] ?? 'var(--surface-2)' }}
          />
        ))}
      </div>
    </div>
  );
}
