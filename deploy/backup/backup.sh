#!/bin/sh
# Writes an encrypted dump of the database, and separately an encrypted copy of
# the encryption key. Needs DATABASE_URL and BACKUP_PASSPHRASE; the key copy
# also EXORAI_ENCRYPTION_KEY and KEY_BACKUP_PASSPHRASE.
set -eu
set -o pipefail
umask 077

: "${DATABASE_URL:?is not set}"
: "${BACKUP_PASSPHRASE:?is not set}"
dir="${BACKUP_DIR:-/backups/database}"
key_dir="${KEY_BACKUP_DIR:-/backups/key}"
keep="${BACKUP_KEEP_DAYS:-14}"

# The passphrase arrives on its own descriptor, never as an argument.
encrypt() {
  gpg --batch --quiet --pinentry-mode loopback --symmetric --cipher-algo AES256 \
    --passphrase-fd 3 --output "$1" 3<<PASS
$2
PASS
}

mkdir -p "$dir"
file="$dir/exorai-$(date -u +%Y%m%dT%H%M%SZ).dump.gpg"
trap 'rm -f "$file.part"' EXIT
# Piped, so that no readable dump is ever written to disk.
pg_dump --format=custom --no-owner "$DATABASE_URL" | encrypt "$file.part" "$BACKUP_PASSPHRASE"
mv "$file.part" "$file"
echo "Database backed up to $file"

# Old ones go only after a new one exists.
find "$dir" -name 'exorai-*.dump.gpg' -type f -mtime "+$keep" -exec rm -f {} +

if [ -n "${EXORAI_ENCRYPTION_KEY:-}" ]; then
  : "${KEY_BACKUP_PASSPHRASE:?is not set}"
  if [ "$KEY_BACKUP_PASSPHRASE" = "$BACKUP_PASSPHRASE" ]; then
    echo "KEY_BACKUP_PASSPHRASE must differ from BACKUP_PASSPHRASE" >&2
    exit 1
  fi
  mkdir -p "$key_dir"
  # Named by fingerprint: a changed key is kept beside the old one.
  print=$(printf '%s' "$EXORAI_ENCRYPTION_KEY" | sha256sum | cut -c1-12)
  key_file="$key_dir/encryption-key-$print.gpg"
  if [ ! -f "$key_file" ]; then
    printf '%s\n' "$EXORAI_ENCRYPTION_KEY" | encrypt "$key_file" "$KEY_BACKUP_PASSPHRASE"
    echo "Encryption key backed up to $key_file. Copy it off this server."
  fi
fi
