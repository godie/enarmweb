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
    await expect(page.getByText(profile.nickname, { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Puntos')).toBeVisible();
    await expect(page.getByText('Casos', { exact: true })).toBeVisible();
    await expect(page.getByText('Precisión')).toBeVisible();
    await expect(page.getByText('Dra. Elena Martínez')).toHaveCount(0);
    if ((profile.achievements || []).length === 0) {
      await expect(page.getByText('Aún no tiene logros.')).toBeVisible();
    } else {
      await expect(page.getByText(profile.achievements[0].name).first()).toBeVisible();
    }
    await expectNoHorizontalOverflow(page);
  });

  test('E2E tanda3 perfil publico: muestra logros reales y campos del contrato plano sin overflow', async ({ page }) => {
    await page.goto('/biblioteca', { waitUntil: 'domcontentloaded' });
    const player = await getPlayerInfo(page);

    await page.route(`**/v2/users/${player.id}/public-profile`, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: player.id,
          nickname: 'E2E Perfil Stub',
          name: 'E2E Player',
          specialty: 'Urgencias',
          verified: true,
          avatar: null,
          stats: { totalPoints: 1234, casesSolved: 7, accuracy: 85 },
          achievements: [
            {
              id: 501,
              name: 'Logro E2E',
              description: 'Descripción del logro E2E',
              icon_url: '',
              points: 10,
            },
          ],
        }),
      })
    );

    await page.goto(`/perfil/publico/${player.id}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Perfil Público' })).toBeVisible();
    await expect(page.getByText('E2E Perfil Stub', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Urgencias')).toBeVisible();
    await expect(page.getByText(/1[.,]234/)).toBeVisible();
    await expect(page.getByText('85%')).toBeVisible();
    const achievement = page.locator('.v2-public-profile-achievement-item').filter({ hasText: 'Logro E2E' });
    await expect(achievement).toBeVisible();
    await expect(achievement).toContainText('10 pts');
    await expect(page.getByText('Descripción del logro E2E')).toBeVisible();
    await expect(page.getByText('Dra. Elena Martínez')).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
  });

  test('E2E tanda3 perfil publico: error muestra Reintentar y recarga sin perfil falso', async ({ page }) => {
    await page.goto('/biblioteca', { waitUntil: 'domcontentloaded' });
    const player = await getPlayerInfo(page);
    let calls = 0;

    await page.route(`**/v2/users/${player.id}/public-profile`, (route) => {
      calls += 1;
      if (calls === 1) {
        return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Error E2E' }) });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: player.id,
          nickname: 'E2E Recargado',
          name: 'E2E Player',
          specialty: null,
          verified: false,
          avatar: null,
          stats: { totalPoints: 0, casesSolved: 0, accuracy: 0 },
          achievements: [],
        }),
      });
    });

    await page.goto(`/perfil/publico/${player.id}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('No se pudo cargar el perfil del usuario.')).toBeVisible();
    await expect(page.getByText('Dra. Elena Martínez')).toHaveCount(0);
    await page.getByRole('button', { name: /Reintentar/i }).click();
    await expect(page.getByText('E2E Recargado', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Aún no tiene logros.')).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });
});
