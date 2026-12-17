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

  test('E2E tanda3 mensajes: renderiza contactos con el contrato real de /messages (sin enviar)', async ({ page }) => {
    await page.route('**/messages', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ id: 2, name: 'E2E Contacto', username: 'e2e_contacto' }]),
      })
    );

    await page.goto('/mensajes', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('E2E Contacto').first()).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });
});
