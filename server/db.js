import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { seed } from './catalog.js';

const SCHEMA_PATH = fileURLToPath(new URL('./schema.sql', import.meta.url));

/**
 * Open SQLite database with required pragmas, initialize schema once, seed catalog, and run incremental migrations.
 */
export function openDatabase(dbPath) {
  if (dbPath !== ':memory:') {
    mkdirSync(dirname(dbPath), { recursive: true, mode: 0o700 });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  db.exec('PRAGMA busy_timeout = 5000;');

  const hasStudents = db
    .prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='students'")
    .get();

  if (!hasStudents) {
    db.exec(readFileSync(SCHEMA_PATH, 'utf8'));
    seed(db);
    db.exec('PRAGMA user_version = 1;');
  } else {
    migrate(db);
  }
  return db;
}

/**
 * Incremental schema migrations keyed by PRAGMA user_version.
 */
export function migrate(db) {
  let version = db.prepare('PRAGMA user_version').get().user_version;
  if (version < 1) {
    db.exec('PRAGMA user_version = 1;');
    version = 1;
  }
  // Future migrations: if (version < 2) { ...; db.exec('PRAGMA user_version = 2;'); }
}
