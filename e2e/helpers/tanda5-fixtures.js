import { test as base, expect } from '@playwright/test';
import { loadE2EEnv } from './env.js';
import {
  T5_API_URL,
  ResourceRegistry,
  assertProductionPair,
  loginAdminSession,
  getStableCategoryId,
} from './tanda5.js';

loadE2EEnv();

export const test = base.extend({
  t5Audit: [
    async ({ page }, use, testInfo) => {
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
      assertProductionPair(baseURL, T5_API_URL);
      await getStableCategoryId();
      const admin = await loginAdminSession();
      const userInfo = {
        name: admin.name,
        email: admin.email,
        id: admin.id,
        role: admin.role,
        preferences: admin.preferences,
      };
      await page.addInitScript(({ token, info }) => {
        localStorage.setItem('token', token);
        localStorage.setItem('userInfo', JSON.stringify(info));
      }, { token: admin.token, info: userInfo });
      await use();
    },
    { auto: true },
  ],
  t5Registry: async ({ page }, use) => {
    const registry = new ResourceRegistry();
    await registry.installGuard(page);
    await use(registry);
    await registry.cleanupAndAssert();
  },
});

export { expect };
