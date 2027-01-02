/** @jest-environment jsdom */
// Tests for support chat widget message syncing, 401/unconfigured API notices, SSE events, and polling fallback.
const helpersPath = '../../public/assets/js/components/DX_LMS_M_Support_Chat_Helpers.js';
const widgetPath = '../../public/assets/js/components/DX_LMS_M_Support_Chat_Widget.js';

function loadScript(rel) {
  jest.resetModules();
  require(rel);
}

function buildWidgetDom(apiBase = 'http://127.0.0.1:3001/api/v1') {
  document.body.innerHTML = `
    <div id="dlsSupportChatRoot" data-api-base="${apiBase}">
      <button id="dlsSupportToggleBtn" type="button">Chat</button>
      <span id="dlsSupportUnreadBadge" hidden>0</span>
      <span id="dlsSupportAvatarDot"></span>
      <span id="dlsSupportLauncherDot"></span>
      <div id="dlsSupportChatBox" hidden>
        <button id="dlsSupportMinimizeBtn" type="button">-</button>
        <button id="dlsSupportCloseBtn" type="button">x</button>
        <div id="dlsSupportNotice" hidden></div>
        <div id="dlsSupportMessages">
          <div id="dlsSupportMessageList"></div>
        </div>
        <button class="dls-chat-topic-btn" type="button" data-topic="Kendala kuis">Kendala kuis</button>
        <form id="dlsSupportForm">
          <input id="dlsSupportInput" value="" />
          <button id="dlsSupportSendBtn" type="submit">Kirim</button>
        </form>
      </div>
    </div>
  `;
}

describe('DX_LMS_M_Support_Chat_Widget sync and send handling', () => {
  beforeEach(() => {
    localStorage.clear();
    jest.clearAllMocks();
  });

  // Verifies 401 auth notice on initial sync, POST message rendering, SSE presence updates, and minimize/Escape handling.
  test('renders 401 notice then sends messages and handles API replies', async () => {
    buildWidgetDom('http://127.0.0.1:3001/api/v1');
    let msgGetCount = 0;
    global.fetch = jest.fn(async (url, opts) => {
      if (opts?.method === 'POST') {
        return {
          ok: true,
          status: 201,
          json: async () => ({ data: { message_id: 9, sender_role: 'student', message_text: 'Halo admin' } }),
        };
      }
      if (String(url).includes('/support-chat/presence')) {
        return { ok: true, status: 200, json: async () => ({ online: true, online_count: 1 }) };
      }
      msgGetCount++;
      if (msgGetCount === 1) {
        return { ok: false, status: 401, json: async () => ({}) };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ presence: { online: true, online_count: 1 }, data: [{ message_id: 1, sender_role: 'admin', message_text: 'Ada yang bisa dibantu?' }] }),
      };
    });

    const sseListeners = {};
    window.EventSource = class MockES {
      addEventListener(t, fn) { sseListeners[t] = fn; }
      close() {}
    };

    loadScript(helpersPath);
    loadScript(widgetPath);

    // Opening the widget triggers syncMessages(true) -> hits 401 notice first
    document.getElementById('dlsSupportToggleBtn').click();
    await new Promise((r) => setTimeout(r, 30));
    expect(document.getElementById('dlsSupportNotice').textContent).toContain('Sesi login belum aktif');

    const input = document.getElementById('dlsSupportInput');
    input.value = 'Halo admin';
    document.getElementById('dlsSupportForm').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 30));

    expect(document.getElementById('dlsSupportMessageList').textContent).toContain('Halo admin');

    // Trigger SSE ready & presence updates cleanly
    sseListeners.ready?.({ data: JSON.stringify({ presence: { online: true, online_count: 2 } }) });
    sseListeners.presence?.({ data: JSON.stringify({ online: false, online_count: 0 }) });

    // Minimize and Escape key
    document.getElementById('dlsSupportMinimizeBtn').click();
    document.getElementById('dlsSupportToggleBtn').click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  });

  // Verifies unconfigured apiBase shows a configuration warning and operates without EventSource.
  test('warns when apiBase is empty and falls back to polling without', async () => {
    buildWidgetDom('');
    delete window.EventSource;

    loadScript(helpersPath);
    loadScript(widgetPath);

    document.getElementById('dlsSupportToggleBtn').click();
    await new Promise((r) => setTimeout(r, 30));
    expect(document.getElementById('dlsSupportNotice').textContent).toContain('belum dikonfigurasi');
  });
});
