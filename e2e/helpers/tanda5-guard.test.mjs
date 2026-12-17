import test from 'node:test';
import assert from 'node:assert/strict';
import { Tanda5WriteGuard } from './tanda5-guard.js';

const API = 'https://api.example.test';
const WEB = 'https://web.example.test';

function postData(obj) {
  return JSON.stringify(obj);
}

test('guard allows safe methods and blocks unexpected writes on any origin', async () => {
  const guard = new Tanda5WriteGuard();
  assert.equal((await guard.evaluateRequest('GET', `${API}/users`, null)).action, 'continue');
  const foreign = await guard.evaluateRequest('POST', 'https://other.example.test/users', postData({ user: { username: 'e2e_t5_x' } }));
  assert.equal(foreign.action, 'abort');
  assert.equal(foreign.blocked.reason, 'alta no prevista');
});

test('guard validates expected creates: marker, pending case, inactive exam and flashcard isolation', async () => {
  const guard = new Tanda5WriteGuard();
  guard.expectCreate({ type: 'user', origin: API, pathname: '/users', marker: 'e2e_t5_abc' });
  assert.equal((await guard.evaluateRequest('POST', `${API}/users`, postData({ user: { username: 'wrong' } }))).action, 'abort');
  assert.equal((await guard.evaluateRequest('POST', `${API}/users`, postData({ user: { username: 'e2e_t5_abc' } }))).action, 'continue');

  guard.expectCreate({ type: 'clinical_case', origin: API, pathname: '/clinical_cases', marker: 'E2E T5 Caso 1' });
  const publishedCase = await guard.evaluateRequest('POST', `${API}/clinical_cases`, postData({ clinical_case: { name: 'E2E T5 Caso 1', status: 'published' } }));
  assert.equal(publishedCase.action, 'abort');
  assert.match(publishedCase.blocked.reason, /pending/);
  const pendingCase = await guard.evaluateRequest('POST', `${API}/clinical_cases`, postData({ clinical_case: { name: 'E2E T5 Caso 1', status: 'pending' } }));
  assert.equal(pendingCase.action, 'continue');

  guard.expectCreate({ type: 'exam', origin: API, pathname: '/exams', marker: 'E2E T5 Examen 1' });
  const activeExam = await guard.evaluateRequest('POST', `${API}/exams`, postData({ exam: { name: 'E2E T5 Examen 1', active: true } }));
  assert.equal(activeExam.action, 'abort');
  const inactiveExam = await guard.evaluateRequest('POST', `${API}/exams`, postData({ exam: { name: 'E2E T5 Examen 1', active: false } }));
  assert.equal(inactiveExam.action, 'continue');

  guard.expectCreate({ type: 'flashcard', origin: API, pathname: '/v2/flashcards', marker: 'E2E T5 Flash 1' });
  const blockedFlashcard = await guard.evaluateRequest('POST', `${API}/v2/flashcards`, postData({ front: 'E2E T5 Flash 1' }));
  assert.equal(blockedFlashcard.action, 'abort');
  assert.match(blockedFlashcard.blocked.reason, /aislado/);

  const isolatedGuard = new Tanda5WriteGuard({ allowPublishedFlashcards: true });
  isolatedGuard.expectCreate({ type: 'flashcard', origin: API, pathname: '/v2/flashcards', marker: 'E2E T5 Flash 1' });
  assert.equal((await isolatedGuard.evaluateRequest('POST', `${API}/v2/flashcards`, postData({ front: 'E2E T5 Flash 1' }))).action, 'continue');
});

test('guard authorizes existing-record mutations only by expected method, type and id after boundary marker check', async () => {
  let markerFound = false;
  const checked = [];
  const guard = new Tanda5WriteGuard({
    apiOrigin: API,
    verifyMarker: async (type, id, marker) => {
      checked.push({ type, id, marker });
      return { found: markerFound };
    },
  });
  guard.expectMutation({ method: 'PATCH', type: 'user', id: 7, marker: 'e2e_t5_abc' });
  const wrongId = await guard.evaluateRequest('PATCH', `${API}/users/8`, postData({ user: {} }));
  assert.equal(wrongId.action, 'abort');
  const markerFail = await guard.evaluateRequest('PATCH', `${API}/users/7`, postData({ user: {} }));
  assert.equal(markerFail.action, 'abort');
  assert.equal(markerFail.blocked.reason, 'marcador no verificado');
  markerFound = true;
  const allowed = await guard.evaluateRequest('PATCH', `${API}/users/7`, postData({ user: {} }));
  assert.equal(allowed.action, 'continue');
  assert.deepEqual(checked.at(-1), { type: 'user', id: 7, marker: 'e2e_t5_abc' });
  const replay = await guard.evaluateRequest('PATCH', `${API}/users/7`, postData({ user: {} }));
  assert.equal(replay.action, 'abort');
  guard.expectMutation({ method: 'DELETE', type: 'clinical_case', id: 3, marker: 'E2E T5 Caso' });
  const wrongType = await guard.evaluateRequest('DELETE', `${API}/exams/3`, null);
  assert.equal(wrongType.action, 'abort');
  const deleteAllowed = await guard.evaluateRequest('DELETE', `${API}/clinical_cases/3`, null);
  assert.equal(deleteAllowed.action, 'continue');
  const categoryCreate = await guard.evaluateRequest('POST', `${API}/categories`, postData({ category: { name: 'E2E T5' } }));
  assert.equal(categoryCreate.action, 'abort');
  const unknownMethod = await guard.evaluateRequest('TRACE', `${WEB}/admin`, null);
  assert.equal(unknownMethod.action, 'abort');
});


test('allows the pending case create payload produced by the production UI and blocks published alternatives', async () => {
  const guard = new Tanda5WriteGuard();
  guard.expectCreate({ type: 'clinical_case', origin: API, pathname: '/clinical_cases', marker: 'E2E T5 Caso mxrt8mkpwqpe' });
  const payload = {
    clinical_case: {
      name: 'E2E T5 Caso mxrt8mkpwqpe',
      description: 'E2E T5 Descripción caso mxrt8mkp6g0k',
      status: 'pending',
      category_id: '1',
      questions_attributes: [
        {
          text: 'E2E T5 ¿Pregunta del caso? mxrt8mkp5k9w',
          answers_attributes: [
            { text: 'E2E T5 Opción q1.1', is_correct: true, description: 'E2E T5 Justificación' },
            { text: 'E2E T5 Opción q1.2', is_correct: false, description: '' },
            { text: 'E2E T5 Opción q1.3', is_correct: false, description: '' },
            { text: 'E2E T5 Opción q1.4', is_correct: false, description: '' },
          ],
        },
      ],
    },
  };
  const allowed = await guard.evaluateRequest('POST', `${API}/clinical_cases`, JSON.stringify(payload));
  assert.equal(allowed.action, 'continue');
  guard.expectCreate({ type: 'clinical_case', origin: API, pathname: '/clinical_cases', marker: 'E2E T5 Caso published' });
  const published = await guard.evaluateRequest('POST', `${API}/clinical_cases`, JSON.stringify({ clinical_case: { ...payload.clinical_case, name: 'E2E T5 Caso published', status: 'published' } }));
  assert.equal(published.action, 'abort');
  assert.match(published.blocked.reason, /pending/);
});


test('blocks a mutation on a foreign origin before verifying its marker or consuming authorization', async () => {
  let verifyCalls = 0;
  const guard = new Tanda5WriteGuard({
    apiOrigin: API,
    verifyMarker: async () => {
      verifyCalls += 1;
      return { found: true };
    },
  });
  const auth = guard.expectMutation({ method: 'PATCH', type: 'user', id: 7, marker: 'e2e_t5_abc' });
  const foreign = await guard.evaluateRequest('PATCH', 'https://other-api.example.test/users/7', postData({ user: {} }));
  assert.equal(foreign.action, 'abort');
  assert.equal(foreign.blocked.reason, 'origen no previsto');
  assert.equal(verifyCalls, 0);
  assert.equal(auth.authorized, false);
  const allowed = await guard.evaluateRequest('PATCH', `${API}/users/7`, postData({ user: {} }));
  assert.equal(allowed.action, 'continue');
  assert.equal(verifyCalls, 1);
  assert.equal(auth.authorized, true);
});
