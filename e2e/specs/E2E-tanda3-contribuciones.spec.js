import { test, expect } from '../helpers/fixtures.js';
import { authStatePath } from '../helpers/paths.js';
import { expectNoHorizontalOverflow, apiGet } from '../helpers/tanda2.js';

const allowProdWrites = process.env.E2E_ALLOW_PROD_WRITES === '1';

test.describe('E2E tanda3: contribuciones', () => {
  test.use({ storageState: authStatePath('player') });

  test('E2E tanda3 contribuir: envía el caso a la API y muestra éxito', async ({ page }) => {
    test.skip(!allowProdWrites, 'Crea un caso clínico real; requiere E2E_ALLOW_PROD_WRITES=1');
    await page.goto('/contribuir', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Contribuir Caso Clínico' })).toBeVisible();
    await expect(page.locator('#categoria-select')).toBeVisible();
    await expectNoHorizontalOverflow(page);

    const suffix = Date.now();
    await page.locator('#caso-input').fill(`E2E Caso clínico de prueba ${suffix}`);
    await page.locator('#pregunta-input').fill(`E2E ¿Pregunta clínica ${suffix}?`);
    await page.locator('#opcion-input-0').fill('E2E Opción A');
    await page.locator('#opcion-input-1').fill('E2E Opción B');
    await page.locator('#opcion-input-2').fill('E2E Opción C');
    await page.locator('#opcion-input-3').fill('E2E Opción D');
    await page.locator('#perla-input').fill('E2E Justificación académica de prueba.');

    const responsePromise = page.waitForResponse(
      (res) => res.request().method() === 'POST' && /clinical_cases$/.test(new URL(res.url()).pathname)
    );
    await page.getByRole('button', { name: /Enviar para Revisión/i }).click();
    const response = await responsePromise;
    expect(response.status()).toBeLessThan(400);

    const body = response.request().postDataJSON();
    expect(body.clinical_case.description).toContain('E2E Caso clínico de prueba');
    expect(body.clinical_case.questions_attributes[0].answers_attributes).toHaveLength(4);
    expect(body.clinical_case.questions_attributes[0].answers_attributes.filter((a) => a.is_correct)).toHaveLength(1);

    await expect(page.locator('.swal2-popup')).toContainText('¡Aporte enviado!');
    await expect(page.locator('#caso-input')).toHaveValue('');
    await expectNoHorizontalOverflow(page);
  });

  test('E2E tanda3 mis contribuciones: carga real de /users/me/contributions sin overflow', async ({ page }) => {
    await page.goto('/mis-contribuciones', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Mis Contribuciones' })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    const api = await apiGet(page, '/users/me/contributions');
    expect(api.status).toBe(200);
    const contributions = api.data?.contributions || [];
    if (contributions.length === 0) {
      await expect(page.getByText('Aún no has contribuido casos clínicos.')).toBeVisible();
    } else {
      await expect(page.getByText(contributions[0].name).first()).toBeVisible();
    }

    await page.getByRole('button', { name: /Nueva Contribución/i }).click();
    await expect(page).toHaveURL(/\/contribuir$/);
  });
});
