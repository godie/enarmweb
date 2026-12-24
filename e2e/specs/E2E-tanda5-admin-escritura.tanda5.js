import { test, expect } from '../helpers/tanda5-fixtures.js';
import {
  getT5ApiUrl,
  isIsolatedEnv,
  uniqueTag,
  uniqueEmail,
  uniqueUsername,
  randomPassword,
  getStableCategoryId,
  getResourceById,
  publicApi,
} from '../helpers/tanda5.js';

const API_ORIGIN = new URL(getT5ApiUrl()).origin;
const CATEGORY_MARKER = /^E2 ?E T5/i;
const SPECIALTIES_DIALOG_ENABLED = process.env.E2E_SPECIALTIES_DIALOG === '1';

function responseMatcher(method, pathname) {
  return (response) => {
    const url = new URL(response.url());
    return response.request().method() === method && url.origin === API_ORIGIN && url.pathname === pathname;
  };
}

async function createViaUi(page, registry, { type, marker, pathname, expectedQuestionIds, action }) {
  const capture = registry.expectCreate({ type, marker, origin: API_ORIGIN, pathname, expectedQuestionIds });
  let actionError = null;
  try {
    await action();
  } catch (err) {
    actionError = err;
  }
  let entry;
  try {
    entry = await capture;
  } catch (err) {
    if (actionError) throw actionError;
    throw err;
  }
  if (actionError) throw actionError;
  return entry;
}

async function mutateViaUi(page, registry, { type, id, marker, method, pathname, action }) {
  await registry.verifyBeforeMutation(type, id, marker);
  registry.authorizeMutation({ method, type, id, marker });
  const responsePromise = page.waitForResponse(responseMatcher(method, pathname), { timeout: 30000 });
  await action();
  const response = await responsePromise;
  if (!response.ok()) throw new Error(`Mutación ${type}#${id} falló (HTTP ${response.status()})`);
  return response;
}

async function expectResourceDeleted(type, id) {
  await expect.poll(async () => (await getResourceById(type, id)).status, { timeout: 10000 }).toBe(404);
}

async function confirmV2Dialog(page) {
  const dialog = page.locator('.v2-confirm-dialog');
  await expect(dialog).toBeVisible({ timeout: 15000 });
  await dialog.getByRole('button', { name: 'Sí, continuar' }).click();
}

async function expectSavedSnackbar(page, text) {
  await expect(page.locator('.v2-snackbar')).toContainText(text, { timeout: 25000 });
}

function rowWithText(page, text) {
  return page.locator('table tbody tr', { hasText: text });
}

function sectionByHeading(page, name) {
  return page.locator('section', { has: page.getByRole('heading', { name, exact: true }) });
}

async function searchUsers(page, term) {
  await page.getByLabel('Buscar usuario').fill(term);
  const request = await page.waitForRequest((request) => {
    const url = new URL(request.url());
    const query = url.searchParams.get('q');
    return request.method() === 'GET'
      && url.origin === API_ORIGIN
      && url.pathname === '/users'
      && (query === term || query === null);
  }, { timeout: 15000 });
  const response = await request.response();
  expect(response, 'GET /users sin respuesta').not.toBeNull();
  expect(response.ok(), `GET /users respondió HTTP ${response.status()}`).toBe(true);
  const responseUrl = new URL(response.url());
  if (responseUrl.searchParams.get('q') === null) {
    const body = await response.json().catch(() => null);
    expect(Array.isArray(body), 'GET /users legacy debe devolver un arreglo').toBe(true);
  } else {
    expect(responseUrl.searchParams.get('q')).toBe(term);
  }
  await expect(page.getByText('Cargando usuarios…')).toHaveCount(0, { timeout: 15000 });
  await expect(rowWithText(page, term)).toBeVisible({ timeout: 20000 });
}

function expectCleanAudit(audit) {
  expect(audit.consoleErrorCount, 'console errors').toBe(0);
  expect(audit.pageErrorCount, 'page errors').toBe(0);
  expect(audit.apiClientErrorCount, 'API responses >= 400').toBe(0);
}

async function createCaseThroughUi(page, registry, { name, description, status, questions }) {
  const categoryId = await getStableCategoryId();
  await page.goto('/admin/casos/1', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('h4', { hasText: /^Casos Clínicos \(\d+\)$/ })).toBeVisible({ timeout: 25000 });
  await page.getByRole('link', { name: /Nuevo caso/i }).click();
  await expect(page.getByRole('heading', { name: 'Nuevo caso clínico' })).toBeVisible({ timeout: 15000 });

  await page.locator('#name').fill(name);
  await expect(page.locator(`select#category_id option[value="${categoryId}"]`)).toHaveCount(1, { timeout: 15000 });
  await page.locator('select#category_id').selectOption(String(categoryId));
  await page.locator('select#status').selectOption(status);
  await page.locator('#description').fill(description);

  for (let qIndex = 0; qIndex < questions.length; qIndex += 1) {
    const question = questions[qIndex];
    if (qIndex > 0) {
      await page.getByRole('button', { name: /Agregar Pregunta/i }).first().click();
      await expect(page.locator(`[name="questions[${qIndex}][text]"]`)).toBeVisible({ timeout: 10000 });
    }
    await page.locator(`[name="questions[${qIndex}][text]"]`).fill(question.text);
    for (let i = 0; i < 4; i += 1) {
      await page.locator(`[name="questions[${qIndex}][answers][${i}][text]"]`).fill(uniqueTag(`Opción q${qIndex + 1}.${i + 1}`));
    }
    await page.locator(`#answer-correct-${qIndex}-0`).check();
    await page.locator(`[name="questions[${qIndex}][answers][0][description]"]`).fill(question.answerDescription || uniqueTag('Justificación'));
  }

  const created = await createViaUi(page, registry, {
    type: 'clinical_case',
    marker: name,
    pathname: '/clinical_cases',
    action: () => page.getByRole('button', { name: /GUARDAR CASO CLÍNICO/i }).click(),
  });
  await expectSavedSnackbar(page, 'Se ha guardado correctamente');
  await expect(page).toHaveURL(/\/admin\/casos\/1$/, { timeout: 20000 });
  return created;
}

test.describe('E2E tanda5: admin escritura en producción', () => {
  test('E2E T5 usuario: crear, editar nombre/email/rol y eliminar', async ({ page, t5Registry: registry, t5Audit }) => {
    const name = uniqueTag('Usuario');
    const editedName = uniqueTag('Usuario Editado');
    const username = uniqueUsername();
    const email = uniqueEmail();
    const editedEmail = uniqueEmail().replace('@e2e.test', '.edit@e2e.test');
    const password = randomPassword();

    await page.goto('/admin/usuarios', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Gestión de Usuarios' })).toBeVisible({ timeout: 25000 });

    await page.getByRole('button', { name: /Nuevo usuario/i }).click();
    await page.locator('#new-user-name').fill(name);
    await page.locator('#new-user-username').fill(username);
    await page.locator('#new-user-email').fill(email);
    await page.locator('#new-user-password').fill(password);
    await page.locator('#new-user-password-confirmation').fill(password);
    await page.locator('#new-user-role').selectOption('player');
    const created = await createViaUi(page, registry, {
      type: 'user',
      marker: username,
      pathname: '/users',
      action: () => page.getByRole('button', { name: 'Crear usuario', exact: true }).click(),
    });
    await expect(page.getByRole('heading', { name: 'Crear usuario' })).toHaveCount(0, { timeout: 15000 });

    await searchUsers(page, email);
    const createdDetail = await getResourceById('user', created.id);
    expect(createdDetail.status).toBe(200);
    expect(createdDetail.resource.username).toBe(username);
    expect(createdDetail.resource.email).toBe(email);

    await page.getByRole('button', { name: `Más acciones para ${email}` }).click();
    await page.getByRole('menuitem', { name: `Editar usuario ${email}` }).click();
    await expect(page.getByRole('heading', { name: 'Editar usuario' })).toBeVisible();
    await page.locator('#edit-user-name').fill(editedName);
    await page.locator('#edit-user-email').fill(editedEmail);
    await page.locator('#edit-user-role').selectOption('specialist');
    await mutateViaUi(page, registry, {
      type: 'user',
      id: created.id,
      marker: username,
      method: 'PATCH',
      pathname: `/users/${created.id}`,
      action: () => page.getByRole('button', { name: 'Guardar cambios', exact: true }).click(),
    });
    await expect(page.getByRole('heading', { name: 'Editar usuario' })).toHaveCount(0, { timeout: 15000 });

    await searchUsers(page, editedEmail);
    await expect(rowWithText(page, editedEmail)).toContainText('Especialista');
    const updated = await getResourceById('user', created.id);
    expect(updated.status).toBe(200);
    expect(updated.resource.name).toBe(editedName);
    expect(updated.resource.email).toBe(editedEmail);
    expect(updated.resource.role).toBe('specialist');

    await page.getByRole('button', { name: `Más acciones para ${editedEmail}` }).click();
    await mutateViaUi(page, registry, {
      type: 'user',
      id: created.id,
      marker: username,
      method: 'DELETE',
      pathname: `/users/${created.id}`,
      action: async () => {
        await page.getByRole('menuitem', { name: `Eliminar usuario ${editedEmail}` }).click();
        await confirmV2Dialog(page);
      },
    });
    await expect(rowWithText(page, editedEmail)).toHaveCount(0, { timeout: 15000 });
    await expectResourceDeleted('user', created.id);
    registry.assertNoBlockedMutations();
    expectCleanAudit(t5Audit);
  });

  test('E2E T5 flashcard: crear, editar y eliminar (solo entorno aislado)', async ({ page, t5Registry: registry, t5Audit }) => {
    test.skip(!isIsolatedEnv(), 'Alta de flashcard publicada: solo permitida con E2E_ISOLATED_ENV=1');
    const front = uniqueTag('Flashcard');
    const back = uniqueTag('Reverso');
    const editedBack = `${back} editado`;
    const categoryId = await getStableCategoryId();

    await page.goto('/admin/flashcards', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(/Flashcards del Sistema/)).toBeVisible({ timeout: 25000 });
    await page.getByRole('link', { name: /Nueva flashcard/i }).click();
    await expect(page.getByRole('heading', { name: 'Nueva flashcard' })).toBeVisible();
    await page.locator('#flashcard-front').fill(front);
    await page.locator('#flashcard-back').fill(back);
    await expect(page.locator(`#flashcard-specialty option[value="${categoryId}"]`)).toHaveCount(1);
    await page.locator('#flashcard-specialty').selectOption(String(categoryId));
    const created = await createViaUi(page, registry, {
      type: 'flashcard',
      marker: front,
      pathname: '/v2/flashcards',
      action: () => page.getByRole('button', { name: 'Guardar flashcard', exact: true }).click(),
    });
    await expect(page).toHaveURL(/\/admin\/flashcards$/, { timeout: 20000 });

    await page.getByLabel('Buscar en frente/reverso').fill(front);
    await expect(rowWithText(page, front)).toBeVisible({ timeout: 15000 });
    const createdDetail = await getResourceById('flashcard', created.id);
    expect(createdDetail.status).toBe(200);
    expect(createdDetail.resource.back).toBe(back);

    await page.getByRole('link', { name: `Editar flashcard ${front}` }).click();
    await expect(page.getByRole('heading', { name: 'Editar flashcard' })).toBeVisible();
    await expect(page.locator('#flashcard-front')).toHaveValue(front);
    await page.locator('#flashcard-back').fill(editedBack);
    await mutateViaUi(page, registry, {
      type: 'flashcard',
      id: created.id,
      marker: front,
      method: 'PATCH',
      pathname: `/v2/admin/flashcards/${created.id}`,
      action: () => page.getByRole('button', { name: 'Guardar cambios', exact: true }).click(),
    });
    await expect(page).toHaveURL(/\/admin\/flashcards$/, { timeout: 20000 });

    await page.getByLabel('Buscar en frente/reverso').fill(front);
    await expect(rowWithText(page, editedBack)).toBeVisible({ timeout: 15000 });
    const updated = await getResourceById('flashcard', created.id);
    expect(updated.status).toBe(200);
    expect(updated.resource.back).toBe(editedBack);

    await mutateViaUi(page, registry, {
      type: 'flashcard',
      id: created.id,
      marker: front,
      method: 'DELETE',
      pathname: `/v2/admin/flashcards/${created.id}`,
      action: async () => {
        await page.getByRole('button', { name: `Eliminar flashcard ${front}` }).click();
        await confirmV2Dialog(page);
      },
    });
    await expect(rowWithText(page, front)).toHaveCount(0, { timeout: 15000 });
    await expectResourceDeleted('flashcard', created.id);
    registry.assertNoBlockedMutations();
    expectCleanAudit(t5Audit);
  });

  test('E2E T5 caso: crear con preguntas en pending, editar y eliminar', async ({ page, t5Registry: registry, t5Audit }) => {
    const name = uniqueTag('Caso');
    const description = uniqueTag('Descripción caso');
    const editedDescription = `${description} editada`;
    const question = uniqueTag('¿Pregunta del caso?');

    const created = await createCaseThroughUi(page, registry, {
      name,
      description,
      status: 'pending',
      questions: [{ text: question, answerDescription: uniqueTag('Justificación') }],
    });

    const detail = await getResourceById('clinical_case', created.id);
    expect(detail.status).toBe(200);
    expect(detail.resource.name).toBe(name);
    expect(detail.resource.status).toBe('pending');
    expect(detail.resource.description).toBe(description);
    expect(detail.resource.questions).toHaveLength(1);
    expect(detail.resource.questions[0].text).toBe(question);
    expect(detail.resource.questions[0].answers.some((a) => a.is_correct)).toBe(true);

    await page.getByLabel('Buscar caso').fill(name);
    await expect(rowWithText(page, name)).toBeVisible({ timeout: 20000 });
    await page.getByRole('link', { name: `Editar caso ${name}` }).click();
    await expect(page.getByRole('heading', { name: 'Editar caso clínico' })).toBeVisible({ timeout: 15000 });
    await expect(page.locator('#name')).toHaveValue(name);
    await expect(page.locator('[name="questions[0][text]"]')).toHaveValue(question);
    await page.locator('#description').fill(editedDescription);
    await mutateViaUi(page, registry, {
      type: 'clinical_case',
      id: created.id,
      marker: name,
      method: 'PUT',
      pathname: `/clinical_cases/${created.id}`,
      action: () => page.getByRole('button', { name: /GUARDAR CASO CLÍNICO/i }).click(),
    });
    await expectSavedSnackbar(page, 'Se ha guardado correctamente');
    await expect(page).toHaveURL(/\/admin\/casos\/1$/, { timeout: 20000 });

    const detailEdited = await getResourceById('clinical_case', created.id);
    expect(detailEdited.status).toBe(200);
    expect(detailEdited.resource.description).toBe(editedDescription);
    expect(detailEdited.resource.status).toBe('pending');
    expect(detailEdited.resource.questions).toHaveLength(1);

    await page.getByLabel('Buscar caso').fill(name);
    await expect(rowWithText(page, name)).toBeVisible({ timeout: 20000 });
    await mutateViaUi(page, registry, {
      type: 'clinical_case',
      id: created.id,
      marker: name,
      method: 'DELETE',
      pathname: `/clinical_cases/${created.id}`,
      action: async () => {
        await page.getByRole('button', { name: `Eliminar caso ${name}` }).click();
        await confirmV2Dialog(page);
      },
    });
    await expect(rowWithText(page, name)).toHaveCount(0, { timeout: 15000 });
    await expectResourceDeleted('clinical_case', created.id);
    registry.assertNoBlockedMutations();
    expectCleanAudit(t5Audit);
  });

  test('E2E T5 examen: crear inactivo con caso y pregunta de la misma corrida, editar y eliminar', async ({ page, t5Registry: registry, t5Audit }) => {
    const name = uniqueTag('Examen');
    const description = uniqueTag('Descripción examen');
    const editedDescription = `${description} editada`;
    const categoryId = await getStableCategoryId();
    const caseName = uniqueTag('Caso Examen');
    const caseDescription = uniqueTag('Descripción caso examen');
    const caseQuestion1 = uniqueTag('Pregunta caso 1');
    const caseQuestion2 = uniqueTag('Pregunta caso 2');

    const createdCase = await createCaseThroughUi(page, registry, {
      name: caseName,
      description: caseDescription,
      status: 'pending',
      questions: [
        { text: caseQuestion1, answerDescription: uniqueTag('Justificación 1') },
        { text: caseQuestion2, answerDescription: uniqueTag('Justificación 2') },
      ],
    });
    const caseDetail = await getResourceById('clinical_case', createdCase.id);
    expect(caseDetail.status).toBe(200);
    expect(caseDetail.resource.status).toBe('pending');
    const caseQuestions = caseDetail.resource.questions || [];
    expect(caseQuestions).toHaveLength(2);
    const caseQuestionIds = caseQuestions.map((q) => Number(q.id)).sort((a, b) => a - b);

    await page.goto('/admin/examenes', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Gestión de Exámenes' })).toBeVisible({ timeout: 25000 });
    await page.getByRole('link', { name: /Nuevo examen/i }).click();
    await expect(page.getByRole('heading', { name: 'Nuevo examen' })).toBeVisible({ timeout: 25000 });

    await page.locator('#exam-name').fill(name);
    await page.locator('#exam-description').fill(description);
    await page.locator('#exam-category').selectOption(String(categoryId));
    await page.locator('#exam-passing-score').fill('60');
    await page.locator('#exam-time-limit').fill('30');
    if (await page.locator('#exam-active').isChecked()) await page.locator('#exam-active').uncheck();

    const selectedCount = async () => {
      const countLabel = await page.locator('.v2-exam-editor-count').innerText();
      return Number(countLabel.match(/\((\d+)\)/)?.[1] || 0);
    };

    const questionsResponse = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return response.request().method() === 'GET'
        && url.origin === API_ORIGIN
        && url.pathname === '/questions'
        && url.searchParams.get('q') === caseQuestion1;
    }, { timeout: 20000 });
    await page.locator('#exam-question-search').fill(caseQuestion1);
    await page.getByRole('button', { name: 'Buscar preguntas', exact: true }).click();
    const questionsHttp = await questionsResponse;
    expect(questionsHttp.ok(), `GET /questions respondió HTTP ${questionsHttp.status()}`).toBe(true);
    await expect(page.getByText('Cargando preguntas…')).toHaveCount(0, { timeout: 15000 });
    const questionRow = sectionByHeading(page, 'Agregar preguntas')
      .locator('tbody tr')
      .filter({ has: page.getByRole('cell', { name: caseQuestion1, exact: true }) });
    await expect(questionRow).toBeVisible({ timeout: 25000 });
    await questionRow.getByRole('button', { name: 'Agregar', exact: true }).click();
    await expect.poll(selectedCount, { timeout: 10000 }).toBe(1);

    const casesResponse = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return response.request().method() === 'GET'
        && url.origin === API_ORIGIN
        && url.pathname === '/clinical_cases'
        && url.searchParams.get('q') === caseName;
    }, { timeout: 20000 });
    await page.locator('#exam-case-search').fill(caseName);
    await page.getByRole('button', { name: 'Buscar casos', exact: true }).click();
    const casesHttp = await casesResponse;
    expect(casesHttp.ok(), `GET /clinical_cases respondió HTTP ${casesHttp.status()}`).toBe(true);
    await expect(page.getByText('Cargando casos…')).toHaveCount(0, { timeout: 15000 });
    const caseRow = sectionByHeading(page, 'Agregar por caso clínico')
      .locator('tbody tr')
      .filter({ has: page.getByRole('cell', { name: caseName, exact: true }) });
    await expect(caseRow).toBeVisible({ timeout: 25000 });
    await caseRow.getByRole('button', { name: 'Agregar sus preguntas', exact: true }).click();
    await expect.poll(selectedCount, { timeout: 15000 }).toBe(2);
    const selectedSection = page.locator('section', {
      has: page.locator('.v2-exam-editor-count', { hasText: /^Preguntas seleccionadas \(/ }),
    });
    await expect(selectedSection.locator('.v2-exam-editor-selected-item')).toHaveCount(2);
    const selectedQuestionTexts = await selectedSection.locator('.v2-exam-editor-selected-text').allInnerTexts();
    expect(selectedQuestionTexts).toEqual([caseQuestion1, caseQuestion2]);
    const totalSelected = await selectedCount();

    const createdExam = await createViaUi(page, registry, {
      type: 'exam',
      marker: name,
      pathname: '/exams',
      expectedQuestionIds: caseQuestionIds,
      action: () => page.getByRole('button', { name: 'Crear examen', exact: true }).click(),
    });
    await expect(page).toHaveURL(/\/admin\/examenes$/, { timeout: 25000 });

    const examDetail = await getResourceById('exam', createdExam.id);
    expect(examDetail.status).toBe(200);
    expect(examDetail.resource.name).toBe(name);
    expect(examDetail.resource.description).toBe(description);
    expect(examDetail.resource.category_id).toBe(categoryId);
    expect(examDetail.resource.passing_score).toBe(60);
    expect(examDetail.resource.time_limit).toBe(30);
    expect(examDetail.resource.active).toBe(false);
    const examQuestionIds = (examDetail.resource.exam_questions || []).map((eq) => Number(eq.question_id)).sort((a, b) => a - b);
    expect(examQuestionIds).toEqual(caseQuestionIds);
    expect(examDetail.resource.exam_questions).toHaveLength(totalSelected);
    const caseAfterExam = await getResourceById('clinical_case', createdCase.id);
    expect(caseAfterExam.resource.status).toBe('pending');

    await page.getByLabel('Buscar examen').fill(name);
    await expect(rowWithText(page, name)).toBeVisible({ timeout: 20000 });
    await page.getByRole('link', { name: `Editar examen ${name}` }).click();
    await expect(page.getByRole('heading', { name: 'Editar examen' })).toBeVisible({ timeout: 25000 });
    await expect(page.locator('#exam-name')).toHaveValue(name);
    await expect(page.locator('#exam-description')).toHaveValue(description);
    await expect(page.locator('#exam-active')).not.toBeChecked();
    await expect(page.locator('.v2-exam-editor-count')).toHaveText(`Preguntas seleccionadas (${totalSelected})`);
    await page.locator('#exam-description').fill(editedDescription);
    await mutateViaUi(page, registry, {
      type: 'exam',
      id: createdExam.id,
      marker: name,
      method: 'PUT',
      pathname: `/exams/${createdExam.id}`,
      action: () => page.getByRole('button', { name: 'Actualizar examen', exact: true }).click(),
    });
    await expect(page).toHaveURL(/\/admin\/examenes$/, { timeout: 25000 });

    const examEdited = await getResourceById('exam', createdExam.id);
    expect(examEdited.status).toBe(200);
    expect(examEdited.resource.description).toBe(editedDescription);
    expect(examEdited.resource.active).toBe(false);
    expect(examEdited.resource.exam_questions).toHaveLength(totalSelected);

    await page.getByLabel('Buscar examen').fill(name);
    await expect(rowWithText(page, name)).toBeVisible({ timeout: 20000 });
    await mutateViaUi(page, registry, {
      type: 'exam',
      id: createdExam.id,
      marker: name,
      method: 'DELETE',
      pathname: `/exams/${createdExam.id}`,
      action: async () => {
        await page.getByRole('button', { name: `Eliminar examen ${name}` }).click();
        await confirmV2Dialog(page);
      },
    });
    await expect(rowWithText(page, name)).toHaveCount(0, { timeout: 15000 });
    await expectResourceDeleted('exam', createdExam.id);
    registry.assertNoBlockedMutations();
    expectCleanAudit(t5Audit);
  });

  test('E2E T5 contribución: rechazar exigiendo motivo sin publicar', async ({ page, t5Registry: registry, t5Audit }) => {
    const name = uniqueTag('Contrib Rechazar');
    const description = uniqueTag('Descripción contribución rechazar');
    const reason = uniqueTag('Motivo de rechazo');
    const pending = await createCaseThroughUi(page, registry, {
      name,
      description,
      status: 'pending',
      questions: [{ text: uniqueTag('Pregunta contribución'), answerDescription: uniqueTag('Justificación contribución') }],
    });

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

    const patchResponse = await mutateViaUi(page, registry, {
      type: 'clinical_case',
      id: pending.id,
      marker: name,
      method: 'PATCH',
      pathname: `/clinical_cases/${pending.id}`,
      action: () => dialog.getByRole('button', { name: 'Rechazar', exact: true }).click(),
    });
    const payload = patchResponse.request().postDataJSON();
    expect(payload.clinical_case.status).toBe('rejected');
    expect(payload.clinical_case.moderation_notes).toBe('E2E T5 Nota de rechazo');
    expect(payload.clinical_case.rejection_reason).toBe(reason);
    await expect(card).toHaveCount(0, { timeout: 20000 });

    const detail = await getResourceById('clinical_case', pending.id);
    expect(detail.status).toBe(200);
    expect(detail.resource.status).toBe('rejected');
    registry.assertNoBlockedMutations();
    expectCleanAudit(t5Audit);
  });

  test('E2E T5 logro: crear, editar y eliminar', async ({ page, t5Registry: registry, t5Audit }) => {
    const name = uniqueTag('Logro');
    const description = uniqueTag('Descripción logro');
    const editedDescription = `${description} editada`;

    await page.goto('/admin/logros', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Gestión de Logros' })).toBeVisible({ timeout: 25000 });
    await page.getByRole('button', { name: /Agregar un nuevo logro/i }).click();
    await expect(page.getByRole('heading', { name: 'Agregar un nuevo logro' })).toBeVisible();
    await page.locator('#logro-name').fill(name);
    await page.locator('#logro-description').fill(description);
    await page.locator('#logro-points').fill('25');
    const created = await createViaUi(page, registry, {
      type: 'achievement',
      marker: name,
      pathname: '/achievements',
      action: () => page.getByRole('button', { name: 'Guardar logro', exact: true }).click(),
    });
    await expect(page).toHaveURL(/\/admin\/logros$/, { timeout: 20000 });

    await page.getByLabel('Buscar logro').fill(name);
    await expect(rowWithText(page, name)).toBeVisible({ timeout: 15000 });
    const createdDetail = await getResourceById('achievement', created.id);
    expect(createdDetail.status).toBe(200);
    expect(createdDetail.resource.points).toBe(25);

    await page.getByRole('link', { name: `Editar logro ${name}` }).click();
    await expect(page.getByRole('heading', { name: 'Editar logro' })).toBeVisible();
    await page.locator('#logro-description').fill(editedDescription);
    await mutateViaUi(page, registry, {
      type: 'achievement',
      id: created.id,
      marker: name,
      method: 'PUT',
      pathname: `/achievements/${created.id}`,
      action: () => page.getByRole('button', { name: 'Guardar logro', exact: true }).click(),
    });
    await expect(page).toHaveURL(/\/admin\/logros$/, { timeout: 20000 });
    await page.getByLabel('Buscar logro').fill(name);
    await expect(rowWithText(page, editedDescription)).toBeVisible({ timeout: 15000 });
    const editedDetail = await getResourceById('achievement', created.id);
    expect(editedDetail.status).toBe(200);
    expect(editedDetail.resource.description).toBe(editedDescription);

    await mutateViaUi(page, registry, {
      type: 'achievement',
      id: created.id,
      marker: name,
      method: 'DELETE',
      pathname: `/achievements/${created.id}`,
      action: async () => {
        await page.getByRole('button', { name: `Eliminar logro ${name}` }).click();
        await confirmV2Dialog(page);
      },
    });
    await expect(rowWithText(page, name)).toHaveCount(0, { timeout: 15000 });
    await expectResourceDeleted('achievement', created.id);
    registry.assertNoBlockedMutations();
    expectCleanAudit(t5Audit);
  });

  test.describe('E2E T5 especialidades', () => {
    test.skip(!SPECIALTIES_DIALOG_ENABLED, 'Requiere E2E_SPECIALTIES_DIALOG=1 (diálogo #201 desplegado)');
    test('E2E T5 especialidades: abrir diálogo de contraseña y cancelar sin mutar', async ({ page, t5Registry: registry, t5Audit }) => {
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
      expect(categoriesRes.status, 'GET /categories debe responder 200').toBe(200);
      expect(Array.isArray(categoriesRes.data), 'GET /categories debe devolver un array').toBe(true);
      expect(categoriesRes.data.some((c) => CATEGORY_MARKER.test(String(c.name || '')))).toBe(false);
      registry.assertNoBlockedMutations();
      expectCleanAudit(t5Audit);
    });
  });
});
