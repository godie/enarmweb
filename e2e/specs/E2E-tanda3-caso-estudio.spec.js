import { test, expect } from '../helpers/fixtures.js';
import { authStatePath } from '../helpers/paths.js';
import { expectNoHorizontalOverflow, apiGet } from '../helpers/tanda2.js';

test.describe('E2E tanda3: caso de estudio', () => {
  test.use({ storageState: authStatePath('player') });

  test('E2E tanda3 caso estudio: muestra el caso real de la API, no datos simulados', async ({ page }) => {
    await page.goto('/biblioteca', { waitUntil: 'domcontentloaded' });
    const list = await apiGet(page, '/clinical_cases?page=1');
    expect(list.status).toBe(200);
    expect(Array.isArray(list.data?.clinical_cases), 'GET /clinical_cases debe devolver clinical_cases[]').toBe(true);
    const firstCase = list.data.clinical_cases[0];
    test.skip(!firstCase, 'No hay casos clínicos publicados en producción');

    await page.goto(`/caso-estudio/${firstCase.id}`, { waitUntil: 'domcontentloaded' });
    const api = await apiGet(page, `/clinical_cases/${firstCase.id}`);
    expect(api.status).toBe(200);
    const caseData = api.data;

    await expect(page.getByRole('heading', { name: caseData.name })).toBeVisible();
    await expect(page.getByText(caseData.description)).toBeVisible();
    await expect(page.getByText('Revisión de Preguntas')).toBeVisible();
    await expectNoHorizontalOverflow(page);

    const questions = caseData.questions || [];
    if (questions.length === 0) {
      await expect(page.getByText('Este caso aún no tiene preguntas.')).toBeVisible();
    } else {
      const firstQuestion = questions[0];
      await expect(page.getByText(firstQuestion.text, { exact: true })).toBeVisible();
      const answers = firstQuestion.answers || [];
      for (const answer of answers) {
        await expect(page.getByText(answer.text.trim()).first()).toBeVisible();
      }
      const correct = answers.find((answer) => answer.is_correct);
      if (correct) {
        await expect(page.getByText('Respuesta correcta').first()).toBeVisible();
        if (correct.description) {
          await expect(page.getByText(correct.description)).toBeVisible();
        }
      }
    }

    await expect(page.getByText(/Lactante con Dificultad Respiratoria/)).toHaveCount(0);
    await expect(page.getByText('50%')).toHaveCount(0);
    await expect(page.getByText('1 de 2 correctas')).toHaveCount(0);
    await expect(page.getByText(/Guardar para repaso/i)).toHaveCount(0);
    await expect(page.getByText(/Próximamente/i)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Volver a práctica' })).toBeVisible();
  });

  test('E2E tanda3 caso estudio: caso inexistente muestra error con Reintentar', async ({ page }) => {
    await page.goto('/caso-estudio/999999', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('No se pudo cargar el caso clínico.')).toBeVisible();
    await expect(page.getByRole('button', { name: /Reintentar/i })).toBeVisible();
    await expect(page.getByText(/Lactante con Dificultad Respiratoria/)).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
  });
});
