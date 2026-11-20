#!/bin/sh
set -eu

if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
  echo "[entrypoint] waiting for database..."
  node scripts/wait-for-db.js
  echo "[entrypoint] applying migrations..."
  node scripts/migrate.js
fi

if [ "${RUN_SEED:-false}" = "true" ]; then
  echo "[entrypoint] seeding database..."
  node scripts/seed.js
fi

exec "$@"
