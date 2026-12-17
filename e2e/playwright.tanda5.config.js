import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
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

const runRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-tanda5-run-'));
const artifactsDir = path.join(runRoot, 'artifacts');
fs.mkdirSync(artifactsDir, { recursive: true, mode: 0o700 });

export default defineConfig({
  testDir: './specs',
  testMatch: /E2E-tanda5-admin-escritura\.tanda5\.js$/,
  outputDir: artifactsDir,
  timeout: 90_000,
  expect: { timeout: 12_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['./helpers/tanda5-log-reporter.js', { runRoot }]],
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
