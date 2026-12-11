import { getRedisClient } from '../db/redis.js';

const memoryBuckets = new Map();

/**
 * Redis-backed fixed-window rate limiter with automatic in-memory fallback.
 */
export function createRateLimiter({ prefix = 'rl', windowSeconds = 60, maxRequests = 30 } = {}) {
  return async function rateLimitMiddleware(req, res, next) {
    const ip = (req.ip || req.headers['x-forwarded-for'] || 'unknown').toString().split(',')[0].trim();
    const bucketKey = `${prefix}:${ip}`;

    try {
      const redis = getRedisClient();
      let count;
      let ttl = windowSeconds;

      if (redis) {
        count = await redis.incr(bucketKey);
        if (count === 1) {
          await redis.expire(bucketKey, windowSeconds);
        } else {
          const remainingTtl = await redis.ttl(bucketKey);
          if (remainingTtl > 0) ttl = remainingTtl;
        }
      } else {
        const now = Date.now();
        const existing = memoryBuckets.get(bucketKey);
        if (!existing || existing.resetAt <= now) {
          count = 1;
          memoryBuckets.set(bucketKey, { count: 1, resetAt: now + windowSeconds * 1000 });
        } else {
          existing.count += 1;
          count = existing.count;
          ttl = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
        }
      }

      res.setHeader('X-RateLimit-Limit', String(maxRequests));
      res.setHeader('X-RateLimit-Remaining', String(Math.max(0, maxRequests - count)));

      if (count > maxRequests) {
        return res.status(429).json({
          error: `Too many requests. Please try again in ${ttl} seconds.`,
        });
      }
      return next();
    } catch {
      return next();
    }
  };
}
