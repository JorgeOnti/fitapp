'use client';

const CONFETTI_COLORS = ['#ff6b6b', '#2ed3a0', '#ffd166', '#4da3ff', '#a78bfa', '#ff5fa2'];

export function Confetti({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden" aria-hidden="true">
      {Array.from({ length: 24 }, (_, idx) => (
        <span
          key={idx}
          className="absolute top-0 w-2.5 h-2.5 rounded-sm animate-confetti"
          style={{
            left: `${(idx * 4.3) % 100}%`,
            backgroundColor: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
            animationDelay: `${(idx % 6) * 0.12}s`,
          }}
        />
      ))}
    </div>
  );
}
