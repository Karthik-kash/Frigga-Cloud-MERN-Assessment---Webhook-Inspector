const rateLimit = require('express-rate-limit');

const make = (windowMs, limit, message, skipInTest = false) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => skipInTest && process.env.NODE_ENV === 'test',
    handler: (req, res) => res.status(429).json({ error: { message } }),
  });

// Slows password guessing and account creation.
const authLimiter = make(15 * 60 * 1000, 30, 'Too many attempts. Try again in a few minutes.', true);
// The public form endpoint is unauthenticated, so cap it per IP.
const publicFormLimiter = make(60 * 1000, 10, 'Too many submissions. Try again shortly.', true);
const publicReadLimiter = make(60 * 1000, 120, 'Rate limit exceeded.', true);

module.exports = { authLimiter, publicFormLimiter, publicReadLimiter };
