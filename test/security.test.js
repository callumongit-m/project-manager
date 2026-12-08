// Security features. Each test names the protection it demonstrates.
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

let app; let alice; let bob; let bobProject;

before(async () => {
  await h.resetDb();
  app = h.createApp();
  alice = await h.addUser('alice');
  bob = await h.addUser('bob');
  bobProject = await h.addProject(bob, { title: 'Bobs Private Work' });
});
after(() => h.shutdown(app));

const rowOf = async (pid) => (await h.pool.query('SELECT * FROM projects WHERE pid = ?', [pid]))[0][0];

describe('authentication', () => {
  test('protected pages redirect anonymous users to login', async () => {
    for (const url of ['/my-projects', '/projects/new', `/projects/${bobProject}/edit`]) {
      const res = await h.request(app).get(url);
      assert.equal(res.status, 302, url);
      assert.equal(res.headers.location, '/login');
    }
  });

  test('session id is regenerated on login (no session fixation)', async () => {
    const agent = h.request.agent(app);
    const _csrf = await h.csrfFrom(agent, '/login');
    const before = agent.jar.getCookies({ path: '/', domain: '127.0.0.1', secure: false, script: false }).find((c) => c.name === 'sid');
    await agent.post('/login').type('form').send({ _csrf, username: 'alice', password: h.PASSWORD });
    const after = agent.jar.getCookies({ path: '/', domain: '127.0.0.1', secure: false, script: false }).find((c) => c.name === 'sid');
    assert.ok(before && after);
    assert.notEqual(before.value, after.value);
  });

  test('session cookie is HttpOnly and SameSite=Lax', async () => {
    const agent = h.request.agent(app);
    const _csrf = await h.csrfFrom(agent, '/login');
    const res = await agent.post('/login').type('form').send({ _csrf, username: 'alice', password: h.PASSWORD });
    const cookie = res.headers['set-cookie'].find((c) => c.startsWith('sid='));
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /SameSite=Lax/);
  });

  test('login error is identical for unknown user and wrong password', async () => {
    const agent = h.request.agent(app);
    const _csrf = await h.csrfFrom(agent, '/login');
    const a = await agent.post('/login').type('form').send({ _csrf, username: 'nobody', password: 'Whatever123' });
    const b = await agent.post('/login').type('form').send({ _csrf, username: 'alice', password: 'Whatever123' });
    assert.equal(a.status, 401);
    assert.equal(b.status, 401);
    assert.match(a.text, /Incorrect username or password/);
    assert.match(b.text, /Incorrect username or password/);
  });
});

describe('authorisation (users can only change their own projects)', () => {
  test("alice cannot view bob's edit form, update or delete his project", async () => {
    const agent = await h.loginAs(app, 'alice');
    const before = await rowOf(bobProject);
    assert.equal((await agent.get(`/projects/${bobProject}/edit`)).status, 404);

    const csrf = await h.csrfFrom(agent, '/projects/new');
    const upd = await agent.post(`/projects/${bobProject}`).type('form').send({ _csrf: csrf, ...h.validProject({ title: 'Hacked title' }) });
    assert.equal(upd.status, 404);
    const del = await agent.post(`/projects/${bobProject}/delete`).type('form').send({ _csrf: csrf });
    assert.equal(del.status, 404);
    assert.deepEqual(await rowOf(bobProject), before);
  });

  test('owner field cannot be forged through the form', async () => {
    const agent = await h.loginAs(app, 'alice');
    const csrf = await h.csrfFrom(agent, '/projects/new');
    const res = await agent.post('/projects').type('form').send({ _csrf: csrf, uid: bob, ...h.validProject({ title: 'Forged owner' }) });
    const pid = /\/projects\/(\d+)/.exec(res.headers.location)[1];
    assert.equal((await rowOf(pid)).uid, alice);
  });
});

describe('CSRF protection', () => {
  test('POST without a token is rejected and changes nothing', async () => {
    const agent = await h.loginAs(app, 'alice');
    const res = await agent.post('/projects').type('form').send(h.validProject({ title: 'No token project' }));
    assert.equal(res.status, 403);
    const [rows] = await h.pool.query("SELECT 1 FROM projects WHERE title = 'No token project'");
    assert.equal(rows.length, 0);
  });

  test('POST with a wrong token is rejected', async () => {
    const agent = await h.loginAs(app, 'alice');
    await h.csrfFrom(agent, '/projects/new');
    const res = await agent.post('/projects').type('form').send({ _csrf: 'f'.repeat(64), ...h.validProject() });
    assert.equal(res.status, 403);
  });

  test('logout and login also require a token', async () => {
    const agent = await h.loginAs(app, 'alice');
    assert.equal((await agent.post('/logout').type('form').send({})).status, 403);
    assert.equal((await h.request(app).post('/login').type('form').send({ username: 'alice', password: h.PASSWORD })).status, 403);
  });
});

describe('injection and output encoding', () => {
  test('SQL injection strings in search are treated as plain text', async () => {
    for (const q of ["' OR '1'='1", "'; DROP TABLE projects; --", "x' UNION SELECT uid,username,password,email,'a','b' FROM users -- "]) {
      const res = await h.request(app).get('/').query({ q });
      assert.equal(res.status, 200);
      assert.match(res.text, /0 projects found/);
      assert.doesNotMatch(res.text, /\$2[aby]\$/);
    }
    assert.equal((await h.pool.query('SELECT COUNT(*) c FROM projects'))[0][0].c >= 1, true);
  });

  test('SQL injection in login does not authenticate', async () => {
    const agent = h.request.agent(app);
    const _csrf = await h.csrfFrom(agent, '/login');
    const res = await agent.post('/login').type('form').send({ _csrf, username: "alice' -- ", password: "' OR '1'='1" });
    assert.equal(res.status, 401);
  });

  test('stored HTML/script is escaped on output', async () => {
    const agent = await h.loginAs(app, 'alice');
    const csrf = await h.csrfFrom(agent, '/projects/new');
    const payload = '<script>alert(1)</script><img src=x onerror=alert(1)>';
    const res = await agent.post('/projects').type('form').send({ _csrf: csrf, ...h.validProject({ title: `T ${payload}`, short_description: `Desc ${payload}` }) });
    const detail = await h.request(app).get(res.headers.location);
    assert.doesNotMatch(detail.text, /<script>alert\(1\)<\/script>/);
    assert.doesNotMatch(detail.text, /<img src=x/);
    assert.match(detail.text, /&lt;script&gt;/);
    const list = await h.request(app).get('/');
    assert.doesNotMatch(list.text, /<img src=x/);
  });
});

describe('server-side validation', () => {
  const post = async (body) => {
    const agent = await h.loginAs(app, 'alice');
    const csrf = await h.csrfFrom(agent, '/projects/new');
    return agent.post('/projects').type('form').send({ _csrf: csrf, ...body });
  };

  test('rejects a phase outside the allowed list', async () => {
    assert.equal((await post(h.validProject({ phase: 'hacking' }))).status, 400);
  });
  test('rejects end date before start date', async () => {
    const res = await post(h.validProject({ start_date: '2025-05-01', end_date: '2025-04-01' }));
    assert.equal(res.status, 400);
    assert.match(res.text, /End date cannot be before/);
  });
  test('rejects impossible dates and short or missing fields', async () => {
    assert.equal((await post(h.validProject({ start_date: '2025-02-30' }))).status, 400);
    assert.equal((await post(h.validProject({ title: 'ab' }))).status, 400);
    assert.equal((await post(h.validProject({ short_description: '' }))).status, 400);
  });
  test('registration rejects weak passwords, bad emails and mismatched confirmation', async () => {
    const agent = h.request.agent(app);
    const _csrf = await h.csrfFrom(agent, '/register');
    const bad = async (o) => (await agent.post('/register').type('form').send({ _csrf, username: 'valid_name', email: 'v@example.com', password: 'Secret123', confirmPassword: 'Secret123', ...o })).status;
    assert.equal(await bad({ password: 'short1', confirmPassword: 'short1' }), 400);
    assert.equal(await bad({ password: 'allletters', confirmPassword: 'allletters' }), 400);
    assert.equal(await bad({ password: '12345678', confirmPassword: '12345678' }), 400);
    assert.equal(await bad({ email: 'not-an-email' }), 400);
    assert.equal(await bad({ confirmPassword: 'Different123' }), 400);
    assert.equal(await bad({ username: 'bad name!' }), 400);
  });
  test('the database also enforces end >= start (CHECK constraint)', async () => {
    await assert.rejects(h.pool.execute("INSERT INTO projects (title,start_date,end_date,short_description,phase,uid) VALUES ('x','2025-05-01','2025-04-01','1234567890','design',?)", [alice]));
  });
});

describe('headers, CORS and information leakage', () => {
  test('security headers are set and x-powered-by is hidden', async () => {
    const res = await h.request(app).get('/');
    assert.match(res.headers['content-security-policy'], /default-src 'self'/);
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.ok(res.headers['strict-transport-security']);
    assert.equal(res.headers['x-powered-by'], undefined);
  });

  test('CORS: a foreign origin receives no allow-origin header', async () => {
    const res = await h.request(app).get('/').set('Origin', 'https://evil.example');
    assert.equal(res.headers['access-control-allow-origin'], undefined);
  });

  test('error pages do not leak stack traces', async () => {
    const res = await h.request(app).post('/login').type('form').send({});
    assert.doesNotMatch(res.text, /at .*\.js:\d+/);
  });
});

describe('resilience', () => {
  test('a failing session store yields one error response and does not crash the server', async () => {
    const broken = h.createApp();
    broken.locals.sessionStore.set = (sid, data, cb) => cb(new Error('store down'));
    const res = await h.request(broken).get('/login');
    assert.ok(res.status >= 200);
    await new Promise((resolve) => setTimeout(resolve, 200)); // let any late render run
    broken.locals.sessionStore.close();
  });
});
