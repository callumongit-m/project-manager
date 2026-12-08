// Registration, login and logout.
const express = require('express');
const bcrypt = require('bcrypt');
const users = require('../repos/users');
const config = require('../config');
const { validateRegistration, validateLogin } = require('../validation/rules');
const { loginLimiter, registerLimiter } = require('../middleware/rateLimit');

const router = express.Router();

// A real bcrypt hash of a random string. Compared against when the username is unknown
// so that response time does not reveal whether an account exists.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', config.bcryptCost);

// Replaces the session ID (prevents session fixation) and stores the logged-in user.
function startSession(req, user) {
  return new Promise((resolve, reject) => {
    const returnTo = req.session.returnTo;
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.uid = user.uid;
      req.session.username = user.username;
      req.session.returnTo = returnTo;
      return req.session.save((e) => (e ? reject(e) : resolve()));
    });
  });
}

router.get('/register', (req, res) => {
  res.render('auth/register', { title: 'Register', values: {}, errors: {} });
});

router.post('/register', registerLimiter, async (req, res) => {
  const { values, errors } = validateRegistration(req.body);
  if (Object.keys(errors).length === 0) {
    const taken = await users.findConflicts(values.username, values.email);
    if (taken.username) errors.username = 'That username is already taken.';
    if (taken.email) errors.email = 'That email is already registered.';
  }
  if (Object.keys(errors).length) {
    return res.status(400).render('auth/register', { title: 'Register', values: { ...values, password: '', confirmPassword: '' }, errors });
  }
  const passwordHash = await bcrypt.hash(values.password, config.bcryptCost);
  try {
    await users.create({ username: values.username, email: values.email, passwordHash });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') { // lost a race with a concurrent registration
      errors.username = 'That username or email is already registered.';
      return res.status(400).render('auth/register', { title: 'Register', values: { ...values, password: '', confirmPassword: '' }, errors });
    }
    throw err;
  }
  req.session.flash = 'Account created. Please log in.';
  return res.redirect('/login');
});

router.get('/login', (req, res) => {
  res.render('auth/login', { title: 'Log in', values: {}, errors: {}, formError: null });
});

router.post('/login', loginLimiter, async (req, res) => {
  const { values, errors } = validateLogin(req.body);
  if (Object.keys(errors).length) {
    return res.status(400).render('auth/login', { title: 'Log in', values: { username: values.username }, errors, formError: null });
  }
  const user = await users.findByUsername(values.username);
  const ok = await bcrypt.compare(values.password, user ? user.password : DUMMY_HASH);
  if (!user || !ok) {
    // One generic message for both "no such user" and "wrong password".
    return res.status(401).render('auth/login', {
      title: 'Log in', values: { username: values.username }, errors: {}, formError: 'Incorrect username or password.',
    });
  }
  const returnTo = req.session.returnTo;
  await startSession(req, user);
  delete req.session.returnTo;
  return res.redirect(returnTo && returnTo.startsWith('/') && !returnTo.startsWith('//') ? returnTo : '/my-projects');
});

router.post('/logout', (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie('sid');
    return res.redirect('/');
  });
});

module.exports = router;
