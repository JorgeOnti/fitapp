'use client';

export function vibrate(_pattern: number | number[] = 30): void {
  // iOS Safari no implementa navigator.vibrate; no-op O(1).
  void _pattern;
}

type AudioCtor = typeof AudioContext;
let audioCtx: AudioContext | null = null;
let audioUnlocked = false;
let silentBuffer: AudioBuffer | null = null;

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

function ensureRunning(ctx: AudioContext): void {
  if (ctx.state !== 'running') {
    void ctx.resume().catch(() => {});
  }
}

/**
 * Los navegadores (sobre todo iOS) solo permiten sonido si el audio se "desbloquea" con un
 * toque del usuario. Se ejecuta una sola vez cuando aún no está activo.
 */
export function unlockAudio(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (audioUnlocked && ctx.state === 'running') return;
  ensureRunning(ctx);
  try {
    if (!silentBuffer) silentBuffer = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = silentBuffer;
    src.connect(ctx.destination);
    src.onended = () => {
      src.disconnect();
    };
    src.start(0);
    audioUnlocked = true;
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
  osc.onended = () => {
    osc.disconnect();
    gain.disconnect();
  };
  osc.start(startAt);
  osc.stop(startAt + durationS + 0.05);
}

/** Pulso sutil para cuenta regresiva (3-2-1) y últimos segundos de un ejercicio por tiempo. */
export function playTimerTick(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  ensureRunning(ctx);
  beep(ctx, ctx.currentTime + 0.01, 520, 0.08, 0.18);
}

/** Señal doble al arrancar un ejercicio por tiempo. */
export function playTimerGo(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  ensureRunning(ctx);
  const t = ctx.currentTime + 0.01;
  beep(ctx, t, 880, 0.12, 0.32);
  beep(ctx, t + 0.14, 1175, 0.22, 0.32);
}

/** Melodía propia de FitApp cuando llega una notificación con la app abierta. */
export function playPushChime(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  ensureRunning(ctx);
  const t = ctx.currentTime + 0.01;
  beep(ctx, t, 587, 0.12, 0.28);
  beep(ctx, t + 0.13, 880, 0.18, 0.28);
  beep(ctx, t + 0.31, 1047, 0.26, 0.28);
}

/** Aviso corto: quedan pocos segundos de descanso. */
export function playRestWarning(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  ensureRunning(ctx);
  beep(ctx, ctx.currentTime + 0.01, 660, 0.18, 0.25);
}

/** Fin del descanso: tres tonos ascendentes (con respaldo en el mp3 si no hay Web Audio). */
export function playRestChime(): void {
  const ctx = getAudioContext();
  if (ctx) {
    ensureRunning(ctx);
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