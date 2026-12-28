'use client';

import { useState } from 'react';

const ACCENT_HEX: Record<string, string> = {
  coral: '#ff6b6b',
  ambar: '#ffb020',
  menta: '#2ed3a0',
  cielo: '#4da3ff',
  lavanda: '#a78bfa',
  rosa: '#ff5fa2',
};

function AvatarImage({ src, alt, onError }: { src: string; alt: string; onError: () => void }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} onError={onError} className="w-full h-full object-cover" />;
}

export function PartnerAvatar({
  emoji,
  photoUrl = null,
  alt = '',
  color = 'coral',
  size = 'md',
  className = '',
}: {
  emoji: string;
  photoUrl?: string | null;
  alt?: string;
  color?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const dim =
    size === 'sm' ? 'w-8 h-8 text-base' : size === 'lg' ? 'w-14 h-14 text-3xl' : 'w-10 h-10 text-xl';
  const ring = ACCENT_HEX[color] ?? '#ff6b6b';
  const showPhoto = Boolean(photoUrl && failedSrc !== photoUrl);
  return (
    <span
      className={`inline-flex items-center justify-center overflow-hidden rounded-full bg-[var(--surface-2)] shrink-0 ${dim} ${className}`}
      style={{ boxShadow: `0 0 0 2px ${ring}` }}
      aria-hidden={alt ? undefined : 'true'}
    >
      {showPhoto && photoUrl ? (
        <AvatarImage key={photoUrl} src={photoUrl} alt={alt} onError={() => setFailedSrc(photoUrl)} />
      ) : (
        emoji
      )}
    </span>
  );
}
