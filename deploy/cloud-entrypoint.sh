#!/bin/sh
set -eu

DB_PATH="${DB_PATH:-/data/class.sqlite}"
QUESTION_DB_PATH="${QUESTION_DB_PATH:-/data/questions.json}"
DATA_DIR="$(dirname "$DB_PATH")"

mkdir -p "$DATA_DIR"

if [ ! -f "$QUESTION_DB_PATH" ]; then
  cp /app/data/questions_sample.json "$QUESTION_DB_PATH"
fi

if [ ! -f "$DB_PATH" ] && [ -n "${GITHUB_BACKUP_REPO:-}" ] && [ -n "${GITHUB_BACKUP_TOKEN:-}" ]; then
  DB_PATH="$DB_PATH" node /app/server/scripts/cloud-restore.js
fi

if [ ! -f "$DB_PATH" ]; then
  if [ "${NODE_ENV:-}" = "production" ] && [ -z "${DATABASE_URL:-}" ] && [ "${ALLOW_EPHEMERAL_SQLITE:-0}" != "1" ]; then
    echo "[ChemLab Persistence Notice] No existing DB at $DB_PATH and no DATABASE_URL set."
    echo "[ChemLab Persistence Notice] Keep-Alive pings prevent idle sleep, NOT container resets. Mount a Render Persistent Disk at $DATA_DIR for permanent storage."
  fi
  echo "Provisioning initial ChemLab database at $DB_PATH..."
  DB_PATH="$DB_PATH" OUT_PATH="$DATA_DIR/initial_passwords.txt" node /app/server/scripts/provision.js
  if [ -n "${TEACHER_PASSWORD:-}" ]; then
    node --input-type=module -e "
      import { openDatabase } from '/app/server/db.js';
      import { hashPassword } from '/app/server/services/auth.js';
      const db = openDatabase(process.env.DB_PATH);
      const hash = await hashPassword(process.env.TEACHER_PASSWORD);
      db.prepare(\"UPDATE students SET password_hash = ?, must_change = 0 WHERE role = 'teacher'\").run(hash);
      db.close();
      console.log('Configured teacher password from TEACHER_PASSWORD.');
    "
  fi
fi

exec node /app/server/main.js
