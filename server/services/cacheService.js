import { logger } from '../utils/logger.js';

const CACHE_TTL_SECONDS = Number(process.env.CACHE_TTL_SECONDS || 300);
const redisEnabled = String(process.env.REDIS_ENABLED || 'false').toLowerCase() === 'true';

let redisClient = null;
let redisReady = false;
const memoryCache = new Map();

const now = () => Date.now();

const cleanupMemoryCache = () => {
  const timestamp = now();
  for (const [key, item] of memoryCache.entries()) {
    if (item.expiresAt <= timestamp) {
      memoryCache.delete(key);
    }
  }
};

export const initCache = async () => {
  if (!redisEnabled) {
    logger.info('Redis disabled; using in-memory cache fallback');
    return;
  }

  try {
    const { createClient } = await import('redis');
    redisClient = createClient({
      url: process.env.REDIS_URL || 'redis://localhost:6379',
    });

    redisClient.on('error', (error) => {
      redisReady = false;
      logger.warn('Redis client error; falling back to in-memory cache', { error: error.message });
    });

    await redisClient.connect();
    redisReady = true;
    logger.info('Redis cache initialized successfully');
  } catch (error) {
    redisReady = false;
    redisClient = null;
    logger.warn('Failed to initialize Redis; using in-memory cache', { error: error.message });
  }
};

export const getCache = async (key) => {
  if (redisReady && redisClient) {
    const value = await redisClient.get(key);
    return value ? JSON.parse(value) : null;
  }

  cleanupMemoryCache();
  const item = memoryCache.get(key);
  if (!item) return null;
  if (item.expiresAt <= now()) {
    memoryCache.delete(key);
    return null;
  }
  return item.value;
};

export const setCache = async (key, value, ttlSeconds = CACHE_TTL_SECONDS) => {
  if (redisReady && redisClient) {
    await redisClient.set(key, JSON.stringify(value), {
      EX: ttlSeconds,
    });
    return;
  }

  memoryCache.set(key, {
    value,
    expiresAt: now() + ttlSeconds * 1000,
  });
};

export const invalidateCacheByPrefix = async (prefix) => {
  if (redisReady && redisClient) {
    const keys = await redisClient.keys(`${prefix}*`);
    if (keys.length > 0) {
      await redisClient.del(keys);
    }
    return;
  }

  for (const key of memoryCache.keys()) {
    if (key.startsWith(prefix)) {
      memoryCache.delete(key);
    }
  }
};

export const cacheWithFallback = async (key, builder, ttlSeconds = CACHE_TTL_SECONDS) => {
  const cached = await getCache(key);
  if (cached) {
    return cached;
  }

  const fresh = await builder();
  await setCache(key, fresh, ttlSeconds);
  return fresh;
};

export const closeCache = async () => {
  if (redisReady && redisClient) {
    await redisClient.quit();
  }
};

export default {
  initCache,
  getCache,
  setCache,
  invalidateCacheByPrefix,
  cacheWithFallback,
  closeCache,
};
