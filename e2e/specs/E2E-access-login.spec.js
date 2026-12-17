import { test, expect } from '../helpers/fixtures.js';
import { requireE2EEnv } from '../helpers/env.js';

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
    const loginRes = await fetch('https://enarmapi.godieboy.com/users/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    expect(loginRes.ok).toBeTruthy();
    const { username } = await loginRes.json();
    expect(username).toBeTruthy();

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
