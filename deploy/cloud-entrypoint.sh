#!/bin/sh
set -eu

DB_PATH="${DB_PATH:-/data/class.sqlite}"
QUESTION_DB_PATH="${QUESTION_DB_PATH:-/data/questions.json}"
DATA_DIR="$(dirname "$DB_PATH")"

mkdir -p "$DATA_DIR"

if [ ! -f "$QUESTION_DB_PATH" ]; then
  cp /app/data/questions_sample.json "$QUESTION_DB_PATH"
fi

if [ ! -f "$DB_PATH" ]; then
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
