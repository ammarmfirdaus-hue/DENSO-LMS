import { test, expect } from '@playwright/test';

const STUDENT_URL = process.env.E2E_STUDENT_URL || 'http://127.0.0.1:8082';
const STUDENT_NPK = process.env.E2E_STUDENT_NPK || '';
const STUDENT_PASSWORD = process.env.E2E_STUDENT_PASSWORD || '';

const STUDENT_ROUTES = [
  { path: '/student', label: 'Dashboard' },
  { path: '/student/courses', label: 'My Courses' },
  { path: '/student/catalog', label: 'Course Catalog' },
  { path: '/student/nilai', label: 'Grades' },
  { path: '/student/riwayat', label: 'History & Certificates' },
  { path: '/student/forum', label: 'Forum Hub' },
  { path: '/student/notifikasi', label: 'Notifications' },
  { path: '/student/profil', label: 'Profile' },
  { path: '/student/profil/detail', label: 'Profile Detail' },
  { path: '/student/profil/pengaturan', label: 'Profile Settings' },
  { path: '/student/profil/bantuan', label: 'Help Center' },
  { path: '/verify?code=DOES-NOT-EXIST', label: 'Public Certificate Verify' },
];

test.describe('Student Portal Authenticated Full E2E', () => {
  test.skip(
    !STUDENT_NPK || !STUDENT_PASSWORD,
    'Set E2E_STUDENT_NPK and E2E_STUDENT_PASSWORD to run authenticated Student E2E.'
  );

  test('logs in and visits every Student section with zero CSP, console, page, network, or overflow errors', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const pageErrors = [];
    const cspViolations = [];
    const consoleErrors = [];
    const serverErrors = [];
    const failedAssets = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/content security policy|csp/i.test(text)) cspViolations.push(text);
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

    await page.goto(`${STUDENT_URL}/login`, { waitUntil: 'networkidle' });
    const npkInput = page.locator('input[name="npk"], input[name="username"], input[type="text"]').first();
    await npkInput.fill(STUDENT_NPK);
    await page.locator('input[type="password"]').fill(STUDENT_PASSWORD);
    await page.locator('button[type="submit"]').click();

    await page.waitForURL(
      (url) => url.searchParams.get('route')?.startsWith('/student') || (!url.pathname.startsWith('/login') && url.pathname !== '/'),
      { timeout: 15_000 }
    );
    await page.waitForLoadState('networkidle');

    for (const section of STUDENT_ROUTES) {
      const res = await page.goto(`${STUDENT_URL}${section.path}`, { waitUntil: 'networkidle' });
      expect(res?.status(), `${section.label} HTTP status`).toBeLessThan(400);
      await page.waitForTimeout(300);

      // Dynamic HTML routes must emit one clean header set and nonce-based CSP.
      const csp = res?.headers()['content-security-policy'] || '';
      expect(csp, `${section.label} missing nonce CSP`).toContain("script-src 'self' 'nonce-");
      expect(csp, `${section.label} still allows unsafe-inline in script-src`).not.toMatch(
        /\bscript-src\s[^;]*'unsafe-inline'/
      );

      const bodyText = (await page.locator('body').innerText()).trim();
      expect(bodyText.length, `${section.label} rendered empty content`).toBeGreaterThan(20);
      if (section.path !== '/verify?code=DOES-NOT-EXIST') {
        expect(await page.locator('input[type="password"]').count(), `${section.label} kicked back to login`).toBe(0);
      }

      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${section.label} has horizontal overflow (${overflow}px)`).toBeLessThanOrEqual(4);
    }

    // Exercise soft navigation across pages so nonce forwarding in DX_LMS_M_Soft_Nav.js is verified live.
    await page.goto(`${STUDENT_URL}/student`, { waitUntil: 'networkidle' });
    const softCoursesLink = page.locator('a[href*="/student/courses"]').first();
    if ((await softCoursesLink.count()) > 0 && (await softCoursesLink.isVisible())) {
      await softCoursesLink.click();
      await page.waitForTimeout(800);
      await page.waitForLoadState('networkidle');
    }

    // Visit first Course Detail page if enrolled courses link is present.
    await page.goto(`${STUDENT_URL}/student/courses`, { waitUntil: 'networkidle' });
    const detailLink = page.locator('a[href*="/student/course/detail"], a[href*="route=/student/course/detail"]').first();
    if ((await detailLink.count()) > 0) {
      const detailHref = await detailLink.getAttribute('href');
      if (detailHref) {
        const fullDetailUrl = detailHref.startsWith('http')
          ? detailHref
          : `${STUDENT_URL}/${detailHref.replace(/^\/+/, '')}`;
        await page.goto(fullDetailUrl, { waitUntil: 'networkidle' });
        await page.waitForTimeout(300);
        const detailOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(detailOverflow, `Student Course Detail has horizontal overflow (${detailOverflow}px)`).toBeLessThanOrEqual(4);

        // Visit Learning page if available.
        const learnLink = page.locator('a[href*="/student/learning"], a[href*="route=/student/learning"]').first();
        if ((await learnLink.count()) > 0) {
          const learnHref = await learnLink.getAttribute('href');
          if (learnHref) {
            const fullLearnUrl = learnHref.startsWith('http')
              ? learnHref
              : `${STUDENT_URL}/${learnHref.replace(/^\/+/, '')}`;
            await page.goto(fullLearnUrl, { waitUntil: 'networkidle' });
            await page.waitForTimeout(300);
            const learnOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
            expect(learnOverflow, `Student Learning has horizontal overflow (${learnOverflow}px)`).toBeLessThanOrEqual(4);
          }
        }
      }
    }

    expect(cspViolations, `CSP violations: ${cspViolations.join(' | ')}`).toEqual([]);
    expect(pageErrors, `Page errors: ${pageErrors.join(' | ')}`).toEqual([]);
    expect(serverErrors, `5xx responses: ${serverErrors.join(' | ')}`).toEqual([]);
    expect(failedAssets, `4xx asset/API errors: ${failedAssets.join(' | ')}`).toEqual([]);
    expect(consoleErrors, `Console errors: ${consoleErrors.join(' | ')}`).toEqual([]);
  });
});
