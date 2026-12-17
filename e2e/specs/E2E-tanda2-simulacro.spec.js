import { test, expect } from '../helpers/fixtures.js';
import { authStatePath } from '../helpers/paths.js';
import { expectNoHorizontalOverflow, apiGet } from '../helpers/tanda2.js';

test.describe('E2E tanda2: simulacro', () => {
  test.use({ storageState: authStatePath('player') });

  test('E2E tanda2 simulacro setup: especialidades reales de /categories sin scroll horizontal', async ({ page }) => {
    await page.goto('/simulacro/setup', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Configurar Simulacro' })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    const api = await apiGet(page, '/categories');
    expect(api.status).toBe(200);
    const specialtyCard = page.locator('section', { hasText: 'Especialidad' }).first();
    for (const name of (api.data || []).map((c) => c.name)) {
      await expect(specialtyCard.getByRole('button', { name, exact: true })).toBeVisible();
    }
  });

  test('E2E tanda2 simulacro: flujo setup -> responder -> resumen', async ({ page }) => {
    await page.goto('/simulacro/setup', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Configurar Simulacro' })).toBeVisible();
    const caseResponsePromise = page.waitForResponse((res) => {
      const req = res.request();
      return req.method() === 'GET' && /\/clinical_cases\/\d+/.test(new URL(res.url()).pathname);
    });
    await page.getByRole('button', { name: /Comenzar Simulacro/i }).click();
    await expect(page).toHaveURL(/\/caso\/random$/);
    const caseResponse = await caseResponsePromise;
    expect(caseResponse.status()).toBe(200);

    const errorHeading = page.getByRole('heading', { name: 'Este caso no tiene preguntas' });
    const optionButtons = page.locator('button[aria-label^="Opción"]');
    await expect(errorHeading.or(optionButtons.first())).toBeVisible({ timeout: 15_000 });
    await expect(
      errorHeading,
      'el caso del simulacro debe poder responderse'
    ).toHaveCount(0);

    await expect(optionButtons.first()).toBeVisible();

    for (let i = 0; i < 50; i += 1) {
      if (/\/simulacro\/resumen$/.test(new URL(page.url()).pathname)) break;
      await optionButtons.first().click();
      await page.getByRole('button', { name: /Confirmar Respuesta/i }).click();
      const summaryButton = page.getByRole('button', { name: /Ver Resumen/i });
      if (await summaryButton.isVisible().catch(() => false)) {
        await summaryButton.click();
      } else {
        await page.getByRole('button', { name: /Siguiente/i }).click();
      }
    }

    await expect(page).toHaveURL(/\/simulacro\/resumen$/);
    await expect(page.getByRole('heading', { name: 'Resumen de la Sesión' })).toBeVisible();
  });

  test('E2E tanda2 simulacro resumen: carga sin scroll horizontal', async ({ page }) => {
    await page.goto('/simulacro/resumen', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Resumen de la Sesión' })).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });
});
