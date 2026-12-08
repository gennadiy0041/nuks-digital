#!/usr/bin/env bash
# Ежедневный бэкап PostgreSQL в ./backups (на том же сервере в РК). Хранение — KEEP_DAYS дней.
# Копию ./backups раз в сутки переносите на второй носитель в Казахстане (см. docs/DEPLOY_KZ.md).
set -euo pipefail
while true; do
  ts=$(date -u +%Y%m%d-%H%M%S)
  pg_dump --format=custom --file="/backups/nuks-${ts}.dump"
  find /backups -name 'nuks-*.dump' -mtime +"${KEEP_DAYS:-14}" -delete
  echo "[backup] nuks-${ts}.dump done"
  sleep 86400
done
