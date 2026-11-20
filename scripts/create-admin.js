#!/usr/bin/env node
'use strict';

const database = require('../src/config/database');
const userRepository = require('../src/repositories/userRepository');
const { hashPassword } = require('../src/utils/password');
const { FieldValidator } = require('../src/utils/validation');
const { logger } = require('../src/utils/logger');

async function main() {
  const [emailArg, passwordArg, ...nameParts] = process.argv.slice(2);
  if (!emailArg || !passwordArg) {
    process.stderr.write(
      'Usage: npm run create-admin -- <email> <password> ["Full name"]\n' +
        'Example: npm run create-admin -- ops@example.com "S3curePassw0rd" "Ops Admin"\n',
    );
    process.exit(1);
  }

  const name = nameParts.join(' ').trim() || 'Administrator';
  const validator = new FieldValidator();
  validator.email('email', emailArg);
  validator.password('password', passwordArg);
  validator.string('name', name, { label: 'Full name', min: 2, max: 120 });

  const { valid, errors, data } = validator.result();
  if (!valid) {
    process.stderr.write(`Invalid input: ${Object.values(errors).join('; ')}\n`);
    process.exit(1);
  }

  const existing = await userRepository.findByEmailWithHash(data.email);
  if (existing) {
    await userRepository.setRole(existing.id, 'admin');
    await userRepository.updatePassword(existing.id, await hashPassword(data.password));
    await userRepository.setActive(existing.id, true);
    process.stdout.write(`Administrator updated: ${data.email}\n`);
  } else {
    await userRepository.create({
      name: data.name,
      email: data.email,
      passwordHash: await hashPassword(data.password),
      role: 'admin',
    });
    process.stdout.write(`Administrator created: ${data.email}\n`);
  }
}

main()
  .catch((error) => {
    logger.error('create-admin failed', { error: error.message });
    process.stderr.write(`Failed: ${error.message}\n`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await database.close().catch(() => {});
  });
