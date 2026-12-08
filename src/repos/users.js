// All SQL touching the `users` table. Every query is parameterised (prepared statement).
const pool = require('../db/pool');

async function create({ username, email, passwordHash }) {
  const [result] = await pool.execute(
    'INSERT INTO users (username, password, email) VALUES (?, ?, ?)',
    [username, passwordHash, email]
  );
  return result.insertId;
}

async function findByUsername(username) {
  const [rows] = await pool.execute(
    'SELECT uid, username, password, email FROM users WHERE username = ?', [username]);
  return rows[0] || null;
}

// Returns which of the identifiers is already taken so the form can say so.
async function findConflicts(username, email) {
  const [rows] = await pool.execute(
    'SELECT username, email FROM users WHERE username = ? OR email = ?', [username, email]);
  return {
    username: rows.some((r) => r.username.toLowerCase() === username.toLowerCase()),
    email: rows.some((r) => r.email.toLowerCase() === email.toLowerCase()),
  };
}

module.exports = { create, findByUsername, findConflicts };
