'use strict';

const { categoryFor, healthyWeightRange } = require('./bmi');

function toIso(value) {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function mapMeasurement(row) {
  if (!row) return null;
  const category = categoryFor(row.bmi);
  return {
    id: Number(row.id),
    userId: Number(row.user_id),
    weightKg: Number(row.weight_kg),
    heightCm: Number(row.height_cm),
    bmi: Number(row.bmi),
    category: category?.key ?? 'unknown',
    categoryLabel: category?.label ?? 'Unknown',
    categoryTone: category?.tone ?? 'neutral',
    notes: row.notes || '',
    measuredAt: toIso(row.measured_at),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function serializeMeasurement(row) {
  const measurement = mapMeasurement(row);
  if (!measurement) return null;
  return {
    ...measurement,
    healthyRange: healthyWeightRange(measurement.heightCm),
  };
}

module.exports = { mapMeasurement, serializeMeasurement };
