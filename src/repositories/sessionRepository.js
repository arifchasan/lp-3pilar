'use strict';

const database = require('../config/database');

async function find(sid) {
  const rows = await database.execute(
    'SELECT sid, data, expires_at FROM sessions WHERE sid = ? AND expires_at > UTC_TIMESTAMP() LIMIT 1',
    [sid],
  );
  return rows[0] || null;
}

async function upsert(sid, data, expiresAt) {
  await database.execute(
    `INSERT INTO sessions (sid, data, expires_at)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE data = VALUES(data), expires_at = VALUES(expires_at)`,
    [sid, data, expiresAt],
  );
}

async function touch(sid, expiresAt) {
  await database.execute('UPDATE sessions SET expires_at = ? WHERE sid = ?', [expiresAt, sid]);
}

async function remove(sid) {
  await database.execute('DELETE FROM sessions WHERE sid = ?', [sid]);
}

async function deleteExpired() {
  const result = await database.execute('DELETE FROM sessions WHERE expires_at <= UTC_TIMESTAMP()');
  return result.affectedRows || 0;
}

async function destroyAllForUser(userId) {
  // Session payloads are JSON; delete sessions that belong to a user.
  const result = await database.execute(
    "DELETE FROM sessions WHERE JSON_UNQUOTE(JSON_EXTRACT(data, '$.userId')) = ?",
    [String(userId)],
  );
  return result.affectedRows || 0;
}

module.exports = { find, upsert, touch, remove, deleteExpired, destroyAllForUser };
