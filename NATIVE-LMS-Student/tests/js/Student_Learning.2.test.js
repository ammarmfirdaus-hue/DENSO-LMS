/** @jest-environment jsdom */
// Tests for student learning curriculum drawer/timer shortcuts and notification client expand/collapse pagination.
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');

function runScript(relPath) {
  jest.resetModules();
  require(path.join(ROOT, relPath));
}

beforeEach(() => {
  jest.useFakeTimers();
  document.body.innerHTML = '';
  document.head.innerHTML = '<meta name="dls-api-base" content="http://127.0.0.1:3001/api" />';
  localStorage.clear();
  sessionStorage.clear();
  delete window.dlsFetch;
  delete window.dlsGetCrossOriginToken;
  delete window.dlsShouldShowNotification;
  delete window.DlsNotifView;
  delete window.dlsHandleCourseUnpublished;
  delete window.Swal;
});

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

// Verifies mobile curriculum search, Escape/resize drawer closing, arrow key lesson links, and reading timer heartbeat fetches.
test('DX_LMS_T_Student_Learning handles curriculum drawer and edge cases', async () => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
  Object.defineProperty(document, 'hidden', { configurable: true, value: false });
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
  document.hasFocus = jest.fn(() => true);
  navigator.sendBeacon = jest.fn(() => true);
  globalThis.fetch = jest.fn(async () => ({
    ok: true,
    json: async () => ({ ok: true, reading_seconds: 120 })
  }));
  window.Swal = { fire: jest.fn(async () => ({ isConfirmed: false })) };

  document.body.innerHTML = `
    <script id="dlsLearningConfig" type="application/json">${JSON.stringify({
      needsTimerGate: true,
      requiredSeconds: 10,
      initialReadingSeconds: 0,
      csrfToken: 'csrf-learn',
      coursePublicId: 'DX-01',
      materialId: 44
    })}</script>
    <div id="classroomHeaderWrap">
      <button id="toggleCurriculumBtn" type="button" aria-expanded="false"><span id="toggleCurriculumLabel">Daftar Materi</span></button>
    </div>
    <div id="classroomSidebarSlot"></div>
    <div id="curriculumBackdrop" data-open="false"></div>
    <div id="curriculumDropdown" data-open="false">
      <button id="closeCurriculumBtn" type="button">X</button>
      <input id="curriculumSearchInput" type="search" value="" />
      <div id="curriculumSearchEmpty" class="hidden">Kosong</div>
      <details class="curriculum-session-group" data-session-title="sesi satu">
        <a class="curriculum-mat-item" data-mat-title="materi safety" data-curriculum-active="true">Safety</a>
      </details>
    </div>
    <button id="markCompleteBtn" disabled type="button"><span id="markCompleteIcon">schedule</span><span id="markCompleteLabel">Tunggu</span></button>
    <a id="prevLessonLink" href="#prev">Prev</a>
    <a id="nextLessonLink" href="#next">Next</a>
    <a href="?route=/student/quiz&id=9" data-start-eval="Post Test" data-max-warnings="3">Mulai Post Test</a>
  `;

  runScript('public/assets/js/pages/DX_LMS_T_Student_Learning.js');

  document.getElementById('toggleCurriculumBtn').click();
  jest.advanceTimersByTime(100);
  expect(document.getElementById('curriculumDropdown').getAttribute('data-open')).toBe('true');

  const search = document.getElementById('curriculumSearchInput');
  search.value = 'safety';
  search.dispatchEvent(new Event('input', { bubbles: true }));
  expect(document.getElementById('curriculumSearchEmpty').classList.contains('hidden')).toBe(true);

  search.value = 'tidakada';
  search.dispatchEvent(new Event('input', { bubbles: true }));
  expect(document.getElementById('curriculumSearchEmpty').classList.contains('hidden')).toBe(false);

  window.dispatchEvent(new Event('resize'));
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  expect(document.getElementById('curriculumDropdown').getAttribute('data-open')).toBe('false');

  // Arrow keys & reading timer advance + focus/blur heartbeat
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));

  window.dispatchEvent(new Event('blur'));
  window.dispatchEvent(new Event('focus'));
  jest.advanceTimersByTime(12000);
  for (let i = 0; i < 4; i += 1) await Promise.resolve();
  expect(globalThis.fetch).toHaveBeenCalled();
});

// Verifies preference-based notification filtering, expand/collapse-all toggling, and next/prev pagination.
test('DX_LMS_M_Notifications_Client covers toggleAllBtn expand/collapse', async () => {
  const notifs = Array.from({ length: 18 }, (_, i) => ({
    notification_id: i + 1,
    title: `Notif ${i + 1}`,
    message: `Pesan ${i + 1}`,
    category: i % 2 === 0 ? 'course' : 'system',
    priority: i === 0 ? 'important' : 'normal',
    is_read: i > 5 ? 1 : 0,
    created_at: '2026-02-01T10:00:00Z'
  }));

  document.body.innerHTML = `
    <div id="notifRoot">
      <div id="notificationMessage" hidden></div>
      <div id="studentNotifications"></div>
      <span data-notification-unread-count>0</span>
      <span id="notificationResultCount"></span>
      <input id="notificationSearch" value="" />
      <input id="notificationDate" type="date" value="" />
      <select id="pageSizeSelect"><option value="15" selected>15</option><option value="50">50</option></select>
      <div id="paginationContainer" class="hidden">
        <span id="pageIndicator"></span>
        <button id="prevPageBtn" type="button">Prev</button>
        <button id="nextPageBtn" type="button">Next</button>
      </div>
      <button id="notificationToggleAll" type="button"><span class="material-symbols-outlined">unfold_more</span><span>Buka Semua</span></button>
      <button id="notificationMarkAll" type="button">Tandai Semua</button>
      <button id="notificationClearAll" type="button">Hapus Semua</button>
    </div>
  `;

  Element.prototype.scrollIntoView = jest.fn();
  window.dlsShouldShowNotification = (item) => item.notification_id !== 18;
  window.dlsFetch = jest.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ notifications: notifs })
  }));

  window.DlsNotifView = {
    renderCard: (item, opts) => {
      const card = document.createElement('div');
      card.className = 'n-card';
      const tog = document.createElement('button');
      tog.onclick = opts.onToggle;
      card.append(tog);
      return card;
    }
  };
  runScript('public/assets/js/DX_LMS_M_Notifications_Client.js');
  for (let i = 0; i < 6; i += 1) await Promise.resolve();

  expect(document.getElementById('notificationResultCount').textContent).toContain('17');
  expect(document.getElementById('paginationContainer').classList.contains('hidden')).toBe(false);

  document.getElementById('notificationToggleAll').click();
  expect(document.getElementById('notificationToggleAll').textContent).toContain('Tutup Semua');
  document.getElementById('notificationToggleAll').click();
  document.getElementById('nextPageBtn').click();
  expect(document.getElementById('pageIndicator').textContent).toContain('Halaman 2');
  document.getElementById('prevPageBtn').click();
  expect(document.getElementById('studentNotifications').children).toHaveLength(15);
});
