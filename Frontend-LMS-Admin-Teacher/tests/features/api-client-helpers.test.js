import assert from 'node:assert/strict';
import { test } from '@jest/globals';
import {
  API_BASE,
  api,
  authToken,
  getApiBase,
  initializeApiBase,
  resolveCourseThumbnailUrl,
  resolveNotificationImageUrl,
  storeApiBaseUrl,
} from '../../src/api/client.js';

// Verifies resolveCourseThumbnailUrl strips trailing slashes and preserves.
test('resolveCourseThumbnailUrl strips trailing slashes and preserves', () => {
  assert.equal(resolveCourseThumbnailUrl(''), null);
  assert.equal(resolveCourseThumbnailUrl('https://cdn.example.com/a.webp'), 'https://cdn.example.com/a.webp');
  assert.equal(
    resolveCourseThumbnailUrl('/courses/thumbnails/1.webp', 'http://127.0.0.1:3001/api/v1///'),
    'http://127.0.0.1:3001/api/v1/courses/thumbnails/1.webp'
  );
  assert.equal(
    resolveCourseThumbnailUrl('courses/thumbnails/2.webp', 'http://127.0.0.1:3001/api/v1/'),
    'http://127.0.0.1:3001/api/v1/courses/thumbnails/2.webp'
  );
});

// Verifies resolveNotificationImageUrl strips trailing slashes and handles.
test('resolveNotificationImageUrl strips trailing slashes and handles', () => {
  assert.equal(resolveNotificationImageUrl(null), null);
  assert.equal(resolveNotificationImageUrl('http://img.test/x.png'), 'http://img.test/x.png');
  assert.equal(
    resolveNotificationImageUrl('notifications/x.webp', 'http://127.0.0.1:3001/api/v1//'),
    'http://127.0.0.1:3001/api/v1/notifications/x.webp'
  );
});

// Verifies storeApiBaseUrl and getApiBase normalize trailing slashes cleanly.
test('storeApiBaseUrl and getApiBase normalize trailing slashes cleanly', () => {
  const prev = getApiBase();
  storeApiBaseUrl('http://127.0.0.1:3001/api/v1///');
  assert.equal(getApiBase(), 'http://127.0.0.1:3001/api/v1');
  storeApiBaseUrl(prev);
  assert.equal(typeof API_BASE, 'string');
});

// Verifies authToken clears and never stores legacy tokens in memory.
test('authToken clears and never stores legacy tokens in memory', () => {
  authToken.set('should-not-persist');
  assert.equal(authToken.get(), null);
  authToken.clear();
  assert.equal(authToken.get(), null);
});

// Verifies initializeApiBase deduplicates concurrent calls and handles.
test('initializeApiBase deduplicates concurrent calls and handles', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return new Response(JSON.stringify({ apiBaseUrl: getApiBase() }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  try {
    const [a, b] = await Promise.all([initializeApiBase(), initializeApiBase()]);
    assert.equal(a, b);
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

// Verifies api parses JSON, handles 204, and edge cases.
test('api parses JSON, handles 204, and edge cases', async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    assert.deepEqual(await api('/ok'), { ok: true });

    globalThis.fetch = async () => new Response(null, { status: 204 });
    assert.deepEqual(await api('/empty', { method: 'DELETE' }), {});

    globalThis.fetch = async () =>
      new Response(JSON.stringify({ error: { message: 'Ditolak' } }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      });
    await assert.rejects(api('/forbidden'), /Ditolak/);

    globalThis.fetch = async () =>
      new Response(JSON.stringify({ error: { message: 'Sesi habis' } }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    await assert.rejects(api('/courses'), /Sesi habis/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
