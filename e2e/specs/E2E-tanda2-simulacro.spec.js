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
        const hasQuestionsArray = Array.isArray(exam.exam_questions);
        const serverCount = Number.isInteger(exam.questions_count) && exam.questions_count >= 0
          ? exam.questions_count
          : null;
        const count = hasQuestionsArray ? exam.exam_questions.length : serverCount;
        const card = page.locator('button.v2-btn-selectable').filter({
          has: page.getByText(exam.name, { exact: true }),
        }).first();
        await expect(card).toBeVisible();
        if (count === null) {
          await expect(card).toContainText(/Preguntas: por confirmar/i);
          await expect(card).toBeEnabled();
        } else {
          await expect(card).toContainText(`${count} preguntas`);
          if (count === 0) {
            await expect(card).toBeDisabled();
            await expect(card).toContainText(/En preparación|sin preguntas/i);
          } else {
            await expect(card).toBeEnabled();
          }
        }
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
      if (route.request().method() !== 'POST') {
        await route.fulfill({
          status: 405,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Método no permitido en mock E2E de /user_exams' }),
        });
        return;
      }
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
      await route.fulfill({
        status: 405,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Método no permitido en mock E2E de /user_exams/:id' }),
      });
    });
    const unexpectedMethods = await page.evaluate(async ({ origin, id }) => {
      const token = localStorage.getItem('token');
      const results = [];
      const cases = [['PATCH', `/user_exams/${id}`], ['DELETE', `/user_exams/${id}`], ['PATCH', '/user_exams']];
      for (const [method, path] of cases) {
        const res = await fetch(`${origin}${path}`, {
          method,
          headers: {
            Authorization: `Bearer ${token}`,
            ...(method === 'PATCH' ? { 'Content-Type': 'application/json' } : {}),
          },
          body: method === 'PATCH' ? JSON.stringify({ answers: [] }) : undefined,
        });
        results.push({ method, path, status: res.status });
      }
      return results;
    }, { origin: API_ORIGIN, id: sessionId });
    expect(unexpectedMethods.map((item) => item.status)).toEqual([405, 405, 405]);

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

  test('E2E tanda2 simulacro: guard bloquea PATCH/DELETE no previstos a /user_exams', async ({ page }) => {
    test.skip(process.env.E2E_ALLOW_PROD_WRITES === '1', 'Solo aplica sin opt-in de escrituras');
    await page.goto('/biblioteca', { waitUntil: 'domcontentloaded' });
    const checks = await page.evaluate(async (origin) => {
      const token = localStorage.getItem('token');
      const results = [];
      const cases = [
        ['PATCH', '/user_exams/999999'],
        ['DELETE', '/user_exams/999999'],
        ['PATCH', '/user_exams'],
      ];
      for (const [method, path] of cases) {
        const res = await fetch(`${origin}${path}`, {
          method,
          headers: {
            Authorization: `Bearer ${token}`,
            ...(method === 'PATCH' ? { 'Content-Type': 'application/json' } : {}),
          },
          body: method === 'PATCH' ? JSON.stringify({ answers: [] }) : undefined,
        });
        results.push({ method, path, status: res.status, body: await res.json().catch(() => null) });
      }
      return results;
    }, API_ORIGIN);
    expect(checks).toHaveLength(3);
    for (const check of checks) {
      expect(check.status, `${check.method} ${check.path} debe bloquearse`).toBe(403);
      expect(check.body?.error).toContain('Mutación bloqueada');
    }
  });

  test('E2E tanda2 simulacro resumen: sin sesión muestra estado honesto y sin scroll horizontal', async ({ page }) => {
    await page.goto('/simulacro/resumen', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Resumen de la Sesión' })).toBeVisible();
    await expect(page.getByText(/No hay una sesión para mostrar/i)).toBeVisible();
    await expect(page.getByText('Respuestas Correctas')).toHaveCount(0);
    await expect(page.getByText('Puntaje Obtenido')).toHaveCount(0);
    await expect(page.getByText('+0')).toHaveCount(0);
    await expect(page.getByText('00:00')).toHaveCount(0);
    await expect(page.getByText('#1')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Ir a Práctica/i })).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });
  test('E2E tanda2 simulacro setup: examen sin preguntas muestra estado En preparación y alternativa real en desktop y mobile', async ({ page }) => {
    const fixtureCategories = [
      { id: 1, name: 'Urgencias' },
      { id: 2, name: 'Pediatría' },
    ];
    const emptyExam = {
      id: 99,
      name: 'Examen perron',
      category_id: 1,
      exam_questions: [],
      questions_count: 0,
      time_limit: null,
    };
    await page.route((url) => url.pathname === '/categories', (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(fixtureCategories),
    }));
    await page.route((url) => url.pathname === '/exams', (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([emptyExam]),
    }));

    for (const viewport of [
      { name: 'desktop', width: 1440, height: 900 },
      { name: 'mobile', width: 390, height: 844 },
    ]) {
      await test.step(viewport.name, async () => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.goto('/simulacro/setup', { waitUntil: 'domcontentloaded' });
        await expect(page.getByRole('heading', { name: 'Configurar Simulacro' })).toBeVisible();
        const allChip = page.getByRole('button', { name: 'Todas', exact: true });
        await expect(allChip).toHaveAttribute('aria-pressed', 'true');
        const examCard = page.getByRole('button', { name: /Examen perron/i });
        await expect(examCard).toBeDisabled();
        await expect(examCard).toContainText('0 preguntas');
        await expect(examCard).toContainText('En preparación');
        await expect(examCard).toContainText('Este examen aún no tiene preguntas cargadas.');
        await expect(page.getByText('Elige un simulacro disponible para comenzar')).toBeVisible();
        await expect(page.getByText('Se habilitará cuando el examen tenga preguntas')).toBeVisible();
        await expect(page.getByRole('button', { name: /Comenzar Simulacro/i })).toBeDisabled();
        await expect(page.getByRole('link', { name: /Editar mis especialidades/i })).toHaveAttribute('href', '/perfil');
        await expect(page.getByRole('link', { name: /Mientras tanto, repasa flashcards/i })).toHaveAttribute('href', '/flashcards/repaso');
        await expect(page.getByText('Configuración del Simulacro')).toHaveCount(0);
        await expectNoHorizontalOverflow(page);
      });
    }
  });

  test('E2E tanda2 simulacro resumen: recarga con el mismo state válido mantiene el resumen de esa sesión', async ({ page }) => {
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      window.history.replaceState(
        {
          key: 'e2e-valid-summary',
          state: { totalQuestions: 10, correctAnswers: 8, xpEarned: 400, timeElapsed: 120, userId: 7 },
        },
        '',
        '/simulacro/resumen'
      );
    });
    await page.reload({ waitUntil: 'domcontentloaded' });

    await expect(page.getByRole('heading', { name: 'Resumen de la Sesión' })).toBeVisible();
    await expect(page.getByText('Respuestas Correctas')).toBeVisible();
    await expect(page.getByText(/80%/).first()).toBeVisible();
    await expect(page.getByText('+400', { exact: true })).toBeVisible();
    await expect(page.getByText('02:00', { exact: true })).toBeVisible();
    await expect(page.getByText(/No hay una sesión para mostrar/i)).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
  });

});
