/** @jest-environment jsdom */
// Tests for quiz proctoring focus/visibility watchdogs, countdown expiration, and exit confirmation.
const path = require('node:path');

const proctorScript = path.resolve(__dirname, '../../public/assets/js/pages/exambro/DX_LMS_T_Quiz_Proctoring.js');

describe('DX_LMS_T_Quiz_Proctoring focus, visibility, and edge cases', () => {
  beforeEach(() => {
    localStorage.clear();
    jest.clearAllMocks();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  // Verifies countdown expiration callback, focus watchdog auto-submit escalation, exit confirmation cancellation, and visibility/file-picker events.
  test('runs countdown expiry and edge cases', async () => {
    const futureSec = Math.floor(Date.now() / 1000) + 5;
    document.body.innerHTML = `
      <div id="examCountdownPill" data-expires="${futureSec}">
        <span id="examCountdownText">00:05</span>
      </div>
      <span id="examViolationMeta">0 / 2</span>
      <a id="examBackLink" href="/?route=/student">Kembali</a>
      <form id="courseQuizForm" action="/?route=/student/quiz" method="POST">
        <input type="hidden" name="_csrf" value="csrf-99" />
        <input id="autoSubmitFlag" type="hidden" name="auto_submit" value="0" />
        <input type="text" required value="" />
        <input id="ansFileInput" type="file" />
      </form>
    `;

    const form = document.getElementById('courseQuizForm');
    form.submit = jest.fn(() => {
      throw new Error('jsdom submit blocked');
    });

    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({ ok: true, violation_count: 5, must_auto_submit: true })
    }));

    let hiddenFlag = false;
    const hasFocusFlag = false;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hiddenFlag });
    document.hasFocus = jest.fn(() => hasFocusFlag);
    window.Swal = { fire: jest.fn(async () => ({ isConfirmed: false })) };

    jest.resetModules();
    require(proctorScript);

    const onExpired = jest.fn();
    window.DlsQuizProctoring.initCountdown(onExpired);

    window.DlsQuizProctoring.initStrict(form, {
      examSessionToken: 'tok-exam-99',
      maxViolations: 2,
      serverViolationCount: 0,
      draftKey: 'dls_exam',
      evalLabel: 'Quiz Modul'
    });

    // Click backLink when Swal denies leave (covers cancelLeave)
    document.getElementById('examBackLink').click();
    await Promise.resolve();
    expect(window.Swal.fire).toHaveBeenCalled();

    // Advance 6s -> countdown expires & calls onExpired; focus_watchdog detects focus loss -> server returns must_auto_submit
    jest.advanceTimersByTime(6000);
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(onExpired).toHaveBeenCalled();
    expect(document.getElementById('autoSubmitFlag').value).toBe('1');
    expect(form.submit).toHaveBeenCalled();

    // Exercise file picker, visibility, blur, and focus handlers cleanly
    document.getElementById('ansFileInput').dispatchEvent(new Event('click'));
    document.getElementById('ansFileInput').dispatchEvent(new Event('change'));
    hiddenFlag = true;
    document.dispatchEvent(new Event('visibilitychange'));
    hiddenFlag = false;
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('blur'));
    window.dispatchEvent(new Event('focus'));
    jest.advanceTimersByTime(300);
  });
});
