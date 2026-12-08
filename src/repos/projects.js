// All SQL touching the `projects` table. Every query is parameterised.
// Ownership rule: update/delete always include `AND uid = ?`, so authorisation is enforced
// by the data layer itself and cannot be forgotten by a route.
const pool = require('../db/pool');

const PAGE_SIZE = 9;
const LIST_COLUMNS = 'pid, title, start_date, end_date, short_description, phase';

// Builds the WHERE clause for the public search. The free-text box matches a title
// substring, or an exact start date when the text is a valid YYYY-MM-DD.
function buildSearch({ q, from, to, phase }, isDate) {
  const where = [];
  const params = [];
  if (q) {
    if (isDate(q)) {
      where.push('start_date = ?');
      params.push(q);
    } else {
      // Escape LIKE wildcards so user input is matched literally.
      where.push("title LIKE ? ESCAPE '\\\\'");
      params.push(`%${q.replace(/[\\%_]/g, '\\$&')}%`);
    }
  }
  if (from) { where.push('start_date >= ?'); params.push(from); }
  if (to) { where.push('start_date <= ?'); params.push(to); }
  if (phase) { where.push('phase = ?'); params.push(phase); }
  return { clause: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

async function search(filters, isDate) {
  const { clause, params } = buildSearch(filters, isDate);
  const [[{ total }]] = await pool.execute(`SELECT COUNT(*) AS total FROM projects ${clause}`, params);
  const offset = (filters.page - 1) * PAGE_SIZE;
  // LIMIT/OFFSET are integers we computed ourselves, not user text.
  const [rows] = await pool.query(
    `SELECT ${LIST_COLUMNS} FROM projects ${clause} ORDER BY start_date DESC, pid DESC LIMIT ${PAGE_SIZE} OFFSET ${Number(offset)}`,
    params
  );
  return { rows, total, pageSize: PAGE_SIZE, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

async function findWithOwner(pid) {
  const [rows] = await pool.execute(
    `SELECT p.pid, p.title, p.start_date, p.end_date, p.short_description, p.phase, p.uid, u.email AS owner_email
       FROM projects p JOIN users u ON u.uid = p.uid WHERE p.pid = ?`, [pid]);
  return rows[0] || null;
}

async function listByOwner(uid) {
  const [rows] = await pool.execute(
    `SELECT ${LIST_COLUMNS} FROM projects WHERE uid = ? ORDER BY start_date DESC, pid DESC`, [uid]);
  return rows;
}

// Returns the project only if it belongs to `uid`; used to pre-fill the edit form.
async function findOwned(pid, uid) {
  const [rows] = await pool.execute(
    'SELECT pid, title, start_date, end_date, short_description, phase FROM projects WHERE pid = ? AND uid = ?',
    [pid, uid]);
  return rows[0] || null;
}

async function create(uid, p) {
  const [r] = await pool.execute(
    'INSERT INTO projects (title, start_date, end_date, short_description, phase, uid) VALUES (?, ?, ?, ?, ?, ?)',
    [p.title, p.start_date, p.end_date, p.short_description, p.phase, uid]);
  return r.insertId;
}

// Both return whether a row was affected: false means "not found or not yours".
async function updateOwned(pid, uid, p) {
  const [r] = await pool.execute(
    `UPDATE projects SET title = ?, start_date = ?, end_date = ?, short_description = ?, phase = ?
      WHERE pid = ? AND uid = ?`,
    [p.title, p.start_date, p.end_date, p.short_description, p.phase, pid, uid]);
  return r.affectedRows === 1;
}

async function deleteOwned(pid, uid) {
  const [r] = await pool.execute('DELETE FROM projects WHERE pid = ? AND uid = ?', [pid, uid]);
  return r.affectedRows === 1;
}

module.exports = { search, findWithOwner, listByOwner, findOwned, create, updateOwned, deleteOwned };
