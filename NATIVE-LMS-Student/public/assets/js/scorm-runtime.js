/* global module */
// Browser runtime adapter for SCORM 1.2 (window.API) and SCORM 2004 (window.API_1484_11) + xAPI statements.
(function (root) {
  'use strict';

  function createScormBridge(options) {
    var opts = options || {};
    var apiBase = String(opts.apiBase || '');
    while (apiBase.endsWith('/')) apiBase = apiBase.slice(0, -1);
    var packageId = Number(opts.packageId || 0);
    var cmiState = { ...opts.initialCmi };
    var lastError = '0';
    var initialized = false;
    var fetchImpl = opts.fetchImpl || (typeof root.fetch === 'function' ? root.fetch.bind(root) : null);

    function syncRuntime(extra) {
      if (!fetchImpl || !packageId) return Promise.resolve({ ok: true });
      var url = apiBase + '/api/v1/scorm/runtime/' + encodeURIComponent(String(packageId));
      var payload = { cmi: cmiState, ...extra };
      return fetchImpl(url, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).catch(function () { return { ok: false }; });
    }

    function sendXapiStatement(verbId, objectId, resultObj) {
      if (!fetchImpl) return Promise.resolve({ ok: true });
      var url = apiBase + '/api/v1/scorm/xapi/statements';
      return fetchImpl(url, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          verbId: verbId,
          objectId: objectId || ('urn:denso-lms:scorm:' + packageId),
          result: resultObj || {}
        })
      }).catch(function () { return { ok: false }; });
    }

    function doInitialize() {
      initialized = true;
      lastError = '0';
      void syncRuntime({ lessonStatus: 'incomplete' });
      return 'true';
    }

    function doGetValue(key) {
      if (!initialized) { lastError = '301'; return ''; }
      lastError = '0';
      return Object.hasOwn(cmiState, key) ? String(cmiState[key]) : '';
    }

    function doSetValue(key, value) {
      if (!initialized) { lastError = '301'; return 'false'; }
      lastError = '0';
      cmiState[String(key)] = String(value == null ? '' : value);
      return 'true';
    }

    function doCommit() {
      if (!initialized) { lastError = '301'; return 'false'; }
      lastError = '0';
      var status = cmiState['cmi.core.lesson_status'] || cmiState['cmi.completion_status'] || '';
      var scoreRaw = Number(cmiState['cmi.core.score.raw'] || cmiState['cmi.score.raw'] || '');
      void syncRuntime({
        lessonStatus: status || 'incomplete',
        scoreRaw: Number.isFinite(scoreRaw) ? scoreRaw : null
      });
      return 'true';
    }

    function doFinish() {
      if (!initialized) { lastError = '301'; return 'false'; }
      doCommit();
      void sendXapiStatement('http://adlnet.gov/expapi/verbs/completed', 'urn:denso-lms:scorm:' + packageId, {
        completion: true
      });
      initialized = false;
      lastError = '0';
      return 'true';
    }

    return {
      // SCORM 1.2 API
      api12: {
        LMSInitialize: doInitialize,
        LMSFinish: doFinish,
        LMSGetValue: doGetValue,
        LMSSetValue: doSetValue,
        LMSCommit: doCommit,
        LMSGetLastError: function () { return lastError; },
        LMSGetErrorString: function () { return lastError === '0' ? 'No error' : 'SCORM error'; },
        LMSGetDiagnostic: function () { return lastError; }
      },
      // SCORM 2004 API_1484_11
      api2004: {
        Initialize: doInitialize,
        Terminate: doFinish,
        GetValue: doGetValue,
        SetValue: doSetValue,
        Commit: doCommit,
        GetLastError: function () { return lastError; },
        GetErrorString: function () { return lastError === '0' ? 'No error' : 'SCORM error'; },
        GetDiagnostic: function () { return lastError; }
      },
      sendXapiStatement: sendXapiStatement,
      getState: function () { return { ...cmiState }; }
    };
  }

  root.DlsScormRuntime = { createScormBridge: createScormBridge };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { createScormBridge: createScormBridge };
  }
})(typeof window !== 'undefined' ? window : globalThis);
