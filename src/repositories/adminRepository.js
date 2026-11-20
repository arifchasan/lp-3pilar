'use strict';

const database = require('../config/database');

async function overview(executor = database) {
  const [userRows, measurementRows, newUsersRows, newMeasurementsRows, recentUsers] =
    await Promise.all([
      executor.execute(
        `SELECT COUNT(*) AS total,
              SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active,
              SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END) AS admins
       FROM users`,
      ),
      executor.execute('SELECT COUNT(*) AS total, AVG(bmi) AS avg_bmi FROM measurements'),
      executor.execute(
        'SELECT COUNT(*) AS total FROM users WHERE created_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 7 DAY)',
      ),
      executor.execute(
        'SELECT COUNT(*) AS total FROM measurements WHERE created_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 7 DAY)',
      ),
      executor.execute(
        `SELECT id, name, email, role, is_active, created_at
       FROM users ORDER BY created_at DESC, id DESC LIMIT 5`,
      ),
    ]);

  const users = userRows[0] || {};
  const measurements = measurementRows[0] || {};

  return {
    users: {
      total: Number(users.total ?? 0),
      active: Number(users.active ?? 0),
      admins: Number(users.admins ?? 0),
      newLast7Days: Number(newUsersRows[0]?.total ?? 0),
    },
    measurements: {
      total: Number(measurements.total ?? 0),
      avgBmi: measurements.avg_bmi === null ? null : Number(measurements.avg_bmi),
      newLast7Days: Number(newMeasurementsRows[0]?.total ?? 0),
    },
    recentUsers,
  };
}

module.exports = { overview };
