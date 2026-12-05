#!/bin/sh
# Restores a backup into DATABASE_URL, replacing what is there.
#   restore.sh /backups/database/exorai-….dump.gpg --yes
set -eu
set -o pipefail

: "${DATABASE_URL:?is not set}"
: "${BACKUP_PASSPHRASE:?is not set}"
file="${1:-}"
if [ ! -f "$file" ] || [ "${2:-}" != "--yes" ]; then
  echo "Usage: restore.sh <backup.dump.gpg> --yes" >&2
  echo "This replaces everything in the database. Stop the API first." >&2
  exit 2
fi

decrypt() {
  gpg --batch --quiet --pinentry-mode loopback --decrypt --passphrase-fd 3 "$file" 3<<PASS
$BACKUP_PASSPHRASE
PASS
}

# Read through once first: a wrong passphrase or damaged file changes nothing.
decrypt | pg_restore --list >/dev/null
decrypt | pg_restore --clean --if-exists --no-owner --single-transaction --dbname="$DATABASE_URL"
echo "Restored $file"
