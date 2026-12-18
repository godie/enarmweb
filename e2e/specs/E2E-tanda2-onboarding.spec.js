import { test, expect } from '../helpers/fixtures.js';
import { authStatePath } from '../helpers/paths.js';
import { expectNoHorizontalOverflow, apiGet } from '../helpers/tanda2.js';

const allowProdWrites = process.env.E2E_ALLOW_PROD_WRITES === '1';

test.describe('E2E tanda2: onboarding', () => {
  test.use({ storageState: authStatePath('player') });

  test('E2E tanda2 onboarding: completa pasos y navega a dashboard sin scroll horizontal', async ({ page }) => {
    test.skip(!allowProdWrites, 'Guarda preferencias del jugador; requiere E2E_ALLOW_PROD_WRITES=1');
    await page.goto('/onboarding', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Define tu Meta' })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    const api = await apiGet(page, '/categories');
    expect(api.status).toBe(200);
    expect(Array.isArray(api.data) && api.data.length > 0, 'Debe haber categorías disponibles').toBe(true);
    const category = api.data[0];
    const categoryButton = page.locator('.v2-btn-selectable').filter({
      has: page.getByText(category.name, { exact: true }),
    }).first();
    await expect(categoryButton).toBeVisible({ timeout: 12_000 });
    if (await categoryButton.getAttribute('aria-pressed') !== 'true') {
      await categoryButton.click();
    }
    await expect(categoryButton).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: /Continuar/i }).click();
    await expect(page.getByRole('heading', { name: '¿Cuándo es tu examen?' })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    const currentYear = String(new Date().getFullYear());
    await page.getByRole('button', { name: currentYear, exact: true }).click();
    await page.getByRole('button', { name: /Empezar ahora/i }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.locator('h1')).toContainText('¡Hola, Dr.');
  });

  test('E2E tanda2 onboarding: especialidades mostradas son las reales de /categories', async ({ page }) => {
    await page.goto('/onboarding', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Define tu Meta' })).toBeVisible();

    const api = await apiGet(page, '/categories');
    expect(api.status).toBe(200);
    const apiNames = (Array.isArray(api.data) ? api.data : []).map((c) => c.name).sort();
    await expect(page.locator('.v2-btn-selectable').first()).toBeVisible();
    const uiNames = (await page.locator('.v2-btn-selectable .v2-label-large').allTextContents())
      .map((t) => t.trim())
      .sort();
    expect(uiNames).toEqual(apiNames);
  });
});
