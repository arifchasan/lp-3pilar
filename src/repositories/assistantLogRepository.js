'use strict';

const database = require('../config/database');

async function create({ userId, inputText, engine, actions }) {
  const result = await database.execute(
    'INSERT INTO assistant_logs (user_id, input_text, engine, actions_json) VALUES (?, ?, ?, ?)',
    [userId, inputText, engine, JSON.stringify(actions)],
  );
  return result.insertId;
}

async function findForUser(id, userId) {
  const rows = await database.execute(
    `SELECT id, user_id, input_text, engine, actions_json, applied_at, created_at
     FROM assistant_logs WHERE id = ? AND user_id = ? LIMIT 1`,
    [id, userId],
  );
  return rows[0] || null;
}

/** Returns true only for the first caller, so a proposal is never applied twice. */
async function markApplied(id) {
  const result = await database.execute(
    'UPDATE assistant_logs SET applied_at = UTC_TIMESTAMP() WHERE id = ? AND applied_at IS NULL',
    [id],
  );
  return result.affectedRows === 1;
}

module.exports = { create, findForUser, markApplied };
