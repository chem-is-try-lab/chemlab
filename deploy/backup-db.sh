#!/usr/bin/env bash
set -euo pipefail

# Safe online SQLite backup script (run nightly via launchd or cron)
DATA_DIR="${CHEMLAB_DATA_DIR:-$HOME/ChemLabProdData}"
BACKUP_DIR="${CHEMLAB_BACKUP_DIR:-$HOME/ChemLabBackups}"
STAMP="$(date +%Y%m%d_%H%M%S)"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

sqlite3 "$DATA_DIR/class.sqlite" ".backup '$BACKUP_DIR/class_${STAMP}.sqlite'"
chmod 600 "$BACKUP_DIR/class_${STAMP}.sqlite"
# Keep latest 14 daily backups
ls -1t "$BACKUP_DIR"/class_*.sqlite | tail -n +15 | xargs -r rm -f
echo "Backup saved: $BACKUP_DIR/class_${STAMP}.sqlite"
