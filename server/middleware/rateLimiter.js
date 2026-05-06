import { rateLimit } from 'express-rate-limit';

const isProduction = process.env.NODE_ENV === 'production';
const rateLimitEnabled = String(process.env.RATE_LIMIT_ENABLED ?? 'true').toLowerCase() !== 'false';

const buildRateLimitHandler = (defaultMessage) => (req, res) => {
  const retryAfterHeader = res.getHeader('Retry-After');
  const retryAfterSeconds = Number(retryAfterHeader);

  res.status(429).json({
    error: defaultMessage,
    retryAfterSeconds: Number.isFinite(retryAfterSeconds) ? retryAfterSeconds : null,
  });
};

const authAttemptKey = (req) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  return `${req.ip}:${email || 'anonymous'}`;
};

/**
 * General API rate limiter
 * 100 requests per 15 minutes
 */
export const apiLimiter = rateLimit({
  windowMs: Number(process.env.API_RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000),
  max: Number(process.env.API_RATE_LIMIT_MAX || 100),
  standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
  legacyHeaders: false, // Disable the `X-RateLimit-*` headers
  handler: buildRateLimitHandler('Too many requests from this IP, please try again later.'),
  skip: () => !rateLimitEnabled,
});

/**
 * Strict rate limiter for authentication endpoints
 * 5 attempts per 10 minutes
 */
export const authLimiter = rateLimit({
  windowMs: Number(process.env.AUTH_RATE_LIMIT_WINDOW_MS || 10 * 60 * 1000),
  max: Number(process.env.AUTH_RATE_LIMIT_MAX || 5),
  standardHeaders: true,
  legacyHeaders: false,
  handler: buildRateLimitHandler('Too many authentication attempts, please try again later.'),
  keyGenerator: authAttemptKey,
  skipSuccessfulRequests: true,
  skip: () => !rateLimitEnabled,
});

export default { apiLimiter, authLimiter };
