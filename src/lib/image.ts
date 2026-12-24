'use client';

/**
 * Re-codifica la imagen mediante <canvas> limitando el lado mayor a `maxSide` px
 * y exportando en JPEG. Esto reduce el tamaño (< 2 MB) y elimina los metadatos EXIF (GPS).
 */
export async function compressWorkoutImage(
  file: Blob | File,
  maxSide = 1600,
  quality = 0.84
): Promise<Blob> {
  let width: number;
  let height: number;
  let draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  let cleanup: () => void = () => {};

  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    width = bitmap.width;
    height = bitmap.height;
    draw = (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h);
    cleanup = () => bitmap.close();
  } else {
    const url = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo leer la imagen.'));
      el.src = url;
    });
    width = img.naturalWidth || img.width;
    height = img.naturalHeight || img.height;
    draw = (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h);
    cleanup = () => URL.revokeObjectURL(url);
  }

  let cleaned = false;
  const releaseSource = () => {
    if (!cleaned) {
      cleaned = true;
      cleanup();
    }
  };
  let canvas: HTMLCanvasElement | null = null;

  try {
    const longest = Math.max(width, height);
    const scale = longest > maxSide ? maxSide / longest : 1;
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas no disponible.');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    draw(ctx, targetW, targetH);
    releaseSource();

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas!.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('No se pudo comprimir la foto.'))),
        'image/jpeg',
        quality
      );
    });
    return blob;
  } finally {
    releaseSource();
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}
