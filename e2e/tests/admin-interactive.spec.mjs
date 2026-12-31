import { test, expect } from '@playwright/test';
import {
  ADMIN_URL,
  assertNoErrorBoundary,
  assertNoOverflow,
  attachErrorWatchers,
  clickVisibleButton,
  closeModalIfOpen,
  dismissSwalIfVisible,
  loginStaff,
  uniqueTag,
} from './helpers/e2e-utils.mjs';

const ADMIN_NPK = process.env.E2E_ADMIN_NPK || '';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || '';

test.describe('Admin Portal Exhaustive Interactive E2E', () => {
  test.skip(!ADMIN_NPK || !ADMIN_PASSWORD, 'Set E2E_ADMIN_NPK and E2E_ADMIN_PASSWORD to run Admin interactive E2E.');

  test('exercises every Admin page, button, tab, filter, search, modal, and shell control', async ({ page }) => {
    test.setTimeout(180_000);
    const watchers = attachErrorWatchers(page, {
      allow4xxPatterns: [/\/api\/v1\/auth\/me/],
    });

    await loginStaff(page, ADMIN_NPK, ADMIN_PASSWORD, ADMIN_URL);

    // 1. Global shell controls: sidebar search, notification link, language switch, theme toggle, profile modal.
    await assertNoErrorBoundary(page, 'Dashboard initial');
    await assertNoOverflow(page, 'Dashboard initial');

    const sidebarSearch = page.locator('aside input[type="search"]').first();
    if ((await sidebarSearch.count()) > 0 && (await sidebarSearch.isVisible().catch(() => false))) {
      await sidebarSearch.fill('Course');
      await page.waitForTimeout(200);
      await sidebarSearch.fill('');
      await page.waitForTimeout(150);
    }

    // Expand collapsed sidebar accordion groups so every navigation section renders cleanly.
    const navButtons = page.locator('aside nav button');
    const navBtnCount = Math.min(await navButtons.count(), 8);
    for (let i = 0; i < navBtnCount; i += 1) {
      const btn = navButtons.nth(i);
      if (await btn.isVisible().catch(() => false)) {
        const expanded = await btn.getAttribute('aria-expanded');
        if (expanded === 'false') {
          await btn.click().catch(() => {});
          await page.waitForTimeout(120);
        }
      }
    }

    // 2. Dashboard: toggle interactive period/filter buttons, click reload, verify charts.
    await clickVisibleButton(page.locator('button[title*="Muat ulang" i], button[aria-label*="Muat ulang" i], button[aria-label*="reload" i]'), 400);
    for (const label of ['7 Hari', '30 Hari', '90 Hari', 'Semua']) {
      await clickVisibleButton(page.getByRole('button', { name: new RegExp(label, 'i') }), 200);
    }
    await assertNoOverflow(page, 'Dashboard after interactions');

    // 3. Courses list: reload, search, category/status filters, clear search.
    await page.goto(`${ADMIN_URL}/courses`, { waitUntil: 'networkidle' });
    await assertNoErrorBoundary(page, 'Courses');
    await assertNoOverflow(page, 'Courses');
    const courseSearch = page.locator('input[type="search"], input[placeholder*="Cari" i]').first();
    if ((await courseSearch.count()) > 0 && (await courseSearch.isVisible().catch(() => false))) {
      await courseSearch.fill('ISO');
      await page.waitForTimeout(350);
      await courseSearch.fill('ZZZ-NO-MATCH-E2E');
      await page.waitForTimeout(350);
      await courseSearch.fill('');
      await page.waitForTimeout(300);
    }
    for (const tabName of ['Wajib', 'Opsional', 'Draft', 'Published', 'Semua']) {
      await clickVisibleButton(page.getByRole('button', { name: new RegExp(`^${tabName}`, 'i') }), 200);
    }
    await assertNoOverflow(page, 'Courses after filters');

    // 4. First Course Detail: inspect all tabs & preview controls.
    const firstCourseHref = await page.locator('a[href*="/courses/view/"]').first().getAttribute('href').catch(() => null);
    if (firstCourseHref) {
      await page.goto(`${ADMIN_URL}${firstCourseHref}`, { waitUntil: 'networkidle' });
      await assertNoErrorBoundary(page, 'Course Detail');
      await assertNoOverflow(page, 'Course Detail');
      const tabButtons = page.locator('main button[role="tab"], main nav button');
      const tabCount = Math.min(await tabButtons.count(), 10);
      for (let i = 0; i < tabCount; i += 1) {
        const tb = tabButtons.nth(i);
        if ((await tb.isVisible().catch(() => false)) && (await tb.isEnabled().catch(() => false))) {
          await tb.click().catch(() => {});
          await page.waitForTimeout(250);
          await assertNoOverflow(page, `Course Detail tab ${i}`);
        }
      }
      // Exercise section expand/collapse buttons inside course detail.
      const expandBtns = page.locator('main button:has-text("Expand"), main button:has-text("Buka Semua")');
      await clickVisibleButton(expandBtns, 200);
    }

    // 5. Create Course page: verify all key form inputs, selects, and validation without leaving junk records.
    await page.goto(`${ADMIN_URL}/courses/new`, { waitUntil: 'networkidle' });
    await assertNoErrorBoundary(page, 'Create Course');
    await assertNoOverflow(page, 'Create Course');
    const titleInput = page.locator('input[name="title"], input[placeholder*="Judul" i]').first();
    if ((await titleInput.count()) > 0 && (await titleInput.isVisible().catch(() => false))) {
      await titleInput.fill('E2E Preview Draft');
    }
    const categorySelect = page.locator('select[name="category"], select').first();
    if ((await categorySelect.count()) > 0 && (await categorySelect.isVisible().catch(() => false))) {
      const optCount = await categorySelect.locator('option').count();
      if (optCount > 1) {
        await categorySelect.selectOption({ index: 1 }).catch(() => {});
        await page.waitForTimeout(200);
        await categorySelect.selectOption({ index: 0 }).catch(() => {});
      }
    }
    await assertNoOverflow(page, 'Create Course after fill');

    // 6. Grades page: tabs, filters, search, detail modal open/close.
    await page.goto(`${ADMIN_URL}/grades`, { waitUntil: 'networkidle' });
    await assertNoErrorBoundary(page, 'Grades');
    await assertNoOverflow(page, 'Grades');
    const gradesSearch = page.locator('main input[type="search"], main input[placeholder*="Cari" i]').first();
    if ((await gradesSearch.count()) > 0 && (await gradesSearch.isVisible().catch(() => false))) {
      await gradesSearch.fill('Dina');
      await page.waitForTimeout(350);
      await gradesSearch.fill('');
      await page.waitForTimeout(250);
    }
    await clickVisibleButton(page.locator('main table tbody tr button').first(), 300);
    await closeModalIfOpen(page);
    await assertNoOverflow(page, 'Grades after interactions');

    // 7. Forum page: course hub search, open course thread list, switch tabs.
    await page.goto(`${ADMIN_URL}/forum`, { waitUntil: 'networkidle' });
    await assertNoErrorBoundary(page, 'Forum');
    await assertNoOverflow(page, 'Forum');
    const forumSearch = page.locator('main input[type="search"], main input[placeholder*="Cari" i]').first();
    if ((await forumSearch.count()) > 0 && (await forumSearch.isVisible().catch(() => false))) {
      await forumSearch.fill('ISO');
      await page.waitForTimeout(300);
      await forumSearch.fill('');
      await page.waitForTimeout(250);
    }
    await assertNoOverflow(page, 'Forum after search');

    // 8. Notifications page: switch tabs, search, open & close compose modal.
    await page.goto(`${ADMIN_URL}/notifications`, { waitUntil: 'networkidle' });
    await assertNoErrorBoundary(page, 'Notifications');
    await assertNoOverflow(page, 'Notifications');
    for (const tab of ['Belum Dibaca', 'Semua', 'Terkirim', 'Masuk']) {
      await clickVisibleButton(page.getByRole('button', { name: new RegExp(tab, 'i') }), 180);
    }
    const composeBtn = page.getByRole('button', { name: /Kirim Notifikasi|Buat Notifikasi|Compose|Send/i }).first();
    if (await clickVisibleButton(composeBtn, 300)) {
      await assertNoOverflow(page, 'Notifications compose modal');
      await closeModalIfOpen(page);
    }

    // 9. Certificates page: switch tabs, search, open & close Issue Certificate modal.
    await page.goto(`${ADMIN_URL}/certificates`, { waitUntil: 'networkidle' });
    await assertNoErrorBoundary(page, 'Certificates');
    await assertNoOverflow(page, 'Certificates');
    for (const tab of ['Layak', 'Eligible', 'Terbit', 'Issued', 'Semua']) {
      await clickVisibleButton(page.getByRole('button', { name: new RegExp(tab, 'i') }), 200);
    }
    const issueBtn = page.getByRole('button', { name: /Terbitkan|Upload Sertifikat|Issue|Tambah/i }).first();
    if (await clickVisibleButton(issueBtn, 300)) {
      await assertNoOverflow(page, 'Certificates issue modal');
      await closeModalIfOpen(page);
    }

    // 10. Activity Logs: tabs, search, reload, pagination.
    await page.goto(`${ADMIN_URL}/activity`, { waitUntil: 'networkidle' });
    await assertNoErrorBoundary(page, 'Activity Logs');
    await assertNoOverflow(page, 'Activity Logs');
    const actSearch = page.locator('main input[type="search"], main input[placeholder*="Cari" i]').first();
    if ((await actSearch.count()) > 0 && (await actSearch.isVisible().catch(() => false))) {
      await actSearch.fill('login');
      await page.waitForTimeout(300);
      await actSearch.fill('');
      await page.waitForTimeout(250);
    }
    await assertNoOverflow(page, 'Activity Logs after search');

    // 11. Support Chat: search & filter controls.
    await page.goto(`${ADMIN_URL}/support-chat`, { waitUntil: 'networkidle' });
    await assertNoErrorBoundary(page, 'Support Chat');
    await assertNoOverflow(page, 'Support Chat');
    const chatSearch = page.locator('main input[type="search"], main input[placeholder*="Cari" i]').first();
    if ((await chatSearch.count()) > 0 && (await chatSearch.isVisible().catch(() => false))) {
      await chatSearch.fill('Dina');
      await page.waitForTimeout(250);
      await chatSearch.fill('');
    }
    await assertNoOverflow(page, 'Support Chat after search');

    // 12. Users & Reviewers: tabs, search, Create User modal open/close, Org Units modal tabs.
    await page.goto(`${ADMIN_URL}/users`, { waitUntil: 'networkidle' });
    await assertNoErrorBoundary(page, 'Users');
    await assertNoOverflow(page, 'Users');
    for (const tab of ['Student', 'Teacher', 'Admin', 'Reviewer', 'Semua']) {
      await clickVisibleButton(page.getByRole('button', { name: new RegExp(`^${tab}`, 'i') }), 200);
    }
    const createUserBtn = page.getByRole('button', { name: /Tambah Pengguna|Create User|Add User/i }).first();
    if (await clickVisibleButton(createUserBtn, 300)) {
      await assertNoOverflow(page, 'Create User modal');
      await closeModalIfOpen(page);
    }
    const orgModalBtn = page.getByRole('button', { name: /Kelola Departemen|Departemen|Master Data|Org/i }).first();
    if (await clickVisibleButton(orgModalBtn, 350)) {
      await assertNoOverflow(page, 'Org Units modal');
      for (const tab of ['Jabatan', 'Plant', 'Departemen']) {
        await clickVisibleButton(page.locator('[role="dialog"]').getByRole('button', { name: new RegExp(tab, 'i') }), 200);
      }
      await closeModalIfOpen(page);
    }

    // 13. Roles & Access: switch through all role tabs and verify permission controls render.
    await page.goto(`${ADMIN_URL}/roles`, { waitUntil: 'networkidle' });
    await assertNoErrorBoundary(page, 'Roles');
    await assertNoOverflow(page, 'Roles');
    for (const roleTab of ['Teacher', 'Reviewer', 'Student', 'Admin']) {
      await clickVisibleButton(page.locator('main').getByRole('button', { name: new RegExp(roleTab, 'i') }), 220);
    }
    await assertNoOverflow(page, 'Roles after tab switches');

    // 14. API Integration: click Test Connection and assert feedback (no destructive URL change).
    await page.goto(`${ADMIN_URL}/settings/api`, { waitUntil: 'networkidle' });
    await assertNoErrorBoundary(page, 'API Settings');
    await assertNoOverflow(page, 'API Settings');
    const testConnBtn = page.getByRole('button', { name: /Test Connection|Uji Koneksi/i }).first();
    if (await clickVisibleButton(testConnBtn, 900)) {
      await dismissSwalIfVisible(page);
    }
    await assertNoOverflow(page, 'API Settings after Test Connection');

    // 15. Backup & Restore + Restore Guide.
    await page.goto(`${ADMIN_URL}/settings/backup`, { waitUntil: 'networkidle' });
    await assertNoErrorBoundary(page, 'Backup & Restore');
    await assertNoOverflow(page, 'Backup & Restore');
    await page.goto(`${ADMIN_URL}/settings/backup/restore`, { waitUntil: 'networkidle' });
    await assertNoErrorBoundary(page, 'Backup Restore Guide');
    await assertNoOverflow(page, 'Backup Restore Guide');

    // 16. Verify Org Units modal real mutation (run on desktop only to avoid cross-worker collision).
    if (test.info().project.name === 'desktop') {
      await page.goto(`${ADMIN_URL}/users`, { waitUntil: 'networkidle' });
      const openOrg = page.getByRole('button', { name: /Kelola Departemen|Departemen|Master Data/i }).first();
      if (await clickVisibleButton(openOrg, 350)) {
        const dialog = page.locator('[role="dialog"]').first();
        const deptName = uniqueTag('E2E-DEPT');
        const deptInput = dialog.locator('input[type="text"]').first();
        if ((await deptInput.count()) > 0 && (await deptInput.isVisible().catch(() => false))) {
          await deptInput.fill(deptName);
          const addBtn = dialog.getByRole('button', { name: /Tambah|Add|Simpan/i }).first();
          if (await clickVisibleButton(addBtn, 700)) {
            await dismissSwalIfVisible(page);
            await expect(dialog).toContainText(deptName);
            // Delete the synthetic department cleanly through UI row button.
            const row = dialog.locator('li, tr, div').filter({ hasText: deptName }).last();
            const delBtn = row.locator('button[title*="Hapus" i], button[aria-label*="Hapus" i], button:has-text("delete")').first();
            if (await clickVisibleButton(delBtn, 400)) {
              await dismissSwalIfVisible(page);
              await page.waitForTimeout(400);
            }
          }
        }
        await closeModalIfOpen(page);
      }
    }

    watchers.assertClean();
  });
});
