// Loads demonstration data. Re-runnable: clears projects and the demo users first.
// Usage: npm run db:seed        (prints the test credentials)
// With --if-empty it only seeds a database that has no users, so it is safe to run on every deploy.
const bcrypt = require('bcrypt');
const pool = require('./pool');
const config = require('../config');

const PASSWORD = 'Project123'; // shared demo password for all seeded users

const USERS = [
  { username: 'testuser', email: 'testuser@example.com' },
  { username: 'alice_dev', email: 'alice@example.com' },
  { username: 'bob_pm', email: 'bob@example.com' },
  { username: 'carol_qa', email: 'carol@example.com' },
];

// [owner index, title, start, end, phase, description]
const PROJECTS = [
  [0, 'Customer Portal Redesign', '2025-01-13', '2025-06-30', 'development', 'Rebuild the customer self-service portal with a faster, accessible interface and single sign-on.'],
  [0, 'Inventory Sync Service', '2024-09-02', '2025-02-14', 'complete', 'Background service keeping warehouse stock levels in sync across three regional systems.'],
  [0, 'Mobile Check-in App', '2025-03-03', '2025-09-12', 'design', 'Cross-platform app letting staff check visitors in with QR codes and offline support.'],
  [0, 'Analytics Dashboard', '2025-02-10', '2025-05-23', 'testing', 'Executive dashboard showing sales, retention and support metrics with scheduled email exports.'],
  [1, 'Payment Gateway Upgrade', '2024-11-04', '2025-03-28', 'deployment', 'Migrate to the new payment provider API with 3-D Secure and improved failure handling.'],
  [1, 'Internal Wiki Search', '2025-04-07', '2025-07-18', 'design', 'Full-text search across the internal knowledge base with relevance ranking and filters.'],
  [1, 'Automated Test Framework', '2024-06-17', '2024-12-20', 'complete', 'End-to-end test harness covering the core user journeys, running on every merge.'],
  [1, 'Notification Microservice', '2025-02-24', '2025-08-29', 'development', 'Central service for email, SMS and push notifications with templating and delivery tracking.'],
  [2, 'HR Onboarding Workflow', '2025-01-20', '2025-04-25', 'testing', 'Digital onboarding checklist for new hires including document upload and manager approvals.'],
  [2, 'Data Warehouse Migration', '2024-08-05', '2025-01-31', 'complete', 'Move reporting data from the legacy on-premise warehouse to a managed cloud platform.'],
  [2, 'Public API v2', '2025-05-05', '2025-11-14', 'design', 'Versioned REST API with OAuth scopes, rate limiting and developer documentation.'],
  [2, 'Website Accessibility Audit', '2025-03-17', '2025-05-30', 'deployment', 'Fix findings from the WCAG 2.2 audit across the marketing site and checkout flow.'],
  [3, 'Regression Test Suite', '2025-02-03', '2025-06-06', 'development', 'Expand automated regression coverage for billing and reporting modules.'],
  [3, 'Performance Load Testing', '2025-04-14', '2025-06-27', 'testing', 'Simulate peak traffic against staging to find bottlenecks before the summer campaign.'],
  [3, 'Security Hardening Sprint', '2024-10-07', '2024-12-13', 'complete', 'Dependency upgrades, secret rotation and penetration test remediation.'],
  [3, 'Chatbot Support Assistant', '2025-06-02', '2025-12-19', 'design', 'Support chatbot that answers common questions and hands off to agents with full context.'],
  [0, 'Email Template Library', '2025-01-27', '2025-03-14', 'complete', 'Reusable branded email templates with a drag-and-drop editor for the marketing team.'],
  [1, 'Billing Reports Revamp', '2025-03-10', '2025-07-04', 'development', 'Rewrite monthly billing reports for accuracy and add CSV and PDF exports.'],
  [2, 'Office Booking System', '2025-07-07', '2025-10-17', 'design', 'Desk and meeting-room booking with calendar integration and capacity limits.'],
  [3, 'Log Aggregation Platform', '2025-02-17', '2025-05-09', 'deployment', 'Central log collection, search and alerting for all production services.'],
];

async function seed() {
  if (process.argv.includes('--if-empty')) {
    const [[{ total }]] = await pool.query('SELECT COUNT(*) AS total FROM users');
    if (total > 0) {
      console.log('Database already has data; not seeding.');
      return pool.end();
    }
  }
  const hash = await bcrypt.hash(PASSWORD, config.bcryptCost);
  await pool.execute('DELETE FROM projects');
  await pool.query('DELETE FROM users WHERE username IN (?)', [USERS.map((u) => u.username)]);
  const ids = [];
  for (const u of USERS) {
    const [r] = await pool.execute('INSERT INTO users (username, password, email) VALUES (?, ?, ?)', [u.username, hash, u.email]);
    ids.push(r.insertId);
  }
  for (const [owner, title, start, end, phase, desc] of PROJECTS) {
    await pool.execute(
      'INSERT INTO projects (title, start_date, end_date, short_description, phase, uid) VALUES (?, ?, ?, ?, ?, ?)',
      [title, start, end, desc, phase, ids[owner]]);
  }
  console.log(`Seeded ${USERS.length} users and ${PROJECTS.length} projects.`);
  console.log(`Test login -> username: ${USERS[0].username}  password: ${PASSWORD}`);
  await pool.end();
}

seed().catch((e) => { console.error(e); process.exit(1); });
