import { test, expect } from '../helpers/fixtures.js';
import { authStatePath } from '../helpers/paths.js';
import { expectNoHorizontalOverflow, apiGet } from '../helpers/tanda2.js';

const allowProdWrites = process.env.E2E_ALLOW_PROD_WRITES === '1';

test.describe('E2E tanda3: flashcards', () => {
  test.use({ storageState: authStatePath('player') });

  test('E2E tanda3 flashcards repaso: muestra estado real de /flashcards/due sin overflow', async ({ page }) => {
    await page.goto('/flashcards/repaso', { waitUntil: 'domcontentloaded' });
    const emptyHeading = page.getByRole('heading', { name: '¡Todo al día!' });
    const studyHeading = page.getByRole('heading', { name: 'Repaso Flashcards' });
    await expect(emptyHeading.or(studyHeading)).toBeVisible({ timeout: 15_000 });
    await expectNoHorizontalOverflow(page);

    const api = await apiGet(page, '/flashcards/due');
    expect(api.status).toBe(200);
    const due = api.data || [];

    if (due.length === 0) {
      await expect(emptyHeading).toBeVisible();
      await expect(page.getByText('Modo de demostración', { exact: false })).toHaveCount(0);
    } else {
      await expect(studyHeading).toBeVisible();
      // El backend devuelve user_flashcards con la flashcard anidada
      const firstCard = due[0]?.flashcard || due[0];
      await expect(page.getByText(firstCard.front).first()).toBeVisible();
      await expect(page.getByText('(demostración)', { exact: false })).toHaveCount(0);
      await page.getByRole('button', { name: /Mostrar Respuesta/i }).click();
      await expect(page.getByText(firstCard.back).first()).toBeVisible();
    }
  });

  test('E2E tanda3 flashcards repaso: layout con tarjeta cargada y botones de calidad sin overflow', async ({ page }) => {
    await page.route('**/flashcards/due', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 9001,
            flashcard_id: 501,
            flashcard: { id: 501, front: 'E2E Tarjeta de prueba layout', back: 'E2E Respuesta de prueba layout', category: 'General' },
          },
        ]),
      })
    );

    await page.goto('/flashcards/repaso', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('E2E Tarjeta de prueba layout').first()).toBeVisible({ timeout: 12_000 });
    await expectNoHorizontalOverflow(page);

    await page.getByRole('button', { name: /Mostrar Respuesta/i }).click();
    await expect(page.getByRole('button', { name: /Calificar como Otra vez/i })).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test('E2E tanda3 flashcards crear: categorías reales y guarda flashcard E2E', async ({ page }) => {
    test.skip(!allowProdWrites, 'Crea una flashcard real; requiere E2E_ALLOW_PROD_WRITES=1');
    await page.goto('/flashcards/crear', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#front-input')).toBeVisible();
    await expectNoHorizontalOverflow(page);

    const api = await apiGet(page, '/categories');
    expect(api.status).toBe(200);
    const categories = api.data || [];
    expect(categories.length).toBeGreaterThan(0);

    await expect(page.locator('#specialty-select')).toBeEnabled({ timeout: 12_000 });
    const showAll = page.getByRole('button', { name: 'Ver todas las especialidades' });
    if (await showAll.count()) await showAll.click();
    await expect
      .poll(async () => (await page.locator('#specialty-select option').allTextContents()).slice(1).map((t) => t.trim()).sort().join('|'))
      .toBe(categories.map((c) => c.name).sort().join('|'));

    const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
    await page.locator('#specialty-select').selectOption(String(categories[0].id));
    await page.locator('#front-input').fill(`E2E Flashcard ${suffix}`);
    await page.locator('#back-input').fill(`E2E Respuesta ${suffix}`);

    const createResponsePromise = page.waitForResponse(
      (res) => res.request().method() === 'POST' && /\/v2\/flashcards$/.test(new URL(res.url()).pathname)
    );
    await page.getByRole('button', { name: /Guardar Flashcard/i }).click();
    const createResponse = await createResponsePromise;
    expect(createResponse.status()).toBeLessThan(400);
    await expect(page.getByText('¡Flashcard creada!')).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test('E2E tanda3 flashcards generar: 503 muestra estado en construcción sin overflow', async ({ page }) => {
    await page.route('**/v2/ai/generate-flashcards', (route) =>
      route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'IA no configurada', available: false }),
      })
    );

    await page.goto('/flashcards/generar', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Generador de Flashcards con IA' })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await page.locator('#topic-input').fill('E2E Tema IA');
    await page.getByRole('button', { name: /Generar Sugerencias/i }).click();
    await expect(page.getByText('Generación con IA en construcción')).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test('E2E tanda3 flashcards generar: layout con sugerencias cargadas sin overflow', async ({ page }) => {
    await page.route('**/v2/ai/generate-flashcards', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: 1, front: 'E2E Pregunta IA 1', back: 'E2E Respuesta IA 1' },
          { id: 2, front: 'E2E Pregunta IA 2', back: 'E2E Respuesta IA 2' },
        ]),
      })
    );

    await page.goto('/flashcards/generar', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Generador de Flashcards con IA' })).toBeVisible();
    await page.locator('#topic-input').fill('E2E Tema IA layout');
    await page.getByRole('button', { name: /Generar Sugerencias/i }).click();
    await expect(page.getByText('Flashcards Generadas')).toBeVisible();
    await expect(page.getByText('Q: E2E Pregunta IA 1')).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });
});
