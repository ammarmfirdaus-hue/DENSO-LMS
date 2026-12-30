const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
require('../helpers/security-test-helpers');

const studentAuth = require('../../src/services/student-auth');
const { sendImmutableMediaFile, attachSseHeartbeatAndExpiry } = require('../../src/services/media/static-media');

// Verifies static-media sendImmutableMediaFile serves existing files.
test('static-media sendImmutableMediaFile serves existing files', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dls-static-media-'));
  const imgFile = path.join(dir, 'cover.webp');
  fs.writeFileSync(imgFile, 'RIFFWEBP');

  try {
    const res404 = {
      status: null,
      sendStatus(c) {
        this.status = c;
        return this;
      },
    };
    await sendImmutableMediaFile(res404, () => {}, '');
    assert.equal(res404.status, 404);

    const resMissing = {
      status: null,
      sendStatus(c) {
        this.status = c;
        return this;
      },
    };
    await sendImmutableMediaFile(resMissing, () => {}, path.join(dir, 'missing.webp'));
    assert.equal(resMissing.status, 404);

    let capturedHeaders = null;
    let capturedType = null;
    let sentPath = null;
    let nextErr = null;
    const resOk = {
      headersSent: false,
      set(h) {
        capturedHeaders = h;
      },
      type(t) {
        capturedType = t;
      },
      sendFile(p, cb) {
        sentPath = p;
        cb();
      },
    };
    await sendImmutableMediaFile(
      resOk,
      (e) => {
        nextErr = e;
      },
      imgFile
    );
    assert.equal(sentPath, imgFile);
    assert.equal(capturedType, '.webp');
    assert.equal(capturedHeaders['Cross-Origin-Resource-Policy'], 'cross-origin');
    assert.equal(nextErr, null);

    let fwdErr = null;
    const resSendErr = {
      headersSent: false,
      set() {},
      type() {},
      sendFile(_p, cb) {
        cb(new Error('stream fail'));
      },
    };
    await sendImmutableMediaFile(
      resSendErr,
      (e) => {
        fwdErr = e;
      },
      imgFile
    );
    assert.equal(fwdErr?.message, 'stream fail');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// Verifies static-media attachSseHeartbeatAndExpiry manages keep-alives.
test('static-media attachSseHeartbeatAndExpiry manages keep-alives', () => {
  const activeStreams = new Map([['100001', 2]]);
  const res = new EventEmitter();
  let ended = false;
  const wrote = [];
  let closedCbCalled = false;
  res.write = (chunk) => wrote.push(chunk);
  res.end = () => {
    ended = true;
  };

  const req = { user: { exp: Math.floor(Date.now() / 1000) + 1 } };
  attachSseHeartbeatAndExpiry(req, res, {
    streamKey: '100001',
    activeStreams,
    onClose: () => {
      closedCbCalled = true;
    },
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

// Verifies learner-stats loadCourseLearnerStatsMap aggregates enrollment.
test('learner-stats loadCourseLearnerStatsMap aggregates enrollment', async () => {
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
      },
    });
    const map = await statsMod.loadCourseLearnerStatsMap(['DX-01', '', 'DX-02'], 'test');
    assert.deepEqual(map.get('DX-01'), {
      enrolled_students: 10,
      in_progress_students: 3,
      completed_students: 4,
      not_started_students: 3,
    });

    studentAuth.getStudentManagementPool = () => ({
      async execute() {
        throw new Error('mysql timeout');
      },
    });
    const errMap = await statsMod.loadCourseLearnerStatsMap(['DX-01'], 'err-test');
    assert.equal(errMap.size, 0);

    // Exercise 15s single-flight cache hit & error fallback path cleanly
    statsMod.resetLearnerStatsCache();
    let calls = 0;
    studentAuth.getStudentManagementPool = () => ({
      async execute() {
        calls += 1;
        return [[{ course_code: 'DX-01', enrolled_students: 5, completed_students: 2, in_progress_students: 1 }]];
      },
    });
    const [m1, m2] = await Promise.all([
      statsMod.loadCourseLearnerStatsMap(['DX-01'], 'cache-test', { useCache: true }),
      statsMod.loadCourseLearnerStatsMap(['DX-01'], 'cache-test', { useCache: true }),
    ]);
    assert.equal(calls, 1);
    assert.equal(m1.get('DX-01').enrolled_students, 5);
    assert.equal(m2.get('DX-01').enrolled_students, 5);
    const m3 = await statsMod.loadCourseLearnerStatsMap(['DX-01'], 'cache-test', { useCache: true });
    assert.equal(calls, 1);
    assert.equal(m3.get('DX-01').completed_students, 2);

    statsMod.resetLearnerStatsCache();
    studentAuth.getStudentManagementPool = () => ({
      async execute() {
        throw new Error('mysql down');
      },
    });
    const mErr = await statsMod.loadCourseLearnerStatsMap(['DX-01'], 'cache-err', { useCache: true });
    assert.equal(mErr.size, 0);
  } finally {
    statsMod.resetLearnerStatsCache();
    studentAuth.getStudentManagementPool = origGetPool;
  }
});
