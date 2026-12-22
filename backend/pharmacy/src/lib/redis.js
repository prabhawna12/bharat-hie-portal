/**
 * Redis connection (cache + BullMQ). Redis is optional in development: when REDIS_URL is not
 * set, an in-memory cache and an in-process scheduler are used instead.
 */
const config = require('../config');

let client = null;
let available = false;

function getRedis() {
  if (!config.redisUrl) return null;
  if (!client) {
    const Redis = require('ioredis');
    client = new Redis(config.redisUrl, { maxRetriesPerRequest: null, lazyConnect: false, enableOfflineQueue: true });
    client.on('ready', () => { available = true; });
    client.on('error', (e) => { available = false; if (!config.isTest) console.warn('[redis]', e.message); });
  }
  return client;
}

// ---- cache (Redis if available, else in-memory with TTL) -----------------
const mem = new Map();
const cache = {
  async get(key) {
    const r = getRedis();
    if (r && available) { const v = await r.get(`cache:${key}`); return v ? JSON.parse(v) : null; }
    const hit = mem.get(key);
    if (!hit || hit.exp < Date.now()) { mem.delete(key); return null; }
    return hit.value;
  },
  async set(key, value, ttlSeconds = 60) {
    const r = getRedis();
    if (r && available) { await r.set(`cache:${key}`, JSON.stringify(value), 'EX', ttlSeconds); return; }
    mem.set(key, { value, exp: Date.now() + ttlSeconds * 1000 });
  },
  async del(prefix) {
    const r = getRedis();
    if (r && available) {
      const keys = await r.keys(`cache:${prefix}*`);
      if (keys.length) await r.del(keys);
    }
    for (const k of mem.keys()) if (k.startsWith(prefix)) mem.delete(k);
  },
  async wrap(key, ttl, fn) {
    const hit = await cache.get(key);
    if (hit !== null) return hit;
    const v = await fn();
    await cache.set(key, v, ttl);
    return v;
  },
};

async function closeRedis() { if (client) { await client.quit().catch(() => {}); client = null; } }

module.exports = { getRedis, cache, closeRedis, isRedisAvailable: () => available };
