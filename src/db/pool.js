// Single shared MySQL connection pool. All SQL goes through repositories using this pool.
const mysql = require('mysql2/promise');
const config = require('../config');

module.exports = mysql.createPool({
  ...config.db,
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: true, // keep DATE columns as 'YYYY-MM-DD' strings (no timezone shifts)
});
