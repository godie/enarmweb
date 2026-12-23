import { test, expect } from '../helpers/fixtures.js';
import { authStatePath } from '../helpers/paths.js';
import { expectNoHorizontalOverflow, apiGet } from '../helpers/tanda2.js';

test.describe('E2E tanda3: biblioteca', () => {
  test.use({ storageState: authStatePath('player') });

  test('E2E tanda3 biblioteca: carga temas reales de /v2/knowledge-base sin overflow', async ({ page }) => {
    await page.goto('/biblioteca', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Base de Conocimientos' })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    const api = await apiGet(page, '/v2/knowledge-base');
    expect(api.status).toBe(200);
    const topics = api.data?.topics || [];

    if (topics.length === 0) {
      await expect(page.getByText('Aún no hay guías disponibles')).toBeVisible();
    } else {
      const topic = topics[0];
      await expect(page.getByRole('button', { name: topic.title })).toBeVisible();
      await page.getByRole('button', { name: topic.title }).click();
      if (topic.articles?.length > 0) {
        const article = topic.articles[0];
        await expect(page.getByText(article.title, { exact: true })).toBeVisible();
        await page.getByText(article.title, { exact: true }).click();
        await expect(page.locator('.v2-kb-reader-title')).toHaveText(article.title);
      }
    }
  });

  test('E2E tanda3 biblioteca: búsqueda sin resultados muestra estado vacío sin overflow', async ({ page }) => {
    await page.route(
      (url) => url.pathname === '/v2/knowledge-base',
      (route) => route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          topics: [
            {
              id: 't-e2e',
              title: 'Tema E2E',
              articles: [{ id: 'a-e2e', title: 'Artículo E2E' }],
            },
          ],
        }),
      })
    );

    await page.goto('/biblioteca', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Base de Conocimientos' })).toBeVisible();
    await page.locator('#kb-search').fill('E2E sin coincidencia 987654');
    await expect(page.getByText('No se encontraron temas que coincidan con tu búsqueda')).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });
});
