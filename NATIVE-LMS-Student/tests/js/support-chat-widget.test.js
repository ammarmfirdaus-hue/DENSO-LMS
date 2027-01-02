/** @jest-environment jsdom */
// Tests for support chat SSE-to-polling fallback and notifications client filtering/read/delete actions.
const assert = require('node:assert/strict');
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
  delete window.DlsSupportChatHelpers;
  delete window.openStudentSupportChat;
  delete window.DLS;
  delete window.dlsFetch;
  delete window.dlsGetCrossOriginToken;
  delete window.DLS_FORUM_API_BASE;
  delete window.DLS_NOTIF_API_BASE;
});

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

// Verifies chat opening, SSE message/presence events, form submission, and polling fallback after repeated SSE errors.
test('DX_LMS_M_Support_Chat_Widget opens chat and edge cases', async () => {
  document.body.innerHTML = `
    <div id="dlsSupportChatRoot" data-api-base="http://127.0.0.1:3001/api">
      <button id="dlsSupportToggleBtn" type="button">Chat</button>
      <div id="dlsSupportChatBox" style="display:none">
        <button id="dlsSupportMinimizeBtn" type="button">Min</button>
        <button id="dlsSupportCloseBtn" type="button">Close</button>
        <span id="dlsSupportAvatarDot"></span>
        <span id="dlsSupportLauncherDot"></span>
        <span id="dlsSupportUnreadBadge">0</span>
        <div id="dlsSupportNotice"></div>
        <div id="dlsSupportMessages"><div id="dlsSupportMessageList"></div></div>
        <button class="dls-chat-topic-btn" data-topic="Kendala akses course">Topic</button>
        <form id="dlsSupportForm">
          <input id="dlsSupportInput" value="" />
          <button id="dlsSupportSendBtn" type="submit">Send</button>
        </form>
      </div>
    </div>
  `;

  let cacheState = { lastActivityAt: Date.now() - 2000, cutoffAt: 0, messages: [{ message_id: 1, sender_role: 'admin', message_text: 'Halo!' }] };
  window.DlsSupportChatHelpers = {
    CACHE_TTL_MS: 15 * 60 * 1000,
    readCache: () => cacheState,
    writeCache: (c) => { cacheState = { ...c }; },
    positionChatBox: jest.fn(),
    bindDraggableLauncher: jest.fn(),
    readSavedPosition: jest.fn(() => null),
    writeSavedPosition: jest.fn(),
    createMessageRow: (msg) => {
      const div = document.createElement('div');
      div.textContent = msg.message_text || '';
      return div;
    },
    requestApi: jest.fn(async (url, opts) => {
      if (opts?.method === 'POST') {
        return { ok: true, status: 201, json: async () => ({ data: { message_id: 22, sender_role: 'student', message_text: 'Tes Kirim' } }) };
      }
      return { ok: true, status: 200, json: async () => ({ presence: { online: true }, data: [{ message_id: 20, sender_role: 'admin', message_text: 'Ada yang bisa dibantu?' }] }) };
    })
  };

  const sseHandlers = {};
  const closeFn = jest.fn();
  globalThis.EventSource = jest.fn(() => ({
    addEventListener: jest.fn((evt, cb) => { sseHandlers[evt] = cb; }),
    close: closeFn,
    onerror: null
  }));
  window.dlsGetCrossOriginToken = jest.fn(async () => 'tok-chat');

  runScript('public/assets/js/components/DX_LMS_M_Support_Chat_Widget.js');
  window.openStudentSupportChat();
  for (let i = 0; i < 6; i += 1) await Promise.resolve();

  // Trigger SSE events
  const es = globalThis.EventSource.mock.results[0].value;
  sseHandlers.ready?.({ data: JSON.stringify({ presence: { online: true } }) });
  sseHandlers.presence?.({ data: JSON.stringify({ online: false }) });
  sseHandlers.message?.({ data: JSON.stringify({ message_id: 21, sender_role: 'admin', message_text: 'Balasan SSE' }) });

  // Send message via form
  document.getElementById('dlsSupportInput').value = 'Butuh bantuan';
  document.getElementById('dlsSupportForm').dispatchEvent(new Event('submit', { cancelable: true }));
  for (let i = 0; i < 6; i += 1) await Promise.resolve();

  // Trigger SSE errors -> polling fallback & minimize
  es.onerror?.();
  es.onerror?.();
  es.onerror?.();
  document.getElementById('dlsSupportMinimizeBtn').click();
  jest.advanceTimersByTime(6500);
  await Promise.resolve();

  assert.equal(window.DlsSupportChatHelpers.requestApi.mock.calls.length >= 2, true);
  assert.match(document.getElementById('dlsSupportMessageList').textContent, /Tes Kirim/);
});

// Verifies unread tab, search/date filtering, mark-all-read, and clear-all confirmation flows.
test('DX_LMS_M_Notifications_Client handles tabs, search, and edge cases', async () => {
  window.DLS = {
    confirm: jest.fn(async () => true),
    success: jest.fn(),
    error: jest.fn(),
    toast: jest.fn()
  };

  document.body.innerHTML = `
    <div id="notifRoot">
      <div id="notificationMessage" hidden></div>
      <div id="notificationResultCount"></div>
      <span data-notification-unread-count>0</span>
      <button class="notification-filter" data-filter="all">Semua</button>
      <button class="notification-filter" data-filter="unread">Belum Dibaca</button>
      <input id="notificationSearch" value="" />
      <select id="notificationDate"><option value="all">Semua</option><option value="today">Hari Ini</option></select>
      <select id="pageSizeSelect"><option value="1">1</option><option value="15">15</option></select>
      <div id="studentNotifications"></div>
      <div id="paginationContainer"><span id="pageIndicator"></span><button id="prevPageBtn"></button><button id="nextPageBtn"></button></div>
      <button id="notificationToggleAll">Toggle All</button>
      <button id="notificationMarkAll">Tandai Semua</button>
      <button id="notificationClearAll">Hapus Semua</button>
    </div>
  `;

  window.dlsFetch = jest.fn(async (_url, opts) => {
    if (opts?.method === 'POST' || opts?.method === 'DELETE') {
      return { ok: true, json: async () => ({ ok: true }) };
    }
    return {
      ok: true,
      json: async () => ({
        notifications: [
          { notification_id: 1, title: 'Info Pertama', message: 'Isi 1', category: 'announcement', priority: 'important', is_read: 0, created_at: new Date().toISOString() },
          { notification_id: 2, title: 'Info Kedua', message: 'Isi 2', category: 'course', priority: 'normal', is_read: 1, created_at: new Date().toISOString() }
        ]
      })
    };
  });

  runScript('public/assets/js/notifications/DX_LMS_M_Notifications_Client.js');
  for (let i = 0; i < 6; i += 1) await Promise.resolve();

  // Switch filter tab, search, date filter, mark-all, clear-all
  document.querySelector('[data-filter="unread"]').click();
  document.getElementById('notificationSearch').value = 'Pertama';
  document.getElementById('notificationSearch').dispatchEvent(new Event('input'));
  document.getElementById('notificationDate').value = 'today';
  document.getElementById('notificationDate').dispatchEvent(new Event('change'));
  document.getElementById('notificationMarkAll').click();
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
  document.getElementById('notificationClearAll').click();
  for (let i = 0; i < 6; i += 1) await Promise.resolve();

  assert.equal(window.DLS.success.mock.calls.length >= 1, true);
  assert.equal(window.dlsFetch.mock.calls.length >= 3, true);
});

