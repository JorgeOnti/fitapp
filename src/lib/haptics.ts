'use client';

export function vibrate(pattern: number | number[] = 30): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Ignore unsupported devices.
  }
}

type AudioCtor = typeof AudioContext;
let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (audioCtx) return audioCtx;
  const Ctor: AudioCtor | undefined =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    audioCtx = new Ctor();
  } catch {
    audioCtx = null;
  }
  return audioCtx;
}

/**
 * Los navegadores (sobre todo iOS) solo permiten sonido si el audio se "desbloquea" con un
 * toque del usuario. Se llama al tocar ✓ para que el aviso al final del descanso sí suene.
 */
export function unlockAudio(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
  try {
    const buffer = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    src.start(0);
  } catch {
    // ignore
  }
}

function beep(ctx: AudioContext, startAt: number, freq: number, durationS: number, volume: number) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.exponentialRampToValueAtTime(volume, startAt + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + durationS);
  osc.connect(gain).connect(ctx.destination);
  osc.start(startAt);
  osc.stop(startAt + durationS + 0.05);
}

/** Aviso corto: quedan pocos segundos de descanso. */
export function playRestWarning(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
  beep(ctx, ctx.currentTime + 0.01, 660, 0.18, 0.25);
}

/** Fin del descanso: tres tonos ascendentes (con respaldo en el mp3 si no hay Web Audio). */
export function playRestChime(): void {
  const ctx = getAudioContext();
  if (ctx) {
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    const t = ctx.currentTime + 0.01;
    beep(ctx, t, 784, 0.22, 0.4);
    beep(ctx, t + 0.28, 988, 0.22, 0.4);
    beep(ctx, t + 0.56, 1319, 0.4, 0.45);
    return;
  }
  if (typeof window === 'undefined') return;
  try {
    const audio = new Audio('/sounds/rest-done.mp3');
    void audio.play().catch(() => {});
  } catch {
    // Ignore autoplay blocks.
  }
}