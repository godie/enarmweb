import { test, expect } from '../helpers/fixtures.js';

const allowProdWrites = process.env.E2E_ALLOW_PROD_WRITES === '1';

function e2eSignupData(extra = '') {
  const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  return {
    name: `E2E Jugador ${suffix}`,
    email: `e2e.signup.${suffix}@e2e.test`,
    username: `e2e_user_${suffix}${extra}`,
    password: `E2E-Pass-${suffix}!`,
  };
}

async function fillSignup(page, data) {
  await page.locator('#name').fill(data.name);
  await page.locator('#email').fill(data.email);
  await page.locator('#username').fill(data.username);
  await page.locator('#password').fill(data.password);
}

test.describe('E2E acceso: registro', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('E2E registro crea cuenta E2E, redirige a onboarding y persiste al recargar', async ({ page }) => {
    test.skip(!allowProdWrites, 'Crea usuarios reales; requiere E2E_ALLOW_PROD_WRITES=1');
    const data = e2eSignupData();
    await page.goto('/signup', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Crear Cuenta' })).toBeVisible();

    await fillSignup(page, data);
    await page.locator('button[type=submit]').click();

    await expect(page).toHaveURL(/\/onboarding$/);
    const storage = await page.evaluate(() => ({
      token: localStorage.getItem('token') !== null,
      userInfo: localStorage.getItem('userInfo') !== null,
    }));
    expect(storage.token).toBe(true);
    expect(storage.userInfo).toBe(true);

    const reloadResponse = await page.reload({ waitUntil: 'domcontentloaded' });
    expect(reloadResponse.status()).toBe(200);
    await expect(page).toHaveURL(/\/onboarding$/);
    expect(await page.evaluate(() => localStorage.getItem('token') !== null)).toBe(true);
  });

  test('E2E registro con correo duplicado muestra "Ese correo ya está registrado"', async ({ page }) => {
    test.skip(!allowProdWrites, 'Crea un usuario real antes de probar el duplicado; requiere E2E_ALLOW_PROD_WRITES=1');
    const data = e2eSignupData();
    await page.goto('/signup', { waitUntil: 'domcontentloaded' });
    await fillSignup(page, data);
    await page.locator('button[type=submit]').click();
    await expect(page).toHaveURL(/\/onboarding$/);

    // Limpia sesión local sin usar el flujo de logout (otro spec lo cubre).
    await page.evaluate(() => localStorage.clear());
    await page.goto('/signup', { waitUntil: 'domcontentloaded' });
    await fillSignup(page, { ...data, username: `${data.username}_dup` });
    await page.locator('button[type=submit]').click();

    await expect(page.locator('.swal2-popup')).toBeVisible();
    await expect(page.locator('.swal2-popup')).toContainText('Ese correo ya está registrado');
    await expect(page).toHaveURL(/\/signup$/);
    const token = await page.evaluate(() => localStorage.getItem('token'));
    expect(token).toBeNull();
  });
});
