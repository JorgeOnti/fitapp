import { expect, test } from '@playwright/test';
import {
  getTestSupabase,
  loginAs,
  resetUserData,
  seedActivePlanForToday,
  TEST_PW,
  USER_A_EMAIL,
  USER_A_ID,
  USER_B_EMAIL,
  USER_B_ID,
} from './helpers';

test.describe('UX-TOUCH-01..12 presupuestos de toques', () => {
  test('UX-TOUCH-01 & 03 & 08 & 11 & 12 en Hoy', async ({ page }) => {
    await resetUserData(USER_A_EMAIL, USER_A_ID);
    await resetUserData(USER_B_EMAIL, USER_B_ID);

    // Sembrar peso previo para probar UX-TOUCH-08 (1 toque)
    const clientA = getTestSupabase();
    await clientA.auth.signInWithPassword({ email: USER_A_EMAIL, password: TEST_PW });
    await clientA.from('body_weights').insert({
      user_id: USER_A_ID,
      date: '2026-12-01',
      weight_kg: 72,
      input_value: 72,
      input_unit: 'kg',
    });
    await clientA.auth.signOut();

    await seedActivePlanForToday(USER_A_EMAIL, USER_A_ID);
    await loginAs(page, USER_A_EMAIL);

    // UX-TOUCH-03: 5 toques en check-in diario
    await page.getByRole('radio', { name: 'Normal' }).click();
    await page.getByRole('radio', { name: '7-8h' }).click();
    await page.getByRole('radio', { name: 'Fresco' }).click();
    await page.getByRole('button', { name: '+500 ml' }).click();
    await page.getByRole('radio', { name: 'En meta' }).click();
    await expect(page.getByLabel('Completado 5 de 5')).toBeVisible();

    // UX-TOUCH-08: 1 toque pesaje rápido
    await page.getByRole('button', { name: 'Igual que la última' }).click();
    await expect(page.getByText(/Peso registrado/i)).toBeVisible();

    // UX-TOUCH-11: 1 toque empujón (deshacer evita consumir límite diario)
    await page.getByRole('button', { name: /Empujón/i }).click();
    await expect(page.getByText(/Empujón enviado/i)).toBeVisible();
    await page.getByRole('button', { name: 'Deshacer' }).click();

    // UX-TOUCH-12: 1 toque comodín hoy
    await page.getByRole('button', { name: /Off/i }).click();
    await expect(page.getByText('🛋️ Día off')).toBeVisible();
  });

  test('UX-TOUCH-04, 05 & 09: serie ghost (1 toque), duplicar (1 toque) y terminar (2 toques)', async ({ page }) => {
    await resetUserData(USER_A_EMAIL, USER_A_ID);
    await seedActivePlanForToday(USER_A_EMAIL, USER_A_ID);
    await loginAs(page, USER_A_EMAIL);

    await page.getByRole('button', { name: /Empezar/i }).click();
    await page.waitForURL(/\/entreno\//);

    // UX-TOUCH-04: 1 toque en ✓
    await page.getByTestId('complete-set-1-1').click();
    await expect(page.getByTestId('complete-set-1-1')).toHaveAttribute('aria-pressed', 'true');

    // UX-TOUCH-05: 1 toque en Duplicar serie
    await page.getByRole('button', { name: /Duplicar serie/i }).click();
    await expect(page.getByTestId('complete-set-1-4')).toBeVisible();

    // UX-TOUCH-09: 2 toques para terminar (Terminar -> Listo)
    await page.getByRole('button', { name: 'Terminar' }).click();
    await page.waitForURL(/\/resumen$/);
    await page.getByRole('button', { name: 'Listo' }).click();
    await expect(page.getByText('¡Entreno guardado!')).toBeVisible();
  });

  test('UX-TOUCH-01 & 02: repetir encuesta y generar semana', async ({ page }) => {
    await resetUserData(USER_A_EMAIL, USER_A_ID);
    await loginAs(page, USER_A_EMAIL);

    // UX-TOUCH-01: 1 toque desde Hoy -> Plan
    await page.getByRole('button', { name: /Repetir semana pasada/i }).click();
    await page.waitForURL(/\/plan/);

    // UX-TOUCH-02: encuesta <= 6 toques
    await page.goto('/encuesta');
    await page.getByRole('radio', { name: 'Fuerza' }).click();
    await page.getByRole('button', { name: /Generar mi semana/i }).click();
    await page.waitForURL(/\/plan/);
  });

  test('UX-TOUCH-06 & 07: registrar deporte y cardio', async ({ page }) => {
    await resetUserData(USER_A_EMAIL, USER_A_ID);
    await loginAs(page, USER_A_EMAIL);

    await page.goto('/registrar/deporte');
    await page.getByRole('radio', { name: '60 min' }).click();
    await page.getByRole('button', { name: 'Guardar' }).click();
    await page.waitForURL(/\/$/);

    await page.goto('/registrar/cardio');
    await page.getByRole('radio', { name: /Trote/i }).click();
    await page.getByRole('radio', { name: '30 min' }).click();
    await page.getByRole('button', { name: 'Guardar' }).click();
    await page.waitForURL(/\/$/);
  });
});
