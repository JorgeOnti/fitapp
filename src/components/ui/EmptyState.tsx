import type { ReactNode } from 'react';

export function EmptyState({
  emoji,
  title,
  description,
  action,
}: {
  emoji: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-6 text-center space-y-3">
      <div className="text-4xl" aria-hidden="true">
        {emoji}
      </div>
      <h3 className="text-base font-bold font-heading">{title}</h3>
      {description ? <p className="text-sm text-[var(--text-muted)]">{description}</p> : null}
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  );
}
