'use strict';

const { categoryFor, healthyWeightRange } = require('./bmi');

function toNumberOrNull(value) {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function toDateOnly(value) {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

function mapUser(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    name: row.name,
    email: row.email,
    role: row.role,
    heightCm: toNumberOrNull(row.height_cm),
    targetWeightKg: toNumberOrNull(row.target_weight_kg),
    birthDate: toDateOnly(row.birth_date),
    isActive: Boolean(row.is_active),
    lastLoginAt: row.last_login_at ? new Date(row.last_login_at).toISOString() : null,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : null,
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null,
    measurementCount:
      row.measurement_count === undefined ? undefined : Number(row.measurement_count),
  };
}

/** Safe representation for templates and API responses (never hashes). */
function toPublicUser(row) {
  const user = mapUser(row);
  if (!user) return null;
  const latestBmi = toNumberOrNull(row.latest_bmi);
  return {
    ...user,
    initials: user.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join(''),
    latestBmi,
    latestCategory: latestBmi ? (categoryFor(latestBmi)?.key ?? null) : null,
    healthyRange: user.heightCm ? healthyWeightRange(user.heightCm) : null,
  };
}

module.exports = { mapUser, toPublicUser, toNumberOrNull };
