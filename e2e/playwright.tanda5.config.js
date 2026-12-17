import { defineConfig, devices } from '@playwright/test';
import { loadE2EEnv } from './helpers/env.js';
import { T5_WEB_URL, T5_API_URL } from './helpers/tanda5.js';

loadE2EEnv();

if (process.env.E2E_ALLOW_PROD_WRITES !== '1') {
  throw new Error('Tanda 5 escribe en producción. Ejecuta solo con E2E_ALLOW_PROD_WRITES=1 y -c e2e/playwright.tanda5.config.js');
}
if (process.env.E2E_T5_WEB_URL && new URL(process.env.E2E_T5_WEB_URL).origin !== new URL(T5_WEB_URL).origin) {
  throw new Error('Tanda 5: E2E_T5_WEB_URL no coincide con la UI de producción prevista');
}
if (process.env.E2E_T5_API_URL && new URL(process.env.E2E_T5_API_URL).origin !== new URL(T5_API_URL).origin) {
  throw new Error('Tanda 5: E2E_T5_API_URL no coincide con la API de producción prevista');
}

export default defineConfig({
  testDir: './specs',
  testMatch: /E2E-tanda5-admin-escritura\.tanda5\.js$/,
  outputDir: '/tmp/e2e-tanda5-results',
  timeout: 90_000,
  expect: { timeout: 12_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: T5_WEB_URL,
    video: 'off',
    screenshot: 'off',
    trace: 'off',
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    locale: 'es-MX',
  },
  projects: [
    {
      name: 'e2e-tanda5-desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
  ],
});
