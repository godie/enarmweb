import { test, expect } from '../helpers/fixtures.js';
import { authStatePath } from '../helpers/paths.js';
import { expectNoHorizontalOverflow } from '../helpers/tanda2.js';

const mockCaso = {
  id: 9001,
  name: 'Caso E2E mock',
  description: 'Paciente de prueba con dolor torácico.',
  questions: [
    {
      id: 901,
      text: '¿Cuál es el primer paso?',
      answers: [
        { id: 9011, text: 'ECG', is_correct: true, description: 'El ECG es fundamental.' },
        { id: 9012, text: 'Radiografía', is_correct: false, description: '' },
        { id: 9013, text: 'Tomografía', is_correct: false, description: '' },
      ],
    },
  ],
};

const mockCaseApi = async (page) => {
  await page.route(
    (url) => url.pathname === '/clinical_cases',
    (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        current_page: 1,
        per_page: 10,
        total_entries: 1,
        clinical_cases: [{ id: mockCaso.id, name: mockCaso.name }],
      }),
    })
  );
  await page.route(
    (url) => url.pathname === `/clinical_cases/${mockCaso.id}`,
    (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(mockCaso),
    })
  );
};

test.describe('E2E tanda2: resolver un caso', () => {
  test.use({ storageState: authStatePath('player') });

  test('E2E tanda2 caso: carga un caso con contrato real y opciones sin scroll horizontal', async ({ page }) => {
    await mockCaseApi(page);

    await page.goto('/caso/random', { waitUntil: 'domcontentloaded' });

    const firstQuestion = mockCaso.questions[0];
    const errorHeading = page.getByRole('heading', { name: 'Este caso no tiene preguntas' });
    const optionButtons = page.locator('button[aria-label^="Opción"]');
    await expect(page.getByText(firstQuestion.text)).toBeVisible({ timeout: 15_000 });
    await expect(optionButtons.first()).toBeVisible();
    expect(await optionButtons.count()).toBe(firstQuestion.answers.length);

    await expectNoHorizontalOverflow(page);
    await expect(errorHeading).toHaveCount(0);
  });

  test('E2E tanda2 caso: responder pregunta muestra retroalimentación y permite avanzar', async ({ page }) => {
    await mockCaseApi(page);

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
