import { test, expect } from '../helpers/fixtures.js';
import { authStatePath } from '../helpers/paths.js';

test.describe('E2E navegación sin sesión', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('E2E rutas internas sin sesión redirigen a /login', async ({ page }) => {
    const routes = ['/dashboard', '/perfil', '/leaderboard', '/admin', '/admin/usuarios'];
    for (const route of routes) {
      await test.step(`E2E sin sesión: ${route}`, async () => {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        await expect(page).toHaveURL(/\/login$/);
        await expect(page.getByRole('button', { name: /Entrar/i })).toBeVisible();
      });
    }
  });

  test('E2E páginas públicas se recargan directo sin 404', async ({ page }) => {
    const pages = [
      { path: '/login', heading: 'ENARM V2' },
      { path: '/signup', heading: 'Crear Cuenta' },
      { path: '/forgot-password', heading: 'Recuperar Acceso' },
      { path: '/reset-password', heading: 'Nueva contraseña' },
    ];
    for (const { path, heading } of pages) {
      await test.step(`E2E recarga pública: ${path}`, async () => {
        const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
        expect(response.status()).toBe(200);
        await expect(page.getByRole('heading', { name: heading })).toBeVisible();

        const reloadResponse = await page.reload({ waitUntil: 'domcontentloaded' });
        expect(reloadResponse.status()).toBe(200);
        await expect(page.getByRole('heading', { name: heading })).toBeVisible();
      });
    }
  });

  test('E2E URL desconocida cae a la landing', async ({ page }) => {
    await page.goto('/e2e-ruta-inexistente-xyz', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/^https:\/\/enarm\.godieboy\.com\/$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Domina el ENARM');
  });
});

test.describe('E2E navegación con sesión de jugador', () => {
  test.use({ storageState: authStatePath('player') });

  test('E2E jugador entra directo y recarga rutas internas', async ({ page }) => {
    const routes = [
      '/dashboard',
      '/perfil',
      '/leaderboard',
      '/biblioteca',
      '/practica',
      '/onboarding',
      '/simulacro/setup',
      '/flashcards/repaso',
      '/errores',
      '/imagenes',
      '/contribuir',
      '/mis-contribuciones',
      '/mensajes',
      '/suscripcion',
      '/cupones',
    ];
    for (const route of routes) {
      await test.step(`E2E jugador: ${route}`, async () => {
        const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
        expect.soft(response.status()).toBe(200);
        await expect.soft(page.locator('.v2-content-wrapper')).toBeVisible();
        expect.soft(new URL(page.url()).pathname).toBe(route);

        const reloadResponse = await page.reload({ waitUntil: 'domcontentloaded' });
        expect.soft(reloadResponse.status()).toBe(200);
        await expect.soft(page.locator('.v2-content-wrapper')).toBeVisible();
        expect.soft(new URL(page.url()).pathname).toBe(route);
      });
    }
  });

  test('E2E jugador no puede entrar a /admin (redirige a /login)', async ({ page }) => {
    await page.goto('/admin', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/login$/);
  });
});

test.describe('E2E navegación con sesión de admin', () => {
  test.use({ storageState: authStatePath('admin') });

  test('E2E admin entra directo y recarga rutas admin', async ({ page }) => {
    const routes = ['/admin', '/admin/usuarios', '/admin/especialidades', '/admin/logros', '/admin/flashcards/moderacion'];
    for (const route of routes) {
      await test.step(`E2E admin: ${route}`, async () => {
        const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
        expect.soft(response.status()).toBe(200);
        await expect.soft(page.locator('.v2-content-wrapper')).toBeVisible();
        expect.soft(new URL(page.url()).pathname).toBe(route);

        const reloadResponse = await page.reload({ waitUntil: 'domcontentloaded' });
        expect.soft(reloadResponse.status()).toBe(200);
        await expect.soft(page.locator('.v2-content-wrapper')).toBeVisible();
        expect.soft(new URL(page.url()).pathname).toBe(route);
      });
    }
  });
});
