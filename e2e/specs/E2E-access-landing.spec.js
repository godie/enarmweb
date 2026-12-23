import { test, expect } from '../helpers/fixtures.js';

test.describe('E2E acceso: landing', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('E2E landing carga y muestra CTAs y secciones', async ({ page }) => {
    const response = await page.goto('/', { waitUntil: 'domcontentloaded' });
    expect(response.status()).toBeLessThan(400);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Domina el ENARM');
    await expect(page.getByRole('link', { name: /Registrarme Ahora/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /Iniciar Sesión/i }).first()).toBeVisible();
    await expect(page.getByText('Áreas Médicas de Especialización')).toBeVisible();
  });

  test('E2E landing se conserva al recargar', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const response = await page.reload({ waitUntil: 'domcontentloaded' });
    expect(response.status()).toBe(200);
    await expect(page).toHaveURL(/^https:\/\/enarm\.godieboy\.com\/$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Domina el ENARM');
  });

  test('E2E landing bloquea analytics de PostHog', async ({ page }) => {
    const posthogRequests = [];
    page.on('request', (req) => {
      if (/posthog\.com/i.test(req.url())) posthogRequests.push(req.url());
    });

    await page.goto('/', { waitUntil: 'domcontentloaded' });

    const guard = await page.evaluate(() => ({
      disabled: window.__ENARM_DISABLE_ANALYTICS__ === true,
      optOut: window.localStorage.getItem('enarm_analytics_opt_out') === '1',
    }));
    expect(guard).toEqual({ disabled: true, optOut: true });
    expect(posthogRequests).toEqual([]);
  });

  test('E2E landing enlaza a registro y login', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.getByRole('link', { name: /Registrarme Ahora/i }).click();
    await expect(page).toHaveURL(/\/signup$/);
    await expect(page.getByRole('heading', { name: 'Crear Cuenta' })).toBeVisible();

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.getByRole('link', { name: /Iniciar Sesión/i }).first().click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: 'ENARM', exact: true })).toBeVisible();
  });
});
