import React from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const GlobalFormPersistence = require('../../src/components/GlobalFormPersistence').default;

describe('GlobalFormPersistence edit exclusions, TTL cleanup, and edge cases', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  // Verifies ignores edit dialogs with aria-labelledby/headings and edge cases.
  test('ignores edit dialogs with aria-labelledby/headings and edge cases', async () => {
    const scope = '/courses';
    localStorage.setItem(`dls_rp_form_v1:${scope}::#expiredInput`, JSON.stringify({ v: 'old', at: 1 }));
    localStorage.setItem(
      `dls_rp_form_v1:${scope}::#chkOpt`,
      JSON.stringify({ v: 'on', c: true, isCheck: true, at: Date.now() })
    );
    localStorage.setItem(`dls_rp_form_v1:${scope}::#selOpt`, JSON.stringify({ v: 'opt2', at: Date.now() }));
    localStorage.setItem(`dls_rp_form_v1:${scope}::#badSel`, JSON.stringify({ v: 'nonexistent', at: Date.now() }));
    localStorage.setItem(`dls_rp_form_v1:${scope}::#editHeadingInput`, JSON.stringify({ v: 'SkipMe', at: Date.now() }));
    localStorage.setItem(
      `dls_rp_form_v1:${scope}::#editLabelledInput`,
      JSON.stringify({ v: 'SkipMe2', at: Date.now() })
    );

    render(
      <MemoryRouter initialEntries={['/courses']}>
        <GlobalFormPersistence />
        <div role="dialog">
          <h2>Ubah Materi</h2>
          <form data-persist-form="true">
            <input id="editHeadingInput" defaultValue="" />
          </form>
        </div>
        <div role="dialog" aria-labelledby="dlgEditHdr">
          <span id="dlgEditHdr">Perbarui Data</span>
          <form data-persist-form="true">
            <input id="editLabelledInput" defaultValue="" />
          </form>
        </div>
        <form id="persistForm" data-persist-form="true">
          <input id="expiredInput" defaultValue="" />
          <input id="chkOpt" type="checkbox" defaultChecked={false} />
          <select id="selOpt" defaultValue="opt1">
            <option value="opt1">1</option>
            <option value="opt2">2</option>
          </select>
          <select id="badSel" defaultValue="opt1">
            <option value="opt1">1</option>
          </select>
        </form>
      </MemoryRouter>
    );

    expect(localStorage.getItem(`dls_rp_form_v1:${scope}::#expiredInput`)).toBeNull();
    expect(document.getElementById('chkOpt').checked).toBe(true);
    expect(document.getElementById('selOpt').value).toBe('opt2');
    expect(document.getElementById('badSel').value).toBe('opt1');
    expect(document.getElementById('editHeadingInput').value).toBe('');
    expect(document.getElementById('editLabelledInput').value).toBe('');

    // Dynamic field restored automatically via MutationObserver
    localStorage.setItem(`dls_rp_form_v1:${scope}::#dynTxt`, JSON.stringify({ v: 'Restored', at: Date.now() }));
    const dyn = document.createElement('textarea');
    dyn.id = 'dynTxt';
    document.getElementById('persistForm').appendChild(dyn);
    await new Promise((r) => setTimeout(r, 90));
    expect(dyn.value).toBe('Restored');

    // Reset event clears form entries cleanly
    document.getElementById('persistForm').dispatchEvent(new Event('reset', { bubbles: true }));
    expect(localStorage.getItem(`dls_rp_form_v1:${scope}::#dynTxt`)).toBeNull();
  });
});
