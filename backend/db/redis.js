import Redis from 'ioredis';

const MEMORY_MAX = 300;
const memoryStore = new Map();
const stats = { hits: 0, misses: 0 };

let client = null;
let redisReady = false;
let lastWarnTs = 0;

function warnOnce(msg) {
  const now = Date.now();
  if (now - lastWarnTs > 30000) {
    lastWarnTs = now;
    console.warn(msg);
  }
}

export async function connectRedis() {
  const url = (process.env.REDIS_URL || '').trim();
  if (!url) {
    console.log('REDIS_URL not set — using in-memory cache fallback.');
    return false;
  }

  client = new Redis(url, {
    lazyConnect: true,
    connectTimeout: 2500,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    retryStrategy(times) {
      // Back off up to 30s so offline local dev stays quiet
      return Math.min(times * 2000, 30000);
    },
  });

  client.on('ready', () => {
    redisReady = true;
    console.log('Redis connected for EMOTIQ caching & rate-limiting.');
  });

  client.on('close', () => {
    redisReady = false;
  });

  client.on('error', (err) => {
    redisReady = false;
    warnOnce(`Redis unavailable (${err.message}) — using in-memory cache fallback.`);
  });

  try {
    await client.connect();
    return true;
  } catch (err) {
    redisReady = false;
    warnOnce(`Redis connection warning (${err.message}) — running with memory cache fallback.`);
    return false;
  }
}

export function isRedisReady() {
  return Boolean(client && redisReady && client.status === 'ready');
}

export function getRedisClient() {
  return isRedisReady() ? client : null;
}

export async function cacheGet(key) {
  if (isRedisReady()) {
    try {
      const raw = await client.get(key);
      if (raw !== null) {
        stats.hits += 1;
        return JSON.parse(raw);
      }
      stats.misses += 1;
      return null;
    } catch {
      // Fall through to memory store
    }
  }

  const entry = memoryStore.get(key);
  if (entry && entry.expiresAt > Date.now()) {
    stats.hits += 1;
    return entry.value;
  }
  if (entry) memoryStore.delete(key);
  stats.misses += 1;
  return null;
}

export async function cacheSet(key, value, ttlSeconds = 600) {
  if (isRedisReady()) {
    try {
      await client.set(key, JSON.stringify(value), 'EX', Math.max(1, ttlSeconds));
      return true;
    } catch {
      // Fall through to memory store
    }
  }

  if (memoryStore.size >= MEMORY_MAX) {
    const oldestKey = memoryStore.keys().next().value;
    if (oldestKey) memoryStore.delete(oldestKey);
  }
  memoryStore.set(key, {
    value,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });
  return true;
}

export async function cacheDel(key) {
  memoryStore.delete(key);
  if (isRedisReady()) {
    try {
      await client.del(key);
    } catch {
      // Ignore transient Redis error
    }
  }
}

export async function getCacheStats() {
  const ready = isRedisReady();
  let keyCount = memoryStore.size;
  if (ready) {
    try {
      keyCount = await client.dbsize();
    } catch {
      // Ignore
    }
  }

  return {
    connected: ready,
    mode: ready ? 'redis' : 'memory-fallback',
    hits: stats.hits,
    misses: stats.misses,
    keys: keyCount,
  };
}
