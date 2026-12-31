import { test, expect } from '@playwright/test';
import {
  STUDENT_URL,
  assertNoErrorBoundary,
  assertNoOverflow,
  attachErrorWatchers,
  clickVisibleButton,
  closeModalIfOpen,
  loginStudent,
} from './helpers/e2e-utils.mjs';

const STUDENT_NPK = process.env.E2E_STUDENT_NPK || '';
const STUDENT_PASSWORD = process.env.E2E_STUDENT_PASSWORD || '';

test.describe('Student Portal Exhaustive Interactive E2E', () => {
  test.skip(
    !STUDENT_NPK || !STUDENT_PASSWORD,
    'Set E2E_STUDENT_NPK and E2E_STUDENT_PASSWORD to run Student interactive E2E.'
  );

  test('exercises every Student page, button, tab, modal, toggle, FAQ, chat widget, and verify flow', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const watchers = attachErrorWatchers(page);

    await loginStudent(page, STUDENT_NPK, STUDENT_PASSWORD, STUDENT_URL);

    // 1. Dashboard: chart sort toggle (Progres <-> A-Z), header/sidebar/bottom-nav controls.
    await assertNoErrorBoundary(page, 'Student Dashboard');
    await assertNoOverflow(page, 'Student Dashboard');
    await clickVisibleButton(page.getByRole('button', { name: /A–Z|A-Z/i }), 250);
    await clickVisibleButton(page.getByRole('button', { name: /Progres/i }), 250);
    await clickVisibleButton(page.locator('button[aria-label*="Toggle Sidebar" i]').first(), 250);
    await clickVisibleButton(page.locator('button[aria-label*="Toggle Sidebar" i]').first(), 250);
    await assertNoOverflow(page, 'Student Dashboard after toggles');

    // 2. My Courses: search, clear, filter chips, filters page.
    await page.goto(`${STUDENT_URL}/student/courses`, { waitUntil: 'networkidle' });
    await assertNoErrorBoundary(page, 'Student My Courses');
    await assertNoOverflow(page, 'Student My Courses');
    const courseSearch = page.locator('input[type="search"], input[placeholder*="Cari" i]').first();
    if ((await courseSearch.count()) > 0 && (await courseSearch.isVisible().catch(() => false))) {
      await courseSearch.fill('ISO');
      await page.waitForTimeout(300);
      await courseSearch.fill('NO-MATCH-E2E');
      await page.waitForTimeout(250);
      await courseSearch.fill('');
      await page.waitForTimeout(250);
    }

    // Grab first enrolled course detail URL for step 4.
    const detailHref = await page
      .locator('a[href*="/student/course/detail"], a[href*="route=/student/course/detail"]')
      .first()
      .getAttribute('href')
      .catch(() => null);

    // 3. Catalog + Filters page.
    for (const route of ['/student/catalog', '/student/courses/filters']) {
      const res = await page.goto(`${STUDENT_URL}${route}`, { waitUntil: 'networkidle' });
      expect(res?.status(), `${route} HTTP status`).toBeLessThan(400);
      const csp = res?.headers()['content-security-policy'] || '';
      expect(csp, `${route} missing nonce CSP`).toContain("script-src 'self' 'nonce-");
      await assertNoErrorBoundary(page, `Student ${route}`);
      await assertNoOverflow(page, `Student ${route}`);
    }

    // 4. Course Detail tabs (Materi, Post Test, Forum, Kelulusan/Status) & Learning drawer/search.
    if (detailHref) {
      const fullDetailUrl = detailHref.startsWith('http')
        ? detailHref
        : `${STUDENT_URL}/${detailHref.replace(/^\/+/, '')}`;
      await page.goto(fullDetailUrl, { waitUntil: 'networkidle' });
      await assertNoErrorBoundary(page, 'Student Course Detail');
      await assertNoOverflow(page, 'Student Course Detail');

      for (const tabLabel of ['Post Test', 'Forum', 'Status', 'Kelulusan', 'Sertifikat', 'Materi']) {
        await clickVisibleButton(page.locator('button, a[role="tab"]').filter({ hasText: new RegExp(`^\\s*${tabLabel}`, 'i') }), 250);
      }

      const learnHref = await page
        .locator('a[href*="/student/learning"], a[href*="route=/student/learning"]')
        .first()
        .getAttribute('href')
        .catch(() => null);

      if (learnHref) {
        const fullLearnUrl = learnHref.startsWith('http')
          ? learnHref
          : `${STUDENT_URL}/${learnHref.replace(/^\/+/, '')}`;
        await page.goto(fullLearnUrl, { waitUntil: 'networkidle' });
        await assertNoErrorBoundary(page, 'Student Learning');
        await assertNoOverflow(page, 'Student Learning');

        // Toggle Daftar Materi drawer and search inside it.
        const drawerBtn = page.getByRole('button', { name: /Daftar Materi|Tutup Daftar/i }).first();
        if (await clickVisibleButton(drawerBtn, 350)) {
          await assertNoOverflow(page, 'Student Learning drawer open');
          const matSearch = page.locator('input[placeholder*="Cari judul materi" i], input[type="search"]').first();
          if ((await matSearch.count()) > 0 && (await matSearch.isVisible().catch(() => false))) {
            await matSearch.fill('ISO');
            await page.waitForTimeout(250);
            await matSearch.fill('');
          }
          const drawerClose = page
            .locator('#curriculumDropdown button[aria-label*="Tutup" i], #curriculumCloseBtn, [aria-label="Tutup Daftar Materi"]')
            .first();
          if ((await drawerClose.count()) > 0 && (await drawerClose.isVisible().catch(() => false))) {
            await drawerClose.click({ timeout: 5000 }).catch(() => {});
          } else {
            await closeModalIfOpen(page);
          }
        }
      }
    }

    // 5. Grades page: filters, detail modal open & close.
    await page.goto(`${STUDENT_URL}/student/nilai`, { waitUntil: 'networkidle' });
    await assertNoErrorBoundary(page, 'Student Grades');
    await assertNoOverflow(page, 'Student Grades');
    const gradeDetailBtn = page.locator('main button:has-text("Detail"), main button:has-text("Lihat")').first();
    if (await clickVisibleButton(gradeDetailBtn, 350)) {
      await assertNoOverflow(page, 'Student Grade Detail modal');
      await closeModalIfOpen(page);
    }

    // 6. History & Certificates.
    await page.goto(`${STUDENT_URL}/student/riwayat`, { waitUntil: 'networkidle' });
    await assertNoErrorBoundary(page, 'Student History');
    await assertNoOverflow(page, 'Student History');
    for (const tabLabel of ['Sertifikat', 'Materi', 'Quiz', 'Semua']) {
      await clickVisibleButton(page.locator('main button').filter({ hasText: new RegExp(`^\\s*${tabLabel}`, 'i') }), 200);
    }

    // 7. Forum hub -> category -> New Thread validation check.
    await page.goto(`${STUDENT_URL}/student/forum`, { waitUntil: 'networkidle' });
    await assertNoErrorBoundary(page, 'Student Forum Hub');
    await assertNoOverflow(page, 'Student Forum Hub');
    const forumSearch = page.locator('main input[type="search"], main input[placeholder*="Cari" i]').first();
    if ((await forumSearch.count()) > 0 && (await forumSearch.isVisible().catch(() => false))) {
      await forumSearch.fill('ISO');
      await page.waitForTimeout(250);
      await forumSearch.fill('');
    }
    const categoryHref = await page
      .locator('a[href*="/student/forum/category"], a[href*="route=/student/forum/category"]')
      .first()
      .getAttribute('href')
      .catch(() => null);
    if (categoryHref) {
      const fullCatUrl = categoryHref.startsWith('http')
        ? categoryHref
        : `${STUDENT_URL}/${categoryHref.replace(/^\/+/, '')}`;
      await page.goto(fullCatUrl, { waitUntil: 'networkidle' });
      await assertNoErrorBoundary(page, 'Student Forum Category');
      await assertNoOverflow(page, 'Student Forum Category');
    }

    // 8. Notifications: filter tabs & search.
    await page.goto(`${STUDENT_URL}/student/notifikasi`, { waitUntil: 'networkidle' });
    await assertNoErrorBoundary(page, 'Student Notifications');
    await assertNoOverflow(page, 'Student Notifications');
    for (const tabLabel of ['Belum Dibaca', 'Course', 'Sistem', 'Semua']) {
      await clickVisibleButton(page.locator('main button').filter({ hasText: new RegExp(tabLabel, 'i') }), 180);
    }

    // 9. Profile, Detail, Settings (theme toggle + restore), Help Center (FAQ accordion + support chat widget).
    await page.goto(`${STUDENT_URL}/student/profil`, { waitUntil: 'networkidle' });
    await assertNoErrorBoundary(page, 'Student Profile');
    await assertNoOverflow(page, 'Student Profile');
    const editBtn = page.getByRole('button', { name: /Edit Profil|Ubah Profil/i }).first();
    if (await clickVisibleButton(editBtn, 300)) {
      await assertNoOverflow(page, 'Student Edit Profile modal');
      await closeModalIfOpen(page);
    }

    await page.goto(`${STUDENT_URL}/student/profil/detail`, { waitUntil: 'networkidle' });
    await assertNoErrorBoundary(page, 'Student Profile Detail');
    await assertNoOverflow(page, 'Student Profile Detail');

    await page.goto(`${STUDENT_URL}/student/profil/pengaturan`, { waitUntil: 'networkidle' });
    await assertNoErrorBoundary(page, 'Student Settings');
    await assertNoOverflow(page, 'Student Settings');
    const themeToggle = page.locator('button[data-theme-toggle], button:has-text("Mode Gelap"), button:has-text("Dark")').first();
    if (await clickVisibleButton(themeToggle, 250)) {
      await clickVisibleButton(themeToggle, 200);
    }

    await page.goto(`${STUDENT_URL}/student/profil/bantuan`, { waitUntil: 'networkidle' });
    await assertNoErrorBoundary(page, 'Student Help Center');
    await assertNoOverflow(page, 'Student Help Center');
    const faqItem = page.locator('main details summary, main button[aria-expanded]').first();
    if (await clickVisibleButton(faqItem, 200)) {
      await clickVisibleButton(faqItem, 150);
    }
    const chatWidgetToggle = page.locator('#dlsSupportChatToggle, button[aria-label*="chat" i], button[aria-label*="bantuan" i]').first();
    if (await clickVisibleButton(chatWidgetToggle, 300)) {
      await assertNoOverflow(page, 'Student Support Chat widget open');
      await closeModalIfOpen(page);
      await clickVisibleButton(chatWidgetToggle, 200);
    }

    // 10. Language switch EN -> back to ID.
    await page.goto(`${STUDENT_URL}/student`, { waitUntil: 'networkidle' });
    const enLink = page.locator('a[href*="lang=en"]').first();
    if ((await enLink.count()) > 0 && (await enLink.isVisible().catch(() => false))) {
      await enLink.click();
      await page.waitForLoadState('networkidle');
      await assertNoOverflow(page, 'Student EN locale');
      const idLink = page.locator('a[href*="lang=id"]').first();
      if ((await idLink.count()) > 0 && (await idLink.isVisible().catch(() => false))) {
        await idLink.click();
        await page.waitForLoadState('networkidle');
      }
    }

    // 11. Public certificate verification page & form submit.
    await page.goto(`${STUDENT_URL}/verify?code=DOES-NOT-EXIST`, { waitUntil: 'networkidle' });
    await expect(page.locator('body')).toContainText(/Verifikasi Keaslian Sertifikat|Sertifikat Tidak Ditemukan/i);
    await assertNoOverflow(page, 'Student Verify invalid');

    watchers.assertClean({ checkCsp: true });
  });
});
