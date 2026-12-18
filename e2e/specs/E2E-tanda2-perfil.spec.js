import { test, expect } from '../helpers/fixtures.js';
import { authStatePath } from '../helpers/paths.js';
import { expectNoHorizontalOverflow, apiGet, getPlayerInfo } from '../helpers/tanda2.js';

const allowProdWrites = process.env.E2E_ALLOW_PROD_WRITES === '1';

test.describe('E2E tanda2: perfil', () => {
  test.use({ storageState: authStatePath('player') });

  test('E2E tanda2 perfil: muestra usuario real y sin scroll horizontal', async ({ page }) => {
    await page.goto('/perfil', { waitUntil: 'domcontentloaded' });
    const player = await getPlayerInfo(page);
    await expect(page.getByRole('heading', { name: 'Perfil del Estudiante' })).toBeVisible();
    await expect(page.locator('h2').filter({ hasText: `Dr. ${player.name}` })).toBeVisible();
    await expect(page.getByText(player.email, { exact: true }).first()).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test('E2E tanda2 perfil: preferencias de especialidad se guardan (no hardcode)', async ({ page }) => {
    test.skip(!allowProdWrites, 'Guarda preferencias del jugador; requiere E2E_ALLOW_PROD_WRITES=1');
    await page.goto('/perfil', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Preferencias de Especialidad' })).toBeVisible();

    const api = await apiGet(page, '/categories');
    expect(api.status).toBe(200);
    const category = api.data[0];

    const button = page.locator('.v2-btn-selectable').filter({ hasText: category.name }).first();
    await expect(button).toBeVisible();
    const wasSelected = (await button.getAttribute('class')).includes('v2-selected');

    const patchResponsePromise = page.waitForResponse(
      (res) => res.request().method() === 'PATCH' && /\/users\/\d+$/.test(new URL(res.url()).pathname)
    );
    await button.click();
    const patchResponse = await patchResponsePromise;
    expect(patchResponse.status()).toBeLessThan(400);

    const nowSelected = (await button.getAttribute('class')).includes('v2-selected');
    expect(nowSelected).toBe(!wasSelected);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Preferencias de Especialidad' })).toBeVisible();
    await expect(button).toBeVisible();
    const afterReload = (await button.getAttribute('class')).includes('v2-selected');
    expect(afterReload).toBe(nowSelected);
  });
});
