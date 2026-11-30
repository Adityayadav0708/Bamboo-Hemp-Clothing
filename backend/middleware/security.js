/**
 * Lightweight zero-dependency security middleware for Express.
 * Adds hardened HTTP response headers and bounded in-memory rate limiting.
 */

const securityHeaders = (req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
};

const getClientIp = (req) => {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
};

/**
 * Create an in-memory fixed-window rate limiter with bounded memory cleanup.
 * @param {object} opts
 * @param {number} [opts.windowMs=60000]
 * @param {number} [opts.max=120]
 * @param {string} [opts.keyPrefix='api']
 * @param {string} [opts.message]
 */
const createRateLimiter = ({
  windowMs = 60 * 1000,
  max = 120,
  keyPrefix = 'api',
  message = 'Too many requests. Please try again shortly.'
} = {}) => {
  const hits = new Map();

  // Periodically prune expired keys without holding the Node event loop open
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits.entries()) {
      if (entry.resetAt <= now) {
        hits.delete(key);
      }
    }
  }, Math.max(windowMs, 30 * 1000));
  if (typeof timer.unref === 'function') {
    timer.unref();
  }

  return (req, res, next) => {
    const now = Date.now();
    const key = `${keyPrefix}:${getClientIp(req)}`;
    let entry = hits.get(key);

    if (!entry || entry.resetAt <= now) {
      // Bound map size under extreme IP spray
      if (hits.size > 10000) {
        hits.clear();
      }
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }

    entry.count += 1;
    const remaining = Math.max(0, max - entry.count);
    const resetSeconds = Math.ceil((entry.resetAt - now) / 1000);

    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(resetSeconds));

    if (entry.count > max) {
      res.setHeader('Retry-After', String(Math.max(1, resetSeconds)));
      return res.status(429).json({
        success: false,
        error: message
      });
    }

    next();
  };
};

const authRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 120,
  keyPrefix: 'auth',
  message: 'Too many authentication attempts. Please wait a minute and try again.'
});

const leadRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 60,
  keyPrefix: 'lead',
  message: 'Too many form submissions. Please try again in a minute.'
});

const apiRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 600,
  keyPrefix: 'general',
  message: 'API rate limit exceeded. Please slow down.'
});

module.exports = {
  securityHeaders,
  createRateLimiter,
  authRateLimiter,
  leadRateLimiter,
  apiRateLimiter
};
