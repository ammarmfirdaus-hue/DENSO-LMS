// Tests for DLS dialog/toast helpers, dlsFetch network retry/SSO token layer, and student API hydration.
import { jest, test, expect } from '@jest/globals';
import assert from 'node:assert/strict';

const { JSDOM } = require('jsdom');

function attachDom(dom) {
  const win = dom.window;
  Object.defineProperty(win.document, 'readyState', { value: 'complete', writable: true, configurable: true });
  globalThis.window = win;
  globalThis.document = win.document;
  globalThis.localStorage = win.localStorage;
  globalThis.sessionStorage = win.sessionStorage;
  globalThis.HTMLElement = win.HTMLElement;
  globalThis.Element = win.Element;
  globalThis.Node = win.Node;
  globalThis.Event = win.Event;
  globalThis.CustomEvent = win.CustomEvent;
  globalThis.Headers = win.Headers;
  globalThis.AbortController = win.AbortController;
  globalThis.getComputedStyle = win.getComputedStyle.bind(win);
  Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true, writable: true });
  return win;
}

// Verifies light/dark SweetAlert dialogs, prompt input validation, toasts, loading states, and delayed Swal readiness.
test('DX_LMS_M_Helpers.js covers light/dark dialogs and edge cases', async () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://127.0.0.1:8082/' });
  const win = attachDom(dom);
  const swalCalls = [];
  let timerTriggered = false;
  const origSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (cb, ms) => {
    if (!timerTriggered && ms === 50) {
      timerTriggered = true;
      globalThis.Swal = win.Swal = {
        fire: async (opts) => {
          swalCalls.push(opts);
          if (opts.didOpen) opts.didOpen();
          if (opts.inputValidator) {
            expect(opts.inputValidator('')).toMatch(/kosong/i);
            expect(opts.inputValidator('Alasan')).toBeUndefined();
          }
          return { isConfirmed: !opts.title?.includes('Batal'), value: ' Isi prompt ' };
        },
        showLoading: jest.fn(),
        close: jest.fn()
      };
      cb();
      return 1;
    }
    return origSetTimeout(cb, ms);
  };

  try {
    let readyFired = false;
    win.addEventListener('DLSReady', () => { readyFired = true; });
    delete globalThis.Swal;
    jest.resetModules();
    require('../../public/assets/js/utils/DX_LMS_M_Helpers.js');
    assert.equal(readyFired, true);
    expect(win.DLS).toBeTruthy();

    // Light mode calls
    expect(await win.DLS.confirm({ danger: true })).toBe(true);
    await win.DLS.success('Ok', 'Saved', { timer: 1200, footer: 'ft' });
    await win.DLS.error('', '', { footer: 'f' });
    await win.DLS.warning('Warn', 'Msg');
    await win.DLS.info('Info', 'Body');
    expect(await win.DLS.prompt({ title: 'Isi', danger: true })).toBe('Isi prompt');
    expect(await win.DLS.prompt({ title: 'Batal' })).toBeNull();
    await win.DLS.toast('Halo toast', 'success');
    await win.DLS.loading();
    win.DLS.close();

    // Dark mode calls
    win.document.documentElement.classList.add('dark');
    expect(await win.DLS.confirm({})).toBe(true);
    await win.DLS.success();
    await win.DLS.error('Err', 'Fail');
    await win.DLS.warning();
    await win.DLS.info();
    await win.DLS.prompt({});
    await win.DLS.toast('Dark');
    await win.DLS.loading('Wait', 'Please');
    expect(swalCalls.length).toBeGreaterThanOrEqual(14);
  } finally {
    globalThis.setTimeout = origSetTimeout;
    delete globalThis.Swal;
    win.close();
  }
});

// Verifies cross-origin SSO token caching, GET retries on 503/network errors, timeouts, and caller aborts.
test('DX_LMS_M_Network.js handles cross-origin SSO token caching', async () => {
  const dom = new JSDOM('<!doctype html><html><head><meta name="dls-api-base" content="https://api.denso-test.local/api/v1"></head><body></body></html>', { url: 'http://127.0.0.1:8082/' });
  const win = attachDom(dom);
  let attempt = 0;
  globalThis.fetch = async (input, init = {}) => {
    const u = String(input);
    if (u.includes('resource=sso-token')) {
      return { ok: true, json: async () => ({ data: { token: 'sso-tok-123' } }) };
    }
    if (u.includes('/retry-status')) {
      attempt += 1;
      if (attempt < 2) return { status: 503, ok: false, body: { cancel: async () => {} } };
      return { status: 200, ok: true, headers: init.headers };
    }
    if (u.includes('/retry-network')) {
      throw new TypeError('Failed to fetch');
    }
    if (u.includes('/timeout')) {
      return new Promise((_res, rej) => {
        const fail = () => {
          const err = new Error('Aborted');
          err.name = 'AbortError';
          rej(err);
        };
        if (init.signal?.aborted) { fail(); return; }
        init.signal?.addEventListener('abort', fail);
      });
    }
    if (u.includes('/write-err')) {
      throw new TypeError('Post failed');
    }
    return { status: 200, ok: true };
  };

  try {
    jest.resetModules();
    require('../../public/assets/js/services/DX_LMS_M_Network.js');
    const tok = await win.dlsGetCrossOriginToken();
    assert.equal(tok, 'sso-tok-123');
    assert.equal(await win.dlsGetCrossOriginToken(), 'sso-tok-123');

    const resOk = await win.dlsFetch('https://api.denso-test.local/api/v1/retry-status', { method: 'GET', retries: 2 });
    assert.equal(resOk.status, 200);
    assert.equal(resOk.headers.get('Authorization'), 'Bearer sso-tok-123');

    await assert.rejects(win.dlsFetch('http://127.0.0.1:8082/retry-network', { method: 'GET', retries: 1 }), /Koneksi ke server LMS terputus/);
    await assert.rejects(win.dlsFetch('http://127.0.0.1:8082/timeout', { method: 'GET', retries: 0, timeoutMs: 25 }), /Server LMS tidak merespons/);
    await assert.rejects(win.dlsFetch('http://127.0.0.1:8082/write-err', { method: 'POST' }), /Koneksi ke server LMS terputus/);

    const externalAbort = new win.AbortController();
    externalAbort.abort(new Error('Cancelled by caller'));
    await assert.rejects(win.dlsFetch('http://127.0.0.1:8082/timeout', { signal: externalAbort.signal, retries: 0 }), /(Cancelled by caller|Aborted)/);
  } finally {
    delete globalThis.fetch;
    win.close();
  }
});

// Verifies dashboard stat hydration, course card rendering with image fallbacks, empty states, and non-JSON error alerts.
test('DX_LMS_M_Student_Api.js hydrates dashboard stats and edge cases', async () => {
  const dom = new JSDOM(`<!doctype html><html><body>
    <div data-student-dashboard data-student-courses>
      <span data-api-active-courses>0</span>
      <span data-api-completed-courses>0</span>
      <span data-api-total-courses>0</span>
      <div data-api-course-list></div>
      <div data-api-status hidden></div>
    </div>
  </body></html>`, { url: 'http://127.0.0.1:8082/' });
  const win = attachDom(dom);
  Object.defineProperty(win.document, 'readyState', { value: 'loading', writable: true, configurable: true });
  win.dlsFetch = async (url) => {
    const u = String(url);
    if (u.includes('resource=dashboard')) {
      return { ok: true, headers: new win.Headers({ 'content-type': 'application/json' }), json: async () => ({ data: { active_courses: 3, completed_courses: 2, total_courses: 5 } }) };
    }
    return {
      ok: true,
      headers: new win.Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        data: [
          { course_code: 'C1', title: 'Safety', category: 'Wajib', progress: 60, has_access: true, thumbnail: '/t1.webp' },
          { course_code: 'C2', title: 'Kaizen', category: 'Pilihan', progress: 0, has_access: false, access_status: 'pending' },
          { course_code: 'C3', title: 'ISO', category: 'Pilihan', progress: 0, has_access: false, access_status: 'rejected' },
          { course_code: 'C4', title: 'LOTO', category: 'Wajib', progress: 100, has_access: false }
        ]
      })
    };
  };

  try {
    jest.resetModules();
    require('../../public/assets/js/services/DX_LMS_M_Student_Api.js');
    win.document.dispatchEvent(new win.Event('DOMContentLoaded'));
    await new Promise((r) => setTimeout(r, 25));
    assert.equal(win.document.querySelector('[data-api-total-courses]').textContent, '5');
    assert.equal(win.document.querySelectorAll('.course-card').length, 4);
    win.document.querySelector('.course-card img').dispatchEvent(new win.Event('error'));

    // Empty courses + non-JSON error branch
    const list = win.document.querySelector('[data-api-course-list]');
    list.replaceChildren();
    win.dlsFetch = async (url) => String(url).includes('dashboard')
      ? { ok: true, headers: new win.Headers({ 'content-type': 'application/json' }), json: async () => ({ data: { active_courses: 0, completed_courses: 0, total_courses: 0 } }) }
      : { ok: true, headers: new win.Headers({ 'content-type': 'application/json' }), json: async () => ({ data: [] }) };
    win.document.dispatchEvent(new win.Event('DOMContentLoaded'));
    await new Promise((r) => setTimeout(r, 25));
    expect(list.textContent).toContain('Belum ada kursus');

    const errs = [];
    win.DLS = { error: (t, m) => errs.push([t, m]) };
    win.dlsFetch = async () => ({ ok: false, headers: new win.Headers({ 'content-type': 'text/html' }) });
    win.document.dispatchEvent(new win.Event('DOMContentLoaded'));
    await new Promise((r) => setTimeout(r, 25));
    assert.ok(errs.some((x) => String(x[1]).includes('bukan JSON')));
  } finally {
    win.close();
  }
});
