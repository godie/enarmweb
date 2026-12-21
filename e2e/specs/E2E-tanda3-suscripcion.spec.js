import { test, expect } from '../helpers/fixtures.js';
import { authStatePath } from '../helpers/paths.js';
import { expectNoHorizontalOverflow, apiGet } from '../helpers/tanda2.js';

test.describe('E2E tanda3: suscripción, cupones y checkout', () => {
  test.use({ storageState: authStatePath('player') });

  test('E2E tanda3 suscripcion: muestra estado real de /v2/payments/subscription sin pagar', async ({ page }) => {
    await page.goto('/suscripcion', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Gestionar Suscripción' })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    const api = await apiGet(page, '/v2/payments/subscription');
    expect(api.status).toBe(200);
    if (api.data?.subscription) {
      await expect(page.getByText(api.data.subscription.plan).first()).toBeVisible();
    } else {
      await expect(page.getByText('No tienes una suscripción activa')).toBeVisible();
      await expect(page.getByRole('button', { name: /Ir al checkout/i })).toBeVisible();
    }
  });

  test('E2E tanda3 cupones: muestra estado real de /v2/coupons/me sin overflow', async ({ page }) => {
    await page.goto('/cupones', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Centro de Cupones' })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    const api = await apiGet(page, '/v2/coupons/me');
    expect(api.status).toBe(200);
    const active = Array.isArray(api.data?.active) ? api.data.active : [];
    const used = Array.isArray(api.data?.used) ? api.data.used : [];

    if (active.length + used.length === 0) {
      await expect(page.getByText('No tienes cupones disponibles en este momento.')).toBeVisible();
    } else {
      const first = active[0] || used[0];
      await expect(page.getByText(first.code, { exact: true })).toBeVisible();
    }
  });

  test('E2E tanda3 cupones: renderiza cupones reales {active, used} con campos reales sin overflow', async ({ page }) => {
    await page.route('**/v2/coupons/me', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          active: [
            {
              id: 1,
              code: 'E2EDESC10',
              description: '10% de descuento E2E',
              expiration_date: '2027-01-15T12:00:00.000Z',
              coupon_type: 'percentage',
              used: false,
              expired: false,
            },
          ],
          used: [
            {
              id: 2,
              code: 'E2EFREE',
              description: 'Envío gratis E2E',
              expiration_date: '2026-12-01T12:00:00.000Z',
              coupon_type: 'fixed',
              used: true,
              expired: false,
            },
          ],
        }),
      })
    );

    await page.goto('/cupones', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Centro de Cupones' })).toBeVisible();
    await expect(page.getByText('E2EDESC10', { exact: true })).toBeVisible();
    await expect(page.getByText('E2EFREE', { exact: true })).toBeVisible();
    await expect(page.getByText('10% de descuento E2E')).toBeVisible();
    await expect(page.getByText('Envío gratis E2E')).toBeVisible();
    await expect(page.getByText('Disponible', { exact: true })).toBeVisible();
    await expect(page.getByText('Usado', { exact: true })).toBeVisible();
    await expect(page.getByText(/Vence:/).first()).toBeVisible();
    await expect(page.getByText('Cupones disponibles')).toBeVisible();
    await expect(page.getByText('Cupones usados')).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test('E2E tanda3 checkout: sin Stripe habilitado muestra pagos no disponibles y CTA deshabilitada sin overflow', async ({ page }) => {
    await page.goto('/checkout', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Pago Seguro' })).toBeVisible();
    await expect(page.getByText('Pagos no disponibles aún')).toBeVisible();
    await expect(page.getByRole('button', { name: /Continuar con Stripe/i })).toBeDisabled();
    await expect(page.getByText(/Transacción cifrada/i)).toHaveCount(0);
    await expect(page.getByText('Método de Pago')).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
  });

  test('E2E tanda3 checkout: no llama al API de pagos ni inicia una sesión cuando Stripe no está habilitado', async ({ page }) => {
    const paymentRequests = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.startsWith('/v2/payments/')) paymentRequests.push(request.url());
    });
    await page.goto('/checkout', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Pagos no disponibles aún')).toBeVisible();
    await expect(page.getByRole('button', { name: /Continuar con Stripe/i })).toBeDisabled();
    await expect(page.getByRole('button', { name: /Volver al inicio/i })).toBeVisible();
    expect(paymentRequests).toEqual([]);
    await expectNoHorizontalOverflow(page);
  });
});
