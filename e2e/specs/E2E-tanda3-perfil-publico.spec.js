import { test, expect } from '../helpers/fixtures.js';
import { authStatePath } from '../helpers/paths.js';
import { expectNoHorizontalOverflow, apiGet, getPlayerInfo } from '../helpers/tanda2.js';

test.describe('E2E tanda3: perfil público', () => {
  test.use({ storageState: authStatePath('player') });

  test('E2E tanda3 perfil publico: muestra datos reales del perfil público del jugador E2E', async ({ page }) => {
    // Página liviana para leer el id del jugador E2E desde localStorage
    await page.goto('/biblioteca', { waitUntil: 'domcontentloaded' });
    const player = await getPlayerInfo(page);
    expect(player.id).toBeTruthy();

    const api = await apiGet(page, `/v2/users/${player.id}/public-profile`);
    expect(api.status).toBe(200);
    const profile = api.data;
    expect(profile.nickname).toBeTruthy();

    await page.goto(`/perfil/publico/${player.id}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Perfil Público' })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await expect(page.getByText(profile.nickname, { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Dra. Elena Martínez')).toHaveCount(0);
  });
});
