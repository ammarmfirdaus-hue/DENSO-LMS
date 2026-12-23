const { test, afterAll, beforeAll } = require('@jest/globals');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
require('../helpers/security-test-helpers');

const studentAuth = require('../../src/services/student-auth');
const { sendImmutableMediaFile, attachSseHeartbeatAndExpiry } = require('../../src/services/static-media');

test('static-media sendImmutableMediaFile serves existing files with immutable headers and handles 404/errors', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dls-static-media-'));
  const imgFile = path.join(dir, 'cover.webp');
  fs.writeFileSync(imgFile, 'RIFFWEBP');

  try {
    const res404 = { status: null, sendStatus(c) { this.status = c; return this; } };
    await sendImmutableMediaFile(res404, () => {}, '');
    assert.equal(res404.status, 404);

    const resMissing = { status: null, sendStatus(c) { this.status = c; return this; } };
    await sendImmutableMediaFile(resMissing, () => {}, path.join(dir, 'missing.webp'));
    assert.equal(resMissing.status, 404);

    let capturedHeaders = null;
    let capturedType = null;
    let sentPath = null;
    let nextErr = null;
    const resOk = {
      headersSent: false,
      set(h) { capturedHeaders = h; },
      type(t) { capturedType = t; },
      sendFile(p, cb) { sentPath = p; cb(); }
    };
    await sendImmutableMediaFile(resOk, (e) => { nextErr = e; }, imgFile);
    assert.equal(sentPath, imgFile);
    assert.equal(capturedType, '.webp');
    assert.equal(capturedHeaders['Cross-Origin-Resource-Policy'], 'cross-origin');
    assert.equal(nextErr, null);

    let fwdErr = null;
    const resSendErr = {
      headersSent: false,
      set() {},
      type() {},
      sendFile(_p, cb) { cb(new Error('stream fail')); }
    };
    await sendImmutableMediaFile(resSendErr, (e) => { fwdErr = e; }, imgFile);
    assert.equal(fwdErr?.message, 'stream fail');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('static-media attachSseHeartbeatAndExpiry manages keep-alives, expiry, and close cleanup', () => {
  const activeStreams = new Map([['100001', 2]]);
  const res = new EventEmitter();
  let ended = false;
  let wrote = [];
  let closedCbCalled = false;
  res.write = (chunk) => wrote.push(chunk);
  res.end = () => { ended = true; };

  const req = { user: { exp: Math.floor(Date.now() / 1000) + 1 } };
  attachSseHeartbeatAndExpiry(req, res, {
    streamKey: '100001',
    activeStreams,
    onClose: () => { closedCbCalled = true; }
  });
  res.emit('close');
  assert.equal(closedCbCalled, true);
  assert.equal(activeStreams.get('100001'), 1);

  // Trigger second close -> deletes key completely from activeStreams
  attachSseHeartbeatAndExpiry({ user: {} }, res, { streamKey: '100001', activeStreams });
  res.emit('close');
  assert.equal(activeStreams.has('100001'), false);
  assert.equal(ended, false);
  assert.deepEqual(wrote, []);
});

test('learner-stats loadCourseLearnerStatsMap aggregates enrollment states and handles empty/error inputs', async () => {
  const origGetPool = studentAuth.getStudentManagementPool;
  const statsMod = require('../../src/services/learner-stats');
  try {
    studentAuth.getStudentManagementPool = () => null;
    assert.equal(statsMod.DEFAULT_LEARNER_STATS.enrolled_students, 0);
    assert.equal((await statsMod.loadCourseLearnerStatsMap([])).size, 0);
    assert.equal((await statsMod.loadCourseLearnerStatsMap(['DX-01'])).size, 0);

    studentAuth.getStudentManagementPool = () => ({
      async execute(_q, params) {
        assert.deepEqual(params, ['DX-01', 'DX-02']);
        return [[{ course_code: 'DX-01', enrolled_students: 10, completed_students: 4, in_progress_students: 3 }]];
      }
    });
    const map = await statsMod.loadCourseLearnerStatsMap(['DX-01', '', 'DX-02'], 'test');
    assert.deepEqual(map.get('DX-01'), {
      enrolled_students: 10,
      in_progress_students: 3,
      completed_students: 4,
      not_started_students: 3
    });

    studentAuth.getStudentManagementPool = () => ({
      async execute() { throw new Error('mysql timeout'); }
    });
    const errMap = await statsMod.loadCourseLearnerStatsMap(['DX-01'], 'err-test');
    assert.equal(errMap.size, 0);
  } finally {
    studentAuth.getStudentManagementPool = origGetPool;
  }
});

