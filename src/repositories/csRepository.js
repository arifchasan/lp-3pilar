'use strict';

const database = require('../config/database');

async function totalHours(userId) {
  const rows = await database.execute(
    'SELECT COALESCE(SUM(hours), 0) AS total FROM cs_logs WHERE user_id = ?',
    [userId],
  );
  return Number(rows[0].total);
}

async function listLogs(userId, limit = 100) {
  return database.query(
    `SELECT id, hours, DATE_FORMAT(activity_date, '%Y-%m-%d') AS activity_date, note, source,
       created_at
     FROM cs_logs WHERE user_id = ?
     ORDER BY activity_date DESC, created_at DESC, id DESC LIMIT ?`,
    [userId, Number(limit)],
  );
}

async function weeklyTotals(userId) {
  return database.execute(
    `SELECT DATE_FORMAT(week_start, '%Y-%m-%d') AS week_start, SUM(hours) AS hours
     FROM cs_logs WHERE user_id = ? GROUP BY week_start ORDER BY week_start DESC`,
    [userId],
  );
}

async function add({ userId, hours, activityDate, weekStart, note, source }) {
  const result = await database.execute(
    `INSERT INTO cs_logs (user_id, hours, activity_date, week_start, note, source)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [userId, hours, activityDate, weekStart, note, source],
  );
  return result.insertId;
}

async function removeForUser(id, userId) {
  const result = await database.execute('DELETE FROM cs_logs WHERE id = ? AND user_id = ?', [
    id,
    userId,
  ]);
  return result.affectedRows > 0;
}

module.exports = { totalHours, listLogs, weeklyTotals, add, removeForUser };
