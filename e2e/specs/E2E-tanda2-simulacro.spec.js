import { test, expect } from '../helpers/fixtures.js';
import { authStatePath } from '../helpers/paths.js';
import { expectNoHorizontalOverflow, apiGet } from '../helpers/tanda2.js';

const API_ORIGIN = 'https://enarmapi.godieboy.com';

test.describe('E2E tanda2: simulacro', () => {
  test.use({ storageState: authStatePath('player') });

  test('E2E tanda2 simulacro setup: especialidades reales de /categories sin scroll horizontal', async ({ page }) => {
    await page.goto('/simulacro/setup', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Configurar Simulacro' })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    const api = await apiGet(page, '/categories');
    expect(api.status).toBe(200);
    expect(Array.isArray(api.data), 'GET /categories debe devolver un arreglo').toBe(true);
    await expect(page.locator('#mock-exam-specialties-list button').first()).toBeVisible({ timeout: 12_000 });
    const showAll = page.getByRole('button', { name: 'Ver todas las especialidades' });
    if (await showAll.count()) await showAll.click();
    const specialtySection = page.locator('section', { hasText: 'Especialidad' }).first();
    for (const name of api.data.map((c) => c.name)) {
      await expect(specialtySection.getByRole('button', { name, exact: true })).toBeVisible();
    }

    const examsApi = await apiGet(page, '/exams');
    expect(examsApi.status).toBe(200);
    expect(Array.isArray(examsApi.data), 'GET /exams debe devolver un arreglo').toBe(true);
    if (examsApi.data.length === 0) {
      await expect(page.getByText('No hay simulacros disponibles. Próximamente.')).toBeVisible();
      await expect(page.getByRole('button', { name: /Comenzar Simulacro/i })).toBeDisabled();
    } else {
      for (const exam of examsApi.data) {
        const count = Array.isArray(exam.exam_questions) ? exam.exam_questions.length : 0;
        const card = page.locator('button.v2-btn-selectable').filter({
          has: page.getByText(exam.name, { exact: true }),
        }).first();
        await expect(card).toBeVisible();
        await expect(card).toContainText(`${count} preguntas`);
      }
    }
  });

  test('E2E tanda2 simulacro: flujo setup -> responder -> resumen', async ({ page }) => {
    await page.goto('/simulacro/setup', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Configurar Simulacro' })).toBeVisible();
    const examsApi = await apiGet(page, '/exams');
    expect(examsApi.status).toBe(200);
    expect(Array.isArray(examsApi.data), 'GET /exams debe devolver un arreglo').toBe(true);
    const exam = examsApi.data.find(
      (item) => item?.active !== false && Array.isArray(item?.exam_questions) && item.exam_questions.length > 0
    );
    test.skip(!exam, 'No hay exámenes activos con preguntas en producción');

    await expect(page.locator('#mock-exam-specialties-list button').first()).toBeVisible({ timeout: 12_000 });
    const showAll = page.getByRole('button', { name: 'Ver todas las especialidades' });
    if (await showAll.count()) await showAll.click();
    const examButton = page.locator('button.v2-btn-selectable').filter({
      has: page.getByText(exam.name, { exact: true }),
    }).first();
    await expect(examButton).toBeVisible();
    await expect(examButton).toContainText(`${exam.exam_questions.length} preguntas`);
    await examButton.click();
    await expect(examButton).toHaveAttribute('aria-pressed', 'true');

    const sessionId = 990001;
    const questionCount = exam.exam_questions.length;
    const sessionQuestions = exam.exam_questions.map((item, index) => ({
      id: 900000 + index,
      position: index + 1,
      points: item.points ?? 1,
      question: {
        id: 800000 + index,
        text: item.question?.text || `E2E Pregunta ${index + 1}`,
        answers: [
          { id: 700000 + index * 10 + 1, text: `E2E Opción A ${index + 1}`, is_correct: true },
          { id: 700000 + index * 10 + 2, text: `E2E Opción B ${index + 1}`, is_correct: false },
        ],
      },
    }));
    const mockSession = {
      id: sessionId,
      exam_id: exam.id,
      status: 'in_progress',
      started_at: new Date().toISOString(),
      exam: {
        id: exam.id,
        name: exam.name,
        time_limit: exam.time_limit ?? null,
        exam_questions: sessionQuestions,
      },
    };
    let startPayload = null;
    let completePayload = null;
    await page.route(`${API_ORIGIN}/user_exams`, async (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      startPayload = route.request().postDataJSON();
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ id: sessionId }),
      });
    });
    await page.route(`${API_ORIGIN}/user_exams/${sessionId}`, async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(mockSession),
        });
        return;
      }
      if (route.request().method() === 'PUT') {
        completePayload = route.request().postDataJSON();
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ score: 2, user_exam: { score: 2 } }),
        });
        return;
      }
      await route.continue();
    });

    const startResponsePromise = page.waitForResponse(
      (res) => res.request().method() === 'POST' && /\/user_exams$/.test(new URL(res.url()).pathname)
    );
    await page.getByRole('button', { name: /Comenzar Simulacro/i }).click();
    const startResponse = await startResponsePromise;
    expect(startResponse.status()).toBe(201);
    expect(startPayload?.exam_id).toBe(exam.id);
    await expect(page).toHaveURL(new RegExp(`/simulacro/sesion/${sessionId}$`));

    const completeResponsePromise = page.waitForResponse(
      (res) => ['PUT', 'PATCH'].includes(res.request().method()) && new URL(res.url()).pathname === `/user_exams/${sessionId}`
    );
    for (let i = 0; i < questionCount; i += 1) {
      await expect(page.getByText(`${i + 1}/${questionCount}`)).toBeVisible();
      await page.locator('button[aria-label^="Opción"]').first().click();
      if (i < questionCount - 1) {
        await page.getByRole('button', { name: /Siguiente/i }).click();
      } else {
        await page.getByRole('button', { name: /Finalizar Simulacro/i }).click();
      }
    }
    const completeResponse = await completeResponsePromise;
    expect(completeResponse.status()).toBeLessThan(400);
    expect(completePayload?.answers).toHaveLength(questionCount);
    await expect(page).toHaveURL(/\/simulacro\/resumen$/);
    await expect(page.getByRole('heading', { name: 'Resumen de la Sesión' })).toBeVisible();
    await expect(page.getByText('Puntaje Obtenido')).toBeVisible();
  });

  test('E2E tanda2 simulacro resumen: carga sin scroll horizontal', async ({ page }) => {
    await page.goto('/simulacro/resumen', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Resumen de la Sesión' })).toBeVisible();
    await expect(page.getByText('Sin cambio')).toHaveCount(0);
    await expect(page.getByText('+12')).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
  });
});
