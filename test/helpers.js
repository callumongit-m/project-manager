// Shared test setup: uses a separate database so development data is never touched.
process.env.NODE_ENV = 'test';
// High limits so ordinary tests are not throttled; ratelimit.test.js sets a low one first.
process.env.LOGIN_LIMIT = process.env.LOGIN_LIMIT || '1000';
process.env.REGISTER_LIMIT = process.env.REGISTER_LIMIT || '1000';
process.env.DB_NAME = process.env.TEST_DB_NAME || 'projectmanager_test';

const request = require('supertest');
const bcrypt = require('bcrypt');
const initSchema = require('../src/db/init');
const pool = require('../src/db/pool');
const createApp = require('../src/app');

const PASSWORD = 'Passw0rdTest';

async function resetDb() {
  await initSchema();
  await pool.query('DELETE FROM projects');
  await pool.query('DELETE FROM users');
  await pool.query('DELETE FROM sessions');
}

async function addUser(username, email = `${username}@example.com`) {
  const hash = await bcrypt.hash(PASSWORD, 4);
  const [r] = await pool.execute('INSERT INTO users (username, password, email) VALUES (?, ?, ?)', [username, hash, email]);
  return r.insertId;
}

async function addProject(uid, overrides = {}) {
  const p = { title: 'Sample project', start_date: '2025-01-10', end_date: '2025-06-10', short_description: 'A sample description for tests.', phase: 'design', ...overrides };
  const [r] = await pool.execute(
    'INSERT INTO projects (title, start_date, end_date, short_description, phase, uid) VALUES (?, ?, ?, ?, ?, ?)',
    [p.title, p.start_date, p.end_date, p.short_description, p.phase, uid]);
  return r.insertId;
}

// Reads the CSRF token out of a rendered form.
async function csrfFrom(agent, url) {
  const res = await agent.get(url);
  const m = /name="_csrf" value="([a-f0-9]+)"/.exec(res.text);
  if (!m) throw new Error(`no csrf token on ${url} (status ${res.status})`);
  return m[1];
}

async function loginAs(app, username) {
  const agent = request.agent(app);
  const _csrf = await csrfFrom(agent, '/login');
  const res = await agent.post('/login').type('form').send({ _csrf, username, password: PASSWORD });
  if (res.status !== 302) throw new Error(`login failed: ${res.status}`);
  return agent;
}

// Stops the session store's expiry timer, then closes the pool, so the test process can exit.
async function shutdown(app) {
  await new Promise((resolve) => { app.locals.sessionStore.close(); resolve(); });
  await pool.end().catch(() => {});
}

const validProject = (o = {}) => ({ title: 'New project', start_date: '2025-02-01', end_date: '2025-08-01', short_description: 'Ten or more characters here.', phase: 'design', ...o });

module.exports = { request, pool, createApp, resetDb, addUser, addProject, csrfFrom, loginAs, validProject, shutdown, PASSWORD };
