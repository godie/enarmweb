import { test, expect } from '../helpers/fixtures.js';
import { authStatePath } from '../helpers/paths.js';
import { expectNoHorizontalOverflow, apiGet } from '../helpers/tanda2.js';

const API_HOST = 'https://enarmapi.godieboy.com';
const ADMIN_PAGE_SIZE = 10;

function expectCleanFlow(flowLog) {
  const apiErrors = flowLog.apiResponsesAtLeast400.filter((r) => r.url.startsWith(API_HOST));
  expect(flowLog.pageErrors, `pageErrors: ${JSON.stringify(flowLog.pageErrors)}`).toEqual([]);
  expect(flowLog.consoleErrors, `consoleErrors: ${JSON.stringify(flowLog.consoleErrors)}`).toEqual([]);
  expect(apiErrors, `API>=400: ${JSON.stringify(apiErrors)}`).toEqual([]);
}

async function openAndReload(page, path, ready) {
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  await expect(ready).toBeVisible({ timeout: 25_000 });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(ready).toBeVisible({ timeout: 25_000 });
}

const routes = [
  {
    name: 'resumen V2 (/admin)',
    path: '/admin',
    ready: (page) => page.getByRole('heading', { name: 'Panel de Administración' }),
    verify: async (page) => {
      const api = await apiGet(page, '/v2/admin/stats');
      expect(api.status).toBe(200);
      const display = await page.evaluate(() => {
        const out = {};
        for (const card of document.querySelectorAll('.v2-page-container .v2-card')) {
          const label = card.querySelector('.v2-label-medium')?.textContent.trim();
          const value = card.querySelector('.v2-headline-medium')?.textContent.trim();
          if (label && value) out[label] = value;
        }
        return out;
      });
      expect(display['Usuarios Totales']).toBe(String(api.data.totalUsers));
      expect(display['Activos Hoy']).toBe(String(api.data.activeUsersToday));
      expect(display['Nuevas Suscripciones']).toBe(`+${api.data.newSubscriptions}`);
      await expect(page.getByRole('heading', { name: 'Estado de Servicios' })).toBeVisible();
    },
  },
  {
    name: 'resumen redirect (/admin/resumen)',
    path: '/admin/resumen',
    ready: (page) => page.getByRole('heading', { name: 'Panel de Administración' }),
    verify: async (page) => {
      expect(new URL(page.url()).pathname).toBe('/admin');
    },
  },
  {
    name: 'casos V2 (/admin/casos/1)',
    path: '/admin/casos/1',
    ready: (page) => page.locator('h4', { hasText: /^Casos Clínicos \(\d+\)$/ }),
    verify: async (page) => {
      const api = await apiGet(page, '/clinical_cases?page=1');
      expect(api.status).toBe(200);
      const first = api.data.clinical_cases[0];
      const heading = await page.locator('h4', { hasText: /^Casos Clínicos \(\d+\)$/ }).innerText();
      expect(heading).toContain(`(${api.data.total_entries})`);
      const rows = page.locator('table tbody tr');
      expect(await rows.count()).toBe(api.data.clinical_cases.length);
      const firstCells = await rows.first().locator('td').allTextContents();
      expect(firstCells[0].trim()).toBe(first.name);
      const detail = await apiGet(page, `/clinical_cases/${first.id}`);
      expect(detail.status).toBe(200);
      expect.soft(
        firstCells[3].trim(),
        `V1 Caso #${first.id}: la columna Preguntas debe coincidir con GET /clinical_cases/${first.id}`
      ).toBe(String(detail.data.questions?.length ?? 0));
    },
  },
  {
    name: 'preguntas V2 (/admin/questions)',
    path: '/admin/questions',
    ready: (page) => page.locator('h4', { hasText: /^Gestión de Preguntas \(\d+\)$/ }),
    verify: async (page) => {
      const api = await apiGet(page, '/questions');
      expect(api.status).toBe(200);
      const first = api.data.questions[0];
      const rows = page.locator('table tbody tr');
      expect(await rows.first().innerText()).toContain(first.text);
      const heading = await page.locator('h4', { hasText: /^Gestión de Preguntas \(\d+\)$/ }).innerText();
      const shown = Number(heading.match(/\((\d+)\)/)?.[1]);
      expect.soft(shown, 'V1 Questions debe mostrar el total real de /questions (y paginar)').toBe(api.data.total_entries);
    },
  },
  {
    name: 'examenes V2 (/admin/examenes)',
    path: '/admin/examenes',
    ready: (page) => page.getByRole('heading', { name: 'Gestión de Exámenes' }),
    verify: async (page) => {
      const api = await apiGet(page, '/exams');
      expect(api.status).toBe(200);
      expect(Array.isArray(api.data), 'GET /exams debe devolver un arreglo').toBe(true);
      const rows = page.locator('table tbody tr');
      if (api.data.length === 0) {
        await expect(page.getByText('No hay exámenes configurados')).toBeVisible();
        await expect(rows).toHaveCount(1);
      } else {
        await expect(rows).toHaveCount(Math.min(api.data.length, ADMIN_PAGE_SIZE));
        expect(await rows.first().innerText()).toContain(api.data[0].name);
      }
    },
  },
  {
    name: 'especialidades (/admin/especialidades)',
    path: '/admin/especialidades',
    ready: (page) => page.getByRole('heading', { name: 'Especialidades' }),
    verify: async (page) => {
      await expect(page.getByText('Cargando…')).toHaveCount(0);
      const api = await apiGet(page, '/categories');
      expect(api.status).toBe(200);
      expect(Array.isArray(api.data), 'GET /categories debe devolver un arreglo').toBe(true);
      const rows = page.locator('table tbody tr');
      if (api.data.length === 0) {
        await expect(page.getByText('No hay especialidades registradas.')).toBeVisible();
        await expect(rows).toHaveCount(1);
      } else {
        await expect(rows).toHaveCount(Math.min(api.data.length, ADMIN_PAGE_SIZE));
        expect(await rows.first().innerText()).toContain(api.data[0].name);
      }
    },
  },
  {
    name: 'usuarios V2 (/admin/usuarios)',
    path: '/admin/usuarios',
    ready: (page) => page.getByRole('heading', { name: 'Gestión de Usuarios' }),
    verify: async (page) => {
      const api = await apiGet(page, '/users');
      expect(api.status).toBe(200);
      const users = Array.isArray(api.data) ? api.data : (api.data?.users || []);
      const rows = page.locator('table tbody tr');
      expect(await rows.count()).toBeGreaterThanOrEqual(users.length);
      expect(await rows.count()).toBeGreaterThan(0);
    },
  },
  {
    name: 'players redirect (/admin/players)',
    path: '/admin/players',
    ready: (page) => page.getByRole('heading', { name: 'Gestión de Usuarios' }),
    verify: async (page) => {
      expect(new URL(page.url()).pathname).toBe('/admin/usuarios');
      expect(await page.locator('table tbody tr').count()).toBeGreaterThan(0);
    },
  },
  {
    name: 'flashcards V2 (/admin/flashcards)',
    path: '/admin/flashcards',
    ready: (page) => page.locator('h4', { hasText: /^Flashcards del Sistema \(\d+\)$/ }),
    verify: async (page) => {
      const api = await apiGet(page, '/flashcards');
      expect(api.status).toBe(200);
      expect(Array.isArray(api.data), 'GET /flashcards debe devolver un arreglo').toBe(true);
      const rows = page.locator('table tbody tr');
      if (api.data.length === 0) {
        await expect(page.getByText('No se encontraron flashcards con los filtros actuales.')).toBeVisible();
        await expect(rows).toHaveCount(1);
      } else {
        const first = api.data[0];
        await expect(rows).toHaveCount(Math.min(api.data.length, ADMIN_PAGE_SIZE));
        await expect.soft(
          page.getByText('Sin pregunta', { exact: true }),
          'Flashcards V2 debe mostrar frente real de GET /flashcards'
        ).toHaveCount(0);
        await expect.soft(
          page.getByText(first.front, { exact: true }).first(),
          'Flashcards V2 debe mostrar el front real de GET /flashcards'
        ).toBeVisible();
      }
    },
  },
  {
    name: 'moderacion de flashcards (/admin/flashcards/moderacion)',
    path: '/admin/flashcards/moderacion',
    ready: (page) => page.getByRole('heading', { name: 'Moderación de Flashcards' }),
    verify: async (page) => {
      await expect(page.getByText('Cargando…')).toHaveCount(0);
      const api = await apiGet(page, '/v2/admin/flashcards/pending');
      expect(api.status).toBe(200);
      const rows = page.locator('table tbody tr');
      if (api.data.length === 0) {
        await expect(page.getByText('No hay flashcards pendientes de aprobación.')).toBeVisible();
      } else {
        expect(await rows.first().innerText()).toContain(api.data[0].front);
      }
    },
  },
  {
    name: 'contribuciones (/admin/contribuciones)',
    path: '/admin/contribuciones',
    ready: (page) => page.getByRole('heading', { name: 'Contribuciones' }),
    verify: async (page) => {
      const api = await apiGet(page, '/clinical_cases?status=pending&page=1');
      expect(api.status).toBe(200);
      expect(Array.isArray(api.data?.clinical_cases), 'GET /clinical_cases debe devolver clinical_cases[]').toBe(true);
      const pending = Number(api.data.total_entries);
      expect(Number.isInteger(pending) && pending >= 0, 'total_entries debe ser un entero').toBe(true);
      if (pending === 0) {
        await expect(page.getByText('No hay contribuciones pendientes por revisar.')).toBeVisible();
      } else {
        await expect(page.locator('article')).toHaveCount(pending);
        if (api.data.clinical_cases[0]?.name) {
          await expect(page.getByText(api.data.clinical_cases[0].name, { exact: true }).first()).toBeVisible();
        }
      }
    },
  },
  {
    name: 'logros (/admin/logros)',
    path: '/admin/logros',
    ready: (page) => page.getByRole('heading', { name: 'Gestión de Logros' }),
    verify: async (page) => {
      await expect(page.getByText('Cargando…')).toHaveCount(0);
      const api = await apiGet(page, '/achievements');
      expect(api.status).toBe(200);
      expect(Array.isArray(api.data), 'GET /achievements debe devolver un arreglo').toBe(true);
      const rows = page.locator('table tbody tr');
      if (api.data.length === 0) {
        await expect(page.getByText('No hay logros configurados.')).toBeVisible();
        await expect(rows).toHaveCount(1);
      } else {
        await expect(rows).toHaveCount(Math.min(api.data.length, ADMIN_PAGE_SIZE));
        expect(await rows.first().innerText()).toContain(api.data[0].name);
      }
    },
  },
];

test.describe('E2E tanda4: admin solo lectura', () => {
  test.use({ storageState: authStatePath('admin') });

  for (const route of routes) {
    test(`E2E tanda4 admin: ${route.name} abre, recarga y muestra datos reales sin overflow`, async ({ page, flowLog }) => {
      await openAndReload(page, route.path, route.ready(page));
      expectCleanFlow(flowLog);
      await expectNoHorizontalOverflow(page);
      await route.verify(page);
      expectCleanFlow(flowLog);
    });
  }

  test('E2E tanda4 admin: enlace editar de casos abre V2 editor con datos mock (solo abrir)', async ({ page, flowLog }) => {
    const categories = [
      { id: 1, name: 'Urgencias' },
      { id: 2, name: 'Pediatría' },
    ];
    const detail = {
      id: 55,
      name: 'Caso mock',
      description: 'Descripción mock',
      category_id: 2,
      status: 'published',
      questions: [
        {
          id: 201,
          text: '¿Pregunta mock?',
          answers: [
            { id: 301, text: 'Respuesta mock', is_correct: true, description: 'Justificación mock' },
            { id: 302, text: 'Respuesta mock 2', is_correct: false, description: '' },
          ],
        },
      ],
    };
    await page.route((url) => url.pathname === '/categories', (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(categories),
    }));
    await page.route((url) => url.pathname === '/clinical_cases', (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ current_page: 1, per_page: 10, total_entries: 1, clinical_cases: [{ ...detail, questions_count: 1 }] }),
    }));
    await page.route((url) => url.pathname === '/clinical_cases/55', (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(detail),
    }));

    await page.goto('/admin/casos/1', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h4', { hasText: /^Casos Clínicos \(\d+\)$/ })).toBeVisible();
    const editLink = page.locator('a[href="/admin/edit/caso/55"]');
    await expect(editLink).toBeVisible();

    await editLink.click({ timeout: 8_000 });
    await expect(page).toHaveURL(/\/admin\/edit\/caso\/55$/);
    await expect(page.getByRole('heading', { name: 'Editar caso clínico' })).toBeVisible();
    await expect(page.locator('#name')).toHaveValue('Caso mock');
    await expect(page.locator('#description')).toHaveValue('Descripción mock');
    await expect(page.locator('#category_id')).toHaveValue('2');
    await expect(page.locator('#status')).toHaveValue('published');
    await expect(page.locator('[name="questions[0][text]"]')).toHaveValue('¿Pregunta mock?');
    await expect(page.locator('[name="questions[0][answers][0][text]"]')).toHaveValue('Respuesta mock');
    await expect(page.getByRole('button', { name: /Guardar caso clínico/i })).toBeVisible();
    expectCleanFlow(flowLog);
    await expectNoHorizontalOverflow(page);
  });

  test('E2E admin caso editor: nuevo caso con mocks valida, guarda pregunta/respuestas y navega en desktop y mobile', async ({ page, flowLog }) => {
    const categories = [
      { id: 1, name: 'Urgencias' },
      { id: 2, name: 'Pediatría' },
    ];
    const savedPayloads = [];
    await page.route((url) => url.pathname === '/categories', (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(categories),
    }));
    await page.route((url) => url.pathname === '/clinical_cases', (route) => {
      const method = route.request().method();
      if (method === 'POST') {
        const payload = route.request().postDataJSON();
        savedPayloads.push(payload);
        return route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ id: 99, ...payload.clinical_case }),
        });
      }
      if (method === 'GET') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ current_page: 1, per_page: 10, total_entries: 0, clinical_cases: [] }),
        });
      }
      return route.fulfill({ status: 405, contentType: 'application/json', body: JSON.stringify({ error: 'Método no esperado en mock' }) });
    });

    for (const viewport of [
      { name: 'desktop', width: 1440, height: 900 },
      { name: 'mobile', width: 390, height: 844 },
    ]) {
      await test.step(viewport.name, async () => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.goto('/admin/new/caso', { waitUntil: 'domcontentloaded' });
        await expect(page.getByRole('heading', { name: 'Nuevo caso clínico' })).toBeVisible();
        await expect(page.locator('#category_id option[value="1"]')).toHaveCount(1);
        await expectNoHorizontalOverflow(page);

        if (viewport.name === 'mobile') {
          const payloadsBeforeValidation = savedPayloads.length;
          await page.getByRole('button', { name: /Guardar caso clínico/i }).click();
          await expect(page.getByRole('alert')).toContainText('Completa los campos obligatorios marcados con * y selecciona una respuesta correcta antes de guardar.');
          expect(savedPayloads).toHaveLength(payloadsBeforeValidation);
        }

        await page.locator('#name').fill('Caso E2E mock');
        await page.locator('#category_id').selectOption('1');
        await page.locator('#description').fill('Descripción clínica mock');
        await expect(page.getByText(`${'Descripción clínica mock'.length} / 2000 caracteres`)).toBeVisible();
        await page.locator('#question-text-0').fill('¿Pregunta mock?');
        for (let i = 0; i < 4; i += 1) {
          await page.locator(`#answer-text-0-${i}`).fill(`Respuesta mock ${i + 1}`);
        }
        await page.locator('#answer-correct-0-0').check();
        await page.locator('#answer-description-0-0').fill('Justificación mock');
        await page.getByRole('button', { name: /Guardar caso clínico/i }).click();
        const popup = page.locator('.swal2-popup');
        await expect(popup).toContainText('Se ha guardado correctamente');
        await popup.locator('.swal2-confirm').click();
        await expect(page).toHaveURL(/\/admin\/casos\/1$/, { timeout: 20000 });

        const sent = savedPayloads[savedPayloads.length - 1].clinical_case;
        expect(sent.name).toBe('Caso E2E mock');
        expect(sent.category_id).toBe(1);
        expect(sent.status).toBe('pending');
        expect(sent.questions_attributes[0].text).toBe('¿Pregunta mock?');
        expect(sent.questions_attributes[0].answers_attributes).toHaveLength(4);
        expect(sent.questions_attributes[0].answers_attributes[0]).toEqual({
          text: 'Respuesta mock 1',
          is_correct: true,
          description: 'Justificación mock',
        });
      });
    }
    expect(savedPayloads).toHaveLength(2);
    expectCleanFlow(flowLog);
  });

  test('E2E admin caso editor: editar caso existente envía _destroy: true al quitar pregunta y respuesta (mocks)', async ({ page, flowLog }) => {
    const categories = [
      { id: 1, name: 'Urgencias' },
      { id: 2, name: 'Pediatría' },
    ];
    const detail = {
      id: 55,
      name: 'Caso mock',
      description: 'Descripción mock',
      category_id: 2,
      status: 'published',
      questions: [
        {
          id: 201,
          text: '¿Pregunta mock?',
          answers: [
            { id: 301, text: 'Respuesta mock', is_correct: true, description: 'Justificación mock' },
            { id: 302, text: 'Respuesta mock 2', is_correct: false, description: '' },
          ],
        },
        {
          id: 202,
          text: '¿Pregunta mock 2?',
          answers: [
            { id: 303, text: 'Respuesta mock 3', is_correct: false, description: '' },
            { id: 304, text: 'Respuesta mock 4', is_correct: true, description: '' },
          ],
        },
      ],
    };
    let savedPayload = null;
    await page.route((url) => url.pathname === '/categories', (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(categories),
    }));
    await page.route((url) => url.pathname === '/clinical_cases', (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ current_page: 1, per_page: 10, total_entries: 0, clinical_cases: [] }),
    }));
    await page.route((url) => url.pathname === '/clinical_cases/55', (route) => {
      if (route.request().method() === 'GET') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(detail) });
      }
      if (route.request().method() === 'PUT') {
        savedPayload = route.request().postDataJSON();
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...detail }) });
      }
      return route.fulfill({ status: 405, contentType: 'application/json', body: JSON.stringify({ error: 'Método no esperado en mock' }) });
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/admin/edit/caso/55', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Editar caso clínico' })).toBeVisible();
    await expect(page.locator('#name')).toHaveValue('Caso mock');
    await expect(page.locator('#category_id')).toHaveValue('2');
    await expect(page.locator('#status')).toHaveValue('published');
    await expect(page.locator('[name="questions[0][text]"]')).toHaveValue('¿Pregunta mock?');
    await expectNoHorizontalOverflow(page);

    await page.getByRole('button', { name: 'Eliminar respuesta 2 de pregunta 1' }).click();
    await page.getByRole('button', { name: 'Eliminar pregunta 2' }).click();
    await expect(page.locator('[name="questions[1][text]"]')).toHaveCount(0);
    await page.getByRole('button', { name: /Guardar caso clínico/i }).click();
    const popup = page.locator('.swal2-popup');
    await expect(popup).toContainText('Se ha guardado correctamente');
    await popup.locator('.swal2-confirm').click();
    await expect(page).toHaveURL(/\/admin\/casos\/1$/, { timeout: 20000 });
    await expectNoHorizontalOverflow(page);

    expect(savedPayload).toBeTruthy();
    const sent = savedPayload.clinical_case;
    expect(sent).toMatchObject({
      name: 'Caso mock',
      category_id: 2,
      status: 'published',
      questions_attributes: [
        {
          id: 201,
          text: '¿Pregunta mock?',
          answers_attributes: [
            { id: 301, text: 'Respuesta mock', is_correct: true, description: 'Justificación mock' },
            { id: 302, _destroy: true },
          ],
        },
        { id: 202, _destroy: true },
      ],
    });
    expectCleanFlow(flowLog);
  });

  test('E2E admin pregunta editor: crear con caso clínico, validar y guardar (mocks, desktop y mobile)', async ({ page, flowLog }) => {
    const categories = [
      { id: 1, name: 'Urgencias' },
      { id: 2, name: 'Pediatría' },
    ];
    const savedPayloads = [];
    await page.route((url) => url.pathname === '/categories', (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(categories),
    }));
    await page.route((url) => url.pathname === '/clinical_cases', (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        current_page: 1,
        per_page: 10,
        total_entries: 1,
        clinical_cases: [{ id: 55, name: 'Caso clínico mock', category_id: 2 }],
      }),
    }));
    await page.route((url) => url.pathname === '/questions', (route) => {
      const method = route.request().method();
      if (method === 'POST') {
        const payload = route.request().postDataJSON();
        savedPayloads.push(payload);
        return route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ id: 99, ...payload.question }),
        });
      }
      if (method === 'GET') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ current_page: 1, per_page: 10, total_entries: 0, questions: [] }),
        });
      }
      return route.fulfill({ status: 405, contentType: 'application/json', body: JSON.stringify({ error: 'Método no esperado en mock' }) });
    });

    for (const viewport of [
      { name: 'desktop', width: 1440, height: 900 },
      { name: 'mobile', width: 390, height: 844 },
    ]) {
      await test.step(viewport.name, async () => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.goto('/admin/questions/new', { waitUntil: 'domcontentloaded' });
        await expect(page.getByRole('heading', { name: 'Nueva pregunta' })).toBeVisible();
        await expect(page.locator('#question-category option[value="1"]')).toHaveCount(1);
        await expect(page.locator('input[id^="answer-text-"]')).toHaveCount(4);
        await expectNoHorizontalOverflow(page);

        if (viewport.name === 'mobile') {
          const payloadsBeforeValidation = savedPayloads.length;
          await page.getByRole('button', { name: /Guardar pregunta/i }).click();
          await expect(page.locator('.v2-case-editor-error[role="alert"]')).toContainText('Completa los campos obligatorios marcados con * y selecciona una respuesta correcta antes de guardar.');
          expect(savedPayloads).toHaveLength(payloadsBeforeValidation);
        }

        await page.locator('#question-text').fill('¿Pregunta mock?');
        await expect(page.getByText('15 / 1000 caracteres')).toBeVisible();
        await page.locator('#question-case-search').fill('Caso clínico');
        await page.getByRole('option', { name: 'Caso clínico mock' }).click();
        await expect(page.locator('.v2-case-editor-case-name')).toHaveText('Caso clínico mock');
        await expect(page.locator('#question-category')).toHaveValue('2');
        await expect(page.locator('#question-category')).toBeDisabled();
        await expect(page.getByText('Especialidad heredada: Pediatría')).toBeVisible();

        for (let i = 0; i < 4; i += 1) {
          await page.locator('input[id^="answer-text-"]').nth(i).fill(`Respuesta mock ${i + 1}`);
        }
        await page.locator('input[id^="answer-correct-"]').nth(0).check();
        await page.locator('textarea[id^="answer-description-"]').nth(0).fill('Explicación mock');
        await page.getByRole('button', { name: /Guardar pregunta/i }).click();
        const popup = page.locator('.swal2-popup');
        await expect(popup).toContainText('Pregunta creada correctamente.');
        await popup.locator('.swal2-confirm').click();
        await expect(page).toHaveURL(/\/admin\/questions$/, { timeout: 20000 });

        const sent = savedPayloads[savedPayloads.length - 1].question;
        expect(sent).toMatchObject({
          id: 0,
          text: '¿Pregunta mock?',
          clinical_case_id: 55,
          category_id: null,
        });
        expect(sent.answers_attributes).toHaveLength(4);
        expect(sent.answers_attributes[0]).toEqual({
          text: 'Respuesta mock 1',
          description: 'Explicación mock',
          is_correct: true,
        });
        expect(sent.answers_attributes[1].is_correct).toBe(false);
      });
    }
    expect(savedPayloads).toHaveLength(2);
    expectCleanFlow(flowLog);
  });

  test('E2E admin pregunta editor: editar con 422, guardias de cambios y _destroy: true al quitar respuesta (mocks)', async ({ page, flowLog }) => {
    const categories = [
      { id: 1, name: 'Urgencias' },
      { id: 2, name: 'Pediatría' },
    ];
    const detail = {
      id: 9,
      text: '¿Pregunta original?',
      category_id: null,
      clinical_case_id: 55,
      clinical_case: { id: 55, name: 'Caso clínico mock', category_id: 2 },
      answers: [
        { id: 101, text: 'Respuesta A', description: 'Explicación A', is_correct: true },
        { id: 102, text: 'Respuesta B', description: '', is_correct: false },
        { id: 103, text: 'Respuesta C', description: '', is_correct: false },
      ],
    };
    let failNextPut = true;
    let savedPayload = null;
    await page.route((url) => url.pathname === '/categories', (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(categories),
    }));
    await page.route((url) => url.pathname === '/questions/9', (route) => {
      const method = route.request().method();
      if (method === 'GET') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(detail) });
      }
      if (method === 'PUT') {
        const payload = route.request().postDataJSON();
        if (failNextPut) {
          failNextPut = false;
          return route.fulfill({
            status: 422,
            contentType: 'application/json',
            body: JSON.stringify({ errors: ['La respuesta correcta ya fue confirmada', 'No se puede cambiar la clave'] }),
          });
        }
        savedPayload = payload;
        detail.text = payload.question.text;
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(detail) });
      }
      return route.fulfill({ status: 405, contentType: 'application/json', body: JSON.stringify({ error: 'Método no esperado en mock' }) });
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/admin/questions/9/edit', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Editar pregunta' })).toBeVisible();
    await expect(page.locator('#question-text')).toHaveValue('¿Pregunta original?');
    await expect(page.locator('#question-category')).toHaveValue('2');
    await expect(page.locator('#question-category')).toBeDisabled();
    await expect(page.locator('.v2-case-editor-case-name')).toHaveText('Caso clínico mock');
    await expect(page.locator('input[id^="answer-text-"]')).toHaveCount(3);
    await expectNoHorizontalOverflow(page);

    await page.getByRole('button', { name: 'Eliminar respuesta 3' }).click();
    await expect(page.locator('input[id^="answer-text-"]')).toHaveCount(2);
    await page.locator('#question-text').fill('¿Pregunta editada?');

    await page.getByRole('button', { name: 'Volver', exact: true }).click();
    await expect(page.locator('.swal2-popup')).toContainText('Cambios sin guardar');
    await page.locator('.swal2-cancel').click();
    await expect(page).toHaveURL(/\/admin\/questions\/9\/edit$/);

    await page.getByRole('button', { name: /Guardar pregunta/i }).click();
    await expect(page.locator('.v2-case-editor-error[role="alert"]')).toContainText('La respuesta correcta ya fue confirmada No se puede cambiar la clave');
    await expect(page.locator('.swal2-popup')).toContainText('La respuesta correcta ya fue confirmada No se puede cambiar la clave');
    await page.locator('.swal2-confirm').click();

    await page.getByRole('button', { name: /Guardar pregunta/i }).click();
    const successPopup = page.locator('.swal2-popup');
    await expect(successPopup).toContainText('Pregunta actualizada correctamente.');
    await successPopup.locator('.swal2-confirm').click();
    await expect(page).toHaveURL(/\/admin\/questions\/9$/, { timeout: 20000 });
    await expect(page.getByRole('heading', { name: 'Ver pregunta #9' })).toBeVisible();
    await expect(page.locator('#question-text')).toHaveValue('¿Pregunta editada?');
    await expect(page.locator('#question-text')).toBeDisabled();
    await expect(page.getByRole('button', { name: /Editar pregunta/i })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    expect(savedPayload).toBeTruthy();
    expect(savedPayload.question).toMatchObject({
      id: 9,
      text: '¿Pregunta editada?',
      clinical_case_id: 55,
      category_id: null,
      answers_attributes: [
        { id: 101, text: 'Respuesta A', description: 'Explicación A', is_correct: true },
        { id: 102, text: 'Respuesta B', description: '', is_correct: false },
        { id: 103, _destroy: true },
      ],
    });
    expect(flowLog.pageErrors, `pageErrors: ${JSON.stringify(flowLog.pageErrors)}`).toEqual([]);
    const unexpectedConsoleErrors = flowLog.consoleErrors.filter((entry) => !entry.text.includes('422'));
    expect(unexpectedConsoleErrors, `consoleErrors: ${JSON.stringify(unexpectedConsoleErrors)}`).toEqual([]);
    const unexpectedApiErrors = flowLog.apiResponsesAtLeast400.filter((r) => !(
      r.method === 'PUT' && r.status === 422 && r.url.startsWith(`${API_HOST}/questions/9`)
    ));
    expect(unexpectedApiErrors, `API>=400: ${JSON.stringify(unexpectedApiErrors)}`).toEqual([]);
  });

  test('E2E admin examen editor: crear con preguntas y caso, validar activo sin preguntas y guardar (mocks, desktop y mobile)', async ({ page, flowLog }) => {
    const categories = [
      { id: 1, name: 'Urgencias' },
      { id: 2, name: 'Pediatría' },
    ];
    const questions = [
      {
        id: 101,
        text: '¿Trauma grave?',
        category_id: 1,
        category: { id: 1, name: 'Urgencias' },
        clinical_case_id: null,
        clinical_case: null,
        needs_review: false,
        answers: [
          { id: 1, text: 'Sí', is_correct: true },
          { id: 2, text: 'No', is_correct: false },
        ],
      },
      {
        id: 102,
        text: '¿Otra pregunta?',
        category_id: 2,
        category: { id: 2, name: 'Pediatría' },
        clinical_case_id: 55,
        clinical_case: { id: 55, name: 'Caso E2E' },
        needs_review: false,
        answers: [
          { id: 3, text: 'Sí', is_correct: false },
          { id: 4, text: 'No', is_correct: true },
        ],
      },
    ];
    const savedPayloads = [];
    await page.route((url) => url.pathname === '/categories', (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(categories),
    }));
    await page.route((url) => url.pathname === '/questions', (route) => {
      const q = new URL(route.request().url()).searchParams.get('q') || '';
      const list = q ? questions.filter((question) => question.text.toLowerCase().includes(q.toLowerCase())) : questions;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ current_page: 1, per_page: 10, total_entries: list.length, questions: list }),
      });
    });
    await page.route((url) => url.pathname === '/clinical_cases', (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        current_page: 1,
        per_page: 10,
        total_entries: 1,
        clinical_cases: [{ id: 55, name: 'Caso E2E', category_id: 1 }],
      }),
    }));
    await page.route((url) => url.pathname === '/clinical_cases/55', (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 55,
        name: 'Caso E2E',
        category_id: 1,
        questions: [
          { id: 201, text: 'Pregunta de caso 1', category_id: 1, needs_review: false, answers: [{ id: 21, is_correct: true }] },
          { id: 202, text: 'Pregunta de caso 2', category_id: 1, needs_review: false, answers: [{ id: 22, is_correct: true }] },
        ],
      }),
    }));
    await page.route((url) => url.pathname === '/exams', (route) => {
      const method = route.request().method();
      if (method === 'POST') {
        const payload = route.request().postDataJSON();
        savedPayloads.push(payload);
        return route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ id: 99, ...payload.exam }),
        });
      }
      if (method === 'GET') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
      }
      return route.fulfill({ status: 405, contentType: 'application/json', body: JSON.stringify({ error: 'Método no esperado en mock' }) });
    });

    for (const viewport of [
      { name: 'desktop', width: 1440, height: 900 },
      { name: 'mobile', width: 390, height: 844 },
    ]) {
      await test.step(viewport.name, async () => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.goto('/admin/new/exam', { waitUntil: 'domcontentloaded' });
        await expect(page.getByRole('heading', { name: 'Nuevo examen' })).toBeVisible();
        await expect(page.locator('#exam-category option[value="1"]')).toHaveCount(1);
        await expect(page.getByText('Preguntas seleccionadas (0)')).toBeVisible();
        await expect(page.locator('#exam-active')).not.toBeChecked();
        await expectNoHorizontalOverflow(page);

        await page.locator('#exam-name').fill('Examen E2E mock');
        await page.locator('#exam-category').selectOption('1');

        if (viewport.name === 'mobile') {
          const payloadsBeforeValidation = savedPayloads.length;
          await page.locator('#exam-active').check();
          await page.getByRole('button', { name: 'Crear examen' }).click();
          await expect(page.locator('.v2-case-editor-error[role="alert"]')).toContainText('Un examen activo necesita al menos una pregunta. Agrega preguntas o desactívalo antes de guardar.');
          expect(savedPayloads).toHaveLength(payloadsBeforeValidation);
        }

        await page.locator('#exam-description').fill('Descripción examen mock');
        await page.locator('#exam-passing-score').fill('60');
        await page.locator('#exam-time-limit').fill('30');

        await page.locator('#exam-question-search').fill('trauma');
        await page.getByRole('button', { name: 'Buscar preguntas' }).click();
        const questionRow = page.locator('section', { has: page.getByRole('heading', { name: 'Agregar preguntas', exact: true }) })
          .locator('tbody tr')
          .filter({ has: page.getByRole('cell', { name: '¿Trauma grave?', exact: true }) });
        await expect(questionRow).toBeVisible();
        await questionRow.getByRole('button', { name: 'Agregar', exact: true }).click();
        await expect(page.getByText('Preguntas seleccionadas (1)')).toBeVisible();
        await page.getByLabel('Puntos de pregunta 1').fill('2');

        const caseRow = page.locator('section', { has: page.getByRole('heading', { name: 'Agregar por caso clínico', exact: true }) })
          .locator('tbody tr')
          .filter({ has: page.getByRole('cell', { name: 'Caso E2E', exact: true }) });
        await expect(caseRow).toBeVisible();
        await caseRow.getByRole('button', { name: 'Agregar sus preguntas', exact: true }).click();
        await expect(page.getByText('Preguntas seleccionadas (3)')).toBeVisible();
        await expect(page.getByText('Se agregaron 2 pregunta(s) del caso.')).toBeVisible();
        await page.getByLabel('Quitar pregunta 3').click();
        await expect(page.getByText('Preguntas seleccionadas (2)')).toBeVisible();

        await page.locator('#exam-active').check();
        await page.getByRole('button', { name: 'Crear examen' }).click();
        await expect(page).toHaveURL(/\/admin\/examenes$/, { timeout: 20000 });

        const sent = savedPayloads[savedPayloads.length - 1].exam;
        expect(sent).toMatchObject({
          name: 'Examen E2E mock',
          description: 'Descripción examen mock',
          category_id: 1,
          active: true,
          passing_score: 60,
          time_limit: 30,
        });
        expect(sent.exam_questions_attributes).toEqual([
          { question_id: 101, points: 2, position: 1 },
          { question_id: 201, points: 1, position: 2 },
        ]);
      });
    }
    expect(savedPayloads).toHaveLength(2);
    expectCleanFlow(flowLog);
  });

  test('E2E admin examen editor: editar con 422, guardia de cambios y _destroy: true al quitar pregunta (mocks)', async ({ page, flowLog }) => {
    const categories = [
      { id: 1, name: 'Urgencias' },
      { id: 2, name: 'Pediatría' },
    ];
    const detail = {
      id: 7,
      name: 'Examen viejo',
      description: 'Descripción vieja',
      category_id: 1,
      active: false,
      passing_score: 60,
      time_limit: 45,
      exam_questions: [
        { id: 71, question_id: 101, points: 2, position: 1, question: { id: 101, text: '¿Trauma grave?', category_id: 1, needs_review: false } },
        { id: 72, question_id: 102, points: 1, position: 2, question: { id: 102, text: '¿Otra pregunta?', category_id: 2, needs_review: false } },
      ],
    };
    let failNextPut = true;
    let savedPayload = null;
    await page.route((url) => url.pathname === '/categories', (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(categories),
    }));
    await page.route((url) => url.pathname === '/questions', (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ current_page: 1, per_page: 10, total_entries: 0, questions: [] }),
    }));
    await page.route((url) => url.pathname === '/clinical_cases', (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ current_page: 1, per_page: 10, total_entries: 0, clinical_cases: [] }),
    }));
    await page.route((url) => url.pathname === '/exams', (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([]),
    }));
    await page.route((url) => url.pathname === '/exams/7', (route) => {
      const method = route.request().method();
      if (method === 'GET') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(detail) });
      }
      if (method === 'PUT') {
        const payload = route.request().postDataJSON();
        if (failNextPut) {
          failNextPut = false;
          return route.fulfill({
            status: 422,
            contentType: 'application/json',
            body: JSON.stringify({ active: ['no se puede activar con preguntas sin clave confirmada'] }),
          });
        }
        savedPayload = payload;
        detail.description = payload.exam.description;
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(detail) });
      }
      return route.fulfill({ status: 405, contentType: 'application/json', body: JSON.stringify({ error: 'Método no esperado en mock' }) });
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/admin/edit/exam/7', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Editar examen' })).toBeVisible();
    await expect(page.locator('#exam-name')).toHaveValue('Examen viejo');
    await expect(page.locator('#exam-description')).toHaveValue('Descripción vieja');
    await expect(page.locator('#exam-category')).toHaveValue('1');
    await expect(page.locator('#exam-active')).not.toBeChecked();
    await expect(page.locator('.v2-exam-editor-count')).toHaveText('Preguntas seleccionadas (2)');
    await expect(page.locator('.v2-exam-editor-selected-text')).toHaveText(['¿Trauma grave?', '¿Otra pregunta?']);
    await expectNoHorizontalOverflow(page);

    await page.getByLabel('Quitar pregunta 2').click();
    await expect(page.locator('.v2-exam-editor-count')).toHaveText('Preguntas seleccionadas (1)');
    await page.locator('#exam-description').fill('Descripción editada');

    await page.getByRole('button', { name: 'Volver', exact: true }).click();
    await expect(page.locator('.swal2-popup')).toContainText('Cambios sin guardar');
    await page.locator('.swal2-cancel').click();
    await expect(page).toHaveURL(/\/admin\/edit\/exam\/7$/);

    await page.getByRole('button', { name: 'Actualizar examen' }).click();
    await expect(page.locator('.v2-case-editor-error[role="alert"]')).toContainText('No se pudo guardar el examen: no se puede activar con preguntas sin clave confirmada');
    await expect(page.locator('.swal2-popup')).toContainText('no se puede activar con preguntas sin clave confirmada');
    await page.locator('.swal2-confirm').click();
    await expect(page).toHaveURL(/\/admin\/edit\/exam\/7$/);

    await page.getByRole('button', { name: 'Actualizar examen' }).click();
    await expect(page).toHaveURL(/\/admin\/examenes$/, { timeout: 20000 });
    await expectNoHorizontalOverflow(page);

    expect(savedPayload).toBeTruthy();
    expect(savedPayload.exam).toMatchObject({
      id: 7,
      name: 'Examen viejo',
      description: 'Descripción editada',
      category_id: 1,
      active: false,
      passing_score: 60,
      time_limit: 45,
      exam_questions_attributes: [
        { id: 71, question_id: 101, points: 2, position: 1 },
        { id: 72, _destroy: true },
      ],
    });
    expect(flowLog.pageErrors, `pageErrors: ${JSON.stringify(flowLog.pageErrors)}`).toEqual([]);
    const unexpectedConsoleErrors = flowLog.consoleErrors.filter((entry) => !entry.text.includes('422'));
    expect(unexpectedConsoleErrors, `consoleErrors: ${JSON.stringify(unexpectedConsoleErrors)}`).toEqual([]);
    const unexpectedApiErrors = flowLog.apiResponsesAtLeast400.filter((r) => !(
      r.method === 'PUT' && r.status === 422 && r.url.startsWith(`${API_HOST}/exams/7`)
    ));
    expect(unexpectedApiErrors, `API>=400: ${JSON.stringify(unexpectedApiErrors)}`).toEqual([]);
  });

  test('E2E tanda4 admin: enlace editar de examenes abre formulario con datos reales (solo abrir)', async ({ page, flowLog }) => {
    await page.goto('/admin/examenes', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Gestión de Exámenes' })).toBeVisible();

    const firstRow = page.locator('table tbody tr').first();
    const editLink = firstRow.locator('a[href^="/admin/edit/exam/"]');
    const href = await editLink.getAttribute('href');
    const id = href.split('/').pop();
    const detail = await apiGet(page, `/exams/${id}`);
    expect(detail.status).toBe(200);

    await editLink.click();
    await expect(page).toHaveURL(new RegExp(`/admin/edit/exam/${id}$`));
    await expect(page.getByRole('heading', { name: 'Editar examen' })).toBeVisible();
    await expect(page.locator('input[name="name"]')).toHaveValue(detail.data.name);
    await expect(page.locator('input[name="description"]')).toHaveValue(detail.data.description || '');
    if (detail.data.category_id != null) {
      await expect(page.locator('select[name="category_id"]')).toHaveValue(String(detail.data.category_id));
    }
    await expect(page.getByRole('button', { name: /Actualizar examen/i })).toBeVisible();
    expectCleanFlow(flowLog);
    await expectNoHorizontalOverflow(page);
  });
});
