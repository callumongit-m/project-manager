// Brute-force protection for credential endpoints, keyed by client IP.
const rateLimit = require('express-rate-limit');

const make = (max, windowMinutes) => rateLimit({
  windowMs: windowMinutes * 60 * 1000,
  limit: max,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => res.status(429).render('error', {
    title: 'Too many attempts', status: 429,
    message: `Too many attempts. Please wait ${windowMinutes} minutes and try again.`,
  }),
});

// Limits can be overridden via env so tests can trigger them quickly.
module.exports = {
  loginLimiter: make(Number(process.env.LOGIN_LIMIT) || 10, 15),   // login attempts / 15 min / IP
  registerLimiter: make(Number(process.env.REGISTER_LIMIT) || 10, 60), // registrations / hour / IP
};
