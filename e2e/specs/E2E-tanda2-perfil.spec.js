import { test, expect } from '../helpers/fixtures.js';
import { authStatePath } from '../helpers/paths.js';
import { expectNoHorizontalOverflow, getPlayerInfo } from '../helpers/tanda2.js';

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
    await page.goto('/perfil', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Preferencias de Especialidad' })).toBeVisible();

    const button = page.locator('.v2-btn-selectable').filter({ hasText: 'Pediatría' }).first();
    const wasSelected = (await button.getAttribute('class')).includes('v2-selected');
    await button.click();
    const nowSelected = (await button.getAttribute('class')).includes('v2-selected');
    expect(nowSelected).toBe(!wasSelected);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Preferencias de Especialidad' })).toBeVisible();
    const afterReload = (await button.getAttribute('class')).includes('v2-selected');
    expect(afterReload).toBe(nowSelected);
  });
});
