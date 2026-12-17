import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { Tanda5WriteGuard } from './tanda5-guard.js';
import Tanda5LogReporter from './tanda5-log-reporter.js';
import { ResourceRegistry } from './tanda5.js';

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


test('cleanup verifies the fetched marker and deletes residue for specialist users and rejected cases', async () => {
  const deleted = new Set();
  const resources = {
    'user:43': {
      id: 43,
      name: 'E2E T5 Usuario Editado mxrxvfw11rio',
      email: 'e2e.t5.mxrxvfw1j5tn.edit@e2e.test',
      username: 'e2e_t5_mxrxvfw1nez1',
      role: 'specialist',
    },
    'clinical_case:118': {
      id: 118,
      name: 'E2E T5 Contrib Rechazar mxrxvfw1abc',
      description: 'Caso rechazado de la corrida',
      status: 'rejected',
    },
    'user:44': {
      id: 44,
      name: 'E2E T5 Otro Usuario',
      email: 'e2e.t5.otro@e2e.test',
      username: 'e2e_t5_otro',
      role: 'player',
    },
  };
  const server = http.createServer((req, res) => {
    const json = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(body === undefined ? '' : JSON.stringify(body));
    };
    if (req.method === 'POST' && req.url === '/users/login') {
      json(200, { token: 'test-token' });
      return;
    }
    const userMatch = req.url.match(/^\/users\/(\d+)$/);
    if (userMatch) {
      const key = `user:${userMatch[1]}`;
      if (req.method === 'GET') {
        if (deleted.has(key)) json(404, { error: 'no encontrado' });
        else json(200, resources[key]);
        return;
      }
      if (req.method === 'DELETE') {
        deleted.add(key);
        res.writeHead(204);
        res.end();
        return;
      }
    }
    const caseMatch = req.url.match(/^\/clinical_cases\/(\d+)$/);
    if (caseMatch) {
      const key = `clinical_case:${caseMatch[1]}`;
      if (req.method === 'GET') {
        if (deleted.has(key)) json(404, { error: 'no encontrado' });
        else json(200, resources[key]);
        return;
      }
      if (req.method === 'DELETE') {
        deleted.add(key);
        res.writeHead(204);
        res.end();
        return;
      }
    }
    json(404, { error: 'ruta no simulada' });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const envKeys = ['E2E_ISOLATED_ENV', 'E2E_T5_API_URL', 'E2E_ADMIN_EMAIL', 'E2E_ADMIN_PASSWORD'];
  const previousEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  process.env.E2E_ISOLATED_ENV = '1';
  process.env.E2E_T5_API_URL = `http://127.0.0.1:${port}`;
  process.env.E2E_ADMIN_EMAIL = 'admin@local.test';
  process.env.E2E_ADMIN_PASSWORD = 'local-test-password';

  try {
    const registry = new ResourceRegistry({ apiOrigin: `http://127.0.0.1:${port}` });
    registry.register('user', 43, 'e2e_t5_mxrxvfw1nez1');
    registry.register('clinical_case', 118, 'E2E T5 Contrib Rechazar mxrxvfw1abc');
    await registry.cleanupAndAssert();
    assert.deepEqual([...deleted].sort(), ['clinical_case:118', 'user:43']);

    const guarded = new ResourceRegistry({ apiOrigin: `http://127.0.0.1:${port}` });
    guarded.register('user', 44, 'e2e_t5_marker_equivocado');
    await assert.rejects(() => guarded.cleanupAndAssert(), /Marcador no coincide para user#44/);
    assert.equal(deleted.has('user:44'), false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    for (const key of envKeys) {
      if (previousEnv[key] === undefined) delete process.env[key];
      else process.env[key] = previousEnv[key];
    }
  }
});


test('log reporter persists only allowlisted redacted fields and uses a private 0600 file', () => {
  const chunks = [];
  const originalWrite = process.stdout.write;
  process.stdout.write = (chunk) => {
    chunks.push(String(chunk));
    return true;
  };
  let reporter;
  try {
    reporter = new Tanda5LogReporter();
    const fakeToken = 'tok_live_bare_ABC123456789';
    const fakeEmail = 'persona.falsa@example.test';
    const fakePassword = 'E2E-11111111-2222-3333-4444-555555555555-Aa1!';
    const fakeJwt = 'eyJhbGciOiJIUzI1NiJ9.ZmFrZS5wYXlsb2Fk.fake_signature';

    reporter.onStdOut?.(`raw stdout ${fakeToken} ${fakeEmail} ${fakePassword}`);
    reporter.onStdErr?.(`raw stderr ${fakeToken} ${fakeEmail} ${fakePassword}`);
    reporter.onBegin(null, { allTests: () => [] });
    reporter.onTestEnd(
      { title: `flow ${fakeEmail}` },
      {
        status: 'failed',
        duration: 42.6,
        errors: [{
          stack: `TypeError: leaked Bearer ${fakeToken} for ${fakeEmail}\n    at secret (/tmp/file.js:1:1)`,
          message: `patched ${fakeEmail} Bearer ${fakeJwt} token ${fakeToken} password=${fakePassword} ${fakePassword} ${'x'.repeat(700)}`,
        }],
      }
    );
    reporter.onEnd({ status: 'failed' });

    const content = fs.readFileSync(reporter.outputFile, 'utf8');
    const terminal = chunks.join('');
    for (const secret of [fakeToken, fakeEmail, fakePassword, fakeJwt]) {
      assert.equal(content.includes(secret), false);
      assert.equal(terminal.includes(secret), false);
    }
    assert.match(content, /failed flow \[REDACTED_EMAIL\] \(43ms\)/);
    assert.match(content, /TypeError: /);
    assert.match(content, /Bearer \[REDACTED\]/);
    assert.match(content, /\[REDACTED_PASSWORD\]/);
    assert.equal(content.includes('at secret'), false);
    assert.equal(content.includes('x'.repeat(501)), false);
    assert.equal(terminal, content);
    assert.equal(fs.statSync(reporter.outputFile).mode & 0o777, 0o600);
    assert.equal(fs.statSync(path.dirname(reporter.outputFile)).mode & 0o777, 0o700);
    assert.throws(() => new Tanda5LogReporter({ outputDir: path.dirname(reporter.outputFile) }), /EEXIST/);
  } finally {
    process.stdout.write = originalWrite;
    if (reporter) {
      reporter.close();
      fs.rmSync(path.dirname(reporter.outputFile), { recursive: true, force: true });
    }
  }
});
