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
    const images = api.data?.images || [];
    expect(images.length).toBeGreaterThan(0);

    await expect(page.getByText(images[0].title, { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Radiografía Tórax - Neumonía', { exact: true })).toHaveCount(0);

    await page.getByRole('button', { name: `Ver detalle de ${images[0].title}` }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('dialog').getByText(images[0].title)).toBeVisible();
  });
});
