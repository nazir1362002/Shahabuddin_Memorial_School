#!/usr/bin/env bash
# Dumps the database in pg_dump "custom" format (compressed, restorable with pg_restore).
#   DATABASE_URL="postgresql://..." bash scripts/backup.sh [output-dir]
# Uses the DIRECT Neon connection string (host without "-pooler"). Needs pg_dump 16 or newer.
# Keeps the newest KEEP dumps (default 8) in the output directory.
set -euo pipefail

: "${DATABASE_URL:?Set DATABASE_URL to the database you want to back up}"
OUT_DIR="${1:-./backups}"
KEEP="${KEEP:-8}"
PG_DUMP="${PG_BIN:+$PG_BIN/}pg_dump"

mkdir -p "$OUT_DIR"
FILE="$OUT_DIR/smsc-$(date -u +%Y%m%d-%H%M%S).dump"

"$PG_DUMP" --format=custom --no-owner --no-privileges --dbname="$DATABASE_URL" --file="$FILE"

# A dump that cannot be listed is not a backup.
"${PG_BIN:+$PG_BIN/}pg_restore" --list "$FILE" > /dev/null
echo "Backup written: $FILE ($(du -h "$FILE" | cut -f1))"

# shellcheck disable=SC2012
ls -1t "$OUT_DIR"/smsc-*.dump | tail -n +"$((KEEP + 1))" | xargs -r rm --
