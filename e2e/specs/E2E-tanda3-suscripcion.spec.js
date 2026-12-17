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

  test('E2E tanda3 checkout: muestra plan sin completar pago y total coherente sin overflow', async ({ page }) => {
    await page.goto('/checkout', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Pago Seguro' })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    // No se debe hacer click en "Continuar con Stripe": no completar pagos.
    await expect(page.getByRole('button', { name: /Continuar con Stripe/i })).toBeVisible();
    await expect(page.getByText('Suscripción Premium Mensual')).toBeVisible();
    await expect(page.getByText('99.00')).toBeVisible();
    await expect(page.getByText('7.84')).toBeVisible();
    // 99.00 + IVA 7.84 = 106.84; la UI debe ser coherente (hoy muestra 46.84 inventado).
    await expect(page.getByText('106.84', { exact: true })).toBeVisible();
  });
});
