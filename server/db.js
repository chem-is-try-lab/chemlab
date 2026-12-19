import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { seed, items as catalogItems } from './catalog.js';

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
    db.exec('PRAGMA user_version = 5;');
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
  if (version < 2) {
    const updItem = db.prepare('UPDATE catalog_items SET name = ? WHERE item_id = ?');
    const updVar = db.prepare('UPDATE item_variants SET name = ? WHERE variant_id = ?');
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const it of catalogItems) {
        updItem.run(it.name, it.item_id);
        for (const v of it.variants) {
          updVar.run(v.name, v.variant_id);
        }
      }
      db.exec('PRAGMA user_version = 2;');
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    version = 2;
  }
  if (version < 3) {
    const cols = db.prepare('PRAGMA table_info(lab_layouts)').all().map((c) => c.name);
    if (!cols.includes('shell_style')) {
      db.exec("ALTER TABLE lab_layouts ADD COLUMN shell_style TEXT NOT NULL DEFAULT '{}' CHECK(json_type(shell_style)='object');");
    }
    db.exec('PRAGMA user_version = 3;');
    version = 3;
  }
  if (version < 4) {
    const upsertVar = db.prepare(
      'INSERT INTO item_variants(variant_id, item_id, name, overrides) VALUES (?, ?, ?, ?) ' +
      'ON CONFLICT(variant_id) DO UPDATE SET name = excluded.name, overrides = excluded.overrides'
    );
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const it of catalogItems) {
        for (const v of it.variants) {
          upsertVar.run(v.variant_id, it.item_id, v.name, JSON.stringify(v.variantMaterialOverrides));
        }
      }
      db.exec('PRAGMA user_version = 4;');
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    version = 4;
  }
  if (version < 5) {
    const updItem = db.prepare('UPDATE catalog_items SET name = ? WHERE item_id = ?');
    db.exec(`
      BEGIN IMMEDIATE;
      DROP TRIGGER IF EXISTS grant_check;
      CREATE TRIGGER grant_check BEFORE INSERT ON inventory BEGIN
        SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM catalog_items c WHERE c.item_id=NEW.item_id AND
        ((NEW.source='free' AND c.is_free=1) OR (NEW.source='seed' AND c.kind='starter') OR
        (NEW.source='buy' AND c.price>0) OR (NEW.source='gift' AND c.kind='skill')))
        THEN RAISE(ABORT,'SOURCE') END;
        SELECT CASE WHEN NEW.source='free' AND (SELECT free_items_claimed FROM students WHERE id=NEW.student_id)>=4
        THEN RAISE(ABORT,'FREE_LIMIT') END;
      END;
    `);
    for (const it of catalogItems) {
      updItem.run(it.name, it.item_id);
    }
    db.exec('PRAGMA user_version = 5;');
    db.exec('COMMIT;');
    version = 5;
  }
}
