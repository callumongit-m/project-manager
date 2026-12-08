// CSRF protection: synchroniser-token pattern.
// A random token is stored in the server-side session and embedded in every form as
// a hidden field; every state-changing request must send it back unchanged.
const crypto = require('crypto');

function csrfToken(req) {
  if (!req.session.csrf) req.session.csrf = crypto.randomBytes(32).toString('hex');
  return req.session.csrf;
}

function csrf(req, res, next) {
  // Views call csrfToken(); the session (and token) is only created when a form is rendered.
  res.locals.csrfToken = () => csrfToken(req);

  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();

  const sent = Buffer.from(String((req.body && req.body._csrf) || ''));
  const expected = Buffer.from(req.session.csrf || '');
  if (expected.length === 0 || sent.length !== expected.length || !crypto.timingSafeEqual(sent, expected)) {
    const err = new Error('Invalid or missing CSRF token');
    err.status = 403;
    return next(err);
  }
  return next();
}

module.exports = csrf;
