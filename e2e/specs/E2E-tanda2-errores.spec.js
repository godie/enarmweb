import { test, expect } from '../helpers/fixtures.js';
import { authStatePath } from '../helpers/paths.js';
import { expectNoHorizontalOverflow, apiGet } from '../helpers/tanda2.js';

test.describe('E2E tanda2: mis errores', () => {
  test.use({ storageState: authStatePath('player') });

  test('E2E tanda2 errores: sin errores reales muestra estado vacío y nunca mocks', async ({ page }) => {
    await page.goto('/errores', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Revisión de Errores' })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    const summary = await apiGet(page, '/v2/errors/summary');
    expect(summary.status).toBe(200);
    const failedCount = summary.data?.recentFailedQuestions?.length ?? 0;

    await expect(page.getByText(/Usando datos de demostración/i)).toHaveCount(0);
    await expect(page.getByText('Angina Inestable')).toHaveCount(0);

    if (failedCount === 0) {
      await expect(page.getByRole('heading', { name: '¡Excelente trabajo!' })).toBeVisible();
      await expect(page.getByText(/Preguntas Falladas/)).toHaveCount(0);
    } else {
      await expect(page.getByText(`Preguntas Falladas (${failedCount})`)).toBeVisible();
      const firstFailed = summary.data.recentFailedQuestions[0];
      await expect(page.getByText(firstFailed.question).first()).toBeVisible();
      await expect(page.getByText(firstFailed.userAnswer).first()).toBeVisible();
    }
  });
});
