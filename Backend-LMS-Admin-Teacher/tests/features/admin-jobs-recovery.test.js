const assert = require('node:assert/strict');
const { test } = require('@jest/globals');

let recovery;
const fakePool = {
  request() {
    return {
      async query(statement) {
        const query = statement.replace(/\s+/g, ' ').trim();
        if (query.includes("WHERE status='running'")) {
          recovery.started = true;
          await recovery.gate;
          recovery.finished = true;
          return { recordset: [] };
        }
        if (query.includes('WITH (UPDLOCK,READPAST,ROWLOCK)')) {
          recovery.claims += 1;
          return { recordset: [] };
        }
        throw new Error(`Unexpected admin job worker query: ${query}`);
      },
    };
  },
};

jest.mock('../../src/config/database', () => ({ sql: {}, pool: fakePool }));
jest.mock('../../src/config/env', () => ({ JWT_SECRET: 'test-only-secret-for-admin-jobs-recovery' }));
const { startAdminJobWorker } = require('../../src/services/jobs/admin-jobs');

function waitFor(predicate, timeoutMs = 2000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const poll = () => {
      if (predicate()) return resolve();
      if (Date.now() >= deadline) return reject(new Error('Timed out waiting for the admin job worker.'));
      setTimeout(poll, 10);
    };
    poll();
  });
}

// Verifies worker waits for interrupted-job recovery before claiming queued.
test('worker waits for interrupted-job recovery before claiming queued', async () => {
  let releaseRecovery;
  recovery = {
    started: false,
    finished: false,
    claims: 0,
    gate: new Promise((resolve) => {
      releaseRecovery = resolve;
    }),
  };

  const workerReady = startAdminJobWorker();
  let stopWorker;
  try {
    await waitFor(() => recovery.started);
    await new Promise((resolve) => setTimeout(resolve, 40));
    assert.equal(recovery.claims, 0, 'no queue claim starts while recovery is pending');

    releaseRecovery();
    stopWorker = await workerReady;
    await waitFor(() => recovery.claims > 0);
    assert.equal(recovery.finished, true);
  } finally {
    releaseRecovery();
    if (stopWorker) await stopWorker();
  }
});
