'use strict';

const bcrypt = require('bcryptjs');
const env = require('../config/env');

// A valid bcrypt hash used to equalise response timing when an account does
// not exist, reducing user-enumeration through login timing.
const DUMMY_HASH = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

async function hashPassword(plainPassword) {
  return bcrypt.hash(plainPassword, env.security.bcryptRounds);
}

async function verifyPassword(plainPassword, passwordHash) {
  if (!passwordHash) {
    await bcrypt.compare(plainPassword, DUMMY_HASH).catch(() => false);
    return false;
  }
  return bcrypt.compare(plainPassword, passwordHash).catch(() => false);
}

/** Re-hash when the cost factor changed since the password was stored. */
function needsRehash(passwordHash) {
  try {
    return bcrypt.getRounds(passwordHash) !== env.security.bcryptRounds;
  } catch {
    return true;
  }
}

module.exports = { hashPassword, verifyPassword, needsRehash };
