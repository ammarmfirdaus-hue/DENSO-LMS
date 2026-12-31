import { test, expect } from '@playwright/test';

const ADMIN_URL = process.env.E2E_ADMIN_URL || 'http://127.0.0.1:5173';
const ADMIN_NPK = process.env.E2E_ADMIN_NPK || '';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || '';

const ADMIN_ROUTES = [
  { path: '/', label: 'Dashboard' },
  { path: '/courses', label: 'Courses' },
  { path: '/courses/new', label: 'Create Course' },
  { path: '/grades', label: 'Grades' },
  { path: '/forum', label: 'Forum' },
  { path: '/notifications', label: 'Notifications' },
  { path: '/certificates', label: 'Certificates' },
  { path: '/activity', label: 'Activity Logs' },
  { path: '/support-chat', label: 'Support Chat' },
  { path: '/users', label: 'Users & Reviewers' },
  { path: '/roles', label: 'Roles & Access' },
  { path: '/settings/api', label: 'API Integration' },
  { path: '/settings/backup', label: 'Backup & Restore' },
  { path: '/settings/backup/restore', label: 'Backup Restore Guide' },
];

test.describe('Admin/Teacher Portal Authenticated Full E2E', () => {
  test.skip(!ADMIN_NPK || !ADMIN_PASSWORD, 'Set E2E_ADMIN_NPK and E2E_ADMIN_PASSWORD to run authenticated Admin E2E.');

  test('logs in and visits every Admin section cleanly with zero errors and no horizontal overflow', async ({ page }) => {
    test.setTimeout(120_000);
    const pageErrors = [];
    const consoleErrors = [];
    const serverErrors = [];
    const failedAssets = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (!text.includes('favicon')) consoleErrors.push(text);
      }
    });
    page.on('response', (res) => {
      const url = res.url();
      if (url.includes('favicon')) return;
      if (res.status() >= 500) {
        serverErrors.push(`${res.status()} ${url}`);
      } else if (res.status() >= 400 && !url.includes('/api/v1/auth/')) {
        failedAssets.push(`${res.status()} ${url}`);
      }
    });

    await page.goto(`${ADMIN_URL}/login`, { waitUntil: 'networkidle' });
    const npkInput = page.locator('input[type="text"], input[name*="npk" i], input[autocomplete*="username" i]').first();
    await npkInput.fill(ADMIN_NPK);
    await page.locator('input[type="password"]').fill(ADMIN_PASSWORD);
    await page.locator('button[type="submit"]').click();

    await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 15_000 });
    await page.waitForLoadState('networkidle');

    for (const section of ADMIN_ROUTES) {
      await page.goto(`${ADMIN_URL}${section.path}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(350);

      // Should remain authenticated and render meaningful page content.
      expect(page.url(), `${section.label} redirected to login`).not.toMatch(/\/login/);
      const bodyText = (await page.locator('body').innerText()).trim();
      expect(bodyText.length, `${section.label} rendered empty content`).toBeGreaterThan(20);
      expect(bodyText, `${section.label} hit ErrorBoundary`).not.toMatch(
        /Terjadi kesalahan pada bagian ini|Something went wrong/i
      );

      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${section.label} has horizontal overflow (${overflow}px)`).toBeLessThanOrEqual(4);
    }

    // Visit first Course detail page if available on /courses.
    await page.goto(`${ADMIN_URL}/courses`, { waitUntil: 'networkidle' });
    const firstCourseLink = page.locator('a[href*="/courses/view/"]').first();
    if ((await firstCourseLink.count()) > 0) {
      const targetHref = await firstCourseLink.getAttribute('href');
      if (targetHref) {
        await page.goto(`${ADMIN_URL}${targetHref}`, { waitUntil: 'networkidle' });
        await page.waitForTimeout(350);
        expect(page.url()).toMatch(/\/courses\/view\//);
        const detailOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(detailOverflow, `Course Detail has horizontal overflow (${detailOverflow}px)`).toBeLessThanOrEqual(4);
      }
    }

    expect(pageErrors, `Page errors: ${pageErrors.join(' | ')}`).toEqual([]);
    expect(serverErrors, `5xx responses: ${serverErrors.join(' | ')}`).toEqual([]);
    expect(failedAssets, `4xx asset/API errors: ${failedAssets.join(' | ')}`).toEqual([]);
    expect(consoleErrors, `Console errors: ${consoleErrors.join(' | ')}`).toEqual([]);
  });
});
