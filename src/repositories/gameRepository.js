'use strict';

const database = require('../config/database');

/** Small groups of an LP with their 100 Hours Game targets (0 when none set). */
async function listGroups(lpId) {
  return database.execute(
    `SELECT s.id, s.name,
       COALESCE(t.action_steps, 0) AS action_steps, COALESCE(t.ips, 0) AS ips,
       COALESCE(t.enrollments, 0) AS enrollments, COALESCE(t.buddy_photos, 0) AS buddy_photos,
       COALESCE(t.sg_photos, 0) AS sg_photos, COALESCE(t.jingles, 0) AS jingles,
       t.updated_at, u.name AS updated_by_name
     FROM small_groups s
     LEFT JOIN game_sg_targets t ON t.sg_id = s.id
     LEFT JOIN users u ON u.id = t.updated_by
     WHERE s.lp_id = ?
     ORDER BY s.id`,
    [lpId],
  );
}

async function saveTargets(sgId, userId, t) {
  await database.execute(
    `INSERT INTO game_sg_targets
       (sg_id, action_steps, ips, enrollments, buddy_photos, sg_photos, jingles, updated_by, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())
     ON DUPLICATE KEY UPDATE action_steps = VALUES(action_steps), ips = VALUES(ips),
       enrollments = VALUES(enrollments), buddy_photos = VALUES(buddy_photos),
       sg_photos = VALUES(sg_photos), jingles = VALUES(jingles), updated_by = VALUES(updated_by),
       updated_at = UTC_TIMESTAMP()`,
    [sgId, t.action_steps, t.ips, t.enrollments, t.buddy_photos, t.sg_photos, t.jingles, userId],
  );
  // Checked slots above a lowered target no longer count.
  await database.execute(
    `DELETE FROM game_sg_checks WHERE sg_id = ? AND (
       (kind = 'buddy' AND slot > ?) OR (kind = 'sg_photo' AND slot > ?) OR (kind = 'jingle' AND slot > ?))`,
    [sgId, t.buddy_photos, t.sg_photos, t.jingles],
  );
}

/** Items (action steps, IPS, enrollment) of every member of an LP. */
async function listItemsForLp(lpId) {
  return database.execute(
    `SELECT i.id, i.user_id, i.kind, i.title, i.done_at, u.sg_id
     FROM game_items i JOIN users u ON u.id = i.user_id
     WHERE u.lp_id = ?
     ORDER BY i.created_at, i.id`,
    [lpId],
  );
}

async function listItemsForUser(userId) {
  return database.execute(
    `SELECT id, kind, title, done_at, created_at FROM game_items
     WHERE user_id = ? ORDER BY created_at, id`,
    [userId],
  );
}

/** IPS and enrollment items of everyone in an SG, with who wrote them. */
async function listSharedItemsForSg(sgId) {
  return database.execute(
    `SELECT i.id, i.user_id, i.kind, i.title, i.done_at, i.created_at, u.name AS author_name
     FROM game_items i JOIN users u ON u.id = i.user_id
     WHERE u.sg_id = ? AND i.kind IN ('ips', 'enroll')
     ORDER BY i.created_at, i.id`,
    [sgId],
  );
}

/** An item with its author's SG, so the caller can decide who may change it. */
async function findItem(id) {
  const rows = await database.execute(
    `SELECT i.id, i.user_id, i.kind, i.title, i.done_at, u.sg_id
     FROM game_items i JOIN users u ON u.id = i.user_id
     WHERE i.id = ? LIMIT 1`,
    [id],
  );
  return rows[0] || null;
}

async function createItem(userId, kind, title) {
  const result = await database.execute(
    'INSERT INTO game_items (user_id, kind, title, created_at) VALUES (?, ?, ?, UTC_TIMESTAMP())',
    [userId, kind, title],
  );
  return result.insertId;
}

async function setItemDone(id, done) {
  await database.execute(
    `UPDATE game_items SET done_at = ${done ? 'COALESCE(done_at, UTC_TIMESTAMP())' : 'NULL'} WHERE id = ?`,
    [id],
  );
}

async function removeItem(id) {
  await database.execute('DELETE FROM game_items WHERE id = ?', [id]);
}

async function listChecksForLp(lpId) {
  return database.execute(
    `SELECT c.sg_id, c.kind, c.slot, c.done_at, u.name AS done_by_name
     FROM game_sg_checks c
     JOIN small_groups s ON s.id = c.sg_id
     LEFT JOIN users u ON u.id = c.done_by
     WHERE s.lp_id = ?`,
    [lpId],
  );
}

async function setCheck(sgId, kind, slot, userId, done) {
  if (done) {
    await database.execute(
      'INSERT IGNORE INTO game_sg_checks (sg_id, kind, slot, done_by, done_at) VALUES (?, ?, ?, ?, UTC_TIMESTAMP())',
      [sgId, kind, slot, userId],
    );
  } else {
    await database.execute('DELETE FROM game_sg_checks WHERE sg_id = ? AND kind = ? AND slot = ?', [
      sgId,
      kind,
      slot,
    ]);
  }
}

async function listMembers(sgId) {
  return database.execute('SELECT id, name FROM users WHERE sg_id = ? ORDER BY name', [sgId]);
}

module.exports = {
  listGroups,
  saveTargets,
  listItemsForLp,
  listItemsForUser,
  listSharedItemsForSg,
  findItem,
  createItem,
  setItemDone,
  removeItem,
  listChecksForLp,
  setCheck,
  listMembers,
};
