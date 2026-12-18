import { test, expect } from '../helpers/fixtures.js';

test.describe('E2E acceso: recuperar y restablecer contraseña', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('E2E forgot-password: desde login, envía la petición y muestra confirmación', async ({ page }) => {
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await page.getByRole('link', { name: /Olvidaste tu contraseña/i }).click();
    await expect(page).toHaveURL(/\/forgot-password$/);
    await expect(page.getByRole('heading', { name: 'Recuperar Acceso' })).toBeVisible();

    const email = `e2e.forgot.${Date.now()}@e2e.test`;
    await page.locator('#email').fill(email);

    const requestPromise = page.waitForRequest(
      (req) => req.url().includes('/users/password/forgot') && req.method() === 'POST'
    );
    const responsePromise = page.waitForResponse(
      (res) => res.url().includes('/users/password/forgot') && res.request().method() === 'POST'
    );
    await page.getByRole('button', { name: /Enviar Instrucciones/i }).click();

    const request = await requestPromise;
    const response = await responsePromise;
    expect(request.postDataJSON()).toEqual({ email });
    expect(response.status()).toBe(200);

    await expect(
      page.getByText(/Si el correo está registrado, recibirás un enlace/i)
    ).toBeVisible();
    const backButton = page.getByRole('button', { name: /Volver al Inicio de Sesión/i });
    await expect(backButton).toBeVisible();
    await backButton.click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('E2E reset-password sin token muestra enlace inválido', async ({ page }) => {
    await page.goto('/reset-password', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Nueva contraseña' })).toBeVisible();
    await expect(page.getByText('Enlace inválido o expirado')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Solicitar un nuevo enlace' })).toHaveAttribute(
      'href',
      '/forgot-password'
    );
  });

  test('E2E reset-password con token inválido consulta validate y muestra enlace inválido', async ({ page }) => {
    const token = `E2E-invalid-token-${Date.now()}`;
    const validatePromise = page.waitForResponse(
      (res) => res.url().includes('/users/password/reset/validate') && res.request().method() === 'POST'
    );
    await page.goto(`/reset-password#token=${encodeURIComponent(token)}`, {
      waitUntil: 'domcontentloaded',
    });

    const validateResponse = await validatePromise;
    expect(validateResponse.status()).toBe(200);
    expect(await validateResponse.json()).toEqual({ valid: false });
    expect(page.url()).not.toContain(token);
    await expect(page.getByText('Enlace inválido o expirado')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Regresar al Login' })).toHaveAttribute('href', '/login');
  });

  test('E2E reset-password con token válido limpia URL, renderiza formulario y envía nueva contraseña', async ({ page }) => {
    const token = `E2E-valid-token-${Date.now()}`;
    let validatePayload = null;
    let resetPayload = null;

    await page.route('**/users/password/reset/validate', async (route) => {
      if (route.request().method() === 'POST') {
        validatePayload = route.request().postDataJSON();
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ valid: true }),
        });
        return;
      }
      await route.fallback();
    });

    await page.route('**/users/password/reset', async (route) => {
      if (route.request().method() === 'POST') {
        resetPayload = route.request().postDataJSON();
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'ok' }),
        });
        return;
      }
      await route.fallback();
    });

    await page.goto(`/reset-password#token=${encodeURIComponent(token)}`, {
      waitUntil: 'domcontentloaded',
    });

    await expect(page.getByLabel(/Nueva contraseña/i)).toBeVisible();
    expect(validatePayload).toEqual({ token });
    expect(page.url()).not.toContain(token);

    await page.getByLabel(/Nueva contraseña/i).fill('nuevaClave123');
    await page.getByLabel(/Confirma tu contraseña/i).fill('nuevaClave123');
    await page.getByRole('button', { name: /Guardar contraseña/i }).click();

    await expect(page.getByText(/Contraseña actualizada/i)).toBeVisible();
    expect(resetPayload).toEqual({
      token,
      password: 'nuevaClave123',
      password_confirmation: 'nuevaClave123',
    });
  });
});
