import { test, expect } from '../helpers/fixtures.js';
import { authStatePath } from '../helpers/paths.js';

test.describe('E2E acceso: logout', () => {
  test.use({ storageState: authStatePath('player') });

  test('E2E logout desde perfil limpia sesión y protege rutas internas', async ({ page }) => {
    await page.goto('/perfil', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/perfil$/);

    const logoutButton = page.getByRole('button', { name: /Cerrar sesión/i });
    await expect(logoutButton).toBeVisible({ timeout: 20_000 });
    await logoutButton.click();

    await expect(page).toHaveURL(/\/login$/);
    expect(await page.evaluate(() => localStorage.getItem('token'))).toBeNull();
    expect(await page.evaluate(() => localStorage.getItem('userInfo'))).toBeNull();

    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/login$/);
  });

  test('E2E logout por ruta directa /logout limpia sesión y redirige a la landing', async ({ page }) => {
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/dashboard$/);

    await page.goto('/logout', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/^https:\/\/enarm\.godieboy\.com\/$/);
    expect(await page.evaluate(() => localStorage.getItem('token'))).toBeNull();
    expect(await page.evaluate(() => localStorage.getItem('userInfo'))).toBeNull();

    const reloadResponse = await page.reload({ waitUntil: 'domcontentloaded' });
    expect(reloadResponse.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Domina el ENARM');
  });
});
