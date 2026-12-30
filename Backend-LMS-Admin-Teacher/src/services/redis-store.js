const crypto = require('node:crypto');
const Redis = require('ioredis');
const env = require('../config/env');
const { logAppEvent } = require('./app-logger');

const INSTANCE_ID = crypto.randomUUID().slice(0, 12);
let primaryClient = null;
let subscriberClient = null;
let initialized = false;
const channelHandlers = new Map();

function buildRedisOptions() {
  return {
    maxRetriesPerRequest: 1,
    enableReadyCheck: true,
    lazyConnect: true,
    retryStrategy: (times) => (times > 5 ? null : Math.min(times * 250, 2000)),
  };
}

function attachRedisErrorGuard(client, label) {
  client.on('error', (err) => {
    if (process.env.NODE_ENV !== 'test') {
      logAppEvent({
        level: 'WARNING',
        action: 'REDIS',
        resource: label,
        message: `Redis warning: ${err?.message || 'connection issue'}`,
      });
    }
  });
}

function ensureClients() {
  if (!env.REDIS_URL || process.env.NODE_ENV === 'test') return null;
  if (initialized && primaryClient) return primaryClient;
  initialized = true;
  try {
    primaryClient = new Redis(env.REDIS_URL, buildRedisOptions());
    attachRedisErrorGuard(primaryClient, 'PRIMARY');
    void primaryClient.connect().catch(() => {});

    subscriberClient = new Redis(env.REDIS_URL, buildRedisOptions());
    attachRedisErrorGuard(subscriberClient, 'SUBSCRIBER');
    subscriberClient.on('message', (channel, raw) => {
      const handlers = channelHandlers.get(channel);
      if (!handlers?.size) return;
      try {
        const msg = JSON.parse(raw);
        if (msg?.originInstanceId === INSTANCE_ID) return;
        for (const fn of handlers) fn(msg.payload);
      } catch {
        /* ignore malformed pubsub frame */
      }
    });
    void subscriberClient.connect().catch(() => {});
  } catch {
    primaryClient = null;
    subscriberClient = null;
  }
  return primaryClient;
}

function isRedisEnabled() {
  return Boolean(env.REDIS_URL);
}

function isRedisReady() {
  return Boolean(primaryClient?.status === 'ready');
}

async function pingRedis() {
  const client = ensureClients();
  if (!client) return { configured: false, ok: true, skipped: true };
  try {
    const pong = await client.ping();
    return { configured: true, ok: pong === 'PONG' };
  } catch (err) {
    return { configured: true, ok: false, error: err?.message || 'REDIS_UNAVAILABLE' };
  }
}

async function get(key) {
  const client = ensureClients();
  if (client?.status !== 'ready') return null;
  try {
    return await client.get(key);
  } catch {
    return null;
  }
}

async function set(key, value, ttlSeconds = 300) {
  const client = ensureClients();
  if (client?.status !== 'ready') return false;
  try {
    if (ttlSeconds > 0) await client.set(key, String(value), 'EX', Math.ceil(ttlSeconds));
    else await client.set(key, String(value));
    return true;
  } catch {
    return false;
  }
}

async function del(key) {
  const client = ensureClients();
  if (client?.status !== 'ready') return false;
  try {
    await client.del(key);
    return true;
  } catch {
    return false;
  }
}

function publishJson(channel, payload) {
  const client = ensureClients();
  if (client?.status !== 'ready') return;
  const frame = JSON.stringify({ originInstanceId: INSTANCE_ID, payload });
  void client.publish(channel, frame).catch(() => {});
}

function subscribeJson(channel, handler) {
  ensureClients();
  let setRef = channelHandlers.get(channel);
  if (!setRef) {
    setRef = new Set();
    channelHandlers.set(channel, setRef);
    if (subscriberClient) {
      void subscriberClient.subscribe(channel).catch(() => {});
    }
  }
  setRef.add(handler);
  return () => setRef.delete(handler);
}

// Express-rate-limit compatible distributed store with per-process Map fallback when Redis is absent/down.
function createRedisRateLimitStore(prefix = 'dls:rl:') {
  let windowMs = 60_000;
  const fallback = new Map();

  function incrementLocal(key) {
    const now = Date.now();
    const entry = fallback.get(key);
    if (!entry || entry.resetAt <= now) {
      const next = { totalHits: 1, resetAt: now + windowMs };
      fallback.set(key, next);
      return { totalHits: 1, resetTime: new Date(next.resetAt) };
    }
    entry.totalHits += 1;
    return { totalHits: entry.totalHits, resetTime: new Date(entry.resetAt) };
  }

  return {
    init(options) {
      if (options?.windowMs) windowMs = options.windowMs;
    },
    async increment(key) {
      const client = ensureClients();
      const fullKey = `${prefix}${key}`;
      if (client?.status === 'ready') {
        try {
          const hits = await client.incr(fullKey);
          let pttl = await client.pttl(fullKey);
          if (hits === 1 || pttl < 0) {
            await client.pexpire(fullKey, windowMs);
            pttl = windowMs;
          }
          return { totalHits: hits, resetTime: new Date(Date.now() + Math.max(1000, pttl)) };
        } catch {
          /* fall back seamlessly to local counter */
        }
      }
      return incrementLocal(fullKey);
    },
    async decrement(key) {
      const client = ensureClients();
      const fullKey = `${prefix}${key}`;
      if (client?.status === 'ready') {
        try {
          await client.decr(fullKey);
          return;
        } catch {
          /* ignore */
        }
      }
      const entry = fallback.get(fullKey);
      if (entry && entry.totalHits > 0) entry.totalHits -= 1;
    },
    async resetKey(key) {
      const fullKey = `${prefix}${key}`;
      fallback.delete(fullKey);
      const client = ensureClients();
      if (client?.status === 'ready') {
        try {
          await client.del(fullKey);
        } catch {
          /* ignore */
        }
      }
    },
  };
}

async function closeRedis() {
  const tasks = [];
  if (subscriberClient) tasks.push(subscriberClient.quit().catch(() => {}));
  if (primaryClient) tasks.push(primaryClient.quit().catch(() => {}));
  await Promise.all(tasks);
  subscriberClient = null;
  primaryClient = null;
  initialized = false;
}

module.exports = {
  INSTANCE_ID,
  isRedisEnabled,
  isRedisReady,
  pingRedis,
  get,
  set,
  del,
  publishJson,
  subscribeJson,
  createRedisRateLimitStore,
  closeRedis,
};
