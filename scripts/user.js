#!/usr/bin/env node
'use strict';

/**
 * Participant account maintenance.
 *   npm run user -- reset-sandi nama@email.com
 * Clears the password; the participant creates a new one at the next sign-in.
 */

const database = require('../src/config/database');
const userRepository = require('../src/repositories/userRepository');
const { normaliseEmail } = require('../src/utils/input');

async function main() {
  const [command, rawEmail] = process.argv.slice(2);
  if (command !== 'reset-sandi') {
    throw new Error('Usage: npm run user -- reset-sandi <email>');
  }
  const email = normaliseEmail(rawEmail);
  if (!email) throw new Error('Email tidak valid');
  if (!(await userRepository.clearPasswordByEmail(email))) {
    throw new Error(`Peserta ${email} tidak ditemukan`);
  }
  process.stdout.write(
    `Password ${email} direset. Peserta akan diminta membuat password baru saat masuk.\n`,
  );
}

main()
  .catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  })
  .finally(() => database.close());
