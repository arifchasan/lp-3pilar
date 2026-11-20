#!/usr/bin/env bash
# Usage: ./scripts/backup.sh
# Creates a compressed mysqldump in ./backups and removes dumps older than 14 days.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -f .env ]; then
  eval "$(node -e '
    require("dotenv").config();
    const keys = ["DB_HOST", "DB_PORT", "DB_NAME", "DB_USER", "DB_PASSWORD", "DB_SOCKET"];
    for (const key of keys) console.log(key + "=" + JSON.stringify(process.env[key] || ""));
  ')"
fi

: "${DB_NAME:?DB_NAME is required}"
: "${DB_USER:?DB_USER is required}"

RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
mkdir -p backups
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
FILE="backups/${DB_NAME}_${STAMP}.sql.gz"

ARGS=(--single-transaction --quick --routines --triggers --default-character-set=utf8mb4 --no-tablespaces)
if [ -n "${DB_SOCKET:-}" ]; then
  ARGS+=(--socket="$DB_SOCKET")
else
  ARGS+=(--host="${DB_HOST:-127.0.0.1}" --port="${DB_PORT:-3306}")
fi

MYSQL_PWD="${DB_PASSWORD:-}" mysqldump "${ARGS[@]}" -u "$DB_USER" "$DB_NAME" | gzip -9 > "$FILE"

SIZE="$(du -h "$FILE" | cut -f1)"
echo "Backup written: $FILE ($SIZE)"

find backups -name '*.sql.gz' -type f -mtime "+${RETENTION_DAYS}" -print -delete
echo "Retention: kept the last ${RETENTION_DAYS} days of backups."
