import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { openDatabase } from '../db.js';
import { generateInitialPassword, hashPassword } from '../services/auth.js';

export async function resetUserPassword(db, username) {
  const row = db.prepare('SELECT id FROM students WHERE username = ?').get(username);
  if (!row) throw new Error(`User not found: ${username}`);
  const tempPassword = generateInitialPassword();
  const hash = await hashPassword(tempPassword);
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('UPDATE students SET password_hash = ?, must_change = 1 WHERE id = ?').run(hash, row.id);
    db.prepare('DELETE FROM sessions WHERE student_id = ?').run(row.id);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return { username, tempPassword };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const username = process.argv[2];
  if (!username) {
    console.error('Usage: node server/scripts/reset-password.js <username>');
    process.exit(1);
  }
  const dbPath = process.env.DB_PATH || join(process.env.HOME || '/tmp', 'ChemPrivate', 'class.sqlite');
  const db = openDatabase(dbPath);
  const res = await resetUserPassword(db, username);
  db.close();
  console.log(`Password reset for ${res.username}. Temporary password (must change on next login): ${res.tempPassword}`);
}
