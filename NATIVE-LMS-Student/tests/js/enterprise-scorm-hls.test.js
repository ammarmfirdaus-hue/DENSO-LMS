/** @jest-environment jsdom */
const assert = require('node:assert/strict');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');

describe('SCORM Runtime Adapter & HLS Video Detection', () => {
  test('DlsScormRuntime bridges SCORM 1.2 and SCORM 2004 lifecycle & xAPI statements', () => {
    jest.resetModules();
    const calls = [];
    const mockFetch = jest.fn(async (url, opts) => {
      calls.push({ url, body: JSON.parse(opts.body) });
      return { ok: true };
    });

    const { createScormBridge } = require(path.join(ROOT, 'public/assets/js/services/DX_LMS_T_Scorm_Runtime.js'));
    const bridge = createScormBridge({
      apiBase: 'https://api.example.test',
      packageId: 42,
      initialCmi: { 'cmi.core.student_name': 'Budi' },
      fetchImpl: mockFetch
    });

    // Uninitialized calls set error 301
    assert.equal(bridge.api12.LMSGetValue('cmi.core.student_name'), '');
    assert.equal(bridge.api12.LMSGetLastError(), '301');

    // SCORM 1.2 initialize, set, get, commit, finish
    assert.equal(bridge.api12.LMSInitialize(), 'true');
    assert.equal(bridge.api12.LMSSetValue('cmi.core.lesson_status', 'completed'), 'true');
    assert.equal(bridge.api12.LMSSetValue('cmi.core.score.raw', '92'), 'true');
    assert.equal(bridge.api12.LMSGetValue('cmi.core.score.raw'), '92');
    assert.equal(bridge.api12.LMSCommit(), 'true');
    assert.equal(bridge.api12.LMSFinish(), 'true');

    // SCORM 2004 initialize, set, terminate
    assert.equal(bridge.api2004.Initialize(), 'true');
    assert.equal(bridge.api2004.SetValue('cmi.completion_status', 'completed'), 'true');
    assert.equal(bridge.api2004.Terminate(), 'true');

    expect(calls.some((c) => c.url.includes('/api/v1/scorm/runtime/42') && c.body.lessonStatus === 'completed' && c.body.scoreRaw === 92)).toBe(true);
    expect(calls.some((c) => c.url.includes('/api/v1/scorm/xapi/statements') && c.body.verbId.includes('completed'))).toBe(true);
  });
});
