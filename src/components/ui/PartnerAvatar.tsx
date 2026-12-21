const ACCENT_HEX: Record<string, string> = {
  coral: '#ff6b6b',
  ambar: '#ffb020',
  menta: '#2ed3a0',
  cielo: '#4da3ff',
  lavanda: '#a78bfa',
  rosa: '#ff5fa2',
};

export function PartnerAvatar({
  emoji,
  color = 'coral',
  size = 'md',
  className = '',
}: {
  emoji: string;
  color?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const dim =
    size === 'sm' ? 'w-8 h-8 text-base' : size === 'lg' ? 'w-14 h-14 text-3xl' : 'w-10 h-10 text-xl';
  const ring = ACCENT_HEX[color] ?? '#ff6b6b';
  return (
    <span
      className={`inline-flex items-center justify-center rounded-full bg-[var(--surface-2)] shrink-0 ${dim} ${className}`}
      style={{ boxShadow: `0 0 0 2px ${ring}` }}
      aria-hidden="true"
    >
      {emoji}
    </span>
  );
}
