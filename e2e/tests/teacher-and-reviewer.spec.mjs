import { test, expect } from '@playwright/test';
import {
  ADMIN_URL,
  API_URL,
  assertNoErrorBoundary,
  assertNoOverflow,
  attachErrorWatchers,
  loginStaff,
} from './helpers/e2e-utils.mjs';

const TEACHER_NPK = process.env.E2E_TEACHER_NPK || '';
const TEACHER_PASSWORD = process.env.E2E_TEACHER_PASSWORD || '';
const REVIEWER_NPK = process.env.E2E_REVIEWER_NPK || '';
const REVIEWER_PASSWORD = process.env.E2E_REVIEWER_PASSWORD || '';

test.describe('Teacher & Reviewer Role Guards E2E', () => {
  test('Reviewer password login is rejected and invalid review link renders cleanly', async ({ page, request }) => {
    if (REVIEWER_NPK && REVIEWER_PASSWORD) {
      const apiRes = await request.post(`${API_URL}/api/v1/auth/login`, {
        data: { npk: REVIEWER_NPK, password: REVIEWER_PASSWORD, portal: 'staff' },
      });
      expect(apiRes.status(), 'Reviewer accounts must not authenticate via staff password login').toBe(403);
    }

    const watchers = attachErrorWatchers(page, {
      allow4xxPatterns: [/\/review-links\/redeem/, /\/material-workflow\/links\/.*\/consume/, /\/auth\/me/],
    });
    await page.goto(`${ADMIN_URL}/review/INVALID-TOKEN-E2E`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    await assertNoErrorBoundary(page, 'Reviewer invalid token page');
    await assertNoOverflow(page, 'Reviewer invalid token page');
    watchers.assertClean({ checkConsole: false });
  });

  test('Teacher accesses allowed portals and is redirected away from Admin-only routes', async ({ page }) => {
    test.skip(!TEACHER_NPK || !TEACHER_PASSWORD, 'Set E2E_TEACHER_NPK and E2E_TEACHER_PASSWORD to run Teacher E2E.');
    test.setTimeout(120_000);

    const watchers = attachErrorWatchers(page, {
      allow4xxPatterns: [/\/api\/v1\/auth\/me/],
    });

    await loginStaff(page, TEACHER_NPK, TEACHER_PASSWORD, ADMIN_URL);

    // Allowed Teacher sections.
    for (const route of ['/', '/courses', '/grades', '/forum', '/notifications', '/certificates']) {
      await page.goto(`${ADMIN_URL}${route}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(250);
      expect(page.url(), `Teacher unexpectedly redirected to login on ${route}`).not.toMatch(/\/login/);
      await assertNoErrorBoundary(page, `Teacher ${route}`);
      await assertNoOverflow(page, `Teacher ${route}`);
    }

    // Exercise search on Teacher Courses page.
    await page.goto(`${ADMIN_URL}/courses`, { waitUntil: 'networkidle' });
    const search = page.locator('main input[type="search"], main input[placeholder*="Cari" i]').first();
    if ((await search.count()) > 0 && (await search.isVisible().catch(() => false))) {
      await search.fill('ISO');
      await page.waitForTimeout(250);
      await search.fill('');
    }

    // Admin-only routes must redirect away instead of exposing admin UI.
    for (const adminOnly of ['/roles', '/settings/api', '/settings/backup', '/support-chat']) {
      await page.goto(`${ADMIN_URL}${adminOnly}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(300);
      expect(new URL(page.url()).pathname, `Teacher should not stay on Admin-only route ${adminOnly}`).not.toBe(
        adminOnly
      );
      await assertNoOverflow(page, `Teacher redirect from ${adminOnly}`);
    }

    watchers.assertClean();
  });
});
