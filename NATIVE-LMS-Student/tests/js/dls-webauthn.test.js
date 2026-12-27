/** @jest-environment jsdom */
// Unit tests for the DLSWebAuthn helper covering support checks, JSON requests, registration, and login verification.
describe('dls-webauthn flows', () => {
  beforeEach(() => {
    jest.resetModules();
    document.body.innerHTML = '';
    delete window.PublicKeyCredential;
    delete window.DLSWebAuthn;
    Object.defineProperty(global.navigator, 'credentials', {
      configurable: true,
      value: undefined
    });
    global.fetch = jest.fn();
  });

  // Verifies browser capability detection requires both PublicKeyCredential and navigator.credentials.
  test('isSupported reflects browser WebAuthn and navigator.credentials', () => {
    require('../../public/assets/js/dls-webauthn.js');
    expect(window.DLSWebAuthn.isSupported()).toBe(false);

    window.PublicKeyCredential = function PublicKeyCredential() {};
    expect(window.DLSWebAuthn.isSupported()).toBe(false);

    Object.defineProperty(global.navigator, 'credentials', {
      configurable: true,
      value: { create: jest.fn(), get: jest.fn() }
    });
    expect(window.DLSWebAuthn.isSupported()).toBe(true);
  });

  // Verifies JSON POST requests return structured status and handle non-OK or malformed responses gracefully.
  test('postJson parses JSON body and surfaces non-ok responses without', async () => {
    require('../../public/assets/js/dls-webauthn.js');
    global.fetch.mockResolvedValueOnce({
      ok: false,
      status: 422,
      json: async () => ({ error: 'CSRF tidak valid' })
    });
    const res422 = await window.DLSWebAuthn.postJson('/api/test', { a: 1 }, 'csrf-1');
    expect(res422).toEqual({ status: 422, ok: false, data: { error: 'CSRF tidak valid' } });

    global.fetch.mockResolvedValueOnce({
      ok: false,
      status: 500,
      json: async () => {
        throw new Error('bad json');
      }
    });
    const res500 = await window.DLSWebAuthn.postJson('/api/test', { a: 1 });
    expect(res500).toEqual({ status: 500, ok: false, data: {} });
  });

  // Verifies credential creation submits attestation data and rejects when the user cancels.
  test('registerFingerprint completes end-to-end attestation and handles', async () => {
    window.PublicKeyCredential = function PublicKeyCredential() {};
    const createMock = jest.fn();
    Object.defineProperty(global.navigator, 'credentials', {
      configurable: true,
      value: { create: createMock, get: jest.fn() }
    });

    require('../../public/assets/js/dls-webauthn.js');

    const challengeBytes = Uint8Array.from([1, 2, 3, 4]);
    const b64 = (bytes) => Buffer.from(bytes).toString('base64url');
    global.fetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          csrf_token: 'csrf-reg',
          publicKey: {
            challenge: b64(challengeBytes),
            rp: { name: 'DENSO LMS' },
            user: { id: b64([9, 8]), name: 'student', displayName: 'Student' },
            excludeCredentials: [{ id: b64([5, 6]), type: 'public-key' }]
          }
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ ok: true, registered: true, credentialId: 'cred-1' })
      });

    createMock.mockResolvedValueOnce({
      id: 'cred-1',
      rawId: Uint8Array.from([7, 8]).buffer,
      response: {
        clientDataJSON: Uint8Array.from([10, 11]).buffer,
        attestationObject: Uint8Array.from([12, 13]).buffer,
        getTransports: () => ['internal']
      }
    });

    const reg = await window.DLSWebAuthn.registerFingerprint('Pixel Fingerprint');
    expect(reg.registered).toBe(true);
    expect(createMock).toHaveBeenCalledTimes(1);

    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ publicKey: { challenge: b64([1]), user: { id: b64([2]) } } })
    });
    createMock.mockResolvedValueOnce(null);
    await expect(window.DLSWebAuthn.registerFingerprint('')).rejects.toThrow(
      'Pendaftaran sidik jari dibatalkan.'
    );
  });

  // Verifies assertion signing succeeds and reports sensor cancellation errors to the verification endpoint.
  test('verifyFingerprintLogin sends signed assertion and reports failed', async () => {
    window.PublicKeyCredential = function PublicKeyCredential() {};
    const getMock = jest.fn();
    Object.defineProperty(global.navigator, 'credentials', {
      configurable: true,
      value: { create: jest.fn(), get: getMock }
    });

    require('../../public/assets/js/dls-webauthn.js');
    const b64 = (bytes) => Buffer.from(bytes).toString('base64url');

    global.fetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          csrf_token: 'csrf-auth',
          publicKey: {
            challenge: b64([3, 4]),
            allowCredentials: [{ id: b64([1, 2]), type: 'public-key' }]
          }
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ verified: true, redirect: '/student/dashboard' })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          publicKey: { challenge: b64([3, 4]) }
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ ok: true })
      });

    getMock.mockResolvedValueOnce({
      id: 'cred-1',
      rawId: Uint8Array.from([1, 2]).buffer,
      response: {
        clientDataJSON: Uint8Array.from([5, 6]).buffer,
        authenticatorData: Uint8Array.from([7, 8]).buffer,
        signature: Uint8Array.from([9, 10]).buffer,
        userHandle: Uint8Array.from([11]).buffer
      }
    });

    const verified = await window.DLSWebAuthn.verifyFingerprintLogin('tok-1');
    expect(verified.verified).toBe(true);

    const err = new Error('Sensor cancelled');
    err.name = 'NotAllowedError';
    getMock.mockRejectedValueOnce(err);

    await expect(window.DLSWebAuthn.verifyFingerprintLogin('tok-1')).rejects.toThrow(
      'Verifikasi sidik jari gagal atau dibatalkan.'
    );
    expect(global.fetch).toHaveBeenLastCalledWith(
      expect.stringContaining('route=/api/auth/2fa/verify-assertion'),
      expect.objectContaining({ method: 'POST' })
    );
  });
});
