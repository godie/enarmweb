import { defineConfig, devices } from '@playwright/test';
import { loadE2EEnv } from './helpers/env.js';

loadE2EEnv();

export default defineConfig({
  testDir: '.',
  testMatch: /E2E-.*\.spec\.js$/,
  outputDir: './test-results',
  timeout: 90_000,
  expect: { timeout: 12_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [
    ['list'],
    ['html', { outputFolder: './playwright-report', open: 'never' }],
  ],
  use: {
    baseURL: 'https://enarm.godieboy.com',
    // Sin evidencia audiovisual por defecto: login/signup/password escriben credenciales reales.
    video: 'off',
    screenshot: 'off',
    trace: 'off',
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    locale: 'es-MX',
  },
  projects: [
    {
      name: 'e2e-auth-setup',
      testMatch: /setup\/auth\.setup\.js$/,
      use: {
        ...devices['Desktop Chrome'],
        video: 'off',
        screenshot: 'off',
        trace: 'off',
      },
    },
    {
      name: 'e2e-desktop',
      dependencies: ['e2e-auth-setup'],
      testIgnore: /setup\//,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 800 },
      },
    },
    {
      name: 'e2e-mobile',
      dependencies: ['e2e-auth-setup'],
      testIgnore: /setup\//,
      use: {
        ...devices['Pixel 5'],
      },
    },
  ],
});
