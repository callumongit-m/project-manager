// Runs in its own process (node:test isolates files) so the low limit does not affect other tests.
process.env.LOGIN_LIMIT = '3';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

before(async () => { await h.resetDb(); await h.addUser('alice'); });
let app;
after(() => h.shutdown(app));

test('login is rate limited after repeated attempts', async () => {
  app = h.createApp();
  const agent = h.request.agent(app);
  const _csrf = await h.csrfFrom(agent, '/login');
  const statuses = [];
  for (let i = 0; i < 5; i += 1) {
    statuses.push((await agent.post('/login').type('form').send({ _csrf, username: 'alice', password: 'WrongPass1' })).status);
  }
  assert.deepEqual(statuses, [401, 401, 401, 429, 429]);
});
