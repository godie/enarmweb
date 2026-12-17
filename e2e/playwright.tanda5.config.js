import { defineConfig, devices } from '@playwright/test';
import { loadE2EEnv } from './helpers/env.js';
import { getT5WebUrl, getT5ApiUrl, assertExpectedEnvironment, isIsolatedEnv } from './helpers/tanda5.js';

loadE2EEnv();

if (process.env.E2E_ALLOW_PROD_WRITES !== '1') {
  throw new Error('Tanda 5 escribe datos. Ejecuta solo con E2E_ALLOW_PROD_WRITES=1 y -c e2e/playwright.tanda5.config.js');
}

const webUrl = getT5WebUrl();
const apiUrl = getT5ApiUrl();
assertExpectedEnvironment(webUrl, apiUrl);

export default defineConfig({
  testDir: './specs',
  testMatch: /E2E-tanda5-admin-escritura\.tanda5\.js$/,
  outputDir: '/tmp/e2e-tanda5-results',
  timeout: 90_000,
  expect: { timeout: 12_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['./helpers/tanda5-log-reporter.js', { outputFile: '/tmp/e2e-tanda5-results/tanda5.log' }]],
  use: {
    baseURL: webUrl,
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
