import { test, expect } from '../helpers/fixtures.js';
import { authStatePath } from '../helpers/paths.js';
import { expectNoHorizontalOverflow, apiGet } from '../helpers/tanda2.js';

test.describe('E2E tanda3: mensajes', () => {
  test.use({ storageState: authStatePath('player') });

  test('E2E tanda3 mensajes: carga real de /messages sin enviar mensajes ni overflow', async ({ page }) => {
    await page.goto('/mensajes', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Mensajes' })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    const api = await apiGet(page, '/messages');
    expect(api.status).toBe(200);
    const conversations = Array.isArray(api.data) ? api.data : [];

    await expect(page.getByText(/Modo de demostración/i)).toHaveCount(0);
    if (conversations.length === 0) {
      await expect(page.getByText('No tienes conversaciones aún')).toBeVisible();
    } else {
      await expect(page.getByText(conversations[0].name).first()).toBeVisible();
    }
  });

  test('E2E tanda3 mensajes: renderiza contactos y mensajes con el contrato real de /messages (sin enviar)', async ({ page }) => {
    await page.route((url) => url.pathname === '/messages', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ id: 2, name: 'E2E Contacto', username: 'e2e_contacto' }]),
      })
    );
    await page.route((url) => url.pathname === '/messages/2', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: 101, content: 'Hola E2E desde la API', sender_id: 2, created_at: '2026-12-16T10:00:00.000Z' },
        ]),
      })
    );

    await page.goto('/mensajes', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('E2E Contacto').first()).toBeVisible();
    await expect(page.getByText('@e2e_contacto')).toBeVisible();
    await expect(page.getByText(/Modo de demostración/i)).toHaveCount(0);
    await page.getByRole('button', { name: 'Conversación con E2E Contacto' }).click();
    await expect(page.getByText('Hola E2E desde la API')).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });
});
