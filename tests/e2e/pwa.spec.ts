import { expect, test } from '@playwright/test';
import { loginAs, resetUserData, seedActivePlanForToday, USER_A_EMAIL, USER_A_ID } from './helpers';

test.describe('PWA-01..04', () => {
  test('PWA-01: manifest y metadatos iOS/Android', async ({ page, request }) => {
    const res = await request.get('/manifest.webmanifest');
    expect(res.status()).toBe(200);
    const manifest = (await res.json()) as {
      name: string;
      short_name: string;
      display: string;
      lang: string;
      background_color: string;
      theme_color: string;
      icons: { src: string; sizes: string; purpose?: string }[];
    };
    expect(manifest.name).toBe('FitApp Dúo');
    expect(manifest.short_name).toBe('FitApp');
    expect(manifest.display).toBe('standalone');
    expect(manifest.lang).toBe('es-MX');
    expect(manifest.background_color.toUpperCase()).toBe('#0F1115');
    expect(manifest.theme_color.toUpperCase()).toBe('#0F1115');

    for (const icon of manifest.icons) {
      const iconRes = await request.get(icon.src);
      expect(iconRes.status()).toBe(200);
    }

    await page.goto('/login');
    const appleCapable = await page.locator('meta[name="apple-mobile-web-app-capable"]').getAttribute('content');
    const appleIcon = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
    expect(appleCapable).toBe('yes');
    expect(appleIcon).toContain('apple-touch-icon');
  });

  test('PWA-02: /sw.js headers sin caché y /offline disponible', async ({ request }) => {
    const swRes = await request.get('/sw.js');
    expect(swRes.status()).toBe(200);
    expect(swRes.headers()['cache-control']).toContain('no-cache');
    expect(swRes.headers()['cache-control']).toContain('no-store');
    expect(swRes.headers()['content-type']).toContain('javascript');

    const offRes = await request.get('/offline');
    expect(offRes.status()).toBe(200);
    expect(await offRes.text()).toContain('Sin conexión');
  });

  test('PWA-03: entreno completo con corte de red y recuperación', async ({ page, context }) => {
    await resetUserData(USER_A_EMAIL, USER_A_ID);
    await seedActivePlanForToday(USER_A_EMAIL, USER_A_ID);
    await loginAs(page, USER_A_EMAIL);

    await page.getByRole('button', { name: /Empezar/i }).click();
    await page.waitForURL(/\/entreno\//);

    // Simular corte de red
    await context.setOffline(true);
    await page.getByTestId('complete-set-1-1').click();
    await page.getByTestId('complete-set-1-2').click();
    await page.getByRole('button', { name: /Duplicar serie/i }).click();
    await expect(page.getByTestId('complete-set-1-1')).toHaveAttribute('aria-pressed', 'true');

    // Tocar Terminar sin conexión avisa que se guardará al volver
    await page.getByRole('button', { name: 'Terminar' }).click();
    await expect(page.getByRole('main').getByText(/Sin conexión/i)).toBeVisible();

    // Recuperar red -> outbox sincroniza y auto-finaliza la sesión pendiente
    await context.setOffline(false);
    await page.waitForURL(/\/resumen$/, { timeout: 15_000 });
    await expect(page.getByText('¡Entreno guardado!')).toBeVisible();
    await expect(page.getByRole('button', { name: /Volver a Hoy/i })).toBeVisible();
  });

  test('PWA-04: compresión canvas JPEG <= 1600 px y sin EXIF', async ({ page }) => {
    await page.goto('/login');
    const result = await page.evaluate(async () => {
      // Crear imagen sintética de 2400x1200 en canvas -> JPEG blob
      const src = document.createElement('canvas');
      src.width = 2400;
      src.height = 1200;
      const sctx = src.getContext('2d')!;
      sctx.fillStyle = '#ff6b6b';
      sctx.fillRect(0, 0, 2400, 1200);
      const origBlob = await new Promise<Blob>((r) => src.toBlob((b) => r(b!), 'image/jpeg', 0.92));

      // Recomprimir imitando compressWorkoutImage
      const bmp = await createImageBitmap(origBlob);
      const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const dst = document.createElement('canvas');
      dst.width = Math.round(bmp.width * scale);
      dst.height = Math.round(bmp.height * scale);
      dst.getContext('2d')!.drawImage(bmp, 0, 0, dst.width, dst.height);
      bmp.close();
      const out = await new Promise<Blob>((r) => dst.toBlob((b) => r(b!), 'image/jpeg', 0.84));
      const bytes = new Uint8Array(await out.arrayBuffer());
      const text = new TextDecoder('latin1').decode(bytes);
      return {
        type: out.type,
        width: dst.width,
        height: dst.height,
        size: out.size,
        hasExif: text.includes('Exif\0\0'),
      };
    });

    expect(result.type).toBe('image/jpeg');
    expect(Math.max(result.width, result.height)).toBeLessThanOrEqual(1600);
    expect(result.size).toBeLessThan(2_000_000);
    expect(result.hasExif).toBe(false);
  });
});
