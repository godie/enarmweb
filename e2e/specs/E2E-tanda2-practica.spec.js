import { test, expect } from '../helpers/fixtures.js';
import { authStatePath } from '../helpers/paths.js';
import { expectNoHorizontalOverflow, apiGet } from '../helpers/tanda2.js';

test.describe('E2E tanda2: práctica', () => {
  test.use({ storageState: authStatePath('player') });

  test('E2E tanda2 practica: carga y Comenzar navega a caso aleatorio sin scroll horizontal', async ({ page }) => {
    await page.goto('/practica', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Configura tu Sesión' })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await page.getByRole('button', { name: /Comenzar/i }).click();
    await expect(page).toHaveURL(/\/caso\/random$/);
  });

  test('E2E tanda2 practica: especialidades mostradas son las reales de /categories', async ({ page }) => {
    await page.goto('/practica', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Configura tu Sesión' })).toBeVisible();

    const api = await apiGet(page, '/categories');
    expect(api.status).toBe(200);
    expect(Array.isArray(api.data), 'GET /categories debe devolver un arreglo').toBe(true);
    const apiNames = api.data.map((c) => c.name).sort();

    await expect(page.locator('.v2-specialties-grid .v2-body-large').first()).toBeVisible({ timeout: 12_000 });
    const showAll = page.getByRole('button', { name: 'Ver todas las especialidades' });
    if (await showAll.count()) await showAll.click();

    // La pantalla carga /categories de forma asíncrona: esperar a que la UI tenga los nombres.
    await expect
      .poll(
        async () =>
          (await page.locator('.v2-specialties-grid .v2-body-large').allTextContents())
            .map((t) => t.trim())
            .sort()
            .join('|'),
        { timeout: 12_000 }
      )
      .toBe(apiNames.join('|'));
  });
});
