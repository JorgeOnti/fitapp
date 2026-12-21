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

test.describe('UX-RULE-01..07 & UX-A11Y-01', () => {
  test('UX-RULE-01, 02, 04 & UX-A11Y-01: cero texto libre inicial, notas bajo ✎, tamaños táctiles y a11y', async ({ page }) => {
    await resetUserData(USER_A_EMAIL, USER_A_ID);
    await seedActivePlanForToday(USER_A_EMAIL, USER_A_ID);
    await loginAs(page, USER_A_EMAIL);

    for (const route of ['/', '/encuesta', '/registrar/deporte', '/registrar/cardio', '/registrar/peso']) {
      await page.goto(route);
      await page.waitForLoadState('networkidle');
      const visibleInputs = await page.locator('input[type="text"]:visible, textarea:visible').count();
      expect(visibleInputs, `Unexpected open text input on ${route}`).toBe(0);

      // Sin scroll horizontal
      const noOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1
      );
      expect(noOverflow, `Horizontal overflow on ${route}`).toBe(true);
    }

    // UX-RULE-02: abrir nota bajo ✎ en Hoy
    await page.goto('/');
    await page.getByRole('button', { name: 'Agregar nota' }).click();
    await expect(page.locator('textarea:visible')).toHaveCount(1);

    // UX-RULE-04: tamaños mínimos de botones principales y tabs
    const navButtons = page.locator('nav a, nav button');
    const navCount = await navButtons.count();
    for (let i = 0; i < navCount; i++) {
      const box = await navButtons.nth(i).boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(56);
    }

    // UX-A11Y-01: chip seleccionado expone aria-pressed / aria-checked y SVG check
    const energyChip = page.getByRole('radio', { name: 'Normal' });
    await energyChip.click();
    await expect(energyChip).toHaveAttribute('aria-checked', 'true');
  });

  test('UX-RULE-05 & 06: descanso persistente y sugerencia de versión ligera', async ({ page }) => {
    await resetUserData(USER_A_EMAIL, USER_A_ID);
    await seedActivePlanForToday(USER_A_EMAIL, USER_A_ID);
    await loginAs(page, USER_A_EMAIL);

    // UX-RULE-06: marcar Muy cansado -> aparece sugerencia Versión ligera + Usar comodín
    await page.getByRole('radio', { name: 'Muy cansado' }).click();
    await expect(page.getByText(/bajar un poco la carga/i)).toBeVisible();

    await page.getByRole('button', { name: 'Versión ligera' }).click();
    await page.waitForURL(/\/entreno\//);

    // Verificar tamaño mínimo del botón ✓ (>= 48x48)
    const checkBtn = page.getByTestId('complete-set-1-1');
    const box = await checkBtn.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(48);
    expect(box!.height).toBeGreaterThanOrEqual(48);

    // UX-RULE-05: descanso arranca y sobrevive recarga
    await checkBtn.click();
    await expect(page.getByTestId('rest-timer-display')).toBeVisible();
    await page.getByRole('button', { name: '+15' }).click();
    await page.reload();
    await expect(page.getByTestId('rest-timer-display')).toBeVisible();
  });

  test('UX-RULE-07: auditoría de red anti-fuga para la pareja', async ({ page }) => {
    await resetUserData(USER_A_EMAIL, USER_A_ID);
    await resetUserData(USER_B_EMAIL, USER_B_ID);

    // Sembrar valores centinela privados de USER_A
    const clientA = getTestSupabase();
    await clientA.auth.signInWithPassword({ email: USER_A_EMAIL, password: TEST_PW });
    const { today, weekStart } = await seedActivePlanForToday(USER_A_EMAIL, USER_A_ID);
    await clientA.from('body_weights').upsert({
      user_id: USER_A_ID,
      date: today,
      weight_kg: 77.3,
      input_value: 77.3,
      input_unit: 'kg',
    }, { onConflict: 'user_id,date' });
    await clientA.from('body_measurements').upsert({
      user_id: USER_A_ID,
      date: today,
      waist_cm: 83.4,
    }, { onConflict: 'user_id,date' });
    await clientA.from('nutrition_settings').upsert({
      user_id: USER_A_ID,
      kcal_goal: 2350,
    }, { onConflict: 'user_id' });
    await clientA.from('health_notes').upsert({
      user_id: USER_A_ID,
      date: today,
      note: 'SECRETO_ESPALDA_99',
    }, { onConflict: 'user_id,date' });
    await clientA.from('survey_pains').upsert({
      user_id: USER_A_ID,
      week_start: weekStart,
      zones: ['espalda_baja'],
    }, { onConflict: 'user_id,week_start' });
    await clientA.auth.signOut();

    const leaked: string[] = [];
    const sentinels = ['77.3', '83.4', '2350', 'SECRETO_ESPALDA_99', 'espalda_baja'];

    page.on('response', async (res) => {
      if (!res.url().startsWith('http://127.0.0.1:3000')) return;
      const ct = res.headers()['content-type'] ?? '';
      if (!/text|json|rsc/i.test(ct)) return;
      try {
        const body = await res.text();
        for (const s of sentinels) {
          if (body.includes(s)) leaked.push(`${res.url()} leaked ${s}`);
        }
      } catch {
        // Ignore streaming/aborted responses.
      }
    });

    await loginAs(page, USER_B_EMAIL);
    for (const r of ['/', '/plan', '/progreso', '/pareja']) {
      await page.goto(r);
      await page.waitForLoadState('networkidle');
    }

    expect(leaked).toEqual([]);
    await page.goto('/');
    await expect(page.getByText('Privado').first()).toBeVisible();
  });
});
