'use strict';

const database = require('../config/database');

const PUBLIC_COLUMNS = `id, name, email, role, height_cm, target_weight_kg, birth_date,
  is_active, last_login_at, created_at, updated_at`;

async function findByEmailWithHash(email, executor = database) {
  const rows = await executor.execute(
    `SELECT ${PUBLIC_COLUMNS}, password_hash FROM users WHERE email = ? LIMIT 1`,
    [email],
  );
  return rows[0] || null;
}

async function findById(id, executor = database) {
  const rows = await executor.execute(`SELECT ${PUBLIC_COLUMNS} FROM users WHERE id = ? LIMIT 1`, [
    id,
  ]);
  return rows[0] || null;
}

async function findByIdWithHash(id, executor = database) {
  const rows = await executor.execute(
    `SELECT ${PUBLIC_COLUMNS}, password_hash FROM users WHERE id = ? LIMIT 1`,
    [id],
  );
  return rows[0] || null;
}

async function create(
  {
    name,
    email,
    passwordHash,
    role = 'user',
    heightCm = null,
    targetWeightKg = null,
    birthDate = null,
  },
  executor = database,
) {
  const result = await executor.execute(
    `INSERT INTO users (name, email, password_hash, role, height_cm, target_weight_kg, birth_date, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
    [name, email, passwordHash, role, heightCm, targetWeightKg, birthDate],
  );
  return Number(result.insertId);
}

async function updateProfile(
  id,
  { name, heightCm, targetWeightKg, birthDate },
  executor = database,
) {
  await executor.execute(
    `UPDATE users
     SET name = ?, height_cm = ?, target_weight_kg = ?, birth_date = ?, updated_at = UTC_TIMESTAMP()
     WHERE id = ?`,
    [name, heightCm, targetWeightKg, birthDate, id],
  );
}

async function updateHeight(id, heightCm, executor = database) {
  await executor.execute(
    'UPDATE users SET height_cm = ?, updated_at = UTC_TIMESTAMP() WHERE id = ?',
    [heightCm, id],
  );
}

async function updatePassword(id, passwordHash, executor = database) {
  await executor.execute(
    'UPDATE users SET password_hash = ?, updated_at = UTC_TIMESTAMP() WHERE id = ?',
    [passwordHash, id],
  );
}

async function recordLogin(id, executor = database) {
  await executor.execute('UPDATE users SET last_login_at = UTC_TIMESTAMP() WHERE id = ?', [id]);
}

async function setActive(id, isActive, executor = database) {
  await executor.execute(
    'UPDATE users SET is_active = ?, updated_at = UTC_TIMESTAMP() WHERE id = ?',
    [isActive ? 1 : 0, id],
  );
}

async function setRole(id, role, executor = database) {
  await executor.execute('UPDATE users SET role = ?, updated_at = UTC_TIMESTAMP() WHERE id = ?', [
    role,
    id,
  ]);
}

function buildFilters({ search, role, status }) {
  const clauses = [];
  const params = [];

  if (search) {
    clauses.push('(u.name LIKE ? OR u.email LIKE ?)');
    const term = `%${search}%`;
    params.push(term, term);
  }
  if (role && ['user', 'admin'].includes(role)) {
    clauses.push('u.role = ?');
    params.push(role);
  }
  if (status === 'active') {
    clauses.push('u.is_active = 1');
  } else if (status === 'inactive') {
    clauses.push('u.is_active = 0');
  }

  return { where: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', params };
}

async function list({ search, role, status, limit, offset }, executor = database) {
  const { where, params } = buildFilters({ search, role, status });
  return executor.execute(
    `SELECT u.id, u.name, u.email, u.role, u.height_cm, u.target_weight_kg, u.is_active,
            u.last_login_at, u.created_at,
            (SELECT COUNT(*) FROM measurements m WHERE m.user_id = u.id) AS measurement_count,
            (SELECT m2.bmi FROM measurements m2 WHERE m2.user_id = u.id
              ORDER BY m2.measured_at DESC, m2.id DESC LIMIT 1) AS latest_bmi
     FROM users u
     ${where}
     ORDER BY u.created_at DESC, u.id DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );
}

async function count({ search, role, status }, executor = database) {
  const { where, params } = buildFilters({ search, role, status });
  const rows = await executor.execute(`SELECT COUNT(*) AS total FROM users u ${where}`, params);
  return Number(rows[0]?.total ?? 0);
}

async function countActiveAdmins(executor = database) {
  const rows = await executor.execute(
    "SELECT COUNT(*) AS total FROM users WHERE role = 'admin' AND is_active = 1",
  );
  return Number(rows[0]?.total ?? 0);
}

module.exports = {
  PUBLIC_COLUMNS,
  findByEmailWithHash,
  findById,
  findByIdWithHash,
  create,
  updateProfile,
  updateHeight,
  updatePassword,
  recordLogin,
  setActive,
  setRole,
  list,
  count,
  countActiveAdmins,
};
