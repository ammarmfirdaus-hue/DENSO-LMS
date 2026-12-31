import { test, expect } from '@playwright/test';

const API_URL = process.env.E2E_API_URL || 'http://127.0.0.1:3001';
const ADMIN_URL = process.env.E2E_ADMIN_URL || 'http://127.0.0.1:5173';
const STUDENT_URL = process.env.E2E_STUDENT_URL || 'http://127.0.0.1:8082';

test.describe('Cross-Portal DENSO LMS Smoke E2E', () => {
  test('Backend health, readiness, security headers, and auth guards work', async ({ request }) => {
    const health = await request.get(`${API_URL}/health`);
    expect(health.status()).toBe(200);
    expect(health.headers()['x-content-type-options']).toBe('nosniff');

    const ready = await request.get(`${API_URL}/ready`);
    expect(ready.status()).toBe(200);

    const coursesGuard = await request.get(`${API_URL}/api/v1/courses`);
    expect(coursesGuard.status()).toBe(401);

    const scormGuard = await request.get(`${API_URL}/api/v1/scorm/packages`);
    expect(scormGuard.status()).toBe(401);

    const metricsGuard = await request.get(`${API_URL}/metrics`);
    expect(metricsGuard.status()).toBe(401);
  });

  test('Admin/Teacher portal renders login without errors, handles overflow, and protects routes', async ({ page }) => {
    const pageErrors = [];
    const failedAssets = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('response', (res) => {
      if (res.status() >= 400 && !res.url().includes('/api/v1/auth/')) {
        failedAssets.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.goto(`${ADMIN_URL}/login`, { waitUntil: 'networkidle' });
    await expect(page.locator('input[type="password"]')).toBeVisible();

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(2);

    // Protected route redirects unauthenticated users back to login
    await page.goto(`${ADMIN_URL}/dashboard`, { waitUntil: 'networkidle' });
    await expect(page).toHaveURL(/\/login/);

    // Invalid login shows an error without crashing
    await page.goto(`${ADMIN_URL}/login`, { waitUntil: 'networkidle' });
    const npkInput = page.locator('input[type="text"], input[name*="npk" i], input[autocomplete*="username" i]').first();
    await npkInput.fill('INVALID999');
    await page.locator('input[type="password"]').fill('WrongPass123!');
    await page.locator('button[type="submit"]').click();
    await page.waitForTimeout(800);
    expect(pageErrors).toEqual([]);
    expect(failedAssets).toEqual([]);
  });

  test('Student portal loads all reorganized assets cleanly, verifies certificates, and protects routes', async ({
    page,
  }) => {
    const pageErrors = [];
    const failedAssets = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('response', (res) => {
      if (res.status() >= 400 && !res.url().includes('favicon')) {
        failedAssets.push(`${res.status()} ${res.url()}`);
      }
    });

    const loginRes = await page.goto(`${STUDENT_URL}/login`, { waitUntil: 'networkidle' });
    expect(loginRes?.status()).toBe(200);
    const headersArray = await loginRes.headersArray();
    const headerCounts = {};
    for (const { name } of headersArray) {
      const lower = name.toLowerCase();
      headerCounts[lower] = (headerCounts[lower] || 0) + 1;
    }
    expect(headerCounts['x-content-type-options']).toBe(1);
    expect(headerCounts['referrer-policy']).toBe(1);
    expect(headerCounts['permissions-policy']).toBe(1);
    expect(headerCounts['x-xss-protection'] || 0).toBe(0);
    const csp = loginRes.headers()['content-security-policy'] || '';
    expect(csp).toContain("script-src 'self' 'nonce-");
    expect(csp).not.toMatch(/\bscript-src\s[^;]*'unsafe-inline'/);
    await expect(page.locator('input[type="password"]')).toBeVisible();

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(2);

    // Public certificate verification page returns clean not-found banner
    await page.goto(`${STUDENT_URL}/verify?code=DOES-NOT-EXIST`, { waitUntil: 'networkidle' });
    await expect(page.locator('body')).toContainText(/Verifikasi Keaslian Sertifikat|Sertifikat Tidak Ditemukan/i);

    // Protected student dashboard (/student) redirects unauthenticated users back to login
    await page.goto(`${STUDENT_URL}/student`, { waitUntil: 'networkidle' });
    await expect(page.locator('input[type="password"]')).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(failedAssets).toEqual([]);
  });
});
