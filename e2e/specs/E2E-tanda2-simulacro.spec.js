import { test, expect } from '../helpers/fixtures.js';
import { authStatePath } from '../helpers/paths.js';
import { expectNoHorizontalOverflow, apiGet } from '../helpers/tanda2.js';

const allowProdWrites = process.env.E2E_ALLOW_PROD_WRITES === '1';

test.describe('E2E tanda2: simulacro', () => {
  test.use({ storageState: authStatePath('player') });

  test('E2E tanda2 simulacro setup: especialidades reales de /categories sin scroll horizontal', async ({ page }) => {
    await page.goto('/simulacro/setup', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Configurar Simulacro' })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    const api = await apiGet(page, '/categories');
    expect(api.status).toBe(200);
    await expect(page.locator('#mock-exam-specialties-list button').first()).toBeVisible({ timeout: 12_000 });
    const showAll = page.getByRole('button', { name: 'Ver todas las especialidades' });
    if (await showAll.count()) await showAll.click();
    const specialtySection = page.locator('section', { hasText: 'Especialidad' }).first();
    for (const name of (api.data || []).map((c) => c.name)) {
      await expect(specialtySection.getByRole('button', { name, exact: true })).toBeVisible();
    }
  });

  test('E2E tanda2 simulacro: flujo setup -> responder -> resumen', async ({ page }) => {
    await page.goto('/simulacro/setup', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Configurar Simulacro' })).toBeVisible();
    const examsApi = await apiGet(page, '/exams');
    expect(examsApi.status).toBe(200);
    const exams = Array.isArray(examsApi.data) ? examsApi.data : [];
    const exam = exams.find(
      (item) => item?.active !== false && Array.isArray(item?.exam_questions) && item.exam_questions.length > 0
    );
    test.skip(!exam, 'No hay exámenes activos con preguntas en producción');
    test.skip(!allowProdWrites, 'Crea un user_exam; requiere E2E_ALLOW_PROD_WRITES=1');

    await expect(page.getByText(exam.name, { exact: true }).first()).toBeVisible();
    await page.getByText(exam.name, { exact: true }).first().click();
    const startResponsePromise = page.waitForResponse(
      (res) => res.request().method() === 'POST' && /\/user_exams$/.test(new URL(res.url()).pathname)
    );
    await page.getByRole('button', { name: /Comenzar Simulacro/i }).click();
    const startResponse = await startResponsePromise;
    expect(startResponse.status()).toBe(201);
    await expect(page).toHaveURL(/\/simulacro\/sesion\/\d+$/);

    const questionCount = exam.exam_questions.length;
    const completeResponsePromise = page.waitForResponse(
      (res) => ['PUT', 'PATCH'].includes(res.request().method()) && /\/user_exams\/\d+$/.test(new URL(res.url()).pathname)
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
