// Functional requirements: public browsing/search/register and registered-user project management.
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

let app; let alice; let bob;

before(async () => {
  await h.resetDb();
  app = h.createApp();
  alice = await h.addUser('alice');
  bob = await h.addUser('bob');
  await h.addProject(alice, { title: 'Website Redesign', start_date: '2025-03-01', end_date: '2025-09-01', phase: 'development' });
  await h.addProject(alice, { title: 'Mobile App', start_date: '2025-04-15', phase: 'testing' });
  await h.addProject(bob, { title: '100% Coverage Drive', start_date: '2025-05-20', phase: 'complete' });
});
after(() => h.shutdown(app));

describe('public users', () => {
  test('list shows title, start date and short description', async () => {
    const res = await h.request(app).get('/');
    assert.equal(res.status, 200);
    assert.match(res.text, /Website Redesign/);
    assert.match(res.text, /1 Mar 2025/);
    assert.match(res.text, /A sample description for tests\./);
  });

  test('detail shows end date, phase and owner email', async () => {
    const [[row]] = await h.pool.query("SELECT pid FROM projects WHERE title = 'Website Redesign'");
    const res = await h.request(app).get(`/projects/${row.pid}`);
    assert.equal(res.status, 200);
    assert.match(res.text, /1 Sep 2025/);
    assert.match(res.text, /development/);
    assert.match(res.text, /alice@example\.com/);
  });

  test('unknown project is 404', async () => {
    assert.equal((await h.request(app).get('/projects/999999')).status, 404);
  });

  test('search by title substring (case-insensitive)', async () => {
    const res = await h.request(app).get('/?q=redesign');
    assert.match(res.text, /Website Redesign/);
    assert.doesNotMatch(res.text, /Mobile App/);
  });

  test('search by exact start date', async () => {
    const res = await h.request(app).get('/?q=2025-04-15');
    assert.match(res.text, /Mobile App/);
    assert.doesNotMatch(res.text, /Website Redesign/);
  });

  test('search by start date range', async () => {
    const res = await h.request(app).get('/?from=2025-04-01&to=2025-04-30');
    assert.match(res.text, /Mobile App/);
    assert.doesNotMatch(res.text, /Website Redesign/);
  });

  test('LIKE wildcards in the search box are matched literally', async () => {
    const pct = await h.request(app).get('/?q=%25');
    assert.match(pct.text, /100% Coverage Drive/);
    assert.doesNotMatch(pct.text, /Website Redesign/);
  });

  test('filter by phase', async () => {
    const res = await h.request(app).get('/?phase=complete');
    assert.match(res.text, /100% Coverage Drive/);
    assert.doesNotMatch(res.text, /Mobile App/);
  });

  test('register creates an account whose password is stored hashed', async () => {
    const agent = h.request.agent(app);
    const _csrf = await h.csrfFrom(agent, '/register');
    const res = await agent.post('/register').type('form').send({ _csrf, username: 'newuser', email: 'new@example.com', password: 'Secret123', confirmPassword: 'Secret123' });
    assert.equal(res.status, 302);
    const [[u]] = await h.pool.query("SELECT password FROM users WHERE username = 'newuser'");
    assert.match(u.password, /^\$2[aby]\$/);
    assert.notEqual(u.password, 'Secret123');
  });

  test('register rejects duplicate username and email', async () => {
    const agent = h.request.agent(app);
    const _csrf = await h.csrfFrom(agent, '/register');
    const res = await agent.post('/register').type('form').send({ _csrf, username: 'alice', email: 'alice@example.com', password: 'Secret123', confirmPassword: 'Secret123' });
    assert.equal(res.status, 400);
    assert.match(res.text, /already taken/);
    assert.match(res.text, /already registered/);
  });
});

describe('registered users', () => {
  test('log in, add, update, and log out', async () => {
    const agent = await h.loginAs(app, 'alice');
    let csrf = await h.csrfFrom(agent, '/projects/new');
    const add = await agent.post('/projects').type('form').send({ _csrf: csrf, ...h.validProject({ title: 'Brand New Thing' }) });
    assert.equal(add.status, 302);
    const pid = /\/projects\/(\d+)/.exec(add.headers.location)[1];

    csrf = await h.csrfFrom(agent, `/projects/${pid}/edit`);
    const upd = await agent.post(`/projects/${pid}`).type('form').send({ _csrf: csrf, ...h.validProject({ title: 'Renamed Thing', phase: 'testing' }) });
    assert.equal(upd.status, 302);
    const [[row]] = await h.pool.query('SELECT title, phase FROM projects WHERE pid = ?', [pid]);
    assert.deepEqual({ ...row }, { title: 'Renamed Thing', phase: 'testing' });

    csrf = await h.csrfFrom(agent, '/my-projects');
    const out = await agent.post('/logout').type('form').send({ _csrf: csrf });
    assert.equal(out.status, 302);
    assert.equal((await agent.get('/my-projects')).status, 302); // logged out again
  });

  test('My projects lists only the user\'s own projects', async () => {
    const agent = await h.loginAs(app, 'bob');
    const res = await agent.get('/my-projects');
    assert.match(res.text, /100% Coverage Drive/);
    assert.doesNotMatch(res.text, /Website Redesign/);
  });

  test('owner can delete their project', async () => {
    const agent = await h.loginAs(app, 'bob');
    const pid = await h.addProject(bob, { title: 'Temp Delete Me' });
    const csrf = await h.csrfFrom(agent, '/my-projects');
    const res = await agent.post(`/projects/${pid}/delete`).type('form').send({ _csrf: csrf });
    assert.equal(res.status, 302);
    const [rows] = await h.pool.query('SELECT 1 FROM projects WHERE pid = ?', [pid]);
    assert.equal(rows.length, 0);
  });

  test('wrong password cannot log in', async () => {
    const agent = h.request.agent(app);
    const _csrf = await h.csrfFrom(agent, '/login');
    const res = await agent.post('/login').type('form').send({ _csrf, username: 'alice', password: 'WrongPass1' });
    assert.equal(res.status, 401);
  });
});
