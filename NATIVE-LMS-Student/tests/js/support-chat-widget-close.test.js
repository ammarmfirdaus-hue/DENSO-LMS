/** @jest-environment jsdom */
// Tests for support chat widget close confirmation, Escape/outside-click dismissal, and 6-hour cache expiry.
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
      <div id="dlsSupportChatBox" style="display:none">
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
    <div id="outsideArea">Outside</div>
  `;
}

describe('DX_LMS_M_Support_Chat_Widget close, topics, and expiry timers', () => {
  beforeEach(() => {
    localStorage.clear();
    jest.clearAllMocks();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  // Verifies immediate close on empty chat, Escape/outside/minimize dismissal, and confirmation reset when drafts or errors exist.
  test('closes immediately when empty and edge cases', async () => {
    buildWidgetDom('http://127.0.0.1:3001/api/v1');
    const confirmMock = jest.fn((onYes) => onYes());

    global.fetch = jest.fn(async (_url, opts) => {
      if (opts?.method === 'POST') {
        return { ok: false, status: 500, json: async () => ({ error: { message: 'Server sibuk' } }) };
      }
      return { ok: true, status: 200, json: async () => ({ online: false, data: [] }) };
    });

    loadScript(helpersPath);
    window.DlsSupportChatHelpers.confirmCloseSession = confirmMock;
    loadScript(widgetPath);

    const chatBox = document.getElementById('dlsSupportChatBox');
    const toggleBtn = document.getElementById('dlsSupportToggleBtn');
    const closeBtn = document.getElementById('dlsSupportCloseBtn');
    const minBtn = document.getElementById('dlsSupportMinimizeBtn');

    // Open then Escape closes
    toggleBtn.click();
    expect(chatBox.style.display).not.toBe('none');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    jest.advanceTimersByTime(300);
    expect(chatBox.style.display).toBe('none');

    // Open, outside click closes; minimize button closes
    toggleBtn.click();
    document.getElementById('outsideArea').click();
    jest.advanceTimersByTime(300);
    expect(chatBox.style.display).toBe('none');
    toggleBtn.click();
    minBtn.click();
    jest.advanceTimersByTime(300);
    expect(chatBox.style.display).toBe('none');

    // Close with empty chat closes without confirm
    toggleBtn.click();
    closeBtn.click();
    expect(confirmMock).not.toHaveBeenCalled();

    // Reopen, trigger error send via topic click, then close with unsent input -> confirms and resets
    toggleBtn.click();
    document.querySelector('.dls-chat-topic-btn').click();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(document.getElementById('dlsSupportNotice').textContent).toContain('Server sibuk');

    const input = document.getElementById('dlsSupportInput');
    input.value = 'Belum terkirim';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    closeBtn.click();
    jest.advanceTimersByTime(300);
    expect(confirmMock).toHaveBeenCalledTimes(1);
    expect(input.value).toBe('');
    expect(chatBox.style.display).toBe('none');
  });

  // Verifies 15s interval clears expired 6-hour cache and offline send failures render a disconnect notice.
  test('expires stale 6-hour chat cache on periodic timer tick and handles', async () => {
    buildWidgetDom('http://127.0.0.1:3001/api/v1');
    const staleAt = Date.now() - (6 * 60 * 60 * 1000 + 2000);
    localStorage.setItem(
      'dls_student_support_chat_v1',
      JSON.stringify({
        cutoffAt: 0,
        lastActivityAt: staleAt,
        messages: [{ message_id: 77, sender_role: 'student', message_text: 'Pesan lama', created_at: new Date(staleAt).toISOString() }],
      })
    );

    global.fetch = jest.fn(async () => {
      throw new Error('Network offline');
    });

    loadScript(helpersPath);
    loadScript(widgetPath);

    // Periodic 15s timer cleans expired session cache
    jest.advanceTimersByTime(16000);
    expect(document.getElementById('dlsSupportMessageList').children).toHaveLength(0);

    // Submit while network throws -> shows offline notice
    const input = document.getElementById('dlsSupportInput');
    input.value = 'Test offline';
    document.getElementById('dlsSupportForm').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(document.getElementById('dlsSupportNotice').textContent).toContain('Koneksi terputus');
  });
});
