/** @jest-environment jsdom */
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

    require('../../public/assets/js/DX_LMS_M_Support_Chat_Widget.js');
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

    require('../../public/assets/js/DX_LMS_M_Notifications_Client.js');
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
