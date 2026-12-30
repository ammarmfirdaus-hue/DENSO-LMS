'use strict';

describe('redis-store service', () => {
  const origNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.NODE_ENV = origNodeEnv;
    jest.resetModules();
    jest.clearAllMocks();
  });

  test('falls back cleanly when Redis is disabled in test mode', async () => {
    jest.doMock('../../src/config/env', () => ({ REDIS_URL: '' }));
    const store = require('../../src/services/redis-store');

    expect(store.isRedisEnabled()).toBe(false);
    expect(store.isRedisReady()).toBe(false);
    expect(await store.pingRedis()).toEqual({ configured: false, ok: true, skipped: true });
    expect(await store.get('k')).toBeNull();
    expect(await store.set('k', 'v', 60)).toBe(false);
    expect(await store.del('k')).toBe(false);
    expect(() => store.publishJson('ch', { ok: true })).not.toThrow();

    const rl = store.createRedisRateLimitStore('test:rl:');
    rl.init({ windowMs: 1000 });
    const h1 = await rl.increment('ip1');
    const h2 = await rl.increment('ip1');
    expect(h1.totalHits).toBe(1);
    expect(h2.totalHits).toBe(2);
    await rl.decrement('ip1');
    const h3 = await rl.increment('ip1');
    expect(h3.totalHits).toBe(2);
    await rl.resetKey('ip1');
    const h4 = await rl.increment('ip1');
    expect(h4.totalHits).toBe(1);

    await store.closeRedis();
  });

  test('uses ioredis client for cache, pubsub, rate limiting, and error fallback', async () => {
    process.env.NODE_ENV = 'production';
    const handlers = new Map();
    const mockClient = {
      status: 'ready',
      on: jest.fn((evt, fn) => {
        if (!handlers.has(evt)) handlers.set(evt, []);
        handlers.get(evt).push(fn);
      }),
      connect: jest.fn(() => Promise.resolve()),
      ping: jest.fn(() => Promise.resolve('PONG')),
      get: jest.fn(() => Promise.resolve('cached-value')),
      set: jest.fn(() => Promise.resolve('OK')),
      del: jest.fn(() => Promise.resolve(1)),
      publish: jest.fn(() => Promise.resolve(1)),
      subscribe: jest.fn(() => Promise.resolve(1)),
      incr: jest.fn(() => Promise.resolve(1)),
      pttl: jest.fn(() => Promise.resolve(-1)),
      pexpire: jest.fn(() => Promise.resolve(1)),
      decr: jest.fn(() => Promise.resolve(0)),
      quit: jest.fn(() => Promise.resolve('OK')),
    };

    jest.doMock('ioredis', () => jest.fn(() => mockClient));
    jest.doMock('../../src/config/env', () => ({ REDIS_URL: 'redis://127.0.0.1:6379' }));
    jest.doMock('../../src/services/app-logger', () => ({ logAppEvent: jest.fn() }));

    const store = require('../../src/services/redis-store');

    expect(store.isRedisEnabled()).toBe(true);
    expect(await store.pingRedis()).toEqual({ configured: true, ok: true });
    expect(store.isRedisReady()).toBe(true);

    expect(await store.get('k')).toBe('cached-value');
    expect(await store.set('k', 'v', 30)).toBe(true);
    expect(mockClient.set).toHaveBeenCalledWith('k', 'v', 'EX', 30);
    expect(await store.set('k2', 'v2', 0)).toBe(true);
    expect(mockClient.set).toHaveBeenCalledWith('k2', 'v2');
    expect(await store.del('k')).toBe(true);

    // PubSub delivery ignores self-origin and malformed JSON.
    const received = [];
    const unsub = store.subscribeJson('dls:events', (payload) => received.push(payload));
    store.publishJson('dls:events', { type: 'ping' });
    const messageHandler = handlers.get('message')[0];
    messageHandler('dls:events', JSON.stringify({ originInstanceId: store.INSTANCE_ID, payload: { ignore: true } }));
    messageHandler('dls:events', '{not-json');
    messageHandler('dls:events', JSON.stringify({ originInstanceId: 'other-node', payload: { ok: 1 } }));
    messageHandler('empty:ch', JSON.stringify({ originInstanceId: 'other-node', payload: { ok: 2 } }));
    expect(received).toEqual([{ ok: 1 }]);
    unsub();

    // Error guard logs cleanly outside test mode.
    handlers.get('error')[0](new Error('socket reset'));

    // Distributed rate limit store uses Redis, then falls back cleanly on error.
    const rl = store.createRedisRateLimitStore('rl:');
    rl.init({ windowMs: 5000 });
    const r1 = await rl.increment('u1');
    expect(r1.totalHits).toBe(1);
    expect(mockClient.pexpire).toHaveBeenCalledWith('rl:u1', 5000);
    await rl.decrement('u1');
    expect(mockClient.decr).toHaveBeenCalledWith('rl:u1');
    await rl.resetKey('u1');
    expect(mockClient.del).toHaveBeenCalledWith('rl:u1');

    mockClient.ping.mockRejectedValueOnce(new Error('down'));
    expect(await store.pingRedis()).toEqual({ configured: true, ok: false, error: 'down' });
    mockClient.get.mockRejectedValueOnce(new Error('down'));
    expect(await store.get('k')).toBeNull();
    mockClient.set.mockRejectedValueOnce(new Error('down'));
    expect(await store.set('k', 'v')).toBe(false);
    mockClient.del.mockRejectedValueOnce(new Error('down'));
    expect(await store.del('k')).toBe(false);
    mockClient.incr.mockRejectedValueOnce(new Error('down'));
    expect((await rl.increment('u1')).totalHits).toBe(1);

    await store.closeRedis();
    expect(store.isRedisReady()).toBe(false);
  });
});
