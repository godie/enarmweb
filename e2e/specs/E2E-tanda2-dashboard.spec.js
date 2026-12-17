import { test, expect } from '../helpers/fixtures.js';
import { authStatePath } from '../helpers/paths.js';
import { expectNoHorizontalOverflow, apiGet, getPlayerInfo } from '../helpers/tanda2.js';

test.describe('E2E tanda2: dashboard', () => {
  test.use({ storageState: authStatePath('player') });

  test('E2E tanda2 dashboard: carga con el jugador E2E y categorías reales', async ({ page }) => {
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    const player = await getPlayerInfo(page);
    await expect(page.locator('h1')).toContainText(player.name || '');
    await expect(page.getByText('Usando datos de demostración')).toHaveCount(0);
    await expect(page.getByText('Tu Progreso')).toBeVisible();

    const api = await apiGet(page, '/categories');
    expect(api.status).toBe(200);
    for (const name of (api.data || []).slice(0, 3).map((c) => c.name)) {
      await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
    }
  });

  test('E2E tanda2 dashboard: sin scroll horizontal', async ({ page }) => {
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Tu Progreso')).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test('E2E tanda2 dashboard: logros mostrados son los del jugador, no el catálogo global', async ({ page }) => {
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Tu Progreso')).toBeVisible();

    const player = await getPlayerInfo(page);
    const userAchievements = await apiGet(page, `/users/${player.id}/achievements`);
    expect(userAchievements.status).toBe(200);
    const globalAchievements = await apiGet(page, '/achievements');
    expect(globalAchievements.status).toBe(200);

    const ownedNames = (userAchievements.data || []).map((a) => a.name);
    const globalNames = (globalAchievements.data || []).map((a) => a.name);
    const bodyText = await page.locator('.v2-content-wrapper').innerText();
    const wrongAchievements = globalNames.filter((name) => !ownedNames.includes(name) && bodyText.includes(name));
    expect(wrongAchievements).toEqual([]);
  });
});
