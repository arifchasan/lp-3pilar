'use strict';

const database = require('../config/database');
const { basicStartsOn } = require('../utils/basics');
const { todayIso } = require('../utils/progress');

/** All LPs with their small groups, ordered for select boxes. */
async function listLpsWithGroups() {
  const rows = await database.execute(
    `SELECT l.id AS lp_id, l.code AS lp_code, s.id AS sg_id, s.name AS sg_name
     FROM lps l LEFT JOIN small_groups s ON s.lp_id = l.id
     ORDER BY l.code, s.name`,
  );
  const lps = new Map();
  for (const row of rows) {
    if (!lps.has(row.lp_id)) lps.set(row.lp_id, { id: row.lp_id, code: row.lp_code, groups: [] });
    if (row.sg_id) lps.get(row.lp_id).groups.push({ id: row.sg_id, name: row.sg_name });
  }
  return [...lps.values()];
}

async function findGroup(sgId) {
  const rows = await database.execute(
    `SELECT s.id, s.name, s.lp_id, l.code AS lp_code
     FROM small_groups s JOIN lps l ON l.id = s.lp_id WHERE s.id = ? LIMIT 1`,
    [sgId],
  );
  return rows[0] || null;
}

async function findLpByCode(code) {
  const rows = await database.execute('SELECT id, code FROM lps WHERE code = ? LIMIT 1', [code]);
  return rows[0] || null;
}

async function createLp(code) {
  const result = await database.execute('INSERT INTO lps (code) VALUES (?)', [code]);
  return result.insertId;
}

async function createGroup(lpId, name) {
  await database.execute('INSERT IGNORE INTO small_groups (lp_id, name) VALUES (?, ?)', [
    lpId,
    name,
  ]);
}

/** Adds a Basic; its start month comes from its name and the LP's start date. */
async function createBasic(lpId, name, sortOrder) {
  const [lp] = await database.execute(
    "SELECT DATE_FORMAT(start_date, '%Y-%m-%d') AS start_date FROM lps WHERE id = ?",
    [lpId],
  );
  const startsOn = basicStartsOn(name, lp?.start_date || todayIso());
  await database.execute(
    `INSERT INTO basics (lp_id, name, starts_on, sort_order) VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE sort_order = VALUES(sort_order), starts_on = VALUES(starts_on)`,
    [lpId, name, startsOn, sortOrder],
  );
}

async function listBasics(lpId) {
  return database.execute('SELECT name FROM basics WHERE lp_id = ? ORDER BY sort_order, name', [
    lpId,
  ]);
}

module.exports = {
  listLpsWithGroups,
  findGroup,
  findLpByCode,
  createLp,
  createGroup,
  createBasic,
  listBasics,
};
