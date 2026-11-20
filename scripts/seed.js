#!/usr/bin/env node
'use strict';

const env = require('../src/config/env');
const database = require('../src/config/database');
const userRepository = require('../src/repositories/userRepository');
const measurementRepository = require('../src/repositories/measurementRepository');
const { hashPassword } = require('../src/utils/password');
const { computeBmi, categoryFor } = require('../src/models/bmi');
const { logger } = require('../src/utils/logger');

async function ensureUser({ name, email, password, role, heightCm, targetWeightKg }) {
  const existing = await userRepository.findByEmailWithHash(email);
  if (existing) {
    logger.info('User already exists; leaving unchanged', { email, role: existing.role });
    if (existing.role !== role) {
      await userRepository.setRole(existing.id, role);
      logger.info('User role corrected', { email, role });
    }
    return { id: Number(existing.id), created: false };
  }

  const id = await userRepository.create({
    name,
    email,
    passwordHash: await hashPassword(password),
    role,
    heightCm,
    targetWeightKg,
  });
  logger.info('User created', { email, role });
  return { id, created: true };
}

async function seedDemoMeasurements(userId) {
  const total = await measurementRepository.countForUser(userId);
  if (total > 0) {
    logger.info('Demo measurements already present', { count: total });
    return total;
  }

  const heightCm = 175;
  const entries = 14;
  await database.withTransaction(async (connection) => {
    const executor = {
      execute: async (sql, params) => {
        const [result] = await connection.execute(sql, params);
        return result;
      },
    };

    for (let index = 0; index < entries; index += 1) {
      const daysAgo = 84 - index * 6;
      const measuredAt = new Date();
      measuredAt.setUTCDate(measuredAt.getUTCDate() - daysAgo);
      measuredAt.setUTCHours(7, 30, 0, 0);

      const weightKg = Math.round((82.4 - index * 0.32 + (index % 3 === 0 ? 0.2 : -0.1)) * 10) / 10;
      const bmi = computeBmi(weightKg, heightCm);

      await measurementRepository.create(
        {
          userId,
          weightKg,
          heightCm,
          bmi,
          category: categoryFor(bmi).key,
          notes: index === 0 ? 'Starting point before the new routine.' : null,
          measuredAt,
        },
        executor,
      );
    }
  });

  logger.info('Demo measurements seeded', { count: entries });
  return entries;
}

async function main() {
  await database.ping();

  const admin = await ensureUser({
    name: env.seed.adminName,
    email: env.seed.adminEmail,
    password: env.seed.adminPassword,
    role: 'admin',
    heightCm: 178,
  });

  const demo = await ensureUser({
    name: 'Demo Member',
    email: env.seed.demoEmail,
    password: env.seed.demoPassword,
    role: 'user',
    heightCm: 175,
    targetWeightKg: 76,
  });

  await seedDemoMeasurements(demo.id);

  logger.info('Seeding complete', {
    adminEmail: env.seed.adminEmail,
    demoEmail: env.seed.demoEmail,
    adminCreated: admin.created,
  });
  process.stdout.write(
    [
      'Seed complete.',
      `Admin account: ${env.seed.adminEmail} (password from SEED_ADMIN_PASSWORD)`,
      `Demo account:  ${env.seed.demoEmail} (password from SEED_DEMO_PASSWORD)`,
      'Change these credentials before exposing the application publicly.',
    ].join('\n') + '\n',
  );
}

main()
  .catch((error) => {
    process.stderr.write(`Seeding failed: ${error.message}\n`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await database.close().catch(() => {});
  });
