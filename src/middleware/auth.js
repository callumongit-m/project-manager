// Authentication gate: routes behind requireLogin need a logged-in session.
function requireLogin(req, res, next) {
  if (req.session.uid) return next();
  req.session.returnTo = req.method === 'GET' ? req.originalUrl : '/my-projects';
  return res.redirect('/login');
}

// Makes the current user available to every view as `currentUser`.
function exposeUser(req, res, next) {
  res.locals.currentUser = req.session.uid ? { uid: req.session.uid, username: req.session.username } : null;
  next();
}

module.exports = { requireLogin, exposeUser };
