import { test, expect } from '../helpers/fixtures.js';
import { authStatePath } from '../helpers/paths.js';
import { expectNoHorizontalOverflow, apiGet } from '../helpers/tanda2.js';

const API_HOST = 'https://enarmapi.godieboy.com';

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
    name: 'resumen V1 (/admin/resumen)',
    path: '/admin/resumen',
    ready: (page) => page.locator('.dashboard-summary'),
    verify: async (page) => {
      const [categories, cases, questions, exams] = await Promise.all([
        apiGet(page, '/categories'),
        apiGet(page, '/clinical_cases?page=1'),
        apiGet(page, '/questions'),
        apiGet(page, '/exams'),
      ]);
      expect(categories.status).toBe(200);
      expect(cases.status).toBe(200);
      expect(questions.status).toBe(200);
      expect(exams.status).toBe(200);
      const stats = await page.evaluate(() => {
        const out = {};
        for (const card of document.querySelectorAll('.dashboard-summary .card-panel')) {
          const label = card.querySelector('span')?.textContent.trim();
          const value = card.querySelector('h4')?.textContent.trim();
          if (label && value) out[label] = value;
        }
        return out;
      });
      expect(stats['Especialidades']).toBe(String(categories.data.length));
      expect(stats['Casos Clínicos']).toBe(String(cases.data.total_entries));
      expect.soft(stats['Preguntas'], 'V1 Summary debe mostrar total real de /questions').toBe(String(questions.data.total_entries));
      expect.soft(stats['Exámenes'], 'V1 Summary debe mostrar total real de /exams').toBe(String(exams.data.length));
    },
  },
  {
    name: 'casos (/admin/casos/1)',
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
    name: 'preguntas (/admin/questions)',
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
    name: 'examenes (/admin/examenes)',
    path: '/admin/examenes',
    ready: (page) => page.getByRole('heading', { name: 'Gestión de Exámenes' }),
    verify: async (page) => {
      const api = await apiGet(page, '/exams');
      expect(api.status).toBe(200);
      const rows = page.locator('table tbody tr');
      expect(await rows.count()).toBe(api.data.length);
      if (api.data.length > 0) {
        expect(await rows.first().innerText()).toContain(api.data[0].name);
      } else {
        await expect(page.getByText('No hay exámenes configurados')).toBeVisible();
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
      const rows = page.locator('table tbody tr');
      expect(await rows.count()).toBe(api.data.length);
      if (api.data.length > 0) {
        expect(await rows.first().innerText()).toContain(api.data[0].name);
      }
    },
  },
  {
    name: 'usuarios V2 (/admin/usuarios)',
    path: '/admin/usuarios',
    ready: (page) => page.getByRole('heading', { name: 'Gestión de Usuarios' }),
    verify: async (page) => {
      await expect(page.locator('.preloader-wrapper')).toHaveCount(0);
      const api = await apiGet(page, '/users');
      expect(api.status).toBe(200);
      const rows = page.locator('table tbody tr');
      expect(await rows.count()).toBeGreaterThanOrEqual(api.data.length);
      expect(await rows.count()).toBeGreaterThan(0);
    },
  },
  {
    name: 'players V1 (/admin/players)',
    path: '/admin/players',
    ready: (page) => page.getByRole('heading', { name: 'Gestión de Jugadores' }),
    verify: async (page) => {
      const api = await apiGet(page, '/users');
      expect(api.status).toBe(200);
      const rows = page.locator('table tbody tr');
      expect(await rows.count()).toBeGreaterThanOrEqual(api.data.length);
      expect(await rows.count()).toBeGreaterThan(0);
      expect(await page.locator('table tbody tr select').count()).toBeGreaterThan(0);
    },
  },
  {
    name: 'flashcards V1 (/admin/flashcards)',
    path: '/admin/flashcards',
    ready: (page) => page.locator('h4', { hasText: /^Flashcards del Sistema \(\d+\)$/ }),
    verify: async (page) => {
      const api = await apiGet(page, '/flashcards');
      expect(api.status).toBe(200);
      if (api.data.length > 0) {
        const first = api.data[0];
        const rows = page.locator('table tbody tr');
        expect(await rows.count()).toBe(api.data.length);
        await expect.soft(
          page.getByText('Sin pregunta', { exact: true }),
          'V1 Flashcards muestra "Sin pregunta" aunque GET /flashcards devuelve front'
        ).toHaveCount(0);
        await expect.soft(
          page.getByText(first.front, { exact: true }).first(),
          'V1 Flashcards debe mostrar el front real de GET /flashcards'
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
    name: 'logros (/admin/logros)',
    path: '/admin/logros',
    ready: (page) => page.getByRole('heading', { name: 'Gestión de Logros' }),
    verify: async (page) => {
      await expect(page.getByText('Cargando…')).toHaveCount(0);
      const api = await apiGet(page, '/achievements');
      expect(api.status).toBe(200);
      const rows = page.locator('table tbody tr');
      expect(await rows.count()).toBe(api.data.length);
      if (api.data.length > 0) {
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

  test('E2E tanda4 admin: enlace editar de casos abre formulario con datos reales (solo abrir)', async ({ page, flowLog }) => {
    await page.goto('/admin/casos/1', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h4', { hasText: /^Casos Clínicos \(\d+\)$/ })).toBeVisible();

    const firstRow = page.locator('table tbody tr').first();
    const editLink = firstRow.locator('a[href^="/admin/edit/caso/"]');
    const href = await editLink.getAttribute('href');
    const id = href.split('/').pop();
    const detail = await apiGet(page, `/clinical_cases/${id}`);
    expect(detail.status).toBe(200);

    await editLink.click({ timeout: 8_000 });
    await expect(page).toHaveURL(new RegExp(`/admin/edit/caso/${id}$`));
    await expect(page.getByRole('heading', { name: 'Caso Clínico' })).toBeVisible();
    await expect(page.locator('input#name')).toHaveValue(detail.data.name);
    await expect(page.locator('textarea#description')).toHaveValue(detail.data.description || '');
    if (detail.data.category_id != null) {
      await expect(page.locator('select#category_id')).toHaveValue(String(detail.data.category_id));
    }
    await expect(page.locator('select#status')).toHaveValue(detail.data.status);
    const firstQuestion = detail.data.questions?.[0];
    if (firstQuestion) {
      await expect(page.locator('[name="questions[0][text]"]')).toHaveValue(firstQuestion.text);
      if (firstQuestion.answers?.[0]) {
        await expect(page.locator('[name="questions[0][answers][0][text]"]')).toHaveValue(firstQuestion.answers[0].text);
      }
    }
    await expect(page.getByRole('button', { name: /GUARDAR CASO CLÍNICO/i })).toBeVisible();
    expectCleanFlow(flowLog);
    await expectNoHorizontalOverflow(page);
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
    await expect(page.getByText('Editar Examen')).toBeVisible();
    await expect(page.locator('input[name="name"]')).toHaveValue(detail.data.name);
    await expect(page.locator('input[name="description"]')).toHaveValue(detail.data.description || '');
    if (detail.data.category_id != null) {
      await expect(page.locator('select[name="category_id"]')).toHaveValue(String(detail.data.category_id));
    }
    await expect(page.getByRole('button', { name: /Actualizar Examen/i })).toBeVisible();
    expectCleanFlow(flowLog);
    await expectNoHorizontalOverflow(page);
  });
});
