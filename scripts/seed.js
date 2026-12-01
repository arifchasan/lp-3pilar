#!/usr/bin/env node
'use strict';

/** Creates a demo participant with sample data for every pillar. Idempotent. */

const env = require('../src/config/env');
const database = require('../src/config/database');
const userRepository = require('../src/repositories/userRepository');
const groupRepository = require('../src/repositories/groupRepository');
const ppgService = require('../src/services/ppgService');
const enrollmentService = require('../src/services/enrollmentService');
const csService = require('../src/services/csService');
const lsService = require('../src/services/lsService');

async function main() {
  const email = env.seed.demoEmail;
  if (await userRepository.findByEmail(email)) {
    process.stdout.write(`Demo participant ${email} already exists, nothing to do.\n`);
    return;
  }
  const group = await groupRepository.findGroup(1);
  const userId = await userRepository.create({
    email,
    name: env.seed.demoName,
    lpId: group?.lp_id ?? null,
    sgId: group?.id ?? null,
  });

  const weight = await ppgService.create(userId, {
    title: 'Turun berat badan',
    metric_type: 'decrease',
    unit: 'kg',
    start_value: '78',
    target_value: '68',
  });
  await ppgService.recordValue(userId, weight.id, '75');

  const book = await ppgService.create(userId, {
    title: 'Menulis buku',
    metric_type: 'increase',
    unit: 'bab',
    start_value: '0',
    target_value: '18',
  });
  await ppgService.recordValue(userId, book.id, '6');

  const business = await ppgService.create(userId, {
    title: 'Sistem bisnis berjalan otomatis',
    metric_type: 'percent',
  });
  await ppgService.recordValue(userId, business.id, '40');

  const enrollment = await enrollmentService.create(userId, { title: 'Leadership Program' });
  await enrollmentService.setStep(userId, enrollment.id, 'form', true);
  await enrollmentService.setStep(userId, enrollment.id, 'dp', true);

  await csService.addHours(userId, { hours: '3', note: 'Bakti sosial' });

  const reading = await lsService.create(userId, {
    title: 'The 21 Irrefutable Laws of Leadership',
    total_pages: '320',
  });
  await lsService.recordPages(userId, reading.id, '48');

  process.stdout.write(`Demo participant created: ${email}\n`);
}

main()
  .catch((error) => {
    process.stderr.write(`Seeding failed: ${error.message}\n`);
    process.exitCode = 1;
  })
  .finally(() => database.close());
