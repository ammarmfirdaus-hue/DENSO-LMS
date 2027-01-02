// Unit tests for DX_LMS_M_Course_Detail.js session search init and assessment warning modal.

function loadCourseDetailEnv({ withSwal = true, locale = 'id', confirmResult = true } = {}) {
  const listeners = {};
  const mockLocation = { href: 'https://student.test/?route=/student/course/detail' };
  const makeLink = (attrs) => ({
    dataset: {
      evalType: attrs.evalType || '',
      maxWarnings: attrs.maxWarnings !== undefined ? String(attrs.maxWarnings) : '',
    },
    getAttribute: (k) => (k === 'href' ? attrs.href || null : null),
  });
  const doc = {
    readyState: 'complete',
    addEventListener: jest.fn((evt, cb) => {
      listeners[evt] = cb;
    }),
  };
  const win = {
    location: mockLocation,
    dlsInitSessionList: jest.fn(),
    DLS_I18N: { locale },
    confirm: jest.fn(() => confirmResult),
  };
  if (withSwal) {
    win.Swal = { fire: jest.fn(() => Promise.resolve({ isConfirmed: confirmResult })) };
  }
  globalThis.document = doc;
  globalThis.window = win;
  jest.resetModules();
  require('../../public/assets/js/pages/DX_LMS_M_Course_Detail.js');
  return {
    win,
    doc,
    mockLocation,
    clickLink(attrs) {
      const link = makeLink(attrs);
      const evt = {
        preventDefault: jest.fn(),
        target: { closest: () => link },
      };
      listeners.click(evt);
      return evt;
    },
  };
}

describe('DX_LMS_M_Course_Detail', () => {
  afterEach(() => {
    delete globalThis.window;
    delete globalThis.document;
  });

  test('initializes session list and handles SweetAlert modal in ID and EN modes', async () => {
    const env = loadCourseDetailEnv({ withSwal: true, locale: 'id', confirmResult: true });
    expect(env.win.dlsInitSessionList).toHaveBeenCalledWith(
      expect.objectContaining({ searchId: 'courseMaterialSearch', cardSelector: '.course-session-card' })
    );

    env.clickLink({
      href: 'https://student.test/?route=/student/quiz&id=1',
      evalType: 'Post Test',
      maxWarnings: 2,
    });
    await Promise.resolve();
    expect(env.win.Swal.fire).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Perhatian Sebelum Memulai Post Test' })
    );
    expect(env.mockLocation.href).toBe('https://student.test/?route=/student/quiz&id=1');

    env.win.DLS_I18N.locale = 'en';
    env.win.Swal.fire.mockResolvedValueOnce({ isConfirmed: false });
    env.clickLink({
      href: 'https://student.test/?route=/student/quiz&id=2',
      maxWarnings: 0,
    });
    await Promise.resolve();
    expect(env.win.Swal.fire).toHaveBeenLastCalledWith(
      expect.objectContaining({
        title: 'Notice Before Starting Assessment',
        html: expect.stringContaining('Zero warning tolerance'),
      })
    );
    expect(env.mockLocation.href).toBe('https://student.test/?route=/student/quiz&id=1');

    // Link without href is safely ignored
    const prev = env.win.Swal.fire.mock.calls.length;
    env.clickLink({ evalType: 'Pretest' });
    expect(env.win.Swal.fire).toHaveBeenCalledTimes(prev);
  });

  test('falls back to window.confirm when SweetAlert2 is unavailable', () => {
    const env = loadCourseDetailEnv({ withSwal: false, locale: 'id', confirmResult: true });
    env.clickLink({
      href: 'https://student.test/?route=/student/quiz&id=3',
      evalType: 'Post Test',
      maxWarnings: 3,
    });
    expect(env.win.confirm).toHaveBeenCalledWith(expect.stringContaining('Post Test'));
    expect(env.mockLocation.href).toBe('https://student.test/?route=/student/quiz&id=3');

    env.win.DLS_I18N.locale = 'en';
    env.win.confirm.mockReturnValueOnce(false);
    env.clickLink({
      href: 'https://student.test/?route=/student/quiz&id=4',
      maxWarnings: 0,
    });
    expect(env.win.confirm).toHaveBeenLastCalledWith(expect.stringContaining('can only be taken once'));
  });
});
