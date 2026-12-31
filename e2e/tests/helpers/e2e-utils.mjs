import { expect } from '@playwright/test';

export const API_URL = process.env.E2E_API_URL || 'http://127.0.0.1:3001';
export const ADMIN_URL = process.env.E2E_ADMIN_URL || 'http://127.0.0.1:5173';
export const STUDENT_URL = process.env.E2E_STUDENT_URL || 'http://127.0.0.1:8082';

export function uniqueTag(prefix = 'E2E') {
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${rand}`;
}

export function attachErrorWatchers(page, { allow4xxPatterns = [], ignoreConsolePatterns = [] } = {}) {
  const pageErrors = [];
  const cspViolations = [];
  const consoleErrors = [];
  const serverErrors = [];
  const failedAssets = [];

  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    if (/content security policy|csp/i.test(text)) cspViolations.push(text);
    if (text.includes('favicon')) return;
    if (ignoreConsolePatterns.some((re) => re.test(text))) return;
    consoleErrors.push(text);
  });
  page.on('response', (res) => {
    const url = res.url();
    if (url.includes('favicon')) return;
    if (res.status() >= 500) {
      serverErrors.push(`${res.status()} ${url}`);
    } else if (res.status() >= 400) {
      if (allow4xxPatterns.some((re) => re.test(url))) return;
      failedAssets.push(`${res.status()} ${url}`);
    }
  });

  return {
    pageErrors,
    cspViolations,
    consoleErrors,
    serverErrors,
    failedAssets,
    assertClean({ checkCsp = false, checkConsole = true } = {}) {
      if (checkCsp) expect(cspViolations, `CSP violations: ${cspViolations.join(' | ')}`).toEqual([]);
      expect(pageErrors, `Page errors: ${pageErrors.join(' | ')}`).toEqual([]);
      expect(serverErrors, `5xx responses: ${serverErrors.join(' | ')}`).toEqual([]);
      expect(failedAssets, `4xx asset/API errors: ${failedAssets.join(' | ')}`).toEqual([]);
      if (checkConsole) expect(consoleErrors, `Console errors: ${consoleErrors.join(' | ')}`).toEqual([]);
    },
  };
}

export async function assertNoOverflow(page, label, maxPx = 4) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, `${label} has horizontal overflow (${overflow}px)`).toBeLessThanOrEqual(maxPx);
}

export async function assertNoErrorBoundary(page, label) {
  const bodyText = (await page.locator('body').innerText()).trim();
  expect(bodyText.length, `${label} rendered empty content`).toBeGreaterThan(20);
  expect(bodyText, `${label} hit ErrorBoundary`).not.toMatch(
    /Terjadi kesalahan pada bagian ini|Something went wrong|Fatal error:|Parse error:/i
  );
}

export async function dismissSwalIfVisible(page) {
  const confirm = page.locator('.swal2-popup .swal2-confirm').first();
  if ((await confirm.count()) > 0 && (await confirm.isVisible().catch(() => false))) {
    await confirm.click().catch(() => {});
    await page.waitForTimeout(200);
  }
}

export async function closeModalIfOpen(page) {
  await page.keyboard.press('Escape').catch(() => {});
  await page.waitForTimeout(200);
  const closeBtn = page
    .locator(
      '[role="dialog"] button[aria-label*="tutup" i], [role="dialog"] button[aria-label*="close" i], dialog[open] button[aria-label*="tutup" i], dialog[open] button[aria-label*="close" i], .swal2-cancel'
    )
    .first();
  if ((await closeBtn.count()) > 0 && (await closeBtn.isVisible().catch(() => false))) {
    await closeBtn.click().catch(() => {});
    await page.waitForTimeout(200);
  }
}

export async function loginStaff(page, npk, password, baseUrl = ADMIN_URL) {
  await page.goto(`${baseUrl}/login`, { waitUntil: 'networkidle' });
  const npkInput = page.locator('input[type="text"], input[name*="npk" i], input[autocomplete*="username" i]').first();
  await npkInput.fill(npk);
  await page.locator('input[type="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 20_000 });
  await page.waitForLoadState('networkidle');
  await expect(page.locator('main').first()).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(300);
}

export async function loginStudent(page, npk, password, baseUrl = STUDENT_URL) {
  await page.goto(`${baseUrl}/login`, { waitUntil: 'networkidle' });
  const npkInput = page.locator('input[name="npk"], input[name="username"], input[type="text"]').first();
  await npkInput.fill(npk);
  await page.locator('input[type="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(
    (url) =>
      url.searchParams.get('route')?.startsWith('/student') ||
      (!url.pathname.startsWith('/login') && url.pathname !== '/'),
    { timeout: 20_000 }
  );
  await page.waitForLoadState('networkidle');
}

export async function getStaffApiToken(npk, password, apiUrl = API_URL) {
  const res = await fetch(`${apiUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ npk, password, portal: 'staff' }),
  });
  if (!res.ok) {
    throw new Error(`Staff API login failed (${res.status}) for NPK ${npk}`);
  }
  const data = await res.json();
  return data.token || data.accessToken || '';
}

export async function clickVisibleButton(locator, waitMs = 250) {
  if ((await locator.count()) === 0) return false;
  const first = locator.first();
  if (!(await first.isVisible().catch(() => false))) return false;
  if (!(await first.isEnabled().catch(() => false))) return false;
  await first.click();
  if (waitMs > 0) await first.page().waitForTimeout(waitMs);
  return true;
}
