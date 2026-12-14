'use strict';

const database = require('../config/database');
const { ENROLLMENT_STEPS } = require('../utils/progress');

const SELECT = `SELECT e.id, e.user_id, e.title, e.office_ok_at,
    e.basic_id, b.name AS basic_name, DATE_FORMAT(b.starts_on, '%Y-%m-%d') AS basic_starts_on,
    e.created_at, e.updated_at
  FROM enrollments e LEFT JOIN basics b ON b.id = e.basic_id`;
const STEP_COLUMNS = new Map(ENROLLMENT_STEPS.map((step) => [step.key, step.column]));

async function listForUser(userId) {
  return database.execute(`${SELECT} WHERE e.user_id = ? ORDER BY e.created_at, e.id`, [userId]);
}

async function findForUser(id, userId) {
  const rows = await database.execute(`${SELECT} WHERE e.id = ? AND e.user_id = ? LIMIT 1`, [
    id,
    userId,
  ]);
  return rows[0] || null;
}

async function create(userId, title) {
  const result = await database.execute('INSERT INTO enrollments (user_id, title) VALUES (?, ?)', [
    userId,
    title,
  ]);
  return result.insertId;
}

async function setStep(id, stepKey, done) {
  const column = STEP_COLUMNS.get(stepKey);
  if (!column) throw new Error(`Unknown enrollment step ${stepKey}`);
  // Column name comes from the fixed whitelist above, never from user input.
  await database.execute(
    `UPDATE enrollments SET ${column} = ${done ? `COALESCE(${column}, UTC_TIMESTAMP())` : 'NULL'}
     WHERE id = ?`,
    [id],
  );
}

async function setBasic(id, basicId) {
  await database.execute('UPDATE enrollments SET basic_id = ? WHERE id = ?', [basicId, id]);
}

async function rename(id, title) {
  await database.execute('UPDATE enrollments SET title = ? WHERE id = ?', [title, id]);
}

async function remove(id) {
  await database.execute('DELETE FROM enrollments WHERE id = ?', [id]);
}

async function listBasics(lpId) {
  if (!lpId) return [];
  return database.execute(
    `SELECT id, name, DATE_FORMAT(starts_on, '%Y-%m-%d') AS starts_on
     FROM basics WHERE lp_id = ? ORDER BY sort_order, name`,
    [lpId],
  );
}

module.exports = {
  listForUser,
  findForUser,
  create,
  setStep,
  setBasic,
  rename,
  remove,
  listBasics,
};
