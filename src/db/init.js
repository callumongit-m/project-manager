// Applies db/schema.sql (idempotent). Usage: npm run db:init
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const config = require('../config');

async function init() {
  const conn = await mysql.createConnection({ ...config.db, multipleStatements: true });
  await conn.query(fs.readFileSync(path.join(__dirname, '..', '..', 'db', 'schema.sql'), 'utf8'));
  await conn.end();
  console.log('Schema applied.');
}

if (require.main === module) init().catch((e) => { console.error(e); process.exit(1); });
module.exports = init;
