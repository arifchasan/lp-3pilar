'use strict';

const database = require('../config/database');

const SELECT = `SELECT u.id, u.email, u.name, u.must_change_password, u.lp_id, u.sg_id, u.enroll_target, u.ls_target_books,
    u.participation_pct, u.team_player_pct, u.onboarded_at,
    u.last_login_at, u.created_at,
    u.updated_at, l.code AS lp_code, s.name AS sg_name
  FROM users u
  LEFT JOIN lps l ON l.id = u.lp_id
  LEFT JOIN small_groups s ON s.id = u.sg_id`;

async function findById(id) {
  const rows = await database.execute(`${SELECT} WHERE u.id = ? LIMIT 1`, [id]);
  return rows[0] || null;
}

async function findByEmail(email) {
  const rows = await database.execute(`${SELECT} WHERE u.email = ? LIMIT 1`, [email]);
  return rows[0] || null;
}

async function create({ email, name, passwordHash = null, lpId = null, sgId = null }) {
  const result = await database.execute(
    `INSERT INTO users (email, name, password_hash, lp_id, sg_id, last_login_at)
     VALUES (?, ?, ?, ?, ?, UTC_TIMESTAMP())`,
    [email, name, passwordHash, lpId, sgId],
  );
  return result.insertId;
}

/** The stored password hash (never part of the regular user row). */
async function findPasswordHash(id) {
  const rows = await database.execute('SELECT password_hash FROM users WHERE id = ? LIMIT 1', [id]);
  return rows[0]?.password_hash || null;
}

/** Stores a password the participant chose themselves. */
async function setPasswordHash(id, passwordHash) {
  await database.execute(
    'UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?',
    [passwordHash, id],
  );
}

/** Stores a password set by a coordinator: the participant must replace it. */
async function resetPasswordHash(id, passwordHash) {
  await database.execute(
    'UPDATE users SET password_hash = ?, must_change_password = 1 WHERE id = ?',
    [passwordHash, id],
  );
}

/** Clears a password so the participant creates a new one at the next sign-in. */
async function clearPasswordByEmail(email) {
  const result = await database.execute('UPDATE users SET password_hash = NULL WHERE email = ?', [
    email,
  ]);
  return result.affectedRows > 0;
}

async function touchLogin(id) {
  await database.execute('UPDATE users SET last_login_at = UTC_TIMESTAMP() WHERE id = ?', [id]);
}

async function updateName(id, name) {
  await database.execute('UPDATE users SET name = ? WHERE id = ?', [name, id]);
}

async function updateGroup(id, { lpId, sgId }) {
  await database.execute('UPDATE users SET lp_id = ?, sg_id = ? WHERE id = ?', [lpId, sgId, id]);
}

/** Participants with their LP/SG, used for rankings. */
/** Self-assessed participation and team-player percentages (0–100). */
async function updateSelfScores(id, { participation, teamPlayer }) {
  await database.execute(
    'UPDATE users SET participation_pct = ?, team_player_pct = ? WHERE id = ?',
    [participation, teamPlayer, id],
  );
}

async function listWithGroups() {
  return database.execute(`${SELECT} WHERE u.sg_id IS NOT NULL ORDER BY u.name`);
}

async function updateTargets(id, { enrollTarget, lsTargetBooks }) {
  const sets = [];
  const params = [];
  if (enrollTarget !== undefined) {
    sets.push('enroll_target = ?');
    params.push(enrollTarget);
  }
  if (lsTargetBooks !== undefined) {
    sets.push('ls_target_books = ?');
    params.push(lsTargetBooks);
  }
  if (sets.length === 0) return;
  await database.execute(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, [...params, id]);
}

async function markOnboarded(id) {
  await database.execute(
    'UPDATE users SET onboarded_at = COALESCE(onboarded_at, UTC_TIMESTAMP()) WHERE id = ?',
    [id],
  );
}

module.exports = {
  updateTargets,
  markOnboarded,
  findById,
  findByEmail,
  create,
  findPasswordHash,
  setPasswordHash,
  resetPasswordHash,
  clearPasswordByEmail,
  touchLogin,
  updateName,
  updateGroup,
  listWithGroups,
  updateSelfScores,
};
