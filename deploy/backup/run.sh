#!/bin/sh
# Backs up at start, then every BACKUP_INTERVAL_HOURS. Reports failures.
set -u
hours="${BACKUP_INTERVAL_HOURS:-24}"
trap 'exit 0' TERM INT

while true; do
  if ! backup.sh; then
    echo "BACKUP FAILED" >&2
    if [ -n "${ERROR_WEBHOOK_URL:-}" ]; then
      wget -qO /dev/null --header 'content-type: application/json' \
        --post-data '{"text":"Exorai database backup failed","content":"Exorai database backup failed"}' \
        "$ERROR_WEBHOOK_URL" || echo "Could not reach the error webhook" >&2
    fi
    # Sooner than usual after a failure.
    sleep 900 & wait $!
    continue
  fi
  sleep "$((hours * 3600))" & wait $!
done
