'use client';

export function vibrate(pattern: number | number[] = 30): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Ignore unsupported devices.
  }
}

export function playRestChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const audio = new Audio('/sounds/rest-done.mp3');
    void audio.play().catch(() => {});
  } catch {
    // Ignore autoplay blocks.
  }
}
