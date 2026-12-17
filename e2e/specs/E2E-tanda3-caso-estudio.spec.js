import { test, expect } from '../helpers/fixtures.js';
import { authStatePath } from '../helpers/paths.js';
import { expectNoHorizontalOverflow, apiGet } from '../helpers/tanda2.js';

test.describe('E2E tanda3: caso de estudio', () => {
  test.use({ storageState: authStatePath('player') });

  test('E2E tanda3 caso estudio: muestra el caso real de la API, no datos simulados', async ({ page }) => {
    await page.goto('/caso-estudio/1', { waitUntil: 'domcontentloaded' });
    const api = await apiGet(page, '/clinical_cases/1');
    expect(api.status).toBe(200);

    // Esperar a que renderice (la implementación actual usa un setTimeout local)
    await expect(
      page.getByRole('heading', { name: api.data.name }).or(page.getByRole('heading', { name: /Lactante con Dificultad Respiratoria/ }))
    ).toBeVisible({ timeout: 5_000 });
    await expectNoHorizontalOverflow(page);

    await expect(page.getByRole('heading', { name: api.data.name })).toBeVisible();
  });
});
