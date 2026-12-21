export function StreakFlame({
  count,
  shared = false,
  className = '',
}: {
  count: number;
  shared?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-bold tabular-nums ${
        shared
          ? 'text-[#0F1115]'
          : 'bg-[var(--surface-2)] text-[var(--text)] border border-[var(--border)]'
      } ${className}`}
      style={
        shared
          ? {
              background: 'linear-gradient(135deg, var(--accent), var(--partner-accent))',
            }
          : undefined
      }
    >
      <span className={count > 0 ? 'animate-flame inline-block' : 'inline-block'} aria-hidden="true">
        {shared ? '💞' : '🔥'}
      </span>
      <span>{count}</span>
    </span>
  );
}
