import { test } from '@jest/globals';
import assert from 'node:assert/strict';
import { formatNpkAndName, buildStyledXlsx } from '../../src/utils/xlsx-export.js';
import { buildGradesXlsx } from '../../src/features/grades/services/grade-export.js';
import {
  isBrowserNotificationSupported,
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
  hasAskedBrowserNotificationPermission,
  showBrowserNotification,
  ensureWebPushSubscription,
} from '../../src/services/browserNotifications.js';

// Verifies formatNpkAndName combines NPK and name with slash divider cleanly.
test('formatNpkAndName combines NPK and name with slash divider cleanly', () => {
  assert.equal(formatNpkAndName('400001', 'Dina Rahmawati'), '400001 / Dina Rahmawati');
  assert.equal(formatNpkAndName('400001', ''), '400001');
  assert.equal(formatNpkAndName('', 'Dina Rahmawati'), 'Dina Rahmawati');
  assert.equal(formatNpkAndName('', ''), '-');
  assert.equal(formatNpkAndName('400001', '400001'), '400001');
});

// Verifies buildStyledXlsx and buildGradesXlsx produce valid ZIP-based XLSX.
test('buildStyledXlsx and buildGradesXlsx produce valid ZIP-based XLSX', () => {
  const buf = buildStyledXlsx({
    sheetName: 'Data Test',
    tableName: 'DataTest',
    title: 'JUDUL TEST',
    subtitle: 'Sub',
    summary: 'Total: 2',
    columns: [
      { header: 'NO', width: 6, type: 'int', align: 'center' },
      { header: 'NAMA', width: 20, align: 'left' },
      { header: 'SKOR', width: 10, type: 'number', align: 'right' },
      { header: 'PCT', width: 10, type: 'percent', align: 'center' },
    ],
    rows: [
      [1, 'Budi & <Ani>', 85.5, 0.75],
      [2, { value: 'N/A', type: 'text', align: 'center' }, null, 1],
    ],
    exportedAt: new Date('2026-12-22T10:00:00Z'),
  });
  assert.ok(buf instanceof Uint8Array);
  assert.equal(buf[0], 0x50); // 'P'
  assert.equal(buf[1], 0x4b); // 'K'
  assert.ok(buf.byteLength > 1000);

  const gradesBuf = buildGradesXlsx(
    [
      {
        student_npk: '400001',
        student_name: 'Dina Rahmawati',
        course_code: 'DX-01',
        course_title: 'Keselamatan Kerja',
        progress: 100,
        quiz_score: 90,
        score: 92,
        enrollment_status: 'completed',
        grade_feedback: 'Bagus',
        graded_at: '2026-12-20T08:00:00Z',
        graded_by: 'Raka',
      },
      {
        student_npk: '400002',
        student_name: 'Budi',
        course_code: 'DX-02',
        course_title: '5S Area',
        progress: null,
        quiz_score: null,
        score: null,
        enrollment_status: 'active',
      },
      {
        student_npk: '400003',
        student_name: 'Cici',
        course_code: 'DX-03',
        course_title: 'TPM',
        progress: 20,
        enrollment_status: 'dropped',
      },
    ],
    new Date('2026-12-22T10:00:00Z')
  );
  assert.equal(gradesBuf[0], 0x50);
  assert.equal(gradesBuf[1], 0x4b);
  assert.ok(gradesBuf.byteLength > 1000);

  const emptyBuf = buildGradesXlsx(null);
  assert.equal(emptyBuf[0], 0x50);
  assert.equal(emptyBuf[1], 0x4b);
});

// Verifies browserNotifications handle unsupported and granted states safely.
test('browserNotifications handle unsupported and granted states safely', async () => {
  assert.equal(isBrowserNotificationSupported(), false);
  assert.equal(getBrowserNotificationPermission(), 'unsupported');
  assert.equal(await requestBrowserNotificationPermission(), 'unsupported');
  assert.equal(hasAskedBrowserNotificationPermission(), false);
  assert.equal(await showBrowserNotification({ title: 'Test' }), false);
  assert.equal(await ensureWebPushSubscription(async () => ({})), false);

  const prevWin = globalThis.window;
  const prevNotif = globalThis.Notification;
  const prevLS = globalThis.localStorage;
  const prevNav = globalThis.navigator;
  const store = new Map();
  let shownTitle = '';
  let focused = false;
  let assignedUrl = '';
  let closed = false;

  globalThis.localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, String(v)),
  };
  globalThis.Notification = class {
    static permission = 'default';
    static async requestPermission() {
      return 'granted';
    }
    constructor(title) {
      shownTitle = title;
    }
    close() {
      closed = true;
    }
  };
  globalThis.window = {
    Notification: globalThis.Notification,
    atob: (s) => Buffer.from(s, 'base64').toString('binary'),
    focus: () => {
      focused = true;
    },
    location: {
      assign: (u) => {
        assignedUrl = u;
      },
    },
  };
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {},
  });

  try {
    assert.equal(isBrowserNotificationSupported(), true);
    assert.equal(getBrowserNotificationPermission(), 'default');
    assert.equal(await requestBrowserNotificationPermission(), 'granted');
    assert.equal(hasAskedBrowserNotificationPermission(), true);

    globalThis.Notification.permission = 'granted';
    assert.equal(await requestBrowserNotificationPermission(), 'granted');
    assert.equal(await showBrowserNotification({ title: 'Halo Admin', body: 'Pesan', url: '/notif', tag: 't1' }), true);
    assert.equal(shownTitle, 'Halo Admin');
    assert.equal(focused, false);
    assert.equal(assignedUrl, '');
    assert.equal(closed, false);

    globalThis.Notification.permission = 'denied';
    assert.equal(await requestBrowserNotificationPermission(), 'denied');
    assert.equal(await showBrowserNotification({ title: 'No' }), false);
  } finally {
    globalThis.window = prevWin;
    globalThis.Notification = prevNotif;
    globalThis.localStorage = prevLS;
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: prevNav });
  }
});
