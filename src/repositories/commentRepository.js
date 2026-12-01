'use strict';

const database = require('../config/database');

/** Comments on the given participants, oldest first, grouped by participant id. */
async function listForSubjects(subjectIds) {
  const grouped = new Map();
  if (subjectIds.length === 0) return grouped;
  const placeholders = subjectIds.map(() => '?').join(', ');
  const rows = await database.execute(
    `SELECT c.id, c.subject_user_id, c.author_user_id, c.body, c.created_at, u.name AS author_name
       FROM participant_comments c
       JOIN users u ON u.id = c.author_user_id
      WHERE c.subject_user_id IN (${placeholders})
      ORDER BY c.created_at, c.id`,
    subjectIds,
  );
  for (const row of rows) {
    if (!grouped.has(row.subject_user_id)) grouped.set(row.subject_user_id, []);
    grouped.get(row.subject_user_id).push(row);
  }
  return grouped;
}

async function create({ subjectId, authorId, body }) {
  const result = await database.execute(
    `INSERT INTO participant_comments (subject_user_id, author_user_id, body, created_at)
     VALUES (?, ?, ?, UTC_TIMESTAMP())`,
    [subjectId, authorId, body],
  );
  return result.insertId;
}

async function findById(id) {
  const rows = await database.execute(
    'SELECT id, subject_user_id, author_user_id FROM participant_comments WHERE id = ? LIMIT 1',
    [id],
  );
  return rows[0] || null;
}

async function remove(id) {
  await database.execute('DELETE FROM participant_comments WHERE id = ?', [id]);
}

module.exports = { listForSubjects, create, findById, remove };
