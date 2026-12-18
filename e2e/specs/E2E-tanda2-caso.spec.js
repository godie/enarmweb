import { test, expect } from '../helpers/fixtures.js';
import { authStatePath } from '../helpers/paths.js';
import { expectNoHorizontalOverflow } from '../helpers/tanda2.js';

const allowProdWrites = process.env.E2E_ALLOW_PROD_WRITES === '1';

test.describe('E2E tanda2: resolver un caso', () => {
  test.use({ storageState: authStatePath('player') });

  test('E2E tanda2 caso: carga un caso real con preguntas y opciones sin scroll horizontal', async ({ page }) => {
    const caseResponsePromise = page.waitForResponse((res) => {
      const req = res.request();
      return req.method() === 'GET' && /\/clinical_cases\/\d+/.test(new URL(res.url()).pathname);
    });

    await page.goto('/caso/random', { waitUntil: 'domcontentloaded' });
    const caseResponse = await caseResponsePromise;
    expect(caseResponse.status()).toBe(200);
    const apiCase = await caseResponse.json();
    const firstQuestion = apiCase?.questions?.[0];
    expect(firstQuestion, 'el caso real debe traer preguntas').toBeTruthy();
    expect(Array.isArray(firstQuestion.answers) && firstQuestion.answers.length > 0).toBe(true);

    const errorHeading = page.getByRole('heading', { name: 'Este caso no tiene preguntas' });
    const optionButtons = page.locator('button[aria-label^="Opción"]');
    await expect(errorHeading.or(optionButtons.first())).toBeVisible({ timeout: 15_000 });

    await expectNoHorizontalOverflow(page);
    await expect(
      errorHeading,
      'la UI debe interpretar el contrato real de /clinical_cases/:id'
    ).toHaveCount(0);

    await expect(page.getByText(firstQuestion.text)).toBeVisible();
    await expect(optionButtons.first()).toBeVisible();
    expect(await optionButtons.count()).toBe(firstQuestion.answers.length);
  });

  test('E2E tanda2 caso: responder pregunta muestra retroalimentación y permite avanzar', async ({ page }) => {
    test.skip(!allowProdWrites, 'Guarda respuestas en /user_answers; requiere E2E_ALLOW_PROD_WRITES=1');
    await page.goto('/caso/random', { waitUntil: 'domcontentloaded' });
    await expect(
      page.getByRole('heading', { name: 'Este caso no tiene preguntas' }),
      'sin caso renderizado no se puede responder'
    ).toHaveCount(0);

    const optionButtons = page.locator('button[aria-label^="Opción"]');
    await expect(optionButtons.first()).toBeVisible();
    await optionButtons.first().click();
    await page.getByRole('button', { name: /Confirmar Respuesta/i }).click();
    await expect(page.getByText('Perla Médica')).toBeVisible();
  });
});
