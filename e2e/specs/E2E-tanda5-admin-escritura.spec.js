import { test, expect } from '../helpers/fixtures.js';
import { authStatePath } from '../helpers/paths.js';
import {
  uniqueTag,
  uniqueEmail,
  uniqueUsername,
  api,
  getAdminToken,
  getFirstCategoryId,
  findUserByEmail,
  cleanupUserByEmail,
  findFlashcardByFront,
  cleanupFlashcardByFront,
  findCaseByName,
  deleteCaseByIdIfE2E,
  cleanupCaseByName,
  createPendingCase,
  cleanupExamByName,
  cleanupAchievementByName,
  publicApi,
} from '../helpers/tanda5.js';

function expectCleanFlow(flowLog) {
  expect(flowLog.pageErrors, `pageErrors: ${JSON.stringify(flowLog.pageErrors)}`).toEqual([]);
  expect(flowLog.consoleErrors, `consoleErrors: ${JSON.stringify(flowLog.consoleErrors)}`).toEqual([]);
  expect(flowLog.apiResponsesAtLeast400, `API>=400: ${JSON.stringify(flowLog.apiResponsesAtLeast400)}`).toEqual([]);
}

async function confirmSwal(page) {
  const popup = page.locator('.swal2-popup');
  await expect(popup).toBeVisible({ timeout: 15000 });
  await popup.locator('.swal2-confirm').click();
}

async function dismissSwal(page, text) {
  const popup = page.locator('.swal2-popup');
  await expect(popup).toContainText(text, { timeout: 25000 });
  await popup.locator('.swal2-confirm').click();
}

function rowWithText(page, text) {
  return page.locator('table tbody tr', { hasText: text });
}

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test.describe('E2E tanda5: admin escritura en producción', () => {
  test.use({ storageState: authStatePath('admin') });

  test.beforeEach(async ({}, testInfo) => {
    test.skip(testInfo.project.name === 'e2e-mobile', 'Tanda 5 escribe en producción: solo se ejecuta en escritorio');
  });

  test('E2E T5 usuario: crear, editar nombre/email/rol y eliminar', async ({ page, flowLog }) => {
    const name = uniqueTag('Usuario');
    const editedName = uniqueTag('Usuario Editado');
    const username = uniqueUsername();
    const email = uniqueEmail();
    const editedEmail = uniqueEmail().replace('@e2e.test', '.edit@e2e.test');
    const password = 'E2E-T5-Pass-123!';

    try {
      await page.goto('/admin/usuarios', { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { name: 'Gestión de Usuarios' })).toBeVisible({ timeout: 25000 });

      await page.getByRole('button', { name: /Nuevo usuario/i }).click();
      await page.locator('#new-user-name').fill(name);
      await page.locator('#new-user-username').fill(username);
      await page.locator('#new-user-email').fill(email);
      await page.locator('#new-user-password').fill(password);
      await page.locator('#new-user-password-confirmation').fill(password);
      await page.locator('#new-user-role').selectOption('player');
      await page.getByRole('button', { name: 'Crear usuario', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Crear usuario' })).toHaveCount(0, { timeout: 15000 });

      await page.getByLabel('Buscar usuario').fill(email);
      await expect(rowWithText(page, email)).toBeVisible({ timeout: 20000 });
      const created = await findUserByEmail(email);
      expect(created).toBeTruthy();
      expect(created.name).toBe(name);
      expect(created.username).toBe(username);

      await page.getByRole('button', { name: `Más acciones para ${email}` }).click();
      await page.getByRole('menuitem', { name: `Editar usuario ${email}` }).click();
      await expect(page.getByRole('heading', { name: 'Editar usuario' })).toBeVisible();
      await page.locator('#edit-user-name').fill(editedName);
      await page.locator('#edit-user-email').fill(editedEmail);
      await page.locator('#edit-user-role').selectOption('specialist');
      await page.getByRole('button', { name: 'Guardar cambios', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Editar usuario' })).toHaveCount(0, { timeout: 15000 });

      await page.getByLabel('Buscar usuario').fill(editedEmail);
      await expect(rowWithText(page, editedEmail)).toBeVisible({ timeout: 20000 });
      await expect(rowWithText(page, editedEmail)).toContainText('Especialista');
      const updated = await findUserByEmail(editedEmail);
      expect(updated).toBeTruthy();
      expect(updated.id).toBe(created.id);
      expect(updated.name).toBe(editedName);
      expect(updated.role).toBe('specialist');

      await page.getByRole('button', { name: `Más acciones para ${editedEmail}` }).click();
      await page.getByRole('menuitem', { name: `Eliminar usuario ${editedEmail}` }).click();
      await confirmSwal(page);
      await expect(rowWithText(page, editedEmail)).toHaveCount(0, { timeout: 15000 });
      await expect.poll(async () => Boolean(await findUserByEmail(editedEmail)), { timeout: 10000 }).toBe(false);

      expectCleanFlow(flowLog);
    } finally {
      await cleanupUserByEmail(email);
      await cleanupUserByEmail(editedEmail);
    }
  });

  test('E2E T5 flashcard: crear, editar y eliminar', async ({ page, flowLog }) => {
    const front = uniqueTag('Flashcard');
    const back = uniqueTag('Reverso');
    const editedBack = `${back} editado`;

    try {
      await page.goto('/admin/flashcards', { waitUntil: 'domcontentloaded' });
      await expect(page.getByText(/Flashcards del Sistema/)).toBeVisible({ timeout: 25000 });

      await page.getByRole('link', { name: /Nueva flashcard/i }).click();
      await expect(page.getByRole('heading', { name: 'Nueva flashcard' })).toBeVisible();
      await page.locator('#flashcard-front').fill(front);
      await page.locator('#flashcard-back').fill(back);
      const specialtyValue = await page.locator('#flashcard-specialty option').nth(1).getAttribute('value');
      await page.locator('#flashcard-specialty').selectOption(specialtyValue);
      await page.getByRole('button', { name: 'Guardar flashcard', exact: true }).click();
      await expect(page).toHaveURL(/\/admin\/flashcards$/, { timeout: 20000 });

      await page.getByLabel('Buscar en frente/reverso').fill(front);
      await expect(rowWithText(page, front)).toBeVisible({ timeout: 15000 });
      const created = await findFlashcardByFront(front);
      expect(created).toBeTruthy();
      expect(created.back).toBe(back);

      await page.getByRole('link', { name: `Editar flashcard ${front}` }).click();
      await expect(page.getByRole('heading', { name: 'Editar flashcard' })).toBeVisible();
      await expect(page.locator('#flashcard-front')).toHaveValue(front);
      await page.locator('#flashcard-back').fill(editedBack);
      await page.getByRole('button', { name: 'Guardar cambios', exact: true }).click();
      await expect(page).toHaveURL(/\/admin\/flashcards$/, { timeout: 20000 });

      await page.getByLabel('Buscar en frente/reverso').fill(front);
      await expect(rowWithText(page, editedBack)).toBeVisible({ timeout: 15000 });
      const updated = await findFlashcardByFront(front);
      expect(updated).toBeTruthy();
      expect(updated.back).toBe(editedBack);

      await page.getByRole('button', { name: `Eliminar flashcard ${front}` }).click();
      await confirmSwal(page);
      await expect(rowWithText(page, front)).toHaveCount(0, { timeout: 15000 });
      await expect.poll(async () => Boolean(await findFlashcardByFront(front)), { timeout: 10000 }).toBe(false);

      expectCleanFlow(flowLog);
    } finally {
      await cleanupFlashcardByFront(front);
    }
  });

  test('E2E T5 caso: crear con preguntas, editar y eliminar', async ({ page, flowLog }) => {
    const name = uniqueTag('Caso');
    const description = uniqueTag('Descripción caso');
    const editedDescription = `${description} editada`;
    const question = uniqueTag('¿Pregunta del caso?');
    const answerDescription = uniqueTag('Justificación');
    const categoryId = await getFirstCategoryId();

    try {
      await page.goto('/admin/casos/1', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('h4', { hasText: /^Casos Clínicos \(\d+\)$/ })).toBeVisible({ timeout: 25000 });
      await page.getByRole('link', { name: /Nuevo caso/i }).click();
      await expect(page.getByRole('heading', { name: 'Caso Clínico' })).toBeVisible({ timeout: 15000 });

      await page.locator('#name').fill(name);
      await page.locator('select#category_id').selectOption(String(categoryId));
      await page.locator('select#status').selectOption('published');
      await page.locator('#description').fill(description);
      await page.locator('[name="questions[0][text]"]').fill(question);
      for (let i = 0; i < 4; i += 1) {
        await page.locator(`[name="questions[0][answers][${i}][text]"]`).fill(uniqueTag(`Opción ${i + 1}`));
      }
      await page.locator('#answer-iscorrect-0-0').check();
      await page.locator('[name="questions[0][answers][0][description]"]').fill(answerDescription);

      await page.getByRole('button', { name: /GUARDAR CASO CLÍNICO/i }).click();
      await dismissSwal(page, 'Se ha guardado correctamente');
      await expect(page).toHaveURL(/\/admin\/casos\/1$/, { timeout: 20000 });

      const created = await findCaseByName(name);
      expect(created).toBeTruthy();
      expect(created.status).toBe('published');
      const token = await getAdminToken();
      const detail = await api(token, 'GET', `/clinical_cases/${created.id}`);
      expect(detail.status).toBe(200);
      expect(detail.data.description).toBe(description);
      expect(detail.data.questions).toHaveLength(1);
      expect(detail.data.questions[0].text).toBe(question);
      expect(detail.data.questions[0].answers.some((a) => a.is_correct)).toBe(true);

      await page.getByLabel('Buscar caso').fill(name);
      await expect(rowWithText(page, name)).toBeVisible({ timeout: 20000 });
      await page.getByRole('link', { name: `Editar caso ${name}` }).click();
      await expect(page.getByRole('heading', { name: 'Caso Clínico' })).toBeVisible({ timeout: 15000 });
      await expect(page.locator('#name')).toHaveValue(name);
      await expect(page.locator('[name="questions[0][text]"]')).toHaveValue(question);
      await page.locator('#description').fill(editedDescription);
      await page.getByRole('button', { name: /GUARDAR CASO CLÍNICO/i }).click();
      await dismissSwal(page, 'Se ha guardado correctamente');
      await expect(page).toHaveURL(/\/admin\/casos\/1$/, { timeout: 20000 });

      const detailEdited = await api(token, 'GET', `/clinical_cases/${created.id}`);
      expect(detailEdited.status).toBe(200);
      expect(detailEdited.data.description).toBe(editedDescription);
      expect(detailEdited.data.questions).toHaveLength(1);

      await page.getByLabel('Buscar caso').fill(name);
      await expect(rowWithText(page, name)).toBeVisible({ timeout: 20000 });
      await page.getByRole('button', { name: `Eliminar caso ${name}` }).click();
      await confirmSwal(page);
      await expect(rowWithText(page, name)).toHaveCount(0, { timeout: 15000 });
      await expect.poll(async () => Boolean(await findCaseByName(name)), { timeout: 10000 }).toBe(false);

      expectCleanFlow(flowLog);
    } finally {
      await cleanupCaseByName(name);
    }
  });

  test('E2E T5 examen: crear con caso y pregunta, editar y eliminar', async ({ page, flowLog }) => {
    const name = uniqueTag('Examen');
    const description = uniqueTag('Descripción examen');
    const editedDescription = `${description} editada`;
    const categoryId = await getFirstCategoryId();

    try {
      await page.goto('/admin/examenes', { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { name: 'Gestión de Exámenes' })).toBeVisible({ timeout: 25000 });
      await page.getByRole('link', { name: /Nuevo examen/i }).click();
      await expect(page.getByRole('heading', { name: 'Nuevo Examen' })).toBeVisible({ timeout: 25000 });

      await page.locator('#exam-name').fill(name);
      await page.locator('#exam-description').fill(description);
      await page.locator('#exam-category').selectOption(String(categoryId));
      await page.locator('#exam-passing-score').fill('60');
      await page.locator('#exam-time-limit').fill('30');

      await page.locator('#exam-case-search').fill('E2E');
      await page.getByRole('button', { name: 'Buscar casos', exact: true }).click();
      const addCaseButton = page.getByRole('button', { name: 'Agregar sus preguntas', exact: true }).first();
      await expect(addCaseButton).toBeVisible({ timeout: 25000 });
      await addCaseButton.click();
      await expect(page.locator('text=/Preguntas seleccionadas \\(([1-9]\\d*)\\)/')).toBeVisible({ timeout: 20000 });
      const selectedCount = async () => {
        const heading = await page.locator('h2', { hasText: /^Preguntas seleccionadas \(/ }).innerText();
        return Number(heading.match(/\((\d+)\)/)?.[1] || 0);
      };
      const afterCaseCount = await selectedCount();
      expect(afterCaseCount).toBeGreaterThan(0);

      await page.locator('#exam-question-search').fill('E2E');
      await page.getByRole('button', { name: 'Buscar preguntas', exact: true }).click();
      const addQuestionButton = page.getByRole('button', { name: 'Agregar', exact: true }).first();
      await expect(addQuestionButton).toBeVisible({ timeout: 25000 });
      await addQuestionButton.click();
      await expect.poll(selectedCount, { timeout: 10000 }).toBeGreaterThan(afterCaseCount);
      const totalSelected = await selectedCount();

      await page.getByRole('button', { name: 'Crear Examen', exact: true }).click();
      await expect(page).toHaveURL(/\/admin\/examenes$/, { timeout: 25000 });

      const token = await getAdminToken();
      const examsRes = await api(token, 'GET', '/exams');
      const exam = (Array.isArray(examsRes.data) ? examsRes.data : []).find((e) => e.name === name);
      expect(exam).toBeTruthy();
      expect(exam.description).toBe(description);
      expect(exam.category_id).toBe(categoryId);
      expect(exam.passing_score).toBe(60);
      expect(exam.time_limit).toBe(30);
      expect(exam.active).toBe(true);
      const examDetail = await api(token, 'GET', `/exams/${exam.id}`);
      expect(examDetail.status).toBe(200);
      expect(examDetail.data.exam_questions).toHaveLength(totalSelected);

      await page.getByLabel('Buscar examen').fill(name);
      await expect(rowWithText(page, name)).toBeVisible({ timeout: 20000 });
      await page.getByRole('link', { name: `Editar examen ${name}` }).click();
      await expect(page.getByRole('heading', { name: 'Editar Examen' })).toBeVisible({ timeout: 25000 });
      await expect(page.locator('#exam-name')).toHaveValue(name);
      await expect(page.locator('#exam-description')).toHaveValue(description);
      await expect(page.locator('h2', { hasText: /^Preguntas seleccionadas \(/ })).toHaveText(`Preguntas seleccionadas (${totalSelected})`);
      await page.locator('#exam-description').fill(editedDescription);
      await page.getByRole('button', { name: 'Actualizar Examen', exact: true }).click();
      await expect(page).toHaveURL(/\/admin\/examenes$/, { timeout: 25000 });

      const examDetailEdited = await api(token, 'GET', `/exams/${exam.id}`);
      expect(examDetailEdited.status).toBe(200);
      expect(examDetailEdited.data.description).toBe(editedDescription);
      expect(examDetailEdited.data.exam_questions).toHaveLength(totalSelected);

      await page.getByLabel('Buscar examen').fill(name);
      await expect(rowWithText(page, name)).toBeVisible({ timeout: 20000 });
      await page.getByRole('button', { name: `Eliminar examen ${name}` }).click();
      await confirmSwal(page);
      await expect(rowWithText(page, name)).toHaveCount(0, { timeout: 15000 });
      const examsAfter = await api(token, 'GET', '/exams');
      expect((Array.isArray(examsAfter.data) ? examsAfter.data : []).some((e) => e.name === name)).toBe(false);

      expectCleanFlow(flowLog);
    } finally {
      await cleanupExamByName(name);
    }
  });

  test('E2E T5 contribución: aprobar con notas y eliminar limpieza', async ({ page, flowLog }) => {
    const name = uniqueTag('Contrib Aprobar');
    const description = uniqueTag('Descripción contribución aprobar');
    let pendingId = null;

    try {
      const pending = await createPendingCase(name, description);
      pendingId = pending.id;
      await page.goto('/admin/contribuciones', { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { name: 'Contribuciones' })).toBeVisible({ timeout: 25000 });
      const card = page.locator('article', { hasText: name });
      await expect(card).toBeVisible({ timeout: 25000 });
      await card.getByLabel('Notas de moderación').fill('E2E T5 Nota de aprobación');

      await page.getByRole('button', { name: `Aprobar contribución ${name}` }).click();
      await confirmSwal(page);
      await expect(card).toHaveCount(0, { timeout: 20000 });

      const token = await getAdminToken();
      const detail = await api(token, 'GET', `/clinical_cases/${pendingId}`);
      expect(detail.status).toBe(200);
      expect(detail.data.status).toBe('published');

      expectCleanFlow(flowLog);
    } finally {
      if (pendingId) await deleteCaseByIdIfE2E(pendingId, name);
    }
  });

  test('E2E T5 contribución: rechazar exigiendo motivo y eliminar limpieza', async ({ page, flowLog }) => {
    const name = uniqueTag('Contrib Rechazar');
    const description = uniqueTag('Descripción contribución rechazar');
    const reason = uniqueTag('Motivo de rechazo');
    let pendingId = null;

    try {
      const pending = await createPendingCase(name, description);
      pendingId = pending.id;
      await page.goto('/admin/contribuciones', { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { name: 'Contribuciones' })).toBeVisible({ timeout: 25000 });
      const card = page.locator('article', { hasText: name });
      await expect(card).toBeVisible({ timeout: 25000 });
      await card.getByLabel('Notas de moderación').fill('E2E T5 Nota de rechazo');

      await page.getByRole('button', { name: `Rechazar contribución ${name}` }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible({ timeout: 10000 });
      await dialog.getByRole('button', { name: 'Rechazar', exact: true }).click();
      await expect(dialog.getByText('El motivo de rechazo es obligatorio.')).toBeVisible();
      await dialog.getByLabel('Motivo de rechazo *').fill(reason);

      const patchPromise = page.waitForResponse((res) =>
        res.url().endsWith(`/clinical_cases/${pendingId}`) && res.request().method() === 'PATCH'
      );
      await dialog.getByRole('button', { name: 'Rechazar', exact: true }).click();
      const patch = await patchPromise;
      expect(patch.status()).toBe(200);
      const payload = patch.request().postDataJSON();
      expect(payload.clinical_case.status).toBe('rejected');
      expect(payload.clinical_case.moderation_notes).toBe('E2E T5 Nota de rechazo');
      expect(payload.clinical_case.rejection_reason).toBe(reason);
      await expect(card).toHaveCount(0, { timeout: 20000 });

      const token = await getAdminToken();
      const detail = await api(token, 'GET', `/clinical_cases/${pendingId}`);
      expect(detail.status).toBe(200);
      expect(detail.data.status).toBe('rejected');

      expectCleanFlow(flowLog);
    } finally {
      if (pendingId) await deleteCaseByIdIfE2E(pendingId, name);
    }
  });

  test('E2E T5 logro: crear, editar y eliminar', async ({ page, flowLog }) => {
    const name = uniqueTag('Logro');
    const description = uniqueTag('Descripción logro');
    const editedDescription = `${description} editada`;

    try {
      await page.goto('/admin/logros', { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { name: 'Gestión de Logros' })).toBeVisible({ timeout: 25000 });
      await page.getByRole('button', { name: /Agregar un nuevo logro/i }).click();
      await expect(page.getByRole('heading', { name: 'Agregar un nuevo logro' })).toBeVisible();
      await page.locator('#logro-name').fill(name);
      await page.locator('#logro-description').fill(description);
      await page.locator('#logro-points').fill('25');
      await page.getByRole('button', { name: 'Guardar logro', exact: true }).click();
      await expect(page).toHaveURL(/\/admin\/logros$/, { timeout: 20000 });

      await page.getByLabel('Buscar logro').fill(name);
      await expect(rowWithText(page, name)).toBeVisible({ timeout: 15000 });
      const token = await getAdminToken();
      const achievements = await api(token, 'GET', '/achievements');
      const created = (Array.isArray(achievements.data) ? achievements.data : []).find((a) => a.name === name);
      expect(created).toBeTruthy();
      expect(created.points).toBe(25);

      await page.getByRole('link', { name: `Editar logro ${name}` }).click();
      await expect(page.getByRole('heading', { name: 'Editar logro' })).toBeVisible();
      await page.locator('#logro-description').fill(editedDescription);
      await page.getByRole('button', { name: 'Guardar logro', exact: true }).click();
      await expect(page).toHaveURL(/\/admin\/logros$/, { timeout: 20000 });
      await page.getByLabel('Buscar logro').fill(name);
      await expect(rowWithText(page, editedDescription)).toBeVisible({ timeout: 15000 });
      const achievementsEdited = await api(token, 'GET', '/achievements');
      expect((Array.isArray(achievementsEdited.data) ? achievementsEdited.data : []).find((a) => a.id === created.id)?.description).toBe(editedDescription);

      await page.getByRole('button', { name: `Eliminar logro ${name}` }).click();
      await confirmSwal(page);
      await expect(rowWithText(page, name)).toHaveCount(0, { timeout: 15000 });
      const achievementsAfter = await api(token, 'GET', '/achievements');
      expect((Array.isArray(achievementsAfter.data) ? achievementsAfter.data : []).some((a) => a.id === created.id)).toBe(false);

      expectCleanFlow(flowLog);
    } finally {
      await cleanupAchievementByName(name);
    }
  });

  test('E2E T5 especialidades: abrir diálogo de contraseña y cancelar sin mutar', async ({ page, flowLog }) => {
    const name = uniqueTag('Especialidad NO GUARDAR');
    const description = uniqueTag('Descripción NO GUARDAR');

    await page.goto('/admin/new/especialidad', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Nueva especialidad' })).toBeVisible({ timeout: 25000 });
    await page.locator('#especialidad-name').fill(name);
    await page.locator('#especialidad-description').fill(description);
    await page.getByRole('button', { name: 'Guardar especialidad', exact: true }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible({ timeout: 10000 });
    await expect(dialog.getByRole('heading', { name: 'Confirmar nueva especialidad' })).toBeVisible();
    await expect(dialog.getByLabel('Contraseña de administrador')).toBeFocused();
    await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(/\/admin\/new\/especialidad$/);

    const categoriesRes = await publicApi('GET', '/categories');
    expect((Array.isArray(categoriesRes.data) ? categoriesRes.data : []).some((c) => c.name === name)).toBe(false);

    expectCleanFlow(flowLog);
  });
});
