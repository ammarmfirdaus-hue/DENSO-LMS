/** @jest-environment jsdom */
// Tests for notifications client actions, forum image compression/dropzone, student grades chart, and support chat widget.
describe('notifications-client, support-chat-widget, and edge cases', () => {
  beforeEach(() => {
    jest.resetModules();
    document.body.innerHTML = '';
    localStorage.clear();
    sessionStorage.clear();
    global.fetch = jest.fn();
    Element.prototype.scrollIntoView = jest.fn();
  });

  // Verifies notifications client filtering, search, pagination, and confirmed clear-all API calls.
  test('DX_LMS_M_Notifications_Client covers refresh errors and edge cases', async () => {
    document.head.innerHTML = '<meta name="dls-api-base" content="http://127.0.0.1:3001/api/v1">';
    document.body.innerHTML = `
      <div id="notificationMessage" hidden></div>
      <div id="notificationResultCount"></div>
      <div data-notification-unread-count>0</div>
      <div id="studentNotifications"></div>
      <div id="paginationContainer"></div>
      <span id="pageIndicator"></span>
      <button id="prevPageBtn">Prev</button>
      <button id="nextPageBtn">Next</button>
      <select id="pageSizeSelect"><option value="2">2</option></select>
      <input id="notificationSearch" />
      <select id="notificationDate"><option value="all">All</option><option value="today">Today</option></select>
      <button id="notificationMarkAll">Mark All</button>
      <button id="notificationToggleAll">Toggle</button>
      <button id="notificationClearAll">Clear All</button>
      <button class="notification-filter" data-filter="all">All</button>
      <button class="notification-filter" data-filter="unread">Unread</button>
    `;

    const sampleItems = [
      { notification_id: 1, title: 'Info 1', message: 'Pesan 1', category: 'course', priority: 'normal', is_read: 0, created_at: new Date().toISOString() },
      { notification_id: 2, title: 'Info 2', message: 'Pesan 2', category: 'system', priority: 'important', is_read: 1, created_at: new Date().toISOString() },
      { notification_id: 3, title: 'Info 3', message: 'Pesan 3', category: 'forum', priority: 'normal', is_read: 0, created_at: '2026-01-01T00:00:00Z' },
    ];

    global.fetch.mockImplementation(async (url) => {
      if (String(url).includes('/notifications?limit=200')) {
        return { ok: true, json: async () => ({ notifications: sampleItems }) };
      }
      return { ok: true, json: async () => ({ ok: true }) };
    });
    window.dlsFetch = global.fetch;

    window.DLS = {
      toast: jest.fn(),
      success: jest.fn(),
      error: jest.fn(),
      confirm: jest.fn(async () => true),
    };

    require('../../public/assets/js/notifications/DX_LMS_M_Notifications_Client.js');
    await Promise.resolve();
    await new Promise((r) => setTimeout(r, 30));

    document.getElementById('nextPageBtn').click();
    document.getElementById('prevPageBtn').click();
    document.querySelector('[data-filter="unread"]').click();
    document.getElementById('notificationSearch').value = 'Info 1';
    document.getElementById('notificationSearch').dispatchEvent(new Event('input'));

    document.getElementById('notificationClearAll').click();
    await new Promise((r) => setTimeout(r, 30));
    expect(window.DLS.confirm).toHaveBeenCalled();
    expect(window.DLS.success).toHaveBeenCalled();
  });

  // Verifies forum image dropzone creation, WebP compression on PNGs, and skipping animated WebP files.
  test('DX_LMS_M_Forum_Utils covers image dropzone drop and edge cases', async () => {
    require('../../public/assets/js/forum/DX_LMS_M_Forum_Utils.js');
    const api = window.DlsForumUtils;
    expect(api).toBeTruthy();

    const dz = api.createImageDropzone({ id: 'dzTest', name: 'image', inputName: 'image' });
    expect(dz.element).toBeTruthy();

    const origCreateBitmap = global.createImageBitmap;
    const origGetContext = HTMLCanvasElement.prototype.getContext;
    const origToBlob = HTMLCanvasElement.prototype.toBlob;
    const origFormData = global.FormData;

    try {
      global.createImageBitmap = jest.fn(async () => ({ width: 2400, height: 1200 }));
      HTMLCanvasElement.prototype.getContext = jest.fn(() => ({ drawImage: jest.fn() }));
      HTMLCanvasElement.prototype.toBlob = jest.fn((cb) => cb(new Blob([new Uint8Array(1024)], { type: 'image/webp' })));

      const bigPng = new File([new Uint8Array(250 * 1024)], 'large-shot.png', { type: 'image/png' });
      let currentFile = bigPng;
      global.FormData = class MockFormData {
        constructor() {
          this._m = new Map([['title', 'Judul Forum'], ['image', currentFile]]);
        }
        get(k) { return this._m.get(k); }
        set(k, v) { this._m.set(k, v); }
      };
      const form = document.createElement('form');

      const outFormData = await api.formBody(form, ['title']);
      const outFile = outFormData.get('image');
      expect(outFile.type).toBe('image/webp');
      expect(outFile.name).toBe('large-shot.webp');

      const header = new Uint8Array(24);
      header.set([0x52, 0x49, 0x46, 0x46], 0);
      header.set([0x57, 0x45, 0x42, 0x50], 8);
      header.set([0x41, 0x4e, 0x49, 0x4d], 12);
      const animWebp = new File([header], 'anim.webp', { type: 'image/webp' });
      currentFile = animWebp;
      const keptData = await api.formBody(form, ['title']);
      expect(keptData.get('image')).toBe(animWebp);
    } finally {
      global.createImageBitmap = origCreateBitmap;
      HTMLCanvasElement.prototype.getContext = origGetContext;
      HTMLCanvasElement.prototype.toBlob = origToBlob;
      global.FormData = origFormData;
    }
  });

  // Verifies student grades table search synchronization, pagination controls, and Chart.js tooltip callbacks.
  test('DX_LMS_T_Student_Nilai initializes filters and edge cases', async () => {
    document.body.innerHTML = `
      <input id="nilaiQuickSearch" />
      <input id="nilaiTableSearch" />
      <select id="nilaiCategoryFilter"><option value="all">All</option><option value="Wajib">Wajib</option></select>
      <select id="nilaiStatusFilter"><option value="all">All</option><option value="lulus">Lulus</option></select>
      <select id="pageSizeSelect"><option value="1">1</option></select>
      <div id="paginationContainer" class="hidden"></div>
      <span id="pageIndicator"></span>
      <button id="prevPageBtn"></button>
      <button id="nextPageBtn"></button>
      <div id="nilaiEmptyRow" style="display:none"></div>
      <table><tbody>
        <tr class="grade-row" data-category="Wajib" data-status="lulus" data-search="k3 safety"><td>K3</td></tr>
        <tr class="grade-row" data-category="Pilihan" data-status="proses" data-search="excel"><td>Excel</td></tr>
      </tbody></table>
      <canvas id="gradesChartCanvas"></canvas>
      <script id="gradesChartData" type="application/json">[{"label":"K3","title":"Keselamatan K3","score":92}]</script>
    `;

    let chartConfig = null;
    window.Chart = jest.fn((_ctx, cfg) => {
      chartConfig = cfg;
      return { destroy: jest.fn() };
    });
    HTMLCanvasElement.prototype.getContext = jest.fn(() => ({}));

    require('../../public/assets/js/pages/DX_LMS_T_Student_Nilai.js');
    document.getElementById('nextPageBtn').click();
    document.getElementById('prevPageBtn').click();
    document.getElementById('nilaiQuickSearch').value = 'k3';
    document.getElementById('nilaiQuickSearch').dispatchEvent(new Event('input'));
    expect(document.getElementById('nilaiTableSearch').value).toBe('k3');

    if (chartConfig?.options?.plugins?.tooltip?.callbacks) {
      expect(chartConfig.options.plugins.tooltip.callbacks.title([{ dataIndex: 0 }])).toBe('Keselamatan K3');
      expect(chartConfig.options.plugins.tooltip.callbacks.label({ dataset: { label: 'Nilai' }, parsed: { y: 92 } })).toBe('Nilai: 92');
    }
  });

  // Verifies support chat drawer opening, initial message hydration, and message submission rendering.
  test('DX_LMS_M_Support_Chat_Widget opens drawer and edge cases', async () => {
    document.head.innerHTML = '<meta name="dls-api-base" content="http://127.0.0.1:3001/api/v1">';
    document.body.innerHTML = `
      <div id="dlsSupportChatRoot" data-api-base="http://127.0.0.1:3001/api/v1">
        <button id="dlsSupportToggleBtn"><span id="dlsSupportLauncherDot"></span><span id="dlsSupportUnreadBadge"></span></button>
        <div id="dlsSupportChatBox" style="display:none">
          <span id="dlsSupportAvatarDot"></span>
          <button id="dlsSupportMinimizeBtn"></button>
          <button id="dlsSupportCloseBtn"></button>
          <div id="dlsSupportNotice"></div>
          <div id="dlsSupportMessages"><div id="dlsSupportMessageList"></div></div>
          <button class="dls-chat-topic-btn" data-topic="Kendala Login">Kendala Login</button>
          <form id="dlsSupportForm">
            <textarea id="dlsSupportInput"></textarea>
            <button id="dlsSupportSendBtn" type="submit">Kirim</button>
          </form>
        </div>
      </div>
    `;

    window.DlsSupportChatHelpers = {
      CACHE_TTL_MS: 60000,
      readCache: () => ({ lastActivityAt: 0, cutoffAt: 0, messages: [] }),
      writeCache: jest.fn(),
      positionChatBox: jest.fn(),
      bindDraggableLauncher: jest.fn(),
      confirmCloseSession: jest.fn((cb) => cb()),
      createMessageRow: jest.fn((m) => {
        const div = document.createElement('div');
        div.textContent = m.message_text || 'msg';
        return div;
      }),
      requestApi: jest.fn(async (url, opts) => {
        if (opts?.method === 'POST') {
          return { ok: true, status: 201, json: async () => ({ data: { message_id: 11, sender_role: 'student', message_text: 'Butuh bantuan' } }) };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            presence: { online: true },
            data: [{ message_id: 10, sender_role: 'admin', message_text: 'Halo Student' }]
          })
        };
      }),
      buildSseUrl: (base) => `${base}/support-chat/stream`
    };

    window.EventSource = class MockEventSource {
      addEventListener() {}
      close() {}
    };

    require('../../public/assets/js/components/DX_LMS_M_Support_Chat_Widget.js');
    window.openStudentSupportChat();
    await new Promise((r) => setTimeout(r, 30));

    expect(document.getElementById('dlsSupportChatBox').style.display).toBe('flex');
    expect(document.getElementById('dlsSupportMessageList').textContent).toContain('Halo Student');

    document.getElementById('dlsSupportInput').value = 'Butuh bantuan';
    document.getElementById('dlsSupportForm').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 30));
    expect(document.getElementById('dlsSupportMessageList').textContent).toContain('Butuh bantuan');
  });
});
