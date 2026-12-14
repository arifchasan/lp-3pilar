'use strict';

const database = require('../config/database');

/** Raw per-pillar data for every participant, aggregated in the service. */
async function loadPillarData() {
  const [ppgs, enrollments, cs, books] = await Promise.all([
    database.execute(
      `SELECT id, user_id, title, metric_type, unit, start_value, target_value, current_value,
         created_at
       FROM ppgs WHERE archived_at IS NULL ORDER BY created_at, id`,
    ),
    database.execute(
      `SELECT e.user_id, e.title, e.office_ok_at, e.basic_id,
         b.name AS basic_name, DATE_FORMAT(b.starts_on, '%Y-%m-%d') AS basic_starts_on
       FROM enrollments e LEFT JOIN basics b ON b.id = e.basic_id ORDER BY e.created_at, e.id`,
    ),
    database.execute(
      `SELECT user_id, SUM(hours) AS total,
         SUM(CASE WHEN activity_date >= DATE_SUB(CURDATE(), INTERVAL 7 DAY) THEN hours ELSE 0 END) AS recent
       FROM cs_logs GROUP BY user_id`,
    ),
    database.execute(
      `SELECT user_id, title, pages_read, total_pages, finished_at
       FROM ls_books ORDER BY created_at, id`,
    ),
  ]);
  return { ppgs, enrollments, cs, books };
}

async function listLps() {
  return database.execute(
    `SELECT id, code, DATE_FORMAT(start_date, '%Y-%m-%d') AS start_date,
       DATE_FORMAT(end_date, '%Y-%m-%d') AS end_date
     FROM lps ORDER BY code`,
  );
}

async function listGroups(lpId) {
  return database.execute('SELECT id, name FROM small_groups WHERE lp_id = ? ORDER BY name', [
    lpId,
  ]);
}

async function setPeriod(code, startDate, endDate) {
  const result = await database.execute(
    'UPDATE lps SET start_date = ?, end_date = ? WHERE code = ?',
    [startDate, endDate, code],
  );
  return result.affectedRows > 0;
}

module.exports = { loadPillarData, listLps, listGroups, setPeriod };
