'use strict';

const database = require('../config/database');

const COLUMNS = `id, user_id, weight_kg, height_cm, bmi, category, notes,
  measured_at, created_at, updated_at`;

function buildDateFilters({ from, to }) {
  const clauses = [];
  const params = [];
  if (from) {
    clauses.push('measured_at >= ?');
    params.push(from);
  }
  if (to) {
    clauses.push('measured_at <= ?');
    params.push(to);
  }
  return { clause: clauses.length ? ` AND ${clauses.join(' AND ')}` : '', params };
}

async function create(
  { userId, weightKg, heightCm, bmi, category, notes, measuredAt },
  executor = database,
) {
  const result = await executor.execute(
    `INSERT INTO measurements (user_id, weight_kg, height_cm, bmi, category, notes, measured_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [userId, weightKg, heightCm, bmi, category, notes || null, measuredAt],
  );
  return Number(result.insertId);
}

async function update(
  id,
  { weightKg, heightCm, bmi, category, notes, measuredAt },
  executor = database,
) {
  const result = await executor.execute(
    `UPDATE measurements
     SET weight_kg = ?, height_cm = ?, bmi = ?, category = ?, notes = ?, measured_at = ?,
         updated_at = UTC_TIMESTAMP()
     WHERE id = ?`,
    [weightKg, heightCm, bmi, category, notes || null, measuredAt, id],
  );
  return result.affectedRows || 0;
}

async function remove(id, userId, executor = database) {
  const result = await executor.execute('DELETE FROM measurements WHERE id = ? AND user_id = ?', [
    id,
    userId,
  ]);
  return result.affectedRows || 0;
}

async function findById(id, userId, executor = database) {
  const rows = await executor.execute(
    `SELECT ${COLUMNS} FROM measurements WHERE id = ? AND user_id = ? LIMIT 1`,
    [id, userId],
  );
  return rows[0] || null;
}

async function listForUser(userId, { limit, offset, from, to }, executor = database) {
  const { clause, params } = buildDateFilters({ from, to });
  return executor.execute(
    `SELECT ${COLUMNS} FROM measurements
     WHERE user_id = ?${clause}
     ORDER BY measured_at DESC, id DESC
     LIMIT ? OFFSET ?`,
    [userId, ...params, limit, offset],
  );
}

async function countForUser(userId, { from, to } = {}, executor = database) {
  const { clause, params } = buildDateFilters({ from, to });
  const rows = await executor.execute(
    `SELECT COUNT(*) AS total FROM measurements WHERE user_id = ?${clause}`,
    [userId, ...params],
  );
  return Number(rows[0]?.total ?? 0);
}

async function statsForUser(userId, executor = database) {
  const rows = await executor.execute(
    `SELECT COUNT(*) AS total,
            AVG(bmi) AS avg_bmi,
            MIN(weight_kg) AS min_weight,
            MAX(weight_kg) AS max_weight,
            MIN(measured_at) AS first_at,
            MAX(measured_at) AS last_at,
            (SELECT weight_kg FROM measurements WHERE user_id = ?
              ORDER BY measured_at ASC, id ASC LIMIT 1) AS first_weight,
            (SELECT weight_kg FROM measurements WHERE user_id = ?
              ORDER BY measured_at DESC, id DESC LIMIT 1) AS latest_weight
     FROM measurements WHERE user_id = ?`,
    [userId, userId, userId],
  );
  return rows[0] || null;
}

/** Ascending series for charts (latest N measurements, oldest first). */
async function trendForUser(userId, limit = 30, executor = database) {
  return executor.execute(
    `SELECT * FROM (
       SELECT ${COLUMNS} FROM measurements
       WHERE user_id = ?
       ORDER BY measured_at DESC, id DESC
       LIMIT ?
     ) AS recent
     ORDER BY measured_at ASC, id ASC`,
    [userId, limit],
  );
}

async function deleteForUser(userId, executor = database) {
  const result = await executor.execute('DELETE FROM measurements WHERE user_id = ?', [userId]);
  return result.affectedRows || 0;
}

module.exports = {
  COLUMNS,
  create,
  update,
  remove,
  findById,
  listForUser,
  countForUser,
  statsForUser,
  trendForUser,
  deleteForUser,
};
