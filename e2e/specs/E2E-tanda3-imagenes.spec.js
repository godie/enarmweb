import { test, expect } from '../helpers/fixtures.js';
import { authStatePath } from '../helpers/paths.js';
import { expectNoHorizontalOverflow, apiGet } from '../helpers/tanda2.js';

test.describe('E2E tanda3: banco de imágenes', () => {
  test.use({ storageState: authStatePath('player') });

  test('E2E tanda3 imagenes: muestra imágenes reales de /v2/images/bank sin overflow', async ({ page }) => {
    await page.goto('/imagenes', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Banco de Imágenes' })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    const api = await apiGet(page, '/v2/images/bank');
    expect(api.status).toBe(200);
    expect(Array.isArray(api.data?.images), 'GET /v2/images/bank debe devolver images[]').toBe(true);
    const images = api.data.images;
    if (images.length === 0) {
      await expect(page.getByText('No hay imágenes disponibles por el momento')).toBeVisible();
      await expect(page.locator('img[src*="placehold.co"]')).toHaveCount(0);
      return;
    }

    const first = images[0];
    await expect(page.getByText(first.title, { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: first.category === 'All' ? 'Todas' : first.category })).toBeVisible();
    await expect(page.getByText('Radiografía Tórax - Neumonía', { exact: true })).toHaveCount(0);
    await expect(page.locator('img[src*="placehold.co"]')).toHaveCount(0);

    await page.getByRole('button', { name: `Ver detalle de ${first.title}`, exact: true }).click();
    await expect(page.getByRole('dialog', { name: first.title })).toBeVisible();
    await expect(page.getByRole('dialog', { name: first.title }).getByText(first.title, { exact: true })).toBeVisible();
  });
});
