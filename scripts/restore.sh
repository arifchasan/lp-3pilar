#!/usr/bin/env bash
# Usage: ./scripts/restore.sh backups/bnimonitoring_20260101T000000Z.sql.gz [--yes]
# Restores a gzip-compressed dump into the database configured in .env.
set -euo pipefail
cd "$(dirname "$0")/.."

FILE="${1:-}"
if [ -z "$FILE" ] || [ ! -f "$FILE" ]; then
  echo "Usage: $0 <backup-file.sql.gz> [--yes]" >&2
  exit 1
fi

if [ -f .env ]; then
  eval "$(node -e '
    require("dotenv").config();
    const keys = ["DB_HOST", "DB_PORT", "DB_NAME", "DB_USER", "DB_PASSWORD", "DB_SOCKET"];
    for (const key of keys) console.log(key + "=" + JSON.stringify(process.env[key] || ""));
  ')"
fi

: "${DB_NAME:?DB_NAME is required}"
: "${DB_USER:?DB_USER is required}"

if [ "${2:-}" != "--yes" ]; then
  read -r -p "Restore ${FILE} into database ${DB_NAME}? Existing data will be overwritten. [y/N] " reply
  case "$reply" in
    y | Y | yes | YES) ;;
    *) echo "Aborted."; exit 1 ;;
  esac
fi

ARGS=(--default-character-set=utf8mb4)
if [ -n "${DB_SOCKET:-}" ]; then
  ARGS+=(--socket="$DB_SOCKET")
else
  ARGS+=(--host="${DB_HOST:-127.0.0.1}" --port="${DB_PORT:-3306}")
fi

gunzip -c "$FILE" | MYSQL_PWD="${DB_PASSWORD:-}" mysql "${ARGS[@]}" -u "$DB_USER" "$DB_NAME"
echo "Restore complete: $FILE -> $DB_NAME"
