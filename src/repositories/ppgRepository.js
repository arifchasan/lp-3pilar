'use strict';

const database = require('../config/database');

const COLUMNS = `id, user_id, title, metric_type, unit, start_value, target_value, current_value,
  achieved_at, archived_at, created_at, updated_at`;

async function listActive(userId) {
  return database.execute(
    `SELECT ${COLUMNS} FROM ppgs WHERE user_id = ? AND archived_at IS NULL ORDER BY created_at, id`,
    [userId],
  );
}

async function listArchived(userId) {
  return database.execute(
    `SELECT ${COLUMNS} FROM ppgs WHERE user_id = ? AND archived_at IS NOT NULL
     ORDER BY archived_at DESC, id DESC`,
    [userId],
  );
}

async function countActive(userId) {
  const rows = await database.execute(
    'SELECT COUNT(*) AS total FROM ppgs WHERE user_id = ? AND archived_at IS NULL',
    [userId],
  );
  return Number(rows[0].total);
}

async function findForUser(id, userId) {
  const rows = await database.execute(
    `SELECT ${COLUMNS} FROM ppgs WHERE id = ? AND user_id = ? LIMIT 1`,
    [id, userId],
  );
  return rows[0] || null;
}

async function create(ppg) {
  const result = await database.execute(
    `INSERT INTO ppgs (user_id, title, metric_type, unit, start_value, target_value, current_value)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      ppg.userId,
      ppg.title,
      ppg.metricType,
      ppg.unit,
      ppg.startValue,
      ppg.targetValue,
      ppg.startValue,
    ],
  );
  return result.insertId;
}

async function updateDetails(
  id,
  { title, metricType, unit, startValue, targetValue, currentValue, achievedAt },
) {
  await database.execute(
    `UPDATE ppgs SET title = ?, metric_type = ?, unit = ?, start_value = ?, target_value = ?,
       current_value = ?, achieved_at = ?
     WHERE id = ?`,
    [title, metricType, unit, startValue, targetValue, currentValue, achievedAt, id],
  );
}

async function setValue(id, value, achievedAt) {
  await database.execute('UPDATE ppgs SET current_value = ?, achieved_at = ? WHERE id = ?', [
    value,
    achievedAt,
    id,
  ]);
}

async function archive(id) {
  await database.execute('UPDATE ppgs SET archived_at = UTC_TIMESTAMP() WHERE id = ?', [id]);
}

async function remove(id) {
  await database.execute('DELETE FROM ppgs WHERE id = ?', [id]);
}

async function addUpdate({ ppgId, value, note, source }) {
  await database.execute(
    'INSERT INTO ppg_updates (ppg_id, value, note, source) VALUES (?, ?, ?, ?)',
    [ppgId, value, note, source],
  );
}

async function listUpdates(ppgId, limit = 50) {
  return database.query(
    `SELECT id, value, note, source, created_at FROM ppg_updates WHERE ppg_id = ?
     ORDER BY created_at DESC, id DESC LIMIT ?`,
    [ppgId, Number(limit)],
  );
}

module.exports = {
  listActive,
  listArchived,
  countActive,
  findForUser,
  create,
  updateDetails,
  setValue,
  archive,
  remove,
  addUpdate,
  listUpdates,
};
