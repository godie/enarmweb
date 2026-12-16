import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test as base, expect } from '@playwright/test';
import { loadE2EEnv } from './env.js';

loadE2EEnv();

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
      const events = {
        consoleErrors: [],
        pageErrors: [],
        apiResponsesAtLeast400: [],
        failedRequests: [],
      };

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
      });
      page.on('requestfailed', (req) => {
        events.failedRequests.push({
          method: req.method(),
          url: req.url(),
          failure: req.failure()?.errorText || 'unknown',
        });
      });

      await use(events);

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
});

export { expect };
