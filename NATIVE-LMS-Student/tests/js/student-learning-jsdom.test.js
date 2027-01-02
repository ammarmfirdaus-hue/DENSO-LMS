/** @jest-environment jsdom */
// Tests for student learning curriculum drawer/timer shortcuts and notification client expand/collapse pagination.
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');

function runScript(relPath) {
  jest.resetModules();
  require(path.join(ROOT, relPath));
}

describe('learning drawer and notifications pagination', () => {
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
  runScript('public/assets/js/notifications/DX_LMS_M_Notifications_Client.js');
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
});

// Consolidated learning workspace JSDOM tests.
// Tests for support chat SSE/expiry/close behavior, notification fetch errors, and learning keyboard/focus handlers.
describe('support-chat expiry/SSE and edge cases', () => {
  beforeEach(() => {
    jest.resetModules();
    document.head.innerHTML = '';
    document.body.innerHTML = '';
    localStorage.clear();
    sessionStorage.clear();
    global.fetch = jest.fn();
    Element.prototype.scrollIntoView = jest.fn();
  });

  // Verifies expired chat cache clearing, SSE presence/message/cleared handling, Escape/outside close, and close confirmation.
  test('DX_LMS_M_Support_Chat_Widget clears expired cache and edge cases', async () => {
    document.head.innerHTML = '<meta name="dls-api-base" content="http://127.0.0.1:3001/api/v1">';
    document.body.innerHTML = `
      <div id="outsideBtn">Outside</div>
      <div id="dlsSupportChatRoot" data-api-base="http://127.0.0.1:3001/api/v1">
        <button id="dlsSupportToggleBtn"><span id="dlsSupportLauncherDot"></span><span id="dlsSupportUnreadBadge"></span></button>
        <div id="dlsSupportChatBox" style="display:none">
          <span id="dlsSupportAvatarDot"></span>
          <button id="dlsSupportMinimizeBtn"></button>
          <button id="dlsSupportCloseBtn"></button>
          <div id="dlsSupportNotice"></div>
          <div id="dlsSupportMessages"><div id="dlsSupportMessageList"></div></div>
          <button class="dls-chat-topic-btn" data-topic="Kendala Quiz">Kendala Quiz</button>
          <form id="dlsSupportForm">
            <textarea id="dlsSupportInput"></textarea>
            <button id="dlsSupportSendBtn" type="submit">Kirim</button>
          </form>
        </div>
      </div>
    `;

    const esListeners = {};
    window.EventSource = class MockEventSource {
      addEventListener(type, fn) { esListeners[type] = fn; }
      close() {}
    };

    const writeCacheSpy = jest.fn();
    const confirmCloseSpy = jest.fn((cb) => cb());
    window.DlsSupportChatHelpers = {
      CACHE_TTL_MS: 60000,
      readCache: () => ({ lastActivityAt: Date.now() - 120000, cutoffAt: 0, messages: [{ message_id: 1, message_text: 'Stale' }] }),
      writeCache: writeCacheSpy,
      positionChatBox: jest.fn(),
      bindDraggableLauncher: jest.fn(),
      confirmCloseSession: confirmCloseSpy,
      createMessageRow: (m) => {
        const el = document.createElement('div');
        el.textContent = m.message_text || '';
        return el;
      },
      requestApi: jest.fn(async (_url, opts) => {
        if (opts?.method === 'POST') {
          return { ok: false, status: 500, json: async () => ({ error: { message: 'Server sibuk' } }) };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ presence: { online: true }, data: [{ message_id: 2, sender_role: 'admin', message_text: 'Fresh' }] })
        };
      }),
      buildSseUrl: (base) => `${base}/support-chat/stream`
    };

    require('../../public/assets/js/components/DX_LMS_M_Support_Chat_Widget.js');
    window.openStudentSupportChat();
    await new Promise((r) => setTimeout(r, 30));
    expect(document.getElementById('dlsSupportMessageList').textContent).toContain('Fresh');

    // Emit SSE presence, message, and cleared
    esListeners.presence?.({ data: JSON.stringify({ online: false }) });
    esListeners.message?.({ data: JSON.stringify({ message_id: 3, sender_role: 'admin', message_text: 'Realtime SSE' }) });
    expect(document.getElementById('dlsSupportMessageList').textContent).toContain('Realtime SSE');

    // Minimize & outside click & Escape
    document.getElementById('dlsSupportMinimizeBtn').click();
    window.openStudentSupportChat();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    window.openStudentSupportChat();
    document.getElementById('dlsSupportInput').value = 'Draf pertanyaan';
    document.getElementById('dlsSupportCloseBtn').click();
    expect(confirmCloseSpy).toHaveBeenCalled();

    // SSE cleared triggers reset
    esListeners.cleared?.({ data: '{}' });
  });

  // Verifies HTTP 500 fetch failures display the backend error message and trigger DLS.error.
  test('DX_LMS_M_Notifications_Client handles HTTP error on fetch', async () => {
    document.head.innerHTML = '<meta name="dls-api-base" content="http://127.0.0.1:3001/api/v1">';
    document.body.innerHTML = `
      <div id="notificationMessage" hidden></div>
      <div id="notificationResultCount"></div>
      <div id="studentNotifications"></div>
      <button id="notificationMarkAll">Mark All</button>
      <button id="notificationClearAll">Clear All</button>
      <button id="notificationToggleAll">Toggle</button>
    `;

    window.dlsFetch = jest.fn(async () => ({
      ok: false,
      status: 500,
      json: async () => ({ error: { message: 'Backend down' } })
    }));
    window.DLS = { toast: jest.fn(), success: jest.fn(), error: jest.fn(), confirm: jest.fn(async () => true) };

    require('../../public/assets/js/notifications/DX_LMS_M_Notifications_Client.js');
    await new Promise((r) => setTimeout(r, 30));
    expect(document.getElementById('notificationMessage').textContent).toBe('Backend down');
    expect(window.DLS.error).toHaveBeenCalled();
  });

  // Verifies visibility/blur/focus/pageshow heartbeats, ArrowLeft/Right navigation clicks, and evaluation gate confirmation.
  test('DX_LMS_T_Student_Learning handles visibility and edge cases', async () => {
    jest.useFakeTimers();
    const prevClick = jest.fn();
    const nextClick = jest.fn();
    document.body.innerHTML = `
      <div id="learningProgressSummary"></div>
      <div id="dlsReadingTimerBadge"></div>
      <div id="dlsReadingTimerHint"></div>
      <a id="prevLessonLink" href="?prev=1">Prev</a>
      <a id="nextLessonLink" href="?next=1">Next</a>
      <a href="#eval" data-eval-start-link="true" data-eval-type="Post Test" data-max-warnings="0">Start</a>
    `;
    document.getElementById('prevLessonLink').click = prevClick;
    document.getElementById('nextLessonLink').click = nextClick;

    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    global.navigator.sendBeacon = jest.fn(() => true);
    window.Notification = { permission: 'default', requestPermission: jest.fn(async () => 'granted') };
    window.Swal = { fire: jest.fn(() => Promise.resolve({ isConfirmed: true })) };

    const cfg = document.createElement('script');
    cfg.id = 'dlsLearningConfig';
    cfg.type = 'application/json';
    cfg.textContent = JSON.stringify({
      courseId: 1,
      materialId: 12,
      isCompleted: false,
      requiredSeconds: 10,
      initialElapsedSeconds: 0,
      csrfToken: 'csrf-1',
      heartbeatUrl: '?route=/student/materi/heartbeat'
    });
    document.body.appendChild(cfg);

    require('../../public/assets/js/pages/DX_LMS_T_Student_Learning.js');

    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));

    window.dispatchEvent(new Event('blur'));
    jest.advanceTimersByTime(50);
    window.dispatchEvent(new Event('focus'));
    window.dispatchEvent(new Event('pagehide'));
    window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(prevClick).toHaveBeenCalled();
    expect(nextClick).toHaveBeenCalled();

    document.querySelector('[data-eval-start-link="true"]').click();
    jest.useRealTimers();
  });
});
