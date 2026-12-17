import { test, expect } from '../helpers/fixtures.js';
import { authStatePath } from '../helpers/paths.js';
import { expectNoHorizontalOverflow, apiGet } from '../helpers/tanda2.js';

test.describe('E2E tanda2: ranking', () => {
  test.use({ storageState: authStatePath('player') });

  test('E2E tanda2 ranking: muestra datos reales de /v2/leaderboard/national sin scroll horizontal', async ({ page }) => {
    await page.goto('/leaderboard', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Ranking Nacional' })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    const api = await apiGet(page, '/v2/leaderboard/national');
    expect(api.status).toBe(200);
    const currentUser = api.data.currentUser;
    const topPlayer = api.data.topPlayers?.[0];
    expect(currentUser).toBeTruthy();
    expect(topPlayer).toBeTruthy();

    await expect(page.getByText(/Tú \(Dr\. García\)/)).toHaveCount(0);
    await expect(page.getByText('Dr. House')).toHaveCount(0);

    await expect(page.getByText(currentUser.nickname, { exact: true }).first()).toBeVisible();
    await expect(page.getByText(topPlayer.nickname, { exact: true }).first()).toBeVisible();
    await expect(page.getByText(`${topPlayer.points} XP`, { exact: true }).first()).toBeVisible();
  });

  test('E2E tanda2 ranking: periodos no rompen layout ni scroll horizontal', async ({ page }) => {
    await page.goto('/leaderboard', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Ranking Nacional' })).toBeVisible();
    for (const period of ['Mensual', 'Histórico', 'Semanal']) {
      await page.getByRole('button', { name: period, exact: true }).click();
      await expectNoHorizontalOverflow(page);
    }
  });
});
