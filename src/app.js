// Express application factory. Exported without listening so tests can drive it directly.
const path = require('path');
const express = require('express');
const session = require('express-session');
const MySQLStore = require('express-mysql-session')(session);
const helmet = require('helmet');
const cors = require('cors');
const config = require('./config');
const pool = require('./db/pool');
const csrf = require('./middleware/csrf');
const { exposeUser } = require('./middleware/auth');

function createApp() {
  const app = express();
  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, 'views'));
  app.disable('x-powered-by');
  // 'YYYY-MM-DD' -> '5 Mar 2025' (pure string handling, so no timezone surprises).
  app.locals.formatDate = (iso) => {
    const [y, m, d] = String(iso).split('-').map(Number);
    return `${d} ${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][m - 1]} ${y}`;
  };
  if (config.isProduction) app.set('trust proxy', 1); // behind Railway's proxy: needed for secure cookies and real client IPs

  // Security headers, including a strict Content-Security-Policy (no inline scripts).
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        fontSrc: ["'self'"],
        imgSrc: ["'self'", 'data:'],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
      },
    },
  }));

  // CORS: this app is same-origin, so only its own origin (plus an optional configured one)
  // is allowed. Requests from other origins get no CORS headers and the browser blocks them.
  app.use(cors({ origin: config.allowedOrigin ? [config.allowedOrigin] : false }));

  app.use(express.static(path.join(__dirname, '..', 'public')));
  app.use(express.urlencoded({ extended: false, limit: '20kb' }));

  const store = new MySQLStore({ createDatabaseTable: false }, pool);
  app.locals.sessionStore = store; // exposed so tests can stop its cleanup timer
  app.use(session({
    name: 'sid',
    secret: config.sessionSecret,
    store,
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', secure: config.isProduction, maxAge: 2 * 60 * 60 * 1000 },
  }));

  app.use(exposeUser);

  // One-shot success message that survives a redirect.
  app.use((req, res, next) => {
    res.locals.flash = req.session.flash || null;
    delete req.session.flash;
    next();
  });

  app.use(csrf);

  app.use(require('./routes/public'));
  app.use(require('./routes/auth'));
  app.use(require('./routes/projects'));

  app.use((req, res) => res.status(404).render('error', { title: 'Not found', status: 404, message: 'Page not found.' }));

  // Central error handler: log details server-side, show a generic message to the user.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    const message = status === 403 ? 'Your form session expired or was invalid. Go back, refresh and try again.' : 'Something went wrong.';
    // The error may arrive after another response has started (e.g. the session store failing
    // while saving). Sending twice would crash the process, so only send if nothing has gone yet.
    if (res.headersSent) return;
    res.status(status).render('error', { title: 'Error', status, message }, (renderError, html) => {
      if (!res.headersSent) res.send(renderError ? message : html);
    });
  });

  return app;
}

module.exports = createApp;
