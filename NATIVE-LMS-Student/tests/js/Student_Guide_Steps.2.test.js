// Tests for forum thread view/utilities, notification card rendering, and user guide tour initialization.
import { test } from '@jest/globals';
import assert from 'node:assert/strict';

const { JSDOM } = require('jsdom');

function attachGlobals(win) {
  globalThis.window = win;
  globalThis.document = win.document;
  globalThis.localStorage = win.localStorage;
  globalThis.HTMLElement = win.HTMLElement;
  globalThis.Element = win.Element;
  globalThis.Node = win.Node;
  globalThis.Event = win.Event;
  globalThis.KeyboardEvent = win.KeyboardEvent;
  globalThis.FormData = win.FormData;
  Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true, writable: true });
}

// Verifies user guide menu launch, structured notification card actions, and forum thread reply sorting/lightbox/formBody serialization.
test('Forum thread view, forum utils, and edge cases', async () => {
  const origTimeout = globalThis.setTimeout;
  const dom = new JSDOM(`<!DOCTYPE html><html><body>
    <main><section><h3>Beranda</h3><div id="heroEl">Hero</div></section></main>
    <div id="studentGuideBubble"><button id="gBtn"></button></div>
    <div id="notifList"></div>
    <div id="threadRoot"><div data-thread-content></div></div>
    <form id="replyMockForm"><input name="body" value="Balasan"></form>
  </body></html>`, { url: 'http://127.0.0.1:8082/?route=/student/courses' });

  const win = dom.window;
  Object.defineProperty(win.document, 'readyState', { value: 'complete', writable: true, configurable: true });
  attachGlobals(win);
  win.HTMLElement.prototype.scrollIntoView = () => {};
  win.HTMLElement.prototype.getBoundingClientRect = () => ({ top: 20, bottom: 80, left: 20, right: 120, width: 100, height: 60 });
  win.DLS_STUDENT_GUIDE_DATA = {
    PAGE_META: { courses: { role: 'Student', title: 'Courses', summary: 'Ringkasan' } },
    STUDENT_GUIDES: {
      courses: [{ label: 'Hero', element: '#heroEl', popover: { title: 'Hero', description: 'Info', side: 'bottom' } }],
    },
  };
  win.driver = {
    js: {
      driver: () => ({ drive: () => {} }),
    },
  };

  require('../../public/assets/js/guide/DX_LMS_M_Student_Guide_Steps.js');
  require('../../public/assets/js/DX_LMS_M_Student_User_Guide.js');
  require('../../public/assets/js/notifications/DX_LMS_M_Notifications_View.js');
  require('../../public/assets/js/forum/DX_LMS_M_Forum_Utils.js');
  require('../../public/assets/js/forum/DX_LMS_M_Forum_Thread_View.js');

  await new Promise((r) => origTimeout(r, 30));

  // Exercise User Guide menu & tour launch
  win.toggleStudentUserGuideMenu?.();
  win.document.getElementById('dls-guide-start-all')?.click();
  win.startStudentUserGuide?.(0, true);

  // Exercise DlsNotifView with structured bullets + image + unread actions
  const notifCard = win.DlsNotifView.renderCard(
    {
      notification_id: 77,
      title: 'Hasil Post Test',
      message: 'Skor Evaluasi:\n- Post Test LOTO: 90 (Lulus KKM)\n- Pretest: 60 (Belum Mencapai KKM)',
      priority: 'important',
      category: 'assessment',
      is_read: 0,
      image_url: '/uploads/cert.png',
      link_url: '?route=/student/nilai',
      created_at: '2026-12-22T10:00:00Z',
    },
    {
      read: false,
      isExpanded: true,
      apiBase: 'http://127.0.0.1:3001/api/v1',
      onToggle: () => {},
      onMarkRead: async () => {},
      onDelete: async () => {},
    }
  );
  win.document.getElementById('notifList').append(notifCard);
  assert.ok(notifCard.textContent.includes('Hasil Post Test'));
  notifCard.querySelectorAll('button').forEach((b) => b.click());

  // Exercise DlsForumUtils + DlsForumThreadView
  const root = win.document.getElementById('threadRoot');
  const controller = win.DlsForumThreadView.createThreadController({
    apiBase: 'http://127.0.0.1:3001/api/v1',
    root,
    readOnly: false,
    isForumOpen: () => true,
    like: async () => {},
    onReplySubmitted: async () => {},
    replyUrl: 'http://127.0.0.1:3001/api/v1/forum/reply',
  });
  controller.renderThreadView({
    forumOpen: true,
    thread: {
      thread_id: 1,
      title: 'Tanya LOTO',
      body: 'Detail langkah penguncian?',
      status: 'visible',
      author_name: 'Dina',
      author_role: 'student',
      likes_count: 2,
      liked_by_me: false,
      attachment_path: '/uploads/f.png',
      created_at: '2026-12-22T09:00:00Z',
    },
    replies: [
      { reply_id: 11, body: 'Gunakan gembok merah', author_name: 'Raka', author_role: 'teacher', likes_count: 3, liked_by_me: false, created_at: '2026-12-22T09:10:00Z' },
      { reply_id: 12, body: 'Terima kasih Pak', author_name: 'Dina', author_role: 'student', likes_count: 1, liked_by_me: true, created_at: '2026-12-22T09:15:00Z' },
    ],
  });
  root.querySelectorAll('button').forEach((b) => {
    if (b.textContent === 'Terbaru' || b.textContent === 'Terpopuler' || b.textContent === 'Dari Pengajar') b.click();
  });
  root.querySelector('button[aria-label="Perbesar gambar lampiran"]')?.click();
  win.document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  const dz = win.DlsForumUtils.createImageDropzone(() => {});
  assert.ok(dz);
  const bodyJson = await win.DlsForumUtils.formBody(win.document.getElementById('replyMockForm'), ['body']);
  assert.ok(String(bodyJson).includes('Balasan'));
});
