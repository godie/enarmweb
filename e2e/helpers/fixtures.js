import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test as base, expect } from '@playwright/test';
import { loadE2EEnv } from './env.js';
import { installAnalyticsGuard } from './analytics-guard.js';

loadE2EEnv();

const API_ORIGIN = 'https://enarmapi.godieboy.com';
const READ_ONLY_POST_PATHS = new Set([
  '/users/login',
  '/users/password/reset/validate',
]);
// Respuestas locales fieles para flujos que solo validan UI en lecturas de
// producción. Nunca hacen fallback a la red.
const LOCAL_MUTATION_STUBS = new Map([
  ['POST /users/password/forgot', {
    status: 200,
    body: { message: 'Si el correo está registrado, recibirás las instrucciones para restablecer tu contraseña.' },
  }],
  ['POST /user_answers', {
    status: 201,
    body: { message: 'Respuestas guardadas correctamente!', results: [], unlocked_achievements: [] },
  }],
]);
const WRITE_ONLY_SPECS = new Map([
  ['E2E-access-signup.spec.js', 'Crea usuarios reales; requiere E2E_ALLOW_PROD_WRITES=1'],
]);

const E2E_LOG_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'test-results', 'E2E-logs');

// Evita que credenciales reales o contraseñas queden en la evidencia del flujo.
function redact(text) {
  let out = String(text ?? '');
  for (const key of ['E2E_PLAYER_EMAIL', 'E2E_PLAYER_PASSWORD', 'E2E_ADMIN_EMAIL', 'E2E_ADMIN_PASSWORD']) {
    const value = process.env[key];
    if (value) out = out.split(value).join('[REDACTED]');
  }
  return out.replace(/("password"\s*:\s*)"[^"]*"/gi, '$1"[REDACTED]"');
}

function slug(text) {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90);
}

// Fixture auto: registra errores de consola, pageerrors y respuestas API >=400
// por flujo, los adjunta al reporte y los guarda en evidencia local.
export const test = base.extend({
  flowLog: [
    async ({ page }, use, testInfo) => {
      await installAnalyticsGuard(page);
      const events = {
        consoleErrors: [],
        pageErrors: [],
        apiResponsesAtLeast400: [],
        failedRequests: [],
      };
      const validateChecks = [];

      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          events.consoleErrors.push({
            text: redact(msg.text()).slice(0, 600),
            url: msg.location()?.url || '',
          });
        }
      });
      page.on('pageerror', (err) => {
        events.pageErrors.push({ message: String(err?.message || err).slice(0, 600) });
      });
      page.on('response', (res) => {
        if (res.status() >= 400) {
          const req = res.request();
          events.apiResponsesAtLeast400.push({
            status: res.status(),
            method: req.method(),
            url: res.url(),
          });
        }
        const req = res.request();
        if (req.method() === 'POST') {
          let pathname = '';
          try {
            pathname = new URL(res.url()).pathname;
          } catch {
            pathname = '';
          }
          if (pathname === '/users/password/reset/validate') {
            validateChecks.push((async () => {
              if (res.status() !== 200) {
                throw new Error(`POST /users/password/reset/validate debe responder HTTP 200, recibió ${res.status()}`);
              }
              const payload = await res.json().catch(() => null);
              if (!payload || typeof payload.valid !== 'boolean') {
                throw new Error('POST /users/password/reset/validate debe responder JSON con valid booleano');
              }
            })());
          }
        }
      });
      page.on('requestfailed', (req) => {
        events.failedRequests.push({
          method: req.method(),
          url: req.url(),
          failure: req.failure()?.errorText || 'unknown',
        });
      });

      await use(events);
      if (validateChecks.length > 0) await Promise.all(validateChecks);

      const body = JSON.stringify(
        {
          flow: testInfo.title,
          project: testInfo.project.name,
          ...events,
        },
        null,
        2
      );

      await testInfo.attach('E2E-flow-log', { body, contentType: 'application/json' });

      testInfo.annotations.push({
        type: 'E2E-flow-summary',
        description: `consoleErrors=${events.consoleErrors.length} pageErrors=${events.pageErrors.length} api>=400=${events.apiResponsesAtLeast400.length} failedRequests=${events.failedRequests.length}`,
      });

      try {
        fs.mkdirSync(E2E_LOG_DIR, { recursive: true });
        const file = path.join(E2E_LOG_DIR, `${testInfo.project.name}-${slug(testInfo.title)}.json`);
        fs.writeFileSync(file, body, 'utf8');
        await testInfo.attach('E2E-flow-log-local-path', {
          body: file,
          contentType: 'text/plain',
        });
      } catch {
        // la evidencia ya va adjunta al reporte
      }
    },
    { auto: true },
  ],
  apiGuard: [
    async ({ page }, use, testInfo) => {
      if (process.env.E2E_ALLOW_PROD_WRITES !== '1') {
        const skipReason = WRITE_ONLY_SPECS.get(path.basename(testInfo.file));
        if (skipReason) {
          base.skip(true, skipReason);
          await use();
          return;
        }
      }
      if (process.env.E2E_ALLOW_PROD_WRITES === '1') {
        await use();
        return;
      }
      const blocked = [];
      await page.route((url) => url.origin === API_ORIGIN, async (route) => {
        const req = route.request();
        if (['GET', 'HEAD', 'OPTIONS'].includes(req.method())) return route.continue();
        const pathname = new URL(req.url()).pathname;
        if (req.method() === 'POST' && READ_ONLY_POST_PATHS.has(pathname)) {
          return route.continue();
        }
        const stub = LOCAL_MUTATION_STUBS.get(`${req.method()} ${pathname}`);
        if (stub) {
          return route.fulfill({
            status: stub.status,
            contentType: 'application/json',
            body: JSON.stringify(stub.body),
          });
        }
        blocked.push(`${req.method()} ${pathname}`);
        return route.fulfill({
          status: 403,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Mutación bloqueada en E2E sin E2E_ALLOW_PROD_WRITES=1' }),
        });
      });
      await use();
      testInfo.annotations.push({
        type: 'E2E-write-guard',
        description: blocked.length ? `blocked=${blocked.join(',')}` : 'blocked=0',
      });
    },
    { auto: true },
  ],
});

export { expect };
