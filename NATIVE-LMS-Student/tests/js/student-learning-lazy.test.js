/** @jest-environment jsdom */
// Tests for lazy image loading/caching, edit profile modal tabs/validation/submission, and learning reading timer.
describe('lazy-images, edit-profile-modal, and learning timer', () => {
  beforeEach(() => {
    jest.resetModules();
    document.body.innerHTML = '';
    sessionStorage.clear();
    localStorage.clear();
    global.fetch = jest.fn();
  });

  // Verifies IntersectionObserver image loading, session URL cache reuse, and error fallback element display.
  test('DX_LMS_M_Lazy_Images observes and loads images and edge cases', () => {
    jest.useFakeTimers();
    let ioCallback;
    global.IntersectionObserver = class {
      constructor(cb) { ioCallback = cb; }
      observe(el) { this._el = el; }
      unobserve() {}
    };

    document.body.innerHTML = `
      <div class="dls-lazy-host">
        <img id="img1" data-src="/uploads/cover1.jpg" />
      </div>
      <div class="dls-lazy-host">
        <img id="img2" data-src="/uploads/missing.jpg" data-fallback-next="1" data-fallback-display="block" />
        <div id="fallbackBox" class="hidden">Fallback</div>
      </div>
    `;

    require('../../public/assets/js/utils/DX_LMS_M_Lazy_Images.js');

    const img1 = document.getElementById('img1');
    const img2 = document.getElementById('img2');
    ioCallback([
      { isIntersecting: true, intersectionRatio: 1, target: img1 },
      { isIntersecting: true, intersectionRatio: 1, target: img2 }
    ]);

    img1.dispatchEvent(new Event('load'));
    expect(img1.dataset.dlsLazyState).toBe('loaded');
    jest.advanceTimersByTime(150);
    img2.dispatchEvent(new Event('error'));
    expect(img2.dataset.dlsLazyState).toBe('error');
    expect(document.getElementById('fallbackBox').style.display).toBe('block');
    jest.useRealTimers();

    // Second image with same cached URL loads immediately in fastCached mode
    const img3 = document.createElement('img');
    img3.setAttribute('data-src', '/uploads/cover1.jpg');
    document.body.appendChild(img3);
    window.DLS_LAZY_IMG.observe(document.body);
    expect(img3.getAttribute('src')).toBe('/uploads/cover1.jpg');
  });

  // Verifies modal tab switching, dark theme toggle, department-filtered positions, validation error display, and AJAX submission.
  test('DX_LMS_M_Edit_Profile_Modal handles tabs and edge cases', async () => {
    document.body.innerHTML = `
      <div id="dlsEditProfileModal" data-open="false">
        <button data-ep-tab="profile">Profile</button>
        <button data-ep-tab="work">Work</button>
        <div data-ep-panel="profile"></div>
        <div data-ep-panel="work" class="dls-ep-hidden"></div>
        <button id="dlsEpCloseBtn">Close</button>
        <button id="dlsEpCancelBtn">Cancel</button>
        <button id="dlsEpThemeToggle"><span id="dlsEpThemeIconWrap"><span id="dlsEpThemeIcon"></span></span><span id="dlsEpThemeDesc"></span></button>
        <div id="dlsEpErrorBox" class="dls-ep-hidden"></div>
        <img id="dlsEpAvatarImg" class="dls-ep-hidden" />
        <div id="dlsEpAvatarFallback">ST</div>
        <form id="dlsEditProfileForm">
          <input id="dlsEpFirstName" value="Andi" />
          <input id="dlsEpLastName" value="Putra" />
          <input id="dlsEpEmail" value="andi@denso.co.id" />
          <input id="dlsEpPhoneCode" value="+62" />
          <input id="dlsEpPhoneLocal" value="08123456" />
          <input id="dlsEpFullnameHidden" />
          <input id="dlsEpPhoneHidden" />
          <input id="dlsEpAvatarInput" type="file" />
          <select id="dlsEpDepartment">
            <option value="">Semua</option>
            <option value="IT">IT</option>
          </select>
          <select id="dlsEpPosition">
            <option value="">Pilih</option>
            <option value="Staff" data-dept="IT">Staff</option>
            <option value="Operator" data-dept="Produksi">Operator</option>
          </select>
          <button id="dlsEpSubmitBtn" type="submit"><span id="dlsEpSubmitText">Simpan Perubahan</span></button>
        </form>
      </div>
    `;

    require('../../public/assets/js/components/DX_LMS_M_Edit_Profile_Modal.js');
    window.dlsOpenEditProfileModal('profile');
    expect(document.getElementById('dlsEditProfileModal').getAttribute('data-open')).toBe('true');

    document.getElementById('dlsEpThemeToggle').click();
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    // Missing department/position switches to work tab and shows error
    document.getElementById('dlsEpDepartment').value = '';
    document.getElementById('dlsEpPosition').value = '';
    document.getElementById('dlsEditProfileForm').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(document.getElementById('dlsEpErrorBox').textContent).toContain('Pilih Departemen');

    // Valid submit triggers fetch
    document.getElementById('dlsEpDepartment').value = 'IT';
    document.getElementById('dlsEpDepartment').dispatchEvent(new Event('change'));
    document.getElementById('dlsEpPosition').value = 'Staff';

    global.fetch.mockResolvedValueOnce({
      status: 200,
      json: async () => ({ ok: true, message: 'Tersimpan' })
    });
    window.Swal = { fire: jest.fn(() => Promise.resolve()) };

    document.getElementById('dlsEditProfileForm').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await Promise.resolve();
    await Promise.resolve();
    expect(global.fetch).toHaveBeenCalledWith(
      '?route=/student/profil/detail',
      expect.objectContaining({ method: 'POST' })
    );
    window.dlsCloseEditProfileModal();
    expect(document.getElementById('dlsEditProfileModal').getAttribute('data-open')).toBe('false');
  });

  // Verifies completed toast notification, active reading countdown advancement, and evaluation start confirmation modal.
  test('DX_LMS_T_Student_Learning runs active reading timer and eval gate', () => {
    jest.useFakeTimers();
    document.body.innerHTML = `
      <div id="learningProgressSummary"></div>
      <div id="dlsReadingTimerBadge">0/5s</div>
      <div id="dlsReadingTimerHint"></div>
      <form id="markCompleteForm">
        <button id="markCompleteBtn" type="submit"><span id="markCompleteLabel"></span></button>
      </form>
      <a href="/student/quiz?id=1" data-eval-start-link="true" data-eval-type="Post Test" data-max-warnings="3">Mulai</a>
    `;

    global.navigator.sendBeacon = jest.fn(() => true);
    window.DLS = {
      success: jest.fn(),
      error: jest.fn(),
      confirm: jest.fn(() => Promise.resolve(true))
    };
    window.Swal = {
      fire: jest.fn(() => Promise.resolve({ isConfirmed: false }))
    };

    const configScript = document.createElement('script');
    configScript.id = 'dlsLearningConfig';
    configScript.type = 'application/json';
    configScript.textContent = JSON.stringify({
      courseId: 1,
      materialId: 10,
      isCompleted: false,
      requiredSeconds: 4,
      initialElapsedSeconds: 0,
      csrfToken: 'csrf-learn',
      heartbeatUrl: '?route=/student/materi/heartbeat',
      completedToast: true
    });
    document.body.appendChild(configScript);

    require('../../public/assets/js/pages/DX_LMS_T_Student_Learning.js');
    expect(window.DLS.success).toHaveBeenCalled();

    jest.advanceTimersByTime(5000);
    document.querySelector('[data-eval-start-link="true"]').click();
    expect(window.Swal.fire).toHaveBeenCalled();
    jest.useRealTimers();
  });
});
