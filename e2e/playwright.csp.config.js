import fs from 'node:fs';
import { defineConfig } from '@playwright/test';

const systemChromePath = '/usr/bin/google-chrome';
const hasSystemChrome = fs.existsSync(systemChromePath);

export default defineConfig({
  testDir: '.',
  testMatch: /csp-image-redirect\.spec\.js$/,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    browserName: 'chromium',
    headless: true,
    video: 'off',
    screenshot: 'off',
    trace: 'off',
    launchOptions: {
      ...(hasSystemChrome ? { executablePath: systemChromePath } : {}),
      args: ['--no-sandbox', '--disable-dev-shm-usage'],
    },
  },
});
