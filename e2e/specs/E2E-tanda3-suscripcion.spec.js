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

  test('E2E tanda3 checkout: muestra plan/precio real o Próximamente y flujo hasta 503/redirect sin completar pago', async ({ page }) => {
    // Si hubiera Stripe configurado, intercepta la página de Stripe para no completar ningún pago.
    await page.route('https://checkout.stripe.com/**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>E2E Stripe detenido</body></html>' })
    );

    await page.goto('/checkout', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Pago Seguro' })).toBeVisible();

    const plansApi = await apiGet(page, '/v2/payments/plans');
    let plan = null;
    if (plansApi.status === 200) {
      const plans = Array.isArray(plansApi.data?.plans) ? plansApi.data.plans : [];
      plan = plans.find((p) => p.id === 'premium_monthly') || plans[0] || null;
    }

    if (plan) {
      await expect(page.getByText(plan.name).first()).toBeVisible();
      const amount = (Number(plan.amount_cents) / 100).toFixed(2).replace('.', '\\.');
      const currency = String(plan.currency || 'mxn').toUpperCase();
      await expect(page.getByText(new RegExp(`Precio:.*${amount}.*${currency}`))).toBeVisible();
    } else {
      await expect(page.getByText('Precio: Próximamente')).toBeVisible();
      await expect(page.getByText('El precio se confirma en el pago.')).toBeVisible();
      await expect(page.getByText('Suscripción Premium Mensual').first()).toBeVisible();
    }
    await expect(page.getByRole('button', { name: /Continuar con Stripe/i })).toBeVisible();
    await expect(page.getByText('7.84')).toHaveCount(0);
    await expect(page.getByText('46.84')).toHaveCount(0);
    await expect(page.getByText('106.84')).toHaveCount(0);
    await expect(page.getByText(/IVA/)).toHaveCount(0);
    await expect(page.getByPlaceholder('Código promo')).toHaveCount(0);
    await expectNoHorizontalOverflow(page);

    const responsePromise = page.waitForResponse(
      (res) => res.request().method() === 'POST' && /\/v2\/payments\/create-checkout-session$/.test(new URL(res.url()).pathname)
    );
    await page.getByRole('button', { name: /Continuar con Stripe/i }).click();
    const response = await responsePromise;
    expect(response.request().postDataJSON()?.planId).toBe(plan?.id || 'premium_monthly');

    if (response.status() === 503) {
      await expect(page.getByText('Pagos en construcción')).toBeVisible();
      await expectNoHorizontalOverflow(page);
    } else if (response.ok()) {
      const body = await response.json();
      expect(body.url).toMatch(/^https:\/\/checkout\.stripe\.com\//);
      await page.waitForURL(/checkout\.stripe\.com/);
    } else {
      await expect(page.getByText(/No se pudo iniciar el proceso de pago/i)).toBeVisible();
    }
  });

  test('E2E tanda3 checkout: formatea precio MXN del plan y envía planId=id sin pago real', async ({ page }) => {
    const plan = {
      id: 'plan_e2e_premium',
      name: 'Plan E2E Premium',
      amount_cents: 12345,
      currency: 'mxn',
      interval: 'month',
      tax_included: false,
    };
    let checkoutPayload = null;
    await page.route('**/v2/payments/plans', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ plans: [plan] }) })
    );
    await page.route('**/v2/payments/create-checkout-session', (route) => {
      checkoutPayload = route.request().postDataJSON();
      return route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Pagos no disponibles', available: false }),
      });
    });

    await page.goto('/checkout', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Pago Seguro' })).toBeVisible();
    await expect(page.getByText('Plan E2E Premium').first()).toBeVisible();
    await expect(page.getByText(/Precio:.*123\.45.*MXN/)).toBeVisible();
    await expect(page.getByText('7.84')).toHaveCount(0);
    await expect(page.getByText('46.84')).toHaveCount(0);
    await expect(page.getByText('106.84')).toHaveCount(0);
    await expect(page.getByText(/IVA/)).toHaveCount(0);
    await expect(page.getByPlaceholder('Código promo')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Continuar con Stripe/i })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await page.getByRole('button', { name: /Continuar con Stripe/i }).click();
    await expect(page.getByText('Pagos en construcción')).toBeVisible();
    expect(checkoutPayload?.planId).toBe(plan.id);
  });
});
