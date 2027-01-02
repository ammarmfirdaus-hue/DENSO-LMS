/** @jest-environment jsdom */
// Unit tests for edit profile modal interactions, client-side validation, and API error handling.
const path = require('node:path');

const modalScript = path.resolve(__dirname, '../../public/assets/js/components/DX_LMS_M_Edit_Profile_Modal.js');

function mountModalDom() {
  document.documentElement.className = '';
  document.body.innerHTML = `
    <div id="dlsEditProfileModal" data-open="false">
      <button id="dlsEpCloseBtn" type="button">Close</button>
      <button id="dlsEpCancelBtn" type="button">Cancel</button>
      <button data-ep-tab="profile" data-active="true" type="button">Profile</button>
      <button data-ep-tab="work" data-active="false" type="button">Work</button>
      <div data-ep-panel="profile"></div>
      <div data-ep-panel="work" class="dls-ep-hidden"></div>
      <button id="dlsEpThemeToggle" type="button" aria-checked="false"></button>
      <span id="dlsEpThemeIcon">light_mode</span>
      <span id="dlsEpThemeIconWrap"></span>
      <span id="dlsEpThemeDesc"></span>
      <div id="dlsEpErrorBox" class="dls-ep-hidden"></div>
      <img id="dlsEpAvatarImg" class="dls-ep-hidden" />
      <span id="dlsEpAvatarFallback">DS</span>
      <form id="dlsEditProfileForm">
        <input id="dlsEpAvatarInput" type="file" />
        <input id="dlsEpFirstName" value="Dina" />
        <input id="dlsEpLastName" value="Student" />
        <input id="dlsEpEmail" value="dina@denso.test" />
        <input id="dlsEpPhoneCode" value="+62" />
        <input id="dlsEpPhoneLocal" value="081234" />
        <input id="dlsEpFullnameHidden" value="" />
        <input id="dlsEpPhoneHidden" value="" />
        <select id="dlsEpDepartment">
          <option value="">Pilih</option>
          <option value="IT" selected>IT</option>
          <option value="HRD">HRD</option>
        </select>
        <select id="dlsEpPosition">
          <option value="">Pilih</option>
          <option value="Staff" data-dept="IT" selected>Staff</option>
          <option value="HR" data-dept="HRD">HR</option>
        </select>
        <button id="dlsEpSubmitBtn" type="submit"><span id="dlsEpSubmitText">Simpan Perubahan</span></button>
      </form>
    </div>
  `;
}

describe('DX_LMS_M_Edit_Profile_Modal interactions and error branches', () => {
  beforeEach(() => {
    localStorage.clear();
    jest.clearAllMocks();
    delete window.dlsToggleTheme;
    delete window.Swal;
    mountModalDom();
  });

  // Verifies tab switching, fallback dark mode toggle, department-position filtering, validation messages, and fetch failure handling.
  test('switches tabs, toggles theme fallback, and edge cases', async () => {
    global.fetch = jest.fn()
      .mockResolvedValueOnce({ status: 422, json: async () => ({ ok: false, message: 'Email sudah dipakai' }) })
      .mockRejectedValueOnce(new Error('Network fail'));

    jest.resetModules();
    require(modalScript);

    const modal = document.getElementById('dlsEditProfileModal');
    window.dlsOpenEditProfileModal('work');
    expect(modal.getAttribute('data-open')).toBe('true');

    // Escape closes modal, backdrop click closes modal
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(modal.getAttribute('data-open')).toBe('false');
    window.dlsOpenEditProfileModal('profile');
    modal.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(modal.getAttribute('data-open')).toBe('false');

    // Fallback theme toggle when window.dlsToggleTheme absent
    window.dlsOpenEditProfileModal('profile');
    document.getElementById('dlsEpThemeToggle').click();
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('dls_theme')).toBe('dark');

    // Department change filters unselected position options
    document.getElementById('dlsEpPosition').value = '';
    const dept = document.getElementById('dlsEpDepartment');
    dept.value = 'HRD';
    dept.dispatchEvent(new Event('change'));
    expect(document.querySelector('#dlsEpPosition option[value="Staff"]').disabled).toBe(true);

    const form = document.getElementById('dlsEditProfileForm');
    const errorBox = document.getElementById('dlsEpErrorBox');

    // Missing fullname/email shows profile error
    document.getElementById('dlsEpEmail').value = '';
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(errorBox.textContent).toContain('Nama depan dan alamat email');

    // Missing department/position shows work error
    document.getElementById('dlsEpEmail').value = 'dina@denso.test';
    dept.value = '';
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(errorBox.textContent).toContain('Pilih Departemen');

    // Server error response shows server message
    dept.value = 'HRD';
    document.getElementById('dlsEpPosition').value = 'HR';
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 20));
    expect(errorBox.textContent).toContain('Email sudah dipakai');

    // Network rejection shows fallback connection error
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 20));
    expect(errorBox.textContent).toContain('gangguan koneksi');
  });
});
