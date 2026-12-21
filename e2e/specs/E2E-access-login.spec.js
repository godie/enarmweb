import { test, expect } from '../helpers/fixtures.js';
import { requireE2EEnv } from '../helpers/env.js';
import { apiGet } from '../helpers/tanda2.js';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test.describe('E2E acceso: login', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('E2E login jugador redirige a /dashboard y persiste al recargar', async ({ page }) => {
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'ENARM V2' })).toBeVisible();

    await page.locator('#email').fill(requireE2EEnv('E2E_PLAYER_EMAIL'));
    await page.locator('#password').fill(requireE2EEnv('E2E_PLAYER_PASSWORD'));
    await page.locator('button[type=submit]').click();

    await expect(page).toHaveURL(/\/dashboard$/);
    const role = await page.evaluate(() => {
      const info = localStorage.getItem('userInfo');
      return {
        token: localStorage.getItem('token') !== null,
        role: info ? JSON.parse(info).role : null,
      };
    });
    expect(role.token).toBe(true);
    expect(role.role).toBe('player');

    const reloadResponse = await page.reload({ waitUntil: 'domcontentloaded' });
    expect(reloadResponse.status()).toBe(200);
    await expect(page).toHaveURL(/\/dashboard$/);
  });


  test('E2E login jugador con nombre de usuario redirige a /dashboard', async ({ page }) => {
    const email = requireE2EEnv('E2E_PLAYER_EMAIL');
    const password = requireE2EEnv('E2E_PLAYER_PASSWORD');
    let username = (process.env.E2E_PLAYER_USERNAME || '').trim() || null;
    if (!username) {
      await page.goto('/login', { waitUntil: 'domcontentloaded' });
      await page.getByLabel('Correo o usuario').fill(email);
      await page.locator('#password').fill(password);
      await page.locator('button[type=submit]').click();
      await expect(page).toHaveURL(/\/dashboard$/);
      const info = await page.evaluate(() => {
        try {
          return JSON.parse(localStorage.getItem('userInfo') || '{}');
        } catch {
          return {};
        }
      });
      expect(info.id, 'El login debe guardar el id del jugador').toBeTruthy();
      const profile = await apiGet(page, `/users/${info.id}`);
      expect(profile.status).toBe(200);
      username = typeof profile.data?.username === 'string' ? profile.data.username.trim() : '';
      expect(username, 'El perfil E2E debe tener username para probar login por usuario').toBeTruthy();
      await page.evaluate(() => localStorage.clear());
    }

    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'ENARM V2' })).toBeVisible();
    const identifier = page.getByLabel('Correo o usuario');
    await expect(identifier).toHaveAttribute('type', 'text');
    await identifier.fill(username);
    await page.locator('#password').fill(password);
    await page.locator('button[type=submit]').click();

    await expect(page).toHaveURL(/\/dashboard$/);
    const role = await page.evaluate(() => {
      const info = localStorage.getItem('userInfo');
      return {
        token: localStorage.getItem('token') !== null,
        role: info ? JSON.parse(info).role : null,
      };
    });
    expect(role.token).toBe(true);
    expect(role.role).toBe('player');
  });

  test('E2E login admin redirige a /admin y persiste al recargar', async ({ page }) => {
    await page.goto('/login', { waitUntil: 'domcontentloaded' });

    await page.locator('#email').fill(requireE2EEnv('E2E_ADMIN_EMAIL'));
    await page.locator('#password').fill(requireE2EEnv('E2E_ADMIN_PASSWORD'));
    await page.locator('button[type=submit]').click();

    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole('heading', { name: 'Panel de Administración' })).toBeVisible();
    const role = await page.evaluate(() => {
      const info = localStorage.getItem('userInfo');
      return {
        token: localStorage.getItem('token') !== null,
        role: info ? JSON.parse(info).role : null,
      };
    });
    expect(role.token).toBe(true);
    expect(role.role).toBe('admin');

    const reloadResponse = await page.reload({ waitUntil: 'domcontentloaded' });
    expect(reloadResponse.status()).toBe(200);
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole('heading', { name: 'Panel de Administración' })).toBeVisible();
  });

  test('E2E tema V2: tokens esmeralda ganan a Materialize en claro y oscuro', async ({ page }) => {
    await page.addInitScript(() => {
      try {
        localStorage.setItem('theme', 'light');
      } catch {
        // sin storage disponible en contextos restringidos
      }
    });
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'ENARM V2' })).toBeVisible();

    const readTheme = () => page.evaluate(() => {
      const root = getComputedStyle(document.documentElement);
      const button = getComputedStyle(document.querySelector('button[type=submit]'));
      const pageContainer = getComputedStyle(document.querySelector('.v2-app-container'));
      return {
        primary: root.getPropertyValue('--md-sys-color-primary').trim(),
        primaryContainer: root.getPropertyValue('--md-sys-color-primary-container').trim(),
        surface: root.getPropertyValue('--md-sys-color-surface').trim(),
        buttonBg: button.backgroundColor,
        pageBg: pageContainer.backgroundColor,
      };
    });

    await page.evaluate(() => document.documentElement.setAttribute('theme', 'light'));
    expect(await readTheme()).toEqual({
      primary: '#0fa397',
      primaryContainer: '#d2e8e5',
      surface: '#f6fdfa',
      buttonBg: 'rgb(15, 163, 151)',
      pageBg: 'rgb(246, 253, 250)',
    });

    await page.evaluate(() => document.documentElement.setAttribute('theme', 'dark'));
    await page.waitForTimeout(250);
    expect(await readTheme()).toEqual({
      primary: '#81d3c9',
      primaryContainer: '#00504a',
      surface: '#191c1b',
      buttonBg: 'rgb(129, 211, 201)',
      pageBg: 'rgb(25, 28, 27)',
    });
  });

  test('E2E login con credenciales inválidas muestra error y no guarda sesión', async ({ page }) => {
    const email = `e2e.invalid.${Date.now()}@e2e.test`;
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await page.locator('#email').fill(email);
    await page.locator('#password').fill('E2E-Wrong-Pass-123!');
    await page.locator('button[type=submit]').click();

    await expect(page.locator('.swal2-popup')).toBeVisible();
    await expect(page.locator('.swal2-popup')).toContainText('Credenciales inválidas');
    await expect(page).toHaveURL(/\/login$/);
    expect(await page.evaluate(() => localStorage.getItem('token'))).toBeNull();
  });
});
