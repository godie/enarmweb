import { test, expect } from '../helpers/fixtures.js';
import { authStatePath } from '../helpers/paths.js';
import { expectNoHorizontalOverflow, apiGet, getPlayerInfo } from '../helpers/tanda2.js';

test.describe('E2E tanda2: dashboard', () => {
  test.use({ storageState: authStatePath('player') });

  test('E2E tanda2 dashboard: carga con el jugador E2E y progreso real por especialidad', async ({ page }) => {
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    const player = await getPlayerInfo(page);
    await expect(page.locator('h1')).toContainText(player.name || '');
    await expect(page.getByText('Usando datos de demostración')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Tu Progreso' })).toBeVisible();

    const stats = await apiGet(page, '/users/me/stats');
    expect(stats.status).toBe(200);
    const progress = Array.isArray(stats.data?.progress_by_specialty) ? stats.data.progress_by_specialty : [];

    if (progress.length === 0) {
      await expect(page.getByText('Aún no hay respuestas. Practica para ver tu progreso por especialidad.')).toBeVisible();
    } else {
      for (const entry of progress.slice(0, 3)) {
        await expect(page.getByText(entry.name, { exact: true }).first()).toBeVisible();
        const bar = page.getByRole('progressbar', { name: `Progreso en ${entry.name}` });
        await expect(bar).toHaveAttribute('aria-valuenow', String(entry.progress));
        await expect(page.getByText(`${entry.answered}/${entry.total_questions} preguntas`).first()).toBeVisible();
      }
    }
  });

  test('E2E tanda2 dashboard: sin scroll horizontal', async ({ page }) => {
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Tu Progreso' })).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test('E2E tanda2 dashboard: logros mostrados son los del jugador, no el catálogo global', async ({ page }) => {
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Tu Progreso' })).toBeVisible();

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
