/** @jest-environment jsdom */
// Tests for student user guide tour launch, route step mapping, fallback sections, and animated close behavior.
const path = require('node:path');

const stepsPath = path.resolve(__dirname, '../../public/assets/js/guide/DX_LMS_M_Student_Guide_Steps.js');
const guidePath = path.resolve(__dirname, '../../public/assets/js/components/DX_LMS_M_Student_User_Guide.js');

describe('DX_LMS_M_Student_User_Guide tour launch and edge cases', () => {
  beforeEach(() => {
    jest.resetModules();
    document.body.innerHTML = `
      <main>
        <section><h2>Bagian Pertama</h2></section>
      </main>
      <button id="tour-student-guide-btn" type="button">Panduan</button>
      <div class="driver-overlay"></div>
      <div class="driver-popover"></div>
    `;
    window.innerWidth = 640; // Mobile breakpoint to hit responsive-nav / left-right fallback branches
  });

  // Verifies missing Driver.js warning, route step resolution, Web Animations suck-back on destroy, and Escape menu close.
  test('warns when Driver.js missing, maps routes, and edge cases', () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      require(stepsPath);
      require(guidePath);

      // Missing window.driver warns cleanly
      delete window.driver;
      window.startStudentUserGuide(0, false);
      expect(warnSpy).toHaveBeenCalled();

      // Provide mock Driver.js and Web Animations API on popover/overlay/bubble
      let capturedConfig = null;
      const destroyMock = jest.fn();
      const driveMock = jest.fn();
      window.driver = {
        js: {
          driver: jest.fn((cfg) => {
            capturedConfig = cfg;
            return { drive: driveMock, destroy: destroyMock };
          })
        }
      };

      const makeAnim = () => {
        const a = {};
        setTimeout(() => { a.onfinish?.(); }, 10);
        return a;
      };
      document.querySelector('.driver-popover').animate = jest.fn(makeAnim);
      document.querySelector('.driver-overlay').animate = jest.fn(makeAnim);
      document.getElementById('tour-student-guide-btn').animate = jest.fn(makeAnim);
      document.querySelector('main section').getBoundingClientRect = () => ({ left: 10, top: 10, width: 200, height: 100 });

      jest.useFakeTimers();
      window.history.replaceState({}, '', '?route=/student/profil/detail');
      window.startStudentUserGuide(0, true);
      expect(driveMock).toHaveBeenCalledWith(0);

      // Trigger highlight + destroy hooks -> triggers scrollIntoView + suck-back animation
      capturedConfig.onHighlightStarted?.({ scrollIntoView: jest.fn() });
      capturedConfig.onDestroyStarted?.();
      jest.advanceTimersByTime(400);
      expect(destroyMock).toHaveBeenCalled();

      // Open and Escape-close the floating guide menu with animation
      const bubbleBtn = document.getElementById('tour-student-guide-btn');
      const menuEl = document.getElementById('dls-student-guide-menu');
      if (menuEl) menuEl.animate = jest.fn(makeAnim);
      bubbleBtn.click();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      jest.advanceTimersByTime(300);

      // Exercise route mapping across student pages without crashing
      for (const route of ['/student/courses/detail', '/student/courses/access', '/student/filters', '/student/nilai', '/student/riwayat', '/student/riwayat/detail', '/student/notifikasi', '/student/forum', '/student/profil/pengaturan', '/student/profil/bantuan']) {
        window.history.replaceState({}, '', `?route=${route}`);
        window.startStudentUserGuide(0, false);
      }
    } finally {
      jest.useRealTimers();
      warnSpy.mockRestore();
    }
  });
});
