// Tests for form draft persistence exclusions, TTL expiration, dynamic restoration, and reset/submit cleanup.
import { jest, test, describe, expect } from '@jest/globals';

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
  globalThis.KeyboardEvent = win.KeyboardEvent;
  globalThis.MutationObserver = win.MutationObserver;
  globalThis.getComputedStyle = win.getComputedStyle.bind(win);
  Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true, writable: true });
  return win;
}

describe('DX_LMS_M_Form_Persist.js lifecycle, exclusions, and edge cases', () => {
  // Verifies persistence is skipped on login routes and stale edit or profile drafts are purged on load.
  test('skips non-persist login route and purges stale edit/profile drafts', () => {
    const dom = new JSDOM(`<!doctype html><html><body>
      <div id="editMaterialModal" role="dialog" aria-labelledby="dlgTitle">
        <h2 id="dlgTitle">Edit Materi</h2>
        <form data-persist-form="true"><input id="editInput" name="title" type="text" /></form>
      </div>
    </body></html>`, { url: 'http://127.0.0.1:8082/?route=/login' });
    const win = attachDom(dom);

    win.localStorage.setItem('dls_sp_form_v1:modal:edit::x', JSON.stringify({ v: 'old', at: Date.now() }));
    win.localStorage.setItem('dls_sp_form_v1:/profil/detail::bio', JSON.stringify({ v: 'secret', at: Date.now() }));
    win.localStorage.setItem('dls_sp_form_v1:student_edit_profile::x', JSON.stringify({ v: 'old', at: Date.now() }));

    try {
      jest.resetModules();
      require('../../public/assets/js/utils/DX_LMS_M_Form_Persist.js');

      expect(win.localStorage.getItem('dls_sp_form_v1:modal:edit::x')).toBeNull();
      expect(win.localStorage.getItem('dls_sp_form_v1:/profil/detail::bio')).toBeNull();
      expect(win.localStorage.getItem('dls_sp_form_v1:student_edit_profile::x')).toBeNull();
      expect(win.document.getElementById('editInput').dataset.dlsPersistRestored).toBeUndefined();
    } finally {
      win.close();
    }
  });

  // Verifies expired drafts are evicted, dynamic inputs restore via observer, and reset/submit clear saved drafts.
  test('restores expired/dynamic fields and edge cases', async () => {
    const dom = new JSDOM(`<!doctype html><html><body>
      <div role="dialog" aria-labelledby="editDlgLabel">
        <h3 id="editDlgLabel">Ubah Topik</h3>
        <form data-persist-form="true"><input id="modalEditInput" type="text" /></form>
      </div>
      <form id="persistForm" data-persist-form="true">
        <textarea id="noteBox" name="notes"></textarea>
        <input id="agreeBox" type="checkbox" name="agree" />
        <input id="pwdBox" type="password" name="secret" />
        <input id="roBox" type="text" readonly value="locked" />
        <select id="topicSel" name="topic"><option value="a">A</option><option value="b">B</option></select>
      </form>
    </body></html>`, { url: 'http://127.0.0.1:8082/?route=/student/forum&id=DX-K3-001' });
    const win = attachDom(dom);
    win.CSS = { escape: (s) => String(s) };

    const scopePrefix = 'dls_sp_form_v1:route=/student/forum&id=DX-K3-001::';
    win.localStorage.setItem(`${scopePrefix}#noteBox`, JSON.stringify({ v: 'Expired Draft', at: 1 }));
    win.localStorage.setItem(`${scopePrefix}#agreeBox`, JSON.stringify({ v: 'on', c: true, isCheck: true, at: Date.now() }));
    win.localStorage.setItem(`${scopePrefix}#topicSel`, JSON.stringify({ v: 'missing', at: Date.now() }));
    win.localStorage.setItem(`${scopePrefix}#modalEditInput`, JSON.stringify({ v: 'ShouldIgnore', at: Date.now() }));

    try {
      jest.resetModules();
      require('../../public/assets/js/utils/DX_LMS_M_Form_Persist.js');

      // Expired note draft gets evicted cleanly; checkbox restored; invalid select option skipped; edit modal skipped
      expect(win.localStorage.getItem(`${scopePrefix}#noteBox`)).toBeNull();
      expect(win.document.getElementById('agreeBox').checked).toBe(true);
      expect(win.document.getElementById('topicSel').value).toBe('a');
      expect(win.document.getElementById('modalEditInput').value).toBe('');

      // Dynamically inserted field is restored automatically via MutationObserver
      const dynInput = win.document.createElement('input');
      dynInput.id = 'dynField';
      win.localStorage.setItem(`${scopePrefix}#dynField`, JSON.stringify({ v: 'DynVal', at: Date.now() }));
      win.document.getElementById('persistForm').appendChild(dynInput);
      await new Promise((r) => setTimeout(r, 90));
      expect(dynInput.value).toBe('DynVal');

      // Reset clears draft keys; submit also clears form drafts when valid
      win.document.getElementById('persistForm').dispatchEvent(new win.Event('reset', { bubbles: true }));
      expect(win.localStorage.getItem(`${scopePrefix}#agreeBox`)).toBeNull();

      win.localStorage.setItem(`${scopePrefix}#dynField`, JSON.stringify({ v: 'BeforeSubmit', at: Date.now() }));
      win.document.getElementById('persistForm').dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
      expect(win.localStorage.getItem(`${scopePrefix}#dynField`)).toBeNull();
    } finally {
      win.close();
    }
  });
});
