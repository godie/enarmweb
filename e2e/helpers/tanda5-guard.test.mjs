import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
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

  guard.expectCreate({
    type: 'exam',
    origin: API,
    pathname: '/exams',
    marker: 'E2E T5 Examen 1',
    expectedQuestionIds: [101],
  });
  const activeExam = await guard.evaluateRequest('POST', `${API}/exams`, postData({
    exam: {
      name: 'E2E T5 Examen 1',
      active: true,
      exam_questions_attributes: [{ question_id: 101 }],
    },
  }));
  assert.equal(activeExam.action, 'abort');
  assert.match(activeExam.blocked.reason, /active:false/);
  const inactiveExam = await guard.evaluateRequest('POST', `${API}/exams`, postData({
    exam: {
      name: 'E2E T5 Examen 1',
      active: false,
      exam_questions_attributes: [{ question_id: 101 }],
    },
  }));
  assert.equal(inactiveExam.action, 'continue');

  guard.expectCreate({ type: 'flashcard', origin: API, pathname: '/v2/flashcards', marker: 'E2E T5 Flash 1' });
  const blockedFlashcard = await guard.evaluateRequest('POST', `${API}/v2/flashcards`, postData({ front: 'E2E T5 Flash 1' }));
  assert.equal(blockedFlashcard.action, 'abort');
  assert.match(blockedFlashcard.blocked.reason, /aislado/);

  const isolatedGuard = new Tanda5WriteGuard({ allowPublishedFlashcards: true });
  isolatedGuard.expectCreate({ type: 'flashcard', origin: API, pathname: '/v2/flashcards', marker: 'E2E T5 Flash 1' });
  assert.equal((await isolatedGuard.evaluateRequest('POST', `${API}/v2/flashcards`, postData({ front: 'E2E T5 Flash 1' }))).action, 'continue');
});

test('guard fails closed on exam expected ids and requires the exact run question set', async () => {
  const freshGuard = (expectedQuestionIds) => {
    const guard = new Tanda5WriteGuard();
    guard.expectCreate({
      type: 'exam',
      origin: API,
      pathname: '/exams',
      marker: 'E2E T5 Examen corrida',
      expectedQuestionIds,
    });
    return guard;
  };
  const payload = (attrs, active = false) => postData({
    exam: { name: 'E2E T5 Examen corrida', active, exam_questions_attributes: attrs },
  });
  const post = (guard, attrs, active = false) => guard.evaluateRequest('POST', `${API}/exams`, payload(attrs, active));

  assert.throws(
    () => new Tanda5WriteGuard().expectCreate({ type: 'exam', origin: API, pathname: '/exams', marker: 'E2E T5 Examen corrida' }),
    /expectedQuestionIds/
  );
  assert.throws(() => freshGuard([]), /expectedQuestionIds/);
  assert.throws(() => freshGuard('101'), /expectedQuestionIds/);
  assert.throws(() => freshGuard(['101']), /inválidos/);
  assert.throws(() => freshGuard([101, 101]), /duplicados/);

  const guard = freshGuard([101, 102]);
  const duplicate = await post(guard, [{ question_id: 101 }, { question_id: 101 }]);
  assert.equal(duplicate.action, 'abort');
  assert.match(duplicate.blocked.reason, /duplicadas/);

  const missingAttrs = await post(guard, undefined);
  assert.equal(missingAttrs.action, 'abort');
  assert.match(missingAttrs.blocked.reason, /preguntas de la corrida/);

  for (const badId of ['12', 1.5, null, -5]) {
    const badType = await post(guard, [{ question_id: 101 }, { question_id: badId }]);
    assert.equal(badType.action, 'abort');
    assert.match(badType.blocked.reason, /inválidos/);
  }

  const subset = await post(guard, [{ question_id: 101 }]);
  assert.equal(subset.action, 'abort');
  assert.match(subset.blocked.reason, /no coincide con las preguntas de la corrida/);

  const extra = await post(guard, [{ question_id: 101 }, { question_id: 102 }, { question_id: 999 }]);
  assert.equal(extra.action, 'abort');
  assert.match(extra.blocked.reason, /no coincide con las preguntas de la corrida/);

  const active = await post(guard, [{ question_id: 101 }, { question_id: 102 }], true);
  assert.equal(active.action, 'abort');
  assert.match(active.blocked.reason, /active:false/);

  const good = await post(guard, [{ question_id: 101 }, { question_id: 102 }]);
  assert.equal(good.action, 'continue');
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


const HELPER_DIR = path.dirname(fileURLToPath(import.meta.url));

test('log reporter writes only fixed fields and uses a fresh private 0600 file', () => {
  const chunks = [];
  const originalWrite = process.stdout.write;
  process.stdout.write = (chunk) => {
    chunks.push(String(chunk));
    return true;
  };
  const existingDir = fs.mkdtempSync(path.join(os.tmpdir(), 't5-existing-'));
  let reporter;
  try {
    reporter = new Tanda5LogReporter({ outputDir: existingDir });
    assert.notEqual(path.dirname(reporter.outputFile), existingDir);
    reporter.onStdOut?.('raw stdout never persisted');
    reporter.onStdErr?.('raw stderr never persisted');
    reporter.onBegin(null, { allTests: () => [] });
    reporter.onTestEnd(
      { title: 'fixed fields only' },
      {
        status: 'failed',
        duration: 42.6,
        errors: [
          { stack: 'TypeError: opaqueValueThatMustNotAppear', message: 'opaqueValueThatMustNotAppear' },
          { message: 'Timeout 15000ms exceeded' },
          { message: 'Limpieza Tanda 5 incompleta: detalle privado' },
          { message: 'Mutaciones bloqueadas: detalle privado' },
          { message: 'Mutación user#1 falló (HTTP 500)' },
        ],
      }
    );
    reporter.onEnd({ status: 'failed' });

    const content = fs.readFileSync(reporter.outputFile, 'utf8');
    const terminal = chunks.join('');
    assert.equal(content.includes('opaqueValueThatMustNotAppear'), false);
    assert.equal(content.includes('detalle privado'), false);
    assert.equal(terminal, content);
    assert.match(content, /failed fixed fields only \(43ms\)/);
    assert.match(content, /error=TypeError code=unknown/);
    assert.match(content, /error=Error code=timeout/);
    assert.match(content, /error=Error code=cleanup_incomplete/);
    assert.match(content, /error=Error code=guard_blocked/);
    assert.match(content, /error=Error code=http_500/);
    assert.equal(fs.statSync(reporter.outputFile).mode & 0o777, 0o600);
    assert.equal(fs.statSync(path.dirname(reporter.outputFile)).mode & 0o777, 0o700);
    assert.throws(() => new Tanda5LogReporter({ runRoot: path.dirname(reporter.outputFile) }), /EEXIST/);
  } finally {
    process.stdout.write = originalWrite;
    if (reporter) {
      reporter.close();
      fs.rmSync(path.dirname(reporter.outputFile), { recursive: true, force: true });
    }
    fs.rmSync(existingDir, { recursive: true, force: true });
  }
});

test('real Playwright run never emits an opaque error value and log survives artifact cleanup', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 't5-reporter-real-'));
  const runRoot = fs.mkdtempSync(path.join(tempRoot, 'run-'));
  const artifactsDir = path.join(runRoot, 'artifacts');
  fs.mkdirSync(artifactsDir, { recursive: true, mode: 0o700 });
  const opaque = 'opaque-Zx9Qp2Lm7Vt4Rs8W';
  try {
    const nodeModules = fs.realpathSync(path.resolve(HELPER_DIR, '../../node_modules'));
    fs.symlinkSync(nodeModules, path.join(tempRoot, 'node_modules'), 'dir');
    const reporterPath = path.join(HELPER_DIR, 'tanda5-log-reporter.js');
    const configPath = path.join(tempRoot, 'playwright.config.mjs');
    const specPath = path.join(tempRoot, 'opaque.spec.js');
    fs.writeFileSync(configPath, [
      "import { defineConfig } from '@playwright/test';",
      'export default defineConfig({',
      `  testDir: ${JSON.stringify(tempRoot)},`,
      '  testMatch: /opaque\\.spec\\.js$/,',
      `  outputDir: ${JSON.stringify(artifactsDir)},`,
      '  workers: 1,',
      `  reporter: [[${JSON.stringify(reporterPath)}, { runRoot: ${JSON.stringify(runRoot)} }]],`,
      '});',
      '',
    ].join('\n'));
    fs.writeFileSync(specPath, [
      "import { test } from '@playwright/test';",
      "test('fixed fields only', async () => {",
      `  console.log(${JSON.stringify(`stdout ${opaque}`)});`,
      `  console.error(${JSON.stringify(`stderr ${opaque}`)});`,
      `  throw new Error(${JSON.stringify(`opaque ${opaque}`)});`,
      '});',
      '',
    ].join('\n'));

    const result = spawnSync(
      process.execPath,
      [path.join(nodeModules, 'playwright', 'cli.js'), 'test', '-c', configPath],
      { cwd: tempRoot, env: { ...process.env, FORCE_COLOR: '0' }, encoding: 'utf8', timeout: 60000 }
    );
    assert.notEqual(result.status, 0, 'La prueba sintética real debe fallar');
    const logFile = path.join(runRoot, 'tanda5.log');
    assert.equal(fs.existsSync(logFile), true, 'El log debe sobrevivir a la limpieza de artifacts');
    const log = fs.readFileSync(logFile, 'utf8');
    const terminal = `${result.stdout || ''}\n${result.stderr || ''}`;
    assert.equal(log.includes(opaque), false);
    assert.equal(terminal.includes(opaque), false);
    assert.match(log, /failed fixed fields only \(\d+ms\)/);
    assert.match(log, /error=Error code=unknown/);
    assert.match(log, /Finished: failed/);
    assert.match(terminal, /failed fixed fields only \(\d+ms\)/);
    assert.equal(fs.statSync(logFile).mode & 0o777, 0o600);
    assert.equal(fs.statSync(runRoot).mode & 0o777, 0o700);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});
