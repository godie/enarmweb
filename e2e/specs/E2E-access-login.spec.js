import { test, expect } from '../helpers/fixtures.js';
import { requireE2EEnv } from '../helpers/env.js';
import { apiGet } from '../helpers/tanda2.js';
import { measureContrast, measureBorderContrast, measureFocusRingContrast } from '../helpers/contrast.js';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test.describe('E2E acceso: login', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('E2E login jugador redirige a /dashboard y persiste al recargar', async ({ page }) => {
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'ENARM', exact: true })).toBeVisible();

    await page.locator('#email').fill(requireE2EEnv('E2E_PLAYER_EMAIL'));
    await page.locator('#password').fill(requireE2EEnv('E2E_PLAYER_PASSWORD'));
    await page.locator('button[type=submit]').click();

    await expect(page).toHaveURL(/\/dashboard$/);
    const role = await page.evaluate(() => {
      const info = localStorage.getItem('userInfo');
      return {
        token: localStorage.getItem('token') !== null,
        role: info ? JSON.parse(info).role : null,
      };
    });
    expect(role.token).toBe(true);
    expect(role.role).toBe('player');

    const reloadResponse = await page.reload({ waitUntil: 'domcontentloaded' });
    expect(reloadResponse.status()).toBe(200);
    await expect(page).toHaveURL(/\/dashboard$/);
  });


  test('E2E login jugador con nombre de usuario redirige a /dashboard', async ({ page }) => {
    const email = requireE2EEnv('E2E_PLAYER_EMAIL');
    const password = requireE2EEnv('E2E_PLAYER_PASSWORD');
    let username = (process.env.E2E_PLAYER_USERNAME || '').trim() || null;
    if (!username) {
      await page.goto('/login', { waitUntil: 'domcontentloaded' });
      await page.getByLabel('Correo o usuario').fill(email);
      await page.locator('#password').fill(password);
      await page.locator('button[type=submit]').click();
      await expect(page).toHaveURL(/\/dashboard$/);
      const info = await page.evaluate(() => {
        try {
          return JSON.parse(localStorage.getItem('userInfo') || '{}');
        } catch {
          return {};
        }
      });
      expect(info.id, 'El login debe guardar el id del jugador').toBeTruthy();
      const profile = await apiGet(page, `/users/${info.id}`);
      expect(profile.status).toBe(200);
      username = typeof profile.data?.username === 'string' ? profile.data.username.trim() : '';
      expect(username, 'El perfil E2E debe tener username para probar login por usuario').toBeTruthy();
      await page.evaluate(() => localStorage.clear());
    }

    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'ENARM', exact: true })).toBeVisible();
    const identifier = page.getByLabel('Correo o usuario');
    await expect(identifier).toHaveAttribute('type', 'text');
    await identifier.fill(username);
    await page.locator('#password').fill(password);
    await page.locator('button[type=submit]').click();

    await expect(page).toHaveURL(/\/dashboard$/);
    const role = await page.evaluate(() => {
      const info = localStorage.getItem('userInfo');
      return {
        token: localStorage.getItem('token') !== null,
        role: info ? JSON.parse(info).role : null,
      };
    });
    expect(role.token).toBe(true);
    expect(role.role).toBe('player');
  });

  test('E2E login admin redirige a /admin y persiste al recargar', async ({ page }) => {
    await page.goto('/login', { waitUntil: 'domcontentloaded' });

    await page.locator('#email').fill(requireE2EEnv('E2E_ADMIN_EMAIL'));
    await page.locator('#password').fill(requireE2EEnv('E2E_ADMIN_PASSWORD'));
    await page.locator('button[type=submit]').click();

    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.locator('.v2-admin-shell')).toBeVisible();
    await expect(page.locator('.v2-content-wrapper')).toBeVisible();
    const role = await page.evaluate(() => {
      const info = localStorage.getItem('userInfo');
      return {
        token: localStorage.getItem('token') !== null,
        role: info ? JSON.parse(info).role : null,
      };
    });
    expect(role.token).toBe(true);
    expect(role.role).toBe('admin');

    const reloadResponse = await page.reload({ waitUntil: 'domcontentloaded' });
    expect(reloadResponse.status()).toBe(200);
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.locator('.v2-admin-shell')).toBeVisible();
    await expect(page.locator('.v2-content-wrapper')).toBeVisible();
  });

  test('E2E tema V2: tokens esmeralda en claro y oscuro', async ({ page }) => {
    await page.addInitScript(() => {
      try {
        localStorage.setItem('theme', 'light');
      } catch {
        // sin storage disponible en contextos restringidos
      }
    });
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'ENARM', exact: true })).toBeVisible();

    const readTheme = () => page.evaluate(() => {
      const root = getComputedStyle(document.documentElement);
      const button = getComputedStyle(document.querySelector('button[type=submit]'));
      const pageContainer = getComputedStyle(document.querySelector('.v2-app-container'));
      return {
        primary: root.getPropertyValue('--md-sys-color-primary').trim(),
        onPrimary: root.getPropertyValue('--md-sys-color-on-primary').trim(),
        primaryContainer: root.getPropertyValue('--md-sys-color-primary-container').trim(),
        onPrimaryContainer: root.getPropertyValue('--md-sys-color-on-primary-container').trim(),
        surface: root.getPropertyValue('--md-sys-color-surface').trim(),
        outline: root.getPropertyValue('--md-sys-color-outline').trim(),
        controlBorder: root.getPropertyValue('--v2-control-border').trim(),
        buttonBg: button.backgroundColor,
        pageBg: pageContainer.backgroundColor,
      };
    });

    await page.evaluate(() => document.documentElement.setAttribute('theme', 'light'));
    expect(await readTheme()).toEqual({
      primary: '#0b685f',
      onPrimary: '#ffffff',
      primaryContainer: '#d2e8e5',
      onPrimaryContainer: '#00201e',
      surface: '#f6fdfa',
      outline: '#5b6763',
      controlBorder: '#7f918b',
      buttonBg: 'rgb(11, 104, 95)',
      pageBg: 'rgb(246, 253, 250)',
    });

    await page.evaluate(() => document.documentElement.setAttribute('theme', 'dark'));
    await expect.poll(async () => (await readTheme()).buttonBg).toBe('rgb(129, 211, 201)');
    await expect.poll(async () => (await readTheme()).pageBg).toBe('rgb(25, 28, 27)');
    expect(await readTheme()).toEqual({
      primary: '#81d3c9',
      onPrimary: '#003733',
      primaryContainer: '#00504a',
      onPrimaryContainer: '#9df0e5',
      surface: '#191c1b',
      outline: '#89938f',
      controlBorder: '#bec9c6',
      buttonBg: 'rgb(129, 211, 201)',
      pageBg: 'rgb(25, 28, 27)',
    });
  });

  test('E2E contraste V2: botones, seleccionado+hover, enlaces, chips, disabled y foco cumplen WCAG en claro y oscuro', async ({ page }) => {
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'ENARM', exact: true })).toBeVisible();
    const fixture = `
      <div id="contrast-fixture" class="v2-app-container" style="padding: 24px;">
        <button class="v2-btn-filled" id="contrast-filled">Entrar</button>
        <button class="v2-btn-tonal" id="contrast-tonal">Tonal</button>
        <button class="v2-btn-outlined" id="contrast-outlined">Outlined</button>
        <button class="v2-btn-ghost" id="contrast-ghost">Ghost</button>
        <button class="v2-btn-ghost v2-text-primary" id="contrast-ghost-primary">Ghost primary</button>
        <button class="v2-btn-destructive" id="contrast-destructive">Eliminar</button>
        <button class="v2-btn-destructive-filled" id="contrast-destructive-filled">Eliminar</button>
        <button class="v2-btn-filled" disabled id="contrast-disabled-filled">Disabled</button>
        <button class="v2-btn-tonal" disabled id="contrast-disabled-tonal">Disabled</button>
        <button class="v2-btn-outlined" disabled id="contrast-disabled-outlined">Disabled</button>
        <button class="v2-btn-ghost" disabled id="contrast-disabled-ghost">Disabled</button>
        <button class="v2-btn-destructive" disabled id="contrast-disabled-destructive">Disabled</button>
        <button class="v2-btn-selectable" id="contrast-selectable">Seleccionable</button>
        <button class="v2-btn-selectable v2-selected" id="contrast-selected">Seleccionado</button>
        <button class="v2-btn-selectable" disabled id="contrast-disabled-selectable">Disabled</button>
        <a href="#" class="v2-text-primary" id="contrast-link">Enlace primario</a>
        <span class="v2-badge v2-badge-primary" id="contrast-badge-primary">Aprobado</span>
        <span class="v2-badge v2-badge-secondary" id="contrast-badge-secondary">En Revisión</span>
        <span class="v2-badge v2-badge-tertiary" id="contrast-badge-tertiary">Terciario</span>
        <span class="v2-badge v2-badge-error" id="contrast-badge-error">Rechazado</span>
        <span class="v2-badge v2-bg-surface-variant" id="contrast-badge-surface">Sin estado</span>
        <span class="v2-badge" id="contrast-badge-plain">Pendiente</span>
        <div class="v2-bg-primary-container" id="contrast-container" style="padding: 12px;">
          <a href="#" class="v2-text-primary" id="contrast-link-container">Enlace en contenedor</a>
          <span class="v2-badge v2-badge-primary" id="contrast-badge-container">Chip</span>
        </div>
        <input class="v2-input" id="contrast-input" placeholder="Campo" />
        <button class="v2-btn-outlined" id="contrast-focus-surface">Foco surface</button>
        <div class="v2-bg-primary-container" id="contrast-focus-container-wrap" style="padding: 12px;">
          <button class="v2-btn-outlined" id="contrast-focus-container">Foco contenedor</button>
        </div>
      </div>
    `;

    const textTargets = [
      ['filled', '#contrast-filled'],
      ['tonal', '#contrast-tonal'],
      ['outlined', '#contrast-outlined'],
      ['ghost', '#contrast-ghost'],
      ['ghost primary', '#contrast-ghost-primary'],
      ['destructive', '#contrast-destructive'],
      ['destructive filled', '#contrast-destructive-filled'],
      ['disabled filled', '#contrast-disabled-filled'],
      ['disabled tonal', '#contrast-disabled-tonal'],
      ['disabled outlined', '#contrast-disabled-outlined'],
      ['disabled ghost', '#contrast-disabled-ghost'],
      ['disabled destructive', '#contrast-disabled-destructive'],
      ['selectable', '#contrast-selectable'],
      ['selected', '#contrast-selected'],
      ['disabled selectable', '#contrast-disabled-selectable'],
      ['link primary', '#contrast-link'],
      ['link en primary-container', '#contrast-link-container'],
      ['chip primary', '#contrast-badge-primary'],
      ['chip secondary', '#contrast-badge-secondary'],
      ['chip tertiary', '#contrast-badge-tertiary'],
      ['chip error', '#contrast-badge-error'],
      ['chip surface variant', '#contrast-badge-surface'],
      ['chip plain', '#contrast-badge-plain'],
      ['chip en primary-container', '#contrast-badge-container'],
    ];
    const borderTargets = [
      ['botón outlined', '#contrast-outlined'],
      ['botón seleccionable', '#contrast-selectable'],
      ['input', '#contrast-input'],
    ];
    const hoverTargets = [
      ['filled', '#contrast-filled', 'brightness', null],
      ['tonal', '#contrast-tonal', 'brightness', null],
      ['outlined', '#contrast-outlined', null, { light: 'rgb(210, 232, 229)', dark: 'rgb(0, 80, 74)' }],
      ['ghost primary', '#contrast-ghost-primary', null, { light: 'rgb(218, 229, 225)', dark: 'rgb(63, 73, 70)' }],
      ['selected+hover', '#contrast-selected', 'brightness', null],
    ];

    await page.evaluate((html) => document.body.insertAdjacentHTML('beforeend', html), fixture);
    for (const theme of ['light', 'dark']) {
      await page.evaluate((value) => {
        localStorage.setItem('theme', value);
        document.documentElement.setAttribute('theme', value);
      }, theme);
      const expectedPrimary = theme === 'light' ? '#0b685f' : '#81d3c9';
      await expect.poll(async () => page.evaluate(() => (
        getComputedStyle(document.documentElement).getPropertyValue('--md-sys-color-primary').trim()
      ))).toBe(expectedPrimary);
      await expect.poll(async () => page.evaluate(() => (
        document.getAnimations().filter((animation) => animation.playState === 'running').length
      ))).toBe(0);

      for (const [name, selector] of textTargets) {
        const result = await measureContrast(page.locator(selector));
        expect(
          result.ratio,
          `${theme}: ${name} (${result.fg} sobre ${result.effectiveBg}, filter=${result.filter}, opacity=${result.opacity})`
        ).toBeGreaterThanOrEqual(4.5);
      }

      const actualTargets = [
        ['login submit', page.locator('form button[type=submit]')],
        ['login link', page.locator('.v2-card a.v2-text-primary').first()],
        ['login input', page.locator('#email')],
      ];
      for (const [name, locator] of actualTargets) {
        const result = await measureContrast(locator);
        expect(result.ratio, `${theme}: ${name} (${result.fg} sobre ${result.effectiveBg})`).toBeGreaterThanOrEqual(4.5);
      }

      for (const [name, selector] of borderTargets) {
        const result = await measureBorderContrast(page.locator(selector));
        expect(result.ratio, `${theme}: borde ${name} (${result.borderColor} sobre ${result.parentBg})`).toBeGreaterThanOrEqual(3);
      }
      const actualInputBorder = await measureBorderContrast(page.locator('#email'));
      expect(actualInputBorder.ratio, `${theme}: borde login input`).toBeGreaterThanOrEqual(3);

      for (const [name, selector, filterNeedle, bgByTheme] of hoverTargets) {
        const locator = page.locator(selector);
        await locator.scrollIntoViewIfNeeded();
        const box = await locator.boundingBox();
        expect(box, `${theme}: ${name} visible para hover`).toBeTruthy();
        await page.mouse.move(0, 0);
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        if (filterNeedle) {
          await expect.poll(async () => (await measureContrast(locator)).filter).toContain(filterNeedle);
        } else {
          await expect.poll(async () => (await measureContrast(locator)).bg).toBe(bgByTheme[theme]);
        }
        const result = await measureContrast(locator);
        expect(
          result.ratio,
          `${theme}: hover ${name} (${result.fg} sobre ${result.effectiveBg}, filter=${result.filter})`
        ).toBeGreaterThanOrEqual(4.5);
        await page.mouse.move(0, 0);
      }

      await page.locator('#contrast-input').scrollIntoViewIfNeeded();
      await page.locator('#contrast-input').focus();
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => document.activeElement?.id)).toBe('contrast-focus-surface');
      const focusSurface = await measureFocusRingContrast(page.locator('#contrast-focus-surface'));
      expect(focusSurface.focusVisible, `${theme}: foco visible en surface`).toBe(true);
      expect(focusSurface.width, `${theme}: anillo de foco surface`).toBeGreaterThanOrEqual(3);
      expect(focusSurface.ratio, `${theme}: foco sobre surface (${focusSurface.outlineColor} sobre ${focusSurface.background})`).toBeGreaterThanOrEqual(3);

      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => document.activeElement?.id)).toBe('contrast-focus-container');
      const focusContainer = await measureFocusRingContrast(page.locator('#contrast-focus-container'));
      expect(focusContainer.focusVisible, `${theme}: foco visible en primary-container`).toBe(true);
      expect(focusContainer.width, `${theme}: anillo de foco primary-container`).toBeGreaterThanOrEqual(3);
      expect(focusContainer.ratio, `${theme}: foco sobre primary-container (${focusContainer.outlineColor} sobre ${focusContainer.background})`).toBeGreaterThanOrEqual(3);
    }
  });

  test('E2E login con credenciales inválidas muestra error y no guarda sesión', async ({ page }) => {
    const email = `e2e.invalid.${Date.now()}@e2e.test`;
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await page.locator('#email').fill(email);
    await page.locator('#password').fill('E2E-Wrong-Pass-123!');
    await page.locator('button[type=submit]').click();

    const alert = page.getByRole('alert').filter({ hasText: 'Correo o contraseña incorrectos' });
    await expect(alert).toBeVisible();
    await expect(alert).toContainText('Revisa tus datos e intenta de nuevo');
    await expect(page).toHaveURL(/\/login$/);
    expect(await page.evaluate(() => localStorage.getItem('token'))).toBeNull();
  });
});
