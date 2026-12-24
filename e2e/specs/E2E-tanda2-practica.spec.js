import { test, expect } from '../helpers/fixtures.js';
import { authStatePath } from '../helpers/paths.js';
import { expectNoHorizontalOverflow, apiGet } from '../helpers/tanda2.js';

const mockClinicalCasesList = (page, clinicalCases) => page.route(
  (url) => url.pathname === '/clinical_cases',
  (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      current_page: 1,
      per_page: 10,
      total_entries: clinicalCases.length,
      clinical_cases: clinicalCases,
    }),
  })
);

const fixtureCategories = [
  { id: 1, name: 'Urgencias' },
  { id: 2, name: 'Pediatría' },
  { id: 3, name: 'Medicina General' },
];

test.describe('E2E tanda2: práctica', () => {
  test.use({ storageState: authStatePath('player') });

  test('E2E tanda2 practica: carga y Comenzar navega a caso aleatorio sin scroll horizontal', async ({ page }) => {
    await mockClinicalCasesList(page, [{ id: 1, name: 'Caso publicado' }]);
    await page.goto('/practica', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Práctica' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Comenzar/i })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await page.getByRole('button', { name: /Comenzar/i }).click();
    await expect(page).toHaveURL(/\/caso\/random\?(?=.*modo=aprendizaje)/);
  });

  test('E2E tanda2 practica: especialidades mostradas son las reales de /categories', async ({ page }) => {
    await mockClinicalCasesList(page, [{ id: 1, name: 'Caso publicado' }]);
    await page.goto('/practica', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Práctica' })).toBeVisible();

    const api = await apiGet(page, '/categories');
    expect(api.status).toBe(200);
    expect(Array.isArray(api.data), 'GET /categories debe devolver un arreglo').toBe(true);
    const apiNames = api.data.map((c) => c.name).sort();

    await expect(page.locator('#practica-specialties-list .v2-body-large').first()).toBeVisible({ timeout: 12_000 });
    const showAll = page.getByRole('button', { name: 'Ver todas las especialidades' });
    if (await showAll.count()) await showAll.click();

    // La pantalla carga /categories de forma asíncrona: esperar a que la UI tenga los nombres.
    await expect
      .poll(
        async () =>
          (await page.locator('#practica-specialties-list .v2-body-large').allTextContents())
            .map((t) => t.trim())
            .sort()
            .join('|'),
        { timeout: 12_000 }
      )
      .toBe(apiNames.join('|'));
  });
  test('E2E tanda2 practica: controles de especialidad miden 44px sin solaparse y el seleccionado mantiene contraste AA', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    await page.addInitScript(() => {
      try {
        localStorage.setItem('theme', 'light');
        const raw = localStorage.getItem('userInfo');
        if (raw) {
          const info = JSON.parse(raw);
          info.preferences = {
            ...(info.preferences || {}),
            specialties: [1],
            priority_category_id: 1,
          };
          localStorage.setItem('userInfo', JSON.stringify(info));
        }
      } catch {
        // ignore malformed local storage in E2E context
      }
    });
    await page.route('**/categories*', (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(fixtureCategories),
    }));
    await page.route('**/exams*', (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([]),
    }));
    await mockClinicalCasesList(page, [{ id: 1, name: 'Caso publicado' }]);

    const routes = [
      { path: '/practica', ready: page.locator('#practica-specialties-list button').first() },
      { path: '/simulacro/setup', ready: page.locator('#mock-exam-specialties-list button').first() },
      { path: '/flashcards/crear', ready: page.getByRole('combobox') },
    ];

    for (const route of routes) {
      await page.goto(route.path, { waitUntil: 'domcontentloaded' });
      await expect(route.ready).toBeVisible({ timeout: 12_000 });
      const disclosure = page.getByRole('button', { name: /Ver (?:todas las|solo mis) especialidades/i });
      const editLink = page.getByRole('link', { name: /Editar mis especialidades/i });
      await expect.poll(async () => disclosure.count(), { timeout: 12_000 }).toBeGreaterThan(0);
      const disclosureBox = await disclosure.boundingBox();
      const editBox = await editLink.boundingBox();
      expect(disclosureBox, `${route.path}: disclosure visible`).toBeTruthy();
      expect(editBox, `${route.path}: editar visible`).toBeTruthy();
      expect(disclosureBox.height, `${route.path}: disclosure alto`).toBeGreaterThanOrEqual(44);
      expect(disclosureBox.width, `${route.path}: disclosure ancho`).toBeGreaterThanOrEqual(44);
      expect(editBox.height, `${route.path}: editar alto`).toBeGreaterThanOrEqual(44);
      expect(editBox.width, `${route.path}: editar ancho`).toBeGreaterThanOrEqual(44);
      const overlaps = disclosureBox.x < editBox.x + editBox.width
        && editBox.x < disclosureBox.x + disclosureBox.width
        && disclosureBox.y < editBox.y + editBox.height
        && editBox.y < disclosureBox.y + disclosureBox.height;
      expect(overlaps, `${route.path}: controles sin solaparse`).toBe(false);
    }

    await page.evaluate(() => {
      document.documentElement.setAttribute('theme', 'light');
      localStorage.setItem('theme', 'light');
    });
    await page.goto('/onboarding', { waitUntil: 'domcontentloaded' });
    const target = page.locator('.v2-btn-selectable').filter({ hasText: 'Pediatría' }).first();
    await expect(target).toBeVisible({ timeout: 12_000 });
    await target.click();
    await expect(target).toHaveAttribute('aria-pressed', 'true');
    const targetBox = await target.boundingBox();
    expect(targetBox).toBeTruthy();
    await page.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + targetBox.height / 2);
    await page.waitForTimeout(150);

    const measureContrast = () => target.evaluate((el) => {
      const parse = (value) => {
        const match = value.match(/rgba?\(([^)]+)\)/);
        if (!match) return null;
        const parts = match[1].split(/[\s,/]+/).map(Number);
        return { r: parts[0], g: parts[1], b: parts[2], a: parts[3] ?? 1 };
      };
      const clamp = (value) => Math.max(0, Math.min(255, value));
      const luminance = ({ r, g, b }) => {
        const channel = (value) => {
          const c = clamp(value) / 255;
          return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
        };
        return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
      };
      const style = getComputedStyle(el);
      const filter = style.filter || 'none';
      const brightnessMatch = filter.match(/brightness\(([^)]+)\)/);
      const brightness = brightnessMatch ? Number(brightnessMatch[1]) : 1;
      const rawFg = parse(style.color);
      const rawBg = parse(style.backgroundColor);
      const fg = {
        r: clamp(rawFg.r * brightness),
        g: clamp(rawFg.g * brightness),
        b: clamp(rawFg.b * brightness),
      };
      const bg = {
        r: clamp(rawBg.r * brightness),
        g: clamp(rawBg.g * brightness),
        b: clamp(rawBg.b * brightness),
      };
      const l1 = luminance(fg);
      const l2 = luminance(bg);
      return {
        rawFg,
        rawBg,
        fg,
        bg,
        filter,
        ratio: (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05),
      };
    });

    const light = await measureContrast();
    expect(light.filter).toContain('brightness');
    expect(light.ratio, 'contraste seleccionado con hover en tema claro').toBeGreaterThanOrEqual(4.5);

    await page.evaluate(() => {
      document.documentElement.setAttribute('theme', 'dark');
      localStorage.setItem('theme', 'dark');
    });
    await expect.poll(async () => (await measureContrast()).rawBg.r).not.toBe(light.rawBg.r);
    await expect.poll(async () => {
      const { rawFg, rawBg } = await measureContrast();
      return [rawFg.r, rawFg.g, rawFg.b, rawBg.r, rawBg.g, rawBg.b].map((v) => Math.round(v)).join(',');
    }, { timeout: 3000 }).toBe('0,55,51,129,211,201');
    const dark = await measureContrast();
    expect(dark.filter).toContain('brightness');
    expect(dark.ratio, 'contraste seleccionado con hover en tema oscuro').toBeGreaterThanOrEqual(4.5);

    await page.evaluate(() => {
      document.documentElement.setAttribute('theme', 'light');
      localStorage.setItem('theme', 'light');
    });
  });

  test('E2E tanda2 practica: estado vacío honesto con alternativas reales en desktop y mobile', async ({ page }) => {
    await page.route('**/categories*', (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(fixtureCategories),
    }));
    await mockClinicalCasesList(page, []);

    for (const viewport of [
      { name: 'desktop', width: 1440, height: 900 },
      { name: 'mobile', width: 390, height: 844 },
    ]) {
      await test.step(viewport.name, async () => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.goto('/practica', { waitUntil: 'domcontentloaded' });
        await expect(page.getByRole('heading', { name: 'Práctica' })).toBeVisible();
        await expect(page.getByText('Todavía no hay casos clínicos publicados')).toBeVisible();
        await expect(page.getByRole('button', { name: /Comenzar/i })).toHaveCount(0);
        await expect(page.getByRole('link', { name: /Repasar flashcards/i }).first()).toHaveAttribute('href', '/flashcards/repaso');
        await expect(page.getByRole('link', { name: /Explorar la biblioteca/i })).toHaveAttribute('href', '/biblioteca');
        await expect(page.getByRole('link', { name: /Revisar la biblioteca/i })).toHaveAttribute('href', '/biblioteca');
        await expect(page.getByRole('link', { name: /Completar tu perfil de estudio/i })).toHaveAttribute('href', '/perfil');
        await expect(page.getByRole('link', { name: /Editar mis especialidades/i })).toHaveAttribute('href', '/perfil');
        await expectNoHorizontalOverflow(page);
      });
    }
  });

});
