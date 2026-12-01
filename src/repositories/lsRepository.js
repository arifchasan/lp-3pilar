'use strict';

const database = require('../config/database');

const COLUMNS = 'id, user_id, title, total_pages, pages_read, finished_at, created_at, updated_at';

async function findActive(userId) {
  const rows = await database.execute(
    `SELECT ${COLUMNS} FROM ls_books WHERE user_id = ? AND finished_at IS NULL
     ORDER BY created_at DESC, id DESC LIMIT 1`,
    [userId],
  );
  return rows[0] || null;
}

async function listFinished(userId) {
  return database.execute(
    `SELECT ${COLUMNS} FROM ls_books WHERE user_id = ? AND finished_at IS NOT NULL
     ORDER BY finished_at DESC, id DESC`,
    [userId],
  );
}

async function findForUser(id, userId) {
  const rows = await database.execute(
    `SELECT ${COLUMNS} FROM ls_books WHERE id = ? AND user_id = ? LIMIT 1`,
    [id, userId],
  );
  return rows[0] || null;
}

async function create({ userId, title, totalPages }) {
  const result = await database.execute(
    'INSERT INTO ls_books (user_id, title, total_pages) VALUES (?, ?, ?)',
    [userId, title, totalPages],
  );
  return result.insertId;
}

async function setPages(id, pagesRead, finished) {
  await database.execute(
    `UPDATE ls_books SET pages_read = ?,
       finished_at = ${finished ? 'COALESCE(finished_at, UTC_TIMESTAMP())' : 'NULL'}
     WHERE id = ?`,
    [pagesRead, id],
  );
}

async function updateDetails(id, { title, totalPages }) {
  await database.execute('UPDATE ls_books SET title = ?, total_pages = ? WHERE id = ?', [
    title,
    totalPages,
    id,
  ]);
}

async function remove(id) {
  await database.execute('DELETE FROM ls_books WHERE id = ?', [id]);
}

async function addLog({ bookId, pagesRead, source }) {
  await database.execute(
    'INSERT INTO ls_reading_logs (book_id, pages_read, source) VALUES (?, ?, ?)',
    [bookId, pagesRead, source],
  );
}

async function listLogs(bookId, limit = 30) {
  return database.query(
    `SELECT id, pages_read, source, created_at FROM ls_reading_logs WHERE book_id = ?
     ORDER BY created_at DESC, id DESC LIMIT ?`,
    [bookId, Number(limit)],
  );
}

module.exports = {
  findActive,
  listFinished,
  findForUser,
  create,
  setPages,
  updateDetails,
  remove,
  addLog,
  listLogs,
};
