(function (global) {
  'use strict';

  function b64UrlToBytes(b64url) {
    var base64 = String(b64url || '').replaceAll('-', '+').replaceAll('_', '/');
    var pad = (4 - (base64.length % 4)) % 4;
    var binary = atob(base64 + '='.repeat(pad));
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) bytes[i] = binary.codePointAt(i);
    return bytes;
  }

  function bytesToB64Url(buffer) {
    var bytes = new Uint8Array(buffer);
    var binary = '';
    for (var i = 0; i < bytes.byteLength; i++) binary += String.fromCodePoint(bytes[i]);
    return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/={1,2}$/, '');
  }

  function isSupported() {
    return window.PublicKeyCredential !== undefined && !!navigator.credentials;
  }

  async function postJson(url, payload, csrfToken) {
    var res = await fetch(url, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'X-CSRF-Token': csrfToken || ''
      },
      body: JSON.stringify(payload || {})
    });
    try {
      return { ok: res.ok, status: res.status, data: await res.json() };
    } catch {
      return { ok: res.ok, status: res.status, data: {} };
    }
  }

  async function registerFingerprint(deviceLabel, csrfToken) {
    if (!isSupported()) {
      throw new Error('Browser atau koneksi saat ini belum mendukung WebAuthn (gunakan Chrome/Edge/Safari modern di localhost atau HTTPS).');
    }
    var optRes = await postJson('?route=/api/student/2fa/register-options', {}, csrfToken);
    if (!optRes.ok || !optRes.data.publicKey) {
      throw new Error(optRes.data.error || 'Gagal menyiapkan pendaftaran sidik jari.');
    }

    var pk = optRes.data.publicKey;
    pk.challenge = b64UrlToBytes(pk.challenge);
    pk.user.id = b64UrlToBytes(pk.user.id);
    if (Array.isArray(pk.excludeCredentials)) {
      pk.excludeCredentials = pk.excludeCredentials.map(function (c) {
        return { type: c.type, id: b64UrlToBytes(c.id) };
      });
    }

    var cred = await navigator.credentials.create({ publicKey: pk });
    if (!cred?.response) {
      throw new Error('Pendaftaran sidik jari dibatalkan.');
    }

    var transports = typeof cred.response.getTransports === 'function' ? cred.response.getTransports() : [];
    var verifyRes = await postJson('?route=/api/student/2fa/register-verify', {
      device_label: deviceLabel || 'Perangkat Sidik Jari',
      clientDataJSON: bytesToB64Url(cred.response.clientDataJSON),
      attestationObject: bytesToB64Url(cred.response.attestationObject),
      transports: transports
    }, csrfToken);

    if (!verifyRes.ok) {
      throw new Error(verifyRes.data.error || 'Gagal menyimpan kredensial sidik jari.');
    }
    return verifyRes.data;
  }

  async function verifyFingerprintLogin(csrfToken) {
    if (!isSupported()) {
      throw new Error('Browser atau koneksi saat ini belum mendukung verifikasi sidik jari WebAuthn.');
    }
    var optRes = await postJson('?route=/api/auth/2fa/assert-options', {}, csrfToken);
    if (!optRes.ok) {
      var optErr = new Error(optRes.data.error || 'Gagal memulai verifikasi sidik jari.');
      optErr.lockout = optRes.data.lockout || null;
      optErr.expired = !!optRes.data.expired;
      throw optErr;
    }

    var pk = optRes.data.publicKey;
    pk.challenge = b64UrlToBytes(pk.challenge);
    if (Array.isArray(pk.allowCredentials)) {
      pk.allowCredentials = pk.allowCredentials.map(function (c) {
        var item = { type: c.type, id: b64UrlToBytes(c.id) };
        if (c.transports) item.transports = c.transports;
        return item;
      });
    }

    var assertion;
    try {
      assertion = await navigator.credentials.get({ publicKey: pk });
    } catch {
      // Report failed attempt to server so repeated failures trigger progressive lockout (5m -> 10m -> 20m...).
      var failRes = await postJson('?route=/api/auth/2fa/verify-assertion', { failed: true }, csrfToken);
      var fErr = new Error(failRes.data.error || 'Verifikasi sidik jari gagal atau dibatalkan.');
      fErr.lockout = failRes.data.lockout || null;
      throw fErr;
    }

    var verifyRes = await postJson('?route=/api/auth/2fa/verify-assertion', {
      id: bytesToB64Url(assertion.rawId),
      authenticatorData: bytesToB64Url(assertion.response.authenticatorData),
      clientDataJSON: bytesToB64Url(assertion.response.clientDataJSON),
      signature: bytesToB64Url(assertion.response.signature)
    }, csrfToken);

    if (!verifyRes.ok) {
      var vErr = new Error(verifyRes.data.error || 'Verifikasi sidik jari ditolak.');
      vErr.lockout = verifyRes.data.lockout || null;
      vErr.expired = !!verifyRes.data.expired;
      throw vErr;
    }
    return verifyRes.data;
  }

  global.DLSWebAuthn = {
    isSupported: isSupported,
    registerFingerprint: registerFingerprint,
    verifyFingerprintLogin: verifyFingerprintLogin,
    postJson: postJson
  };
})(window);

