import { test, expect } from '../helpers/fixtures.js';
import { authStatePath } from '../helpers/paths.js';
import { expectNoHorizontalOverflow, apiGet } from '../helpers/tanda2.js';

test.describe('E2E tanda2: práctica', () => {
  test.use({ storageState: authStatePath('player') });

  test('E2E tanda2 practica: carga y Comenzar navega a caso aleatorio sin scroll horizontal', async ({ page }) => {
    await page.goto('/practica', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Configura tu Sesión' })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await page.getByRole('button', { name: /Comenzar/i }).click();
    await expect(page).toHaveURL(/\/caso\/random$/);
  });

  test('E2E tanda2 practica: especialidades mostradas son las reales de /categories', async ({ page }) => {
    await page.goto('/practica', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Configura tu Sesión' })).toBeVisible();

    const api = await apiGet(page, '/categories');
    expect(api.status).toBe(200);
    expect(Array.isArray(api.data), 'GET /categories debe devolver un arreglo').toBe(true);
    const apiNames = api.data.map((c) => c.name).sort();

    await expect(page.locator('.v2-specialties-grid .v2-body-large').first()).toBeVisible({ timeout: 12_000 });
    const showAll = page.getByRole('button', { name: 'Ver todas las especialidades' });
    if (await showAll.count()) await showAll.click();

    // La pantalla carga /categories de forma asíncrona: esperar a que la UI tenga los nombres.
    await expect
      .poll(
        async () =>
          (await page.locator('.v2-specialties-grid .v2-body-large').allTextContents())
            .map((t) => t.trim())
            .sort()
            .join('|'),
        { timeout: 12_000 }
      )
      .toBe(apiNames.join('|'));
  });
  test('E2E tanda2 practica: controles de especialidad miden 44px sin solaparse y el seleccionado mantiene contraste AA', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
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

    await page.goto('/onboarding', { waitUntil: 'domcontentloaded' });
    const selectedCategory = page.locator('.v2-btn-selectable').first();
    await expect(selectedCategory).toBeVisible({ timeout: 12_000 });
    if ((await selectedCategory.getAttribute('aria-pressed')) !== 'true') {
      await selectedCategory.click();
    }
    const measureContrast = () => selectedCategory.evaluate((el) => {
      const parse = (value) => {
        const match = value.match(/rgba?\(([^)]+)\)/);
        if (!match) return null;
        const parts = match[1].split(/[\s,/]+/).map(Number);
        return { r: parts[0], g: parts[1], b: parts[2], a: parts[3] ?? 1 };
      };
      const luminance = ({ r, g, b }) => {
        const channel = (value) => {
          const c = value / 255;
          return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
        };
        return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
      };
      const style = getComputedStyle(el);
      const fg = parse(style.color);
      const bg = parse(style.backgroundColor);
      const l1 = luminance(fg);
      const l2 = luminance(bg);
      return {
        fg,
        bg,
        filter: style.filter,
        ratio: (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05),
      };
    });

    const light = await measureContrast();
    expect(light.filter).toContain('brightness');
    expect(light.ratio, 'contraste seleccionado en tema claro').toBeGreaterThanOrEqual(4.5);

    await page.evaluate(() => {
      document.documentElement.setAttribute('theme', 'dark');
      localStorage.setItem('theme', 'dark');
    });
    await expect.poll(async () => (await measureContrast()).bg.r).not.toBe(light.bg.r);
    const dark = await measureContrast();
    expect(dark.ratio, 'contraste seleccionado en tema oscuro').toBeGreaterThanOrEqual(4.5);
    await page.evaluate(() => {
      document.documentElement.setAttribute('theme', 'light');
      localStorage.setItem('theme', 'light');
    });
  });

});
