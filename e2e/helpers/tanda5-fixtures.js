import { test as base, expect } from '@playwright/test';
import { loadE2EEnv } from './env.js';
import { installAnalyticsGuard } from './analytics-guard.js';
import {
  getT5WebUrl,
  getT5ApiUrl,
  assertExpectedEnvironment,
  isIsolatedEnv,
  loginAdminSession,
  assertBackendHealthy,
  getStableCategoryId,
  ResourceRegistry,
} from './tanda5.js';

loadE2EEnv();

export const test = base.extend({
  t5Audit: [
    async ({ page }, use, testInfo) => {
      await installAnalyticsGuard(page);
      if (process.env.E2E_ALLOW_PROD_WRITES !== '1') {
        throw new Error('Tanda 5 requiere E2E_ALLOW_PROD_WRITES=1');
      }
      const audit = { consoleErrorCount: 0, pageErrorCount: 0, apiClientErrorCount: 0 };
      page.on('console', (msg) => {
        if (msg.type() === 'error') audit.consoleErrorCount += 1;
      });
      page.on('pageerror', () => {
        audit.pageErrorCount += 1;
      });
      page.on('response', (res) => {
        if (res.status() >= 400) audit.apiClientErrorCount += 1;
      });
      await use(audit);
      const summary = {
        flow: testInfo.title,
        project: testInfo.project.name,
        consoleErrorCount: audit.consoleErrorCount,
        pageErrorCount: audit.pageErrorCount,
        apiClientErrorCount: audit.apiClientErrorCount,
      };
      testInfo.annotations.push({
        type: 'E2E-tanda5-diagnostics',
        description: `consoleErrors=${summary.consoleErrorCount} pageErrors=${summary.pageErrorCount} api>=400=${summary.apiClientErrorCount}`,
      });
      await testInfo.attach('E2E-tanda5-diagnostics', {
        body: JSON.stringify(summary),
        contentType: 'application/json',
      });
    },
    { auto: true },
  ],
  t5Session: [
    async ({ page, baseURL }, use) => {
      if (process.env.E2E_ALLOW_PROD_WRITES !== '1') {
        throw new Error('Tanda 5 requiere E2E_ALLOW_PROD_WRITES=1');
      }
      const expectedWeb = getT5WebUrl();
      const expectedApi = getT5ApiUrl();
      assertExpectedEnvironment(baseURL || expectedWeb, expectedApi);
      if (new URL(baseURL || expectedWeb).origin !== new URL(expectedWeb).origin) {
        throw new Error('El navegador de Tanda 5 no apunta a la UI prevista');
      }
      await getStableCategoryId();
      const admin = await loginAdminSession();
      await assertBackendHealthy(admin.token);
      const userInfo = {
        name: admin.name,
        email: admin.email,
        id: admin.id,
        role: admin.role,
        preferences: admin.preferences,
      };
      const expectedOrigin = new URL(expectedWeb).origin;
      await page.addInitScript(({ token, info, origin }) => {
        if (window.top !== window.self) return;
        if (window.location.origin !== origin) return;
        localStorage.setItem('token', token);
        localStorage.setItem('userInfo', JSON.stringify(info));
      }, { token: admin.token, info: userInfo, origin: expectedOrigin });
      await use();
    },
    { auto: true },
  ],
  t5Registry: [
    async ({ context }, use) => {
      const registry = new ResourceRegistry({
        apiOrigin: new URL(getT5ApiUrl()).origin,
        allowPublishedFlashcards: isIsolatedEnv(),
      });
      await registry.installGuard(context);
      await use(registry);
      await registry.cleanupAndAssert();
    },
    { auto: true },
  ],
});

export { expect };
