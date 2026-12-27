// Integration smoke tests for student navigation, auth login, settings, history, dashboard, grades, and course schedule scripts.
import { test } from '@jest/globals';
import assert from 'node:assert/strict';

const { JSDOM } = require('jsdom');

function attachGlobals(win) {
  globalThis.window = win;
  globalThis.document = win.document;
  globalThis.localStorage = win.localStorage;
  globalThis.sessionStorage = win.sessionStorage;
  globalThis.HTMLElement = win.HTMLElement;
  globalThis.Element = win.Element;
  globalThis.Node = win.Node;
  globalThis.MutationObserver = win.MutationObserver;
  globalThis.CustomEvent = win.CustomEvent;
  globalThis.Event = win.Event;
  globalThis.KeyboardEvent = win.KeyboardEvent;
  Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true, writable: true });
}

// Verifies core student page scripts initialize and handle key user interactions without runtime errors.
test('Student page scripts execute cleanly', async () => {
  const timers = [];
  const origInterval = globalThis.setInterval;
  const origTimeout = globalThis.setTimeout;
  globalThis.setInterval = (...a) => { const t = origInterval(...a); t?.unref?.(); timers.push(['i', t]); return t; };
  globalThis.setTimeout = (...a) => { const t = origTimeout(...a); t?.unref?.(); timers.push(['t', t]); return t; };

  const dashCfg = JSON.stringify({
    courses: [
      { id: '1', title: 'LOTO', category: 'Wajib', status: 'selesai', progress: 100, done: 2, total: 2, url: '#1' },
      { id: '2', title: '5S', category: 'Wajib', status: 'berjalan', progress: 50, done: 1, total: 2, url: '#2' },
      { id: '3', title: 'ISO', category: 'Opsional', status: 'belum', progress: 0, done: 0, total: 3, url: '#3' },
    ],
    status: { completed: 1, inProgress: 1, notStarted: 1 },
    summary: { activeCount: 2, completedCount: 1, doneModules: 3, totalModules: 7, overallPct: 43, avgScore: '90%', certCount: 1 },
  });
  const schedCfg = JSON.stringify([
    { id: '1', title: 'LOTO', category: 'Wajib', status: 'selesai', progress: 100, has_access: true, modules_count: 2, completed_sessions: 2, quiz_status: 'selesai', start_date: '2026-12-01', deadline: '2026-12-30', is_estimated_deadline: true, url: '#1' },
    { id: '2', title: '5S', category: 'Wajib', status: 'sedang_dipelajari', progress: 40, has_access: true, modules_count: 4, completed_sessions: 1, quiz_status: 'belum', start_date: '2026-12-05', deadline: '2026-12-28', is_estimated_deadline: false, url: '#2' },
  ]);
  const gradesChartCfg = JSON.stringify([{ label: 'LOTO', title: 'LOTO', score: 90, kkm: 75 }]);

  const dom = new JSDOM(`<!DOCTYPE html><html><body>
    <nav id="bottomNavBar">
      <input id="studentMenuSearch"><button id="btnStudentClearSearch"></button>
      <a id="nav-beranda" href="#">Beranda</a><a id="nav-course" href="#">Course</a>
      <span id="studentMenuNoResult" class="hidden"></span>
      <button id="btnStudentProfileTrigger"></button>
      <div id="studentProfileDropup" class="hidden"><span id="profileDropupChevron"></span></div>
      <button id="nav-profil" aria-expanded="false"></button>
      <div id="studentMobileProfileDropup" class="hidden"></div><div id="studentMobileMenuBackdrop" class="hidden"></div>
      <span id="themeStatusBadge"></span><span id="themeIcon"></span><span id="mobileMenuThemeIcon"></span><span id="mobileMenuThemeLabel"></span>
      <form id="studentNavLogoutForm"></form>
    </nav>
    <div id="dlsSidebarEdgeZone"></div><button id="dlsSidebarShowBtn"></button><button id="dlsSidebarHideBtn"><span id="dlsSidebarHideIcon"></span></button>

    <form id="loginForm"><input id="inputNpk" required value="400001"><input id="inputPassword" type="password" required value="Pass123"><input id="inputRememberMe" type="checkbox" checked><button id="togglePassword" type="button"><span class="material-symbols-outlined"></span></button><button id="btnContactAdmin" type="button"></button><button id="btnLogin" type="submit">Masuk</button></form>
    <script type="application/json" id="dlsAuthModalPayload">{"type":"info","title":"Halo","text":"Info","confirmText":"OK","footer":""}</script>

    <div id="twoFactorCard" data-csrf="csrf-1">
      <span id="twoFactorStatusMsg"></span><span id="twoFactorActiveBadge"></span>
      <div id="twoFactorWebauthnPanel"></div><div id="twoFactorEmailPanel" class="hidden"></div>
      <div id="twoFactorDevicesList"></div><input id="twoFactorDeviceLabel" value="HP"><button id="btnRegisterFingerprint"></button>
      <span id="twoFactorMaskedEmail"></span><button id="btnEnableEmailOtp"><span id="btnEnableEmailOtpText"></span></button>
      <div id="twoFactorEmailConfirmBox" class="hidden"></div><input id="twoFactorSetupOtpInput" value="123456"><button id="btnConfirmEmailOtp"></button>
      <button class="twofa-tab" data-2fa-method="webauthn"></button><button class="twofa-tab" data-2fa-method="email_otp"></button><button class="twofa-tab" data-2fa-method="none"></button>
    </div>
    <button id="settingDarkToggle"></button><span id="settingThemeIcon"></span><span id="settingThemeDesc"></span>
    <div id="notifPrefsList" data-csrf="csrf-1"><button data-pref-key="sound" data-pref-label="Suara"></button><span id="notifPrefStatus"></span></div>

    <input id="historySessionSearch"><span id="historySessionMatchCount"></span><div id="historySessionEmpty" class="hidden"></div><button id="historySessionResetBtn"></button>
    <div class="history-session-card"><button onclick="toggleSessionCard('hs_1')"></button><div id="hs_1"><span id="hs_1_chev"></span><div class="riwayat-hidden hidden"></div></div></div>
    <div id="histList"><div class="riwayat-hidden hidden"></div></div><button id="histMoreBtn" onclick="toggleShowAll('histList', this)"><span class="btn-text">Semua</span><span class="material-symbols-outlined"></span></button>

    <script type="application/json" id="dlsDashboardConfig">${dashCfg}</script>
    <canvas id="dlsCourseProgressChart"></canvas><canvas id="dlsStatusDoughnutChart"></canvas>
    <button data-chart-sort="progress"></button><button data-chart-sort="alpha"></button>
    <input id="dashCourseSearch"><div id="dashCourseEmpty" class="hidden"></div><button id="dashCourseResetBtn"></button>
    <button data-dash-filter="all"></button><button data-dash-filter="selesai"></button>
    <section id="dashCourseListSection"><div data-dash-row data-status="selesai" data-title="loto">LOTO</div></section>
    <div id="dashWeekPicker"><button data-day-today="1" data-day-label="Sel"></button><button data-day-today="0" data-day-label="Rab"></button></div><p id="dashDayNote"></p>
    <button data-stat-detail="avg_score"></button><button data-stat-detail="certificates"></button>
    <div id="dlsStatDetailModal" class="hidden"><h3 id="dlsStatModalTitle"></h3><p id="dlsStatModalSub"></p><div id="dlsStatModalBody"></div><a id="dlsStatModalCta" href="#"></a><button id="dlsStatModalFilterBtn"></button><button id="dlsStatModalClose"></button></div>

    <input id="nilaiQuickSearch"><input id="nilaiTableSearch"><select id="nilaiCategoryFilter"><option value="all">all</option><option value="Wajib">Wajib</option></select><select id="nilaiStatusFilter"><option value="all">all</option></select>
    <table><tr class="grade-row" data-category="Wajib" data-status="selesai" data-search="loto"><button data-open-grade-detail='{"course_code":"DX-01","course_title":"LOTO","evaluations":[{"eval_type":"Post Test","quiz_title":"PT","score_released":true,"score":90,"passing_score":75,"grader_feedback":"Bagus"}]}'></button></tr><tr id="nilaiEmptyRow"></tr></table>
    <div id="gradeDetailModal"><span id="gradeDetailCode"></span><span id="gradeDetailTitle"></span><a id="gradeDetailOpenLink"></a><div id="gradeDetailBody"></div><button id="gradeDetailCloseBtn"></button><button id="gradeDetailCloseFootBtn"></button></div>
    <script type="application/json" id="dlsGradesChartData">${gradesChartCfg}</script><canvas id="dlsGradesChart"></canvas>

    <div id="chip-container"><button class="filter-chip" data-filter="Semua"></button><button class="filter-chip" data-filter="Wajib"></button></div>
    <input id="searchInput"><select id="courseSortSelect"><option value="progress_desc">desc</option><option value="alpha">alpha</option></select>
    <button id="viewGridBtn"></button><button id="viewListBtn"></button>
    <section id="course-results"><div class="course-card" data-filters='["Wajib"]'><h3 class="course-title">LOTO</h3><span>90%</span></div></section>
    <div id="courseFilterEmpty"></div><div id="paginationContainer"><select id="pageSizeSelect"><option value="15">15</option></select><span id="pageIndicator"></span><button id="prevPageBtn"></button><button id="nextPageBtn"></button></div>
    <button id="btnOpenCourseSchedule"></button>
    <script type="application/json" id="dlsCourseScheduleData">${schedCfg}</script>
    <div id="courseScheduleModal"><button id="btnCloseCourseSchedule"></button><div id="scheduleSummaryStrip"></div><span id="scheduleMonthLabel"></span><div id="scheduleCalendarGrid"></div><div id="scheduleCourseList"></div><p id="scheduleFilterNote"></p><button id="scheduleResetDay"></button><button id="schedulePrevMonth"></button><button id="scheduleNextMonth"></button><button id="scheduleTodayBtn"></button><button id="btnViewCalendar"></button><button id="btnViewTimeline"></button><div id="scheduleCalendarView"></div><button class="sched-tab" data-sched-tab="all"></button><button class="sched-tab" data-sched-tab="selesai"></button></div>
  </body></html>`, { url: 'http://127.0.0.1:8082/?route=/student/courses&enrolled=1' });

  const win = dom.window;
  Object.defineProperty(win.document, 'readyState', { value: 'complete', writable: true, configurable: true });
  attachGlobals(win);
  win.HTMLElement.prototype.scrollIntoView = () => {};
  win.DLS_Theme = { get: () => 'light', toggle: () => 'dark' };
  win.DLS = { toast: () => {}, info: () => {}, success: () => {}, error: () => {}, confirm: async () => true };
  win.Chart = class MockChart {
    constructor(_cv, cfg) { this.cfg = cfg; }
    destroy() {}
  };
  win.DLSWebAuthn = {
    isSupported: () => true,
    registerFingerprint: async () => ({ message: 'Terdaftar' }),
    postJson: async () => ({ ok: true, data: { message: 'OK' } }),
  };
  win.fetch = async (url) => {
    const u = String(url);
    if (u.includes('2fa/status')) {
      return { ok: true, json: async () => ({ enabled: true, method: 'webauthn', masked_email: 'd***@d.co', devices: [{ id: 1, device_label: 'Laptop', created_at: '2026-12-01' }] }) };
    }
    return { ok: true, json: async () => ({ ok: true, preferences: { sound: false } }) };
  };
  globalThis.fetch = win.fetch;

  require('../../public/assets/js/DX_LMS_M_Student_Nav.js');
  require('../../public/assets/js/pages/DX_LMS_M_Auth_Login.js');
  require('../../public/assets/js/pages/DX_LMS_M_Student_Settings.js');
  require('../../public/assets/js/DX_LMS_M_Session_List.js');
  require('../../public/assets/js/pages/DX_LMS_T_Student_Riwayat_Detail.js');
  require('../../public/assets/js/pages/DX_LMS_T_Student_Dashboard.js');
  require('../../public/assets/js/pages/DX_LMS_T_Dashboard_Charts.js');
  require('../../public/assets/js/pages/DX_LMS_T_Student_Nilai.js');
  require('../../public/assets/js/pages/DX_LMS_M_Course_Schedule.js');
  require('../../public/assets/js/pages/DX_LMS_M_Student_Course.js');

  await new Promise((r) => origTimeout(r, 40));

  // Exercise Nav
  win.filterStudentMenu('course');
  win.clearStudentMenuSearch();
  win.toggleStudentProfileDropup();
  win.toggleStudentMobileProfileMenu(true);
  win.toggleStudentTheme();
  win.confirmStudentLogout();

  // Exercise Auth Login & Settings
  win.document.getElementById('togglePassword')?.click();
  win.document.getElementById('btnContactAdmin')?.click();
  win.document.getElementById('btnRegisterFingerprint')?.click();
  win.document.getElementById('btnEnableEmailOtp')?.click();
  win.document.getElementById('btnConfirmEmailOtp')?.click();
  win.document.querySelector('[data-2fa-method="none"]')?.click();
  win.document.querySelector('[data-pref-key="sound"]')?.click();

  // Exercise History Detail
  win.toggleSessionCard('hs_1');
  win.toggleShowAll('histList', win.document.getElementById('histMoreBtn'));

  // Exercise Dashboard + Charts + Modals
  win.document.querySelector('[data-chart-sort="alpha"]')?.click();
  win.document.querySelector('[data-dash-filter="selesai"]')?.click();
  win.document.querySelectorAll('#dashWeekPicker button').forEach((b) => b.click());
  ['status_selesai', 'status_berjalan', 'status_belum', 'avg_score', 'certificates'].forEach((k) => win.dlsOpenStatModal(k));
  win.document.getElementById('dlsStatModalFilterBtn')?.click();

  // Exercise Grades
  win.document.querySelector('[data-open-grade-detail]')?.click();
  win.document.getElementById('gradeDetailCloseBtn')?.click();

  // Exercise Courses + Schedule Modal
  win.document.getElementById('viewListBtn')?.click();
  win.document.querySelector('[data-filter="Wajib"]')?.click();
  const sortSel = win.document.getElementById('courseSortSelect');
  if (sortSel) { sortSel.value = 'alpha'; sortSel.dispatchEvent(new win.Event('change')); }
  win.document.getElementById('btnOpenCourseSchedule')?.click();
  win.document.querySelector('#scheduleCalendarGrid [data-cal-date]')?.click();
  win.document.querySelector('#scheduleCalendarGrid [data-cal-course]')?.click();
  win.document.getElementById('btnViewTimeline')?.click();
  win.document.getElementById('scheduleTodayBtn')?.click();
  win.document.getElementById('btnCloseCourseSchedule')?.click();

  await new Promise((r) => origTimeout(r, 30));
  assert.ok(win.dlsOpenStatModal);
  for (const [k, t] of timers) { if (k === 'i') clearInterval(t); else clearTimeout(t); }
});

