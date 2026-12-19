import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { seed, items as catalogItems } from './catalog.js';
import { getPlacementObb, obbIntersects } from '../client/src/pathing.js';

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
    db.exec('PRAGMA user_version = 6;');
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
  if (version < 6) {
    const upsertItem = db.prepare(
      'INSERT INTO catalog_items(item_id, name, kind, min_level, price, is_free, w, d, height_tier, slot, glb_url) ' +
      'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ' +
      'ON CONFLICT(item_id) DO UPDATE SET name=excluded.name, kind=excluded.kind, min_level=excluded.min_level, ' +
      'price=excluded.price, is_free=excluded.is_free, w=excluded.w, d=excluded.d, ' +
      'height_tier=excluded.height_tier, slot=excluded.slot, glb_url=excluded.glb_url'
    );
    const upsertVar = db.prepare(
      'INSERT INTO item_variants(variant_id, item_id, name, overrides) VALUES (?, ?, ?, ?) ' +
      'ON CONFLICT(variant_id) DO UPDATE SET name = excluded.name, overrides = excluded.overrides'
    );
    const findTapInv = db.prepare("SELECT id FROM inventory WHERE student_id = ? AND item_id = 'tap' LIMIT 1");
    const insertSeedTap = db.prepare(
      "INSERT INTO inventory(student_id, item_id, variant_id, source, acquired_at) VALUES(?, 'tap', 'tap_1', 'seed', ?)"
    );
    const updateLayout = db.prepare('UPDATE lab_layouts SET placements = ?, updated_at = ? WHERE student_id = ?');
    const now = Math.floor(Date.now() / 1000);
    const tapCandidates = [
      [7.2, 0.5],
      [1.2, 0.5],
      [8.2, 2.2],
      [8.2, 4.2],
      [0.6, 5.2],
      [7.2, 6.2]
    ];

    db.exec(`
      BEGIN IMMEDIATE;
      DROP INDEX IF EXISTS one_seed;
      CREATE UNIQUE INDEX one_seed ON inventory(student_id, item_id) WHERE source='seed';
    `);
    try {
      for (const it of catalogItems) {
        upsertItem.run(
          it.item_id,
          it.name,
          it.kind,
          it.min_level,
          it.price,
          it.is_free ? 1 : 0,
          it.footprint[0],
          it.footprint[1],
          it.heightTier,
          it.slot ?? null,
          it.glbUrl ?? null
        );
        for (const v of it.variants) {
          upsertVar.run(v.variant_id, it.item_id, v.name, JSON.stringify(v.variantMaterialOverrides));
        }
      }

      const students = db.prepare('SELECT id FROM students').all();
      for (const stu of students) {
        let tapInv = findTapInv.get(stu.id);
        if (!tapInv) {
          const res = insertSeedTap.run(stu.id, now);
          tapInv = { id: Number(res.lastInsertRowid) };
        }
        const layout = db.prepare('SELECT placements FROM lab_layouts WHERE student_id = ?').get(stu.id);
        if (layout) {
          const placements = JSON.parse(layout.placements || '[]');
          const hasTap = placements.some((p) => p.id === tapInv.id || p.item_id === 'tap');
          if (!hasTap) {
            const floorObbs = placements
              .filter((p) => !p.layer || p.layer === 'floor')
              .map((p) => getPlacementObb(p));
            let chosen = tapCandidates[0];
            for (const cand of tapCandidates) {
              const obb = getPlacementObb({ x: cand[0], z: cand[1], w: 1, d: 1, rotation: 0 });
              if (!floorObbs.some((ex) => obbIntersects(obb, ex))) {
                chosen = cand;
                break;
              }
            }
            placements.push({
              id: tapInv.id,
              item_id: 'tap',
              variant_id: 'tap_1',
              x: chosen[0],
              z: chosen[1],
              rotation: 0,
              w: 1,
              d: 1
            });
            updateLayout.run(JSON.stringify(placements), now, stu.id);
          }
        }
      }

      db.exec('PRAGMA user_version = 6;');
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    version = 6;
  }
}
