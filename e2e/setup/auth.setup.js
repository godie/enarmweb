import fs from 'node:fs';
import { test } from '@playwright/test';
import { requireE2EEnv } from '../helpers/env.js';
import { installAnalyticsGuard } from '../helpers/analytics-guard.js';
import { E2E_AUTH_DIR, authStatePath } from '../helpers/paths.js';

fs.mkdirSync(E2E_AUTH_DIR, { recursive: true });

async function loginAndSaveStorageState(page, { emailVar, passwordVar, role, expectedPath }) {
  await installAnalyticsGuard(page);
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.locator('#email').fill(requireE2EEnv(emailVar));
  await page.locator('#password').fill(requireE2EEnv(passwordVar));
  await page.locator('button[type=submit]').click();
  await page.waitForURL(expectedPath, { timeout: 25_000 });
  await page.context().storageState({ path: authStatePath(role) });
}

test('E2E setup: sesión jugador', async ({ page }) => {
  await loginAndSaveStorageState(page, {
    emailVar: 'E2E_PLAYER_EMAIL',
    passwordVar: 'E2E_PLAYER_PASSWORD',
    role: 'player',
    expectedPath: /\/dashboard$/,
  });
});

test('E2E setup: sesión admin', async ({ page }) => {
  await loginAndSaveStorageState(page, {
    emailVar: 'E2E_ADMIN_EMAIL',
    passwordVar: 'E2E_ADMIN_PASSWORD',
    role: 'admin',
    expectedPath: /\/admin$/,
  });
});
