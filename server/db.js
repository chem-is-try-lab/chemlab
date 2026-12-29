import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scryptSync } from 'node:crypto';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { seed, syncCatalog, items as catalogItems } from './catalog.js';
import { getPlacementObb, obbIntersects } from '../client/src/pathing.js';
import { APPARATUS_IDS, NON_WASHABLE_APPARATUS_IDS, STARTER_PACK } from '../config/gameConfig.js';
import { pickStarterAnimalIds } from '../config/animalSkins.js';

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
    db.exec('PRAGMA user_version = 28;');
  } else {
    migrate(db);
    syncCatalog(db);
  }
  return db;
}

/**
 * Open SQLite database with exponential backoff retries for transient lock/startup contention.
 */
export async function openDatabaseWithRetry(dbPath, { retries = 5, baseDelayMs = 150 } = {}) {
  let lastErr;
  for (let i = 0; i < retries; i++) {
    try {
      return openDatabase(dbPath);
    } catch (err) {
      lastErr = err;
      const msg = String(err?.message || '');
      if (!msg.includes('locked') && !msg.includes('BUSY') && err?.code !== 'SQLITE_BUSY') {
        throw err;
      }
      await new Promise((r) => setTimeout(r, baseDelayMs * Math.pow(2, i)));
    }
  }
  throw lastErr;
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
  if (version < 7) {
    // PRAGMA foreign_keys MUST run outside a transaction in SQLite.
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('BEGIN IMMEDIATE;');
    try {
      // Rebuild students with level CHECK(1..20)
      const stuDef = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='students'").get()?.sql || '';
      db.exec(`
        DROP TRIGGER IF EXISTS grant_check;
        DROP TRIGGER IF EXISTS free_count;
      `);
      if (stuDef.includes('BETWEEN 1 AND 10')) {
        db.exec(`
          CREATE TABLE students_new(
            id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
            must_change INTEGER NOT NULL DEFAULT 1 CHECK(must_change IN(0,1)),
            display_name TEXT NOT NULL CHECK(length(display_name) BETWEEN 1 AND 24),
            role TEXT NOT NULL DEFAULT 'student' CHECK(role IN('student','teacher')),
            free_items_claimed INTEGER NOT NULL DEFAULT 0 CHECK(free_items_claimed BETWEEN 0 AND 4),
            level INTEGER NOT NULL DEFAULT 1 CHECK(level BETWEEN 1 AND 50),
            exp INTEGER NOT NULL DEFAULT 0 CHECK(exp>=0), tokens INTEGER NOT NULL DEFAULT 0 CHECK(tokens>=0),
            avatar TEXT NOT NULL DEFAULT '{}' CHECK(json_type(avatar)='object'), avatar_rev INTEGER NOT NULL DEFAULT 0
          ) STRICT;
          INSERT INTO students_new SELECT id,username,password_hash,must_change,display_name,role,MIN(4,free_items_claimed),level,exp,tokens,avatar,avatar_rev FROM students;
          DROP TABLE students;
          ALTER TABLE students_new RENAME TO students;
          CREATE UNIQUE INDEX teacher_only ON students(role) WHERE role='teacher';
        `);
      }

      // Rebuild catalog_items with min_level CHECK(1..20)
      const catDef = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='catalog_items'").get()?.sql || '';
      if (catDef.includes('BETWEEN 1 AND 10')) {
        db.exec(`
          CREATE TABLE catalog_items_new(
            item_id TEXT PRIMARY KEY,name TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN('starter','furniture','wear','theme','skill')),
            min_level INTEGER NOT NULL CHECK(min_level BETWEEN 1 AND 50),price INTEGER NOT NULL CHECK(price>=0),
            is_free INTEGER NOT NULL CHECK(is_free IN(0,1)), w INTEGER NOT NULL CHECK(w BETWEEN 1 AND 8),
            d INTEGER NOT NULL CHECK(d BETWEEN 1 AND 8),height_tier TEXT NOT NULL CHECK(height_tier IN('L','M','H')),
            slot TEXT,glb_url TEXT, CHECK((price>0 AND is_free=0 AND kind!='starter') OR
            (price=0 AND ((kind='starter' AND is_free=0) OR (kind='furniture' AND is_free=1))))
          ) STRICT;
          INSERT INTO catalog_items_new SELECT item_id,name,kind,min_level,price,is_free,w,d,height_tier,slot,glb_url FROM catalog_items;
          DROP TABLE catalog_items;
          ALTER TABLE catalog_items_new RENAME TO catalog_items;
        `);
      }

      // Recreate inventory triggers now that both students & catalog_items are rebuilt
      db.exec(`
        CREATE TRIGGER grant_check BEFORE INSERT ON inventory BEGIN
          SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM catalog_items c WHERE c.item_id=NEW.item_id AND
          ((NEW.source='free' AND c.is_free=1) OR (NEW.source='seed' AND c.kind='starter') OR
          (NEW.source='buy' AND c.price>0) OR (NEW.source='gift' AND c.kind='skill')))
          THEN RAISE(ABORT,'SOURCE') END;
          SELECT CASE WHEN NEW.source='free' AND (SELECT free_items_claimed FROM students WHERE id=NEW.student_id)>=4
          THEN RAISE(ABORT,'FREE_LIMIT') END;
        END;
        CREATE TRIGGER free_count AFTER INSERT ON inventory WHEN NEW.source='free' BEGIN
          UPDATE students SET free_items_claimed=free_items_claimed+1 WHERE id=NEW.student_id;
        END;
      `);

      // Rebuild questions_sample with expanded pools ('main','visit','basic','teacher')
      const qDef = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='questions_sample'").get()?.sql || '';
      if (!qDef.includes("'basic'")) {
        db.exec(`
          CREATE TABLE questions_sample_new(
            qid TEXT NOT NULL,version INTEGER NOT NULL,unit TEXT NOT NULL,
            pool TEXT NOT NULL CHECK(pool IN('main','visit','basic','teacher')),
            payload TEXT NOT NULL CHECK(json_type(payload)='object'),PRIMARY KEY(qid,version)
          ) STRICT;
          INSERT INTO questions_sample_new SELECT qid,version,unit,pool,payload FROM questions_sample;
          DROP TABLE questions_sample;
          ALTER TABLE questions_sample_new RENAME TO questions_sample;
        `);
      }

      // Expand daily_logs columns
      const dailyCols = db.prepare('PRAGMA table_info(daily_logs)').all().map((c) => c.name);
      if (!dailyCols.includes('basic_count')) {
        db.exec('ALTER TABLE daily_logs ADD COLUMN basic_count INTEGER NOT NULL DEFAULT 0;');
      }
      if (!dailyCols.includes('classmate_visits')) {
        db.exec('ALTER TABLE daily_logs ADD COLUMN classmate_visits INTEGER NOT NULL DEFAULT 0;');
      }
      if (!dailyCols.includes('teacher_visited')) {
        db.exec('ALTER TABLE daily_logs ADD COLUMN teacher_visited INTEGER NOT NULL DEFAULT 0;');
      }

      // New gameplay tables
      db.exec(`
        CREATE TABLE IF NOT EXISTS student_materials(
          student_id INTEGER NOT NULL REFERENCES students,
          material_id TEXT NOT NULL,
          qty INTEGER NOT NULL DEFAULT 0 CHECK(qty>=0),
          PRIMARY KEY(student_id,material_id)
        ) STRICT;
        CREATE TABLE IF NOT EXISTS student_apparatus(
          id INTEGER PRIMARY KEY,
          student_id INTEGER NOT NULL REFERENCES students,
          item_id TEXT NOT NULL,
          state TEXT NOT NULL DEFAULT 'clean' CHECK(state IN('clean','in_use','dirty','washing')),
          bench_exp_id INTEGER,
          wash_started_at INTEGER,
          wash_ready_at INTEGER,
          inv_id INTEGER
        ) STRICT;
        CREATE INDEX IF NOT EXISTS stu_app_idx ON student_apparatus(student_id,item_id,state);
        CREATE TABLE IF NOT EXISTS bench_experiments(
          id INTEGER PRIMARY KEY,
          student_id INTEGER NOT NULL REFERENCES students,
          bench_inv_id INTEGER NOT NULL REFERENCES inventory,
          exp_id TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'running' CHECK(status IN('running','collected')),
          started_at INTEGER NOT NULL,
          ready_at INTEGER NOT NULL,
          collected_at INTEGER,
          assist_count INTEGER NOT NULL DEFAULT 0,
          base_mol INTEGER NOT NULL,
          base_exp INTEGER NOT NULL
        ) STRICT;
        CREATE INDEX IF NOT EXISTS bench_exp_active ON bench_experiments(student_id,status);
        CREATE TABLE IF NOT EXISTS experiment_assists(
          id INTEGER PRIMARY KEY,
          bench_exp_id INTEGER NOT NULL REFERENCES bench_experiments,
          host_id INTEGER NOT NULL REFERENCES students,
          visitor_id INTEGER NOT NULL REFERENCES students,
          visit_id INTEGER REFERENCES visit_logs,
          qid TEXT NOT NULL,
          version INTEGER NOT NULL,
          is_teacher_host INTEGER NOT NULL DEFAULT 0,
          phase TEXT NOT NULL DEFAULT 'main' CHECK(phase IN('main','extension','done')),
          trials INTEGER NOT NULL DEFAULT 0,
          rev INTEGER NOT NULL DEFAULT 0,
          visitor_mol INTEGER NOT NULL DEFAULT 0,
          visitor_exp INTEGER NOT NULL DEFAULT 0,
          ext_mol INTEGER NOT NULL DEFAULT 0,
          started_at INTEGER NOT NULL,
          solved_at INTEGER,
          UNIQUE(bench_exp_id,visitor_id)
        ) STRICT;
        CREATE TABLE IF NOT EXISTS basic_practice_runs(
          id INTEGER PRIMARY KEY,
          student_id INTEGER NOT NULL REFERENCES students,
          day TEXT NOT NULL,
          qid TEXT NOT NULL,
          version INTEGER NOT NULL,
          trials INTEGER NOT NULL DEFAULT 0,
          solved INTEGER NOT NULL DEFAULT 0,
          exp_awarded INTEGER NOT NULL DEFAULT 0,
          created_at INTEGER NOT NULL,
          solved_at INTEGER
        ) STRICT;
        CREATE INDEX IF NOT EXISTS basic_prac_day ON basic_practice_runs(student_id,day);
      `);

      // Upsert catalog items & variants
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

      // Backfill cupboard, starter pack apparatus & materials for existing students
      const now = Math.floor(Date.now() / 1000);
      const findCup = db.prepare("SELECT id FROM inventory WHERE student_id = ? AND item_id = 'cupboard' LIMIT 1");
      const insCup = db.prepare("INSERT INTO inventory(student_id, item_id, variant_id, source, acquired_at) VALUES(?, 'cupboard', 'cupboard_1', 'seed', ?)");
      const updLayout = db.prepare('UPDATE lab_layouts SET placements = ?, updated_at = ? WHERE student_id = ?');
      const countApp = db.prepare('SELECT COUNT(*) AS n FROM student_apparatus WHERE student_id = ? AND item_id = ?');
      const insApp = db.prepare("INSERT INTO student_apparatus(student_id, item_id, state, inv_id) VALUES(?, ?, 'clean', ?)");
      const countMat = db.prepare('SELECT COUNT(*) AS n FROM student_materials WHERE student_id = ?');
      const insMat = db.prepare('INSERT OR IGNORE INTO student_materials(student_id, material_id, qty) VALUES(?, ?, ?)');
      const cupCandidates = [
        [0.85, 0.30, 0, 2, 1],
        [4.0, 0.30, 0, 2, 1],
        [6.8, 0.35, 0, 2, 1],
        [0.30, 3.4, 90, 1, 2],
        [0.30, 5.4, 90, 1, 2],
        [8.55, 3.4, 270, 1, 2]
      ];
      const appSet = new Set(APPARATUS_IDS);

      const students = db.prepare('SELECT id FROM students').all();
      for (const stu of students) {
        let cupInv = findCup.get(stu.id);
        if (!cupInv) {
          const r = insCup.run(stu.id, now);
          cupInv = { id: Number(r.lastInsertRowid) };
        }
        const layout = db.prepare('SELECT placements FROM lab_layouts WHERE student_id = ?').get(stu.id);
        if (layout) {
          const placements = JSON.parse(layout.placements || '[]');
          const hasCup = placements.some((p) => p.id === cupInv.id || p.item_id === 'cupboard');
          if (!hasCup) {
            const floorObbs = placements
              .filter((p) => !p.layer || p.layer === 'floor')
              .map((p) => getPlacementObb(p));
            let chosen = cupCandidates[0];
            for (const cand of cupCandidates) {
              const obb = getPlacementObb({ x: cand[0], z: cand[1], w: cand[3], d: cand[4], rotation: cand[2] });
              if (!floorObbs.some((ex) => obbIntersects(obb, ex))) {
                chosen = cand;
                break;
              }
            }
            placements.push({
              id: cupInv.id,
              item_id: 'cupboard',
              variant_id: 'cupboard_1',
              x: chosen[0],
              z: chosen[1],
              rotation: chosen[2],
              w: chosen[3],
              d: chosen[4]
            });
            updLayout.run(JSON.stringify(placements), now, stu.id);
          }
        }

        // Starter pack apparatus
        for (const itemId of STARTER_PACK.apparatus) {
          if (countApp.get(stu.id, itemId).n === 0) {
            insApp.run(stu.id, itemId, null);
          }
        }
        // Sync any already-owned apparatus in inventory
        const ownedInv = db.prepare('SELECT id, item_id FROM inventory WHERE student_id = ? AND used_at IS NULL').all(stu.id);
        for (const row of ownedInv) {
          if (!appSet.has(row.item_id)) continue;
          const already = db.prepare('SELECT 1 FROM student_apparatus WHERE student_id = ? AND inv_id = ?').get(stu.id, row.id);
          if (!already) {
            const anyNull = db.prepare('SELECT id FROM student_apparatus WHERE student_id = ? AND item_id = ? AND inv_id IS NULL LIMIT 1').get(stu.id, row.item_id);
            if (anyNull) {
              db.prepare('UPDATE student_apparatus SET inv_id = ? WHERE id = ?').run(row.id, anyNull.id);
            } else {
              insApp.run(stu.id, row.item_id, row.id);
            }
          }
        }
        // Starter pack materials (only if student has no material records yet)
        if (countMat.get(stu.id).n === 0) {
          for (const [matId, qty] of Object.entries(STARTER_PACK.materials)) {
            insMat.run(stu.id, matId, qty);
          }
        }
      }

      db.exec('PRAGMA user_version = 7;');
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK');
      db.exec('PRAGMA foreign_keys = ON;');
      throw err;
    }
    db.exec('PRAGMA foreign_keys = ON;');
    const fkIssues = db.prepare('PRAGMA foreign_key_check').all();
    if (fkIssues.length > 0) {
      throw new Error(`Foreign key check failed after migration v7: ${JSON.stringify(fkIssues.slice(0, 5))}`);
    }
    version = 7;
  }
  if (version < 8) {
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
    db.exec('BEGIN IMMEDIATE;');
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
      // Migrate legacy spiky hairstyle -> ponytail for all-girl wardrobe
      const stus = db.prepare('SELECT id, avatar FROM students').all();
      const updAv = db.prepare('UPDATE students SET avatar = ? WHERE id = ?');
      for (const s of stus) {
        try {
          const av = JSON.parse(s.avatar || '{}');
          if (av.hairStyle === 'spiky') {
            av.hairStyle = 'ponytail';
            updAv.run(JSON.stringify(av), s.id);
          }
        } catch {
          // ignore malformed legacy avatar JSON
        }
      }
      db.exec('PRAGMA user_version = 8;');
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    version = 8;
  }
  if (version < 9) {
    const samplePath = fileURLToPath(new URL('../data/questions_sample.json', import.meta.url));
    const sampleQuestions = JSON.parse(readFileSync(samplePath, 'utf8'));
    const upsertQ = db.prepare(
      'INSERT OR REPLACE INTO questions_sample(qid, version, unit, pool, payload) VALUES(?, ?, ?, ?, ?)'
    );
    db.exec('BEGIN IMMEDIATE;');
    try {
      for (const q of sampleQuestions) {
        upsertQ.run(q.id, q.version, q.unit, q.pool, JSON.stringify(q));
      }
      db.exec('PRAGMA user_version = 9;');
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    version = 9;
  }
  if (version < 10) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('BEGIN IMMEDIATE;');
    try {
      db.exec('DROP TRIGGER IF EXISTS grant_check;');
      db.exec('DROP TRIGGER IF EXISTS free_count;');

      // Rebuild students with free_items_claimed capped at 2
      db.exec(`
        CREATE TABLE students_v10(
          id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
          must_change INTEGER NOT NULL DEFAULT 1 CHECK(must_change IN(0,1)),
          display_name TEXT NOT NULL CHECK(length(display_name) BETWEEN 1 AND 24),
          role TEXT NOT NULL DEFAULT 'student' CHECK(role IN('student','teacher')),
          free_items_claimed INTEGER NOT NULL DEFAULT 0 CHECK(free_items_claimed BETWEEN 0 AND 2),
          level INTEGER NOT NULL DEFAULT 1 CHECK(level BETWEEN 1 AND 50),
          exp INTEGER NOT NULL DEFAULT 0 CHECK(exp>=0),tokens INTEGER NOT NULL DEFAULT 0 CHECK(tokens>=0),
          avatar TEXT NOT NULL DEFAULT '{}' CHECK(json_type(avatar)='object'), avatar_rev INTEGER NOT NULL DEFAULT 0
        ) STRICT;
        INSERT INTO students_v10
          SELECT id, username, password_hash, must_change, display_name, role,
                 MIN(2, free_items_claimed), level, exp, tokens, avatar, avatar_rev
          FROM students;
        DROP TABLE students;
        ALTER TABLE students_v10 RENAME TO students;
        CREATE UNIQUE INDEX IF NOT EXISTS teacher_only ON students(role) WHERE role='teacher';
      `);

      // Rebuild catalog_items allowing price > 0 on free-claimable items (for repeat coin purchases)
      db.exec(`
        CREATE TABLE catalog_items_v10(
          item_id TEXT PRIMARY KEY,name TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN('starter','furniture','wear','theme','skill')),
          min_level INTEGER NOT NULL CHECK(min_level BETWEEN 1 AND 50),price INTEGER NOT NULL CHECK(price>=0),
          is_free INTEGER NOT NULL CHECK(is_free IN(0,1)), w INTEGER NOT NULL CHECK(w BETWEEN 1 AND 8),
          d INTEGER NOT NULL CHECK(d BETWEEN 1 AND 8),height_tier TEXT NOT NULL CHECK(height_tier IN('L','M','H')),
          slot TEXT,glb_url TEXT, CHECK((kind='starter' AND price=0 AND is_free=0) OR
          (kind!='starter' AND price>0))
        ) STRICT;
        INSERT INTO catalog_items_v10
          SELECT item_id, name, kind, min_level,
                 CASE WHEN kind != 'starter' AND price = 0 THEN 8 ELSE price END,
                 is_free, w, d, height_tier, slot, glb_url
          FROM catalog_items;
        DROP TABLE catalog_items;
        ALTER TABLE catalog_items_v10 RENAME TO catalog_items;
      `);

      // Reclassify duplicate legacy free claims (keep earliest per student/item as 'free')
      db.exec(`
        UPDATE inventory SET source = 'buy'
        WHERE source = 'free' AND id NOT IN (
          SELECT MIN(id) FROM inventory WHERE source = 'free' GROUP BY student_id, item_id
        );
      `);
      // Recreate inventory triggers (cap 2 free items) & one-free-per-item unique index
      db.exec(`
        CREATE UNIQUE INDEX IF NOT EXISTS one_free_per_item ON inventory(student_id,item_id) WHERE source='free';
        CREATE TRIGGER grant_check BEFORE INSERT ON inventory BEGIN
          SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM catalog_items c WHERE c.item_id=NEW.item_id AND
          ((NEW.source='free' AND c.is_free=1) OR (NEW.source='seed' AND c.kind='starter') OR
          (NEW.source='buy' AND c.price>0) OR (NEW.source='gift' AND c.kind='skill')))
          THEN RAISE(ABORT,'SOURCE') END;
          SELECT CASE WHEN NEW.source='free' AND (SELECT free_items_claimed FROM students WHERE id=NEW.student_id)>=2
          THEN RAISE(ABORT,'FREE_LIMIT') END;
        END;
        CREATE TRIGGER free_count AFTER INSERT ON inventory WHEN NEW.source='free' BEGIN
          UPDATE students SET free_items_claimed=MIN(2, free_items_claimed+1) WHERE id=NEW.student_id;
        END;
      `);

      // Upsert updated catalog items (only f02 & filter_set are free)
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
      for (const it of catalogItems) {
        upsertItem.run(
          it.item_id, it.name, it.kind, it.min_level, it.price, it.is_free ? 1 : 0,
          it.footprint[0], it.footprint[1], it.heightTier, it.slot ?? null, it.glbUrl ?? null
        );
        for (const v of it.variants) {
          upsertVar.run(v.variant_id, it.item_id, v.name, JSON.stringify(v.variantMaterialOverrides));
        }
      }

      // Reset any dirty/washing non-washable items (e.g. Bunsen burner, balance, fume hood) to clean
      const updNonWash = db.prepare(
        "UPDATE student_apparatus SET state = 'clean', wash_started_at = NULL, wash_ready_at = NULL " +
        "WHERE item_id = ? AND state IN ('dirty', 'washing')"
      );
      for (const id of NON_WASHABLE_APPARATUS_IDS) updNonWash.run(id);

      // Create incoming lab challenges table
      db.exec(`
        CREATE TABLE IF NOT EXISTS lab_challenges(
          id INTEGER PRIMARY KEY,
          sender_id INTEGER NOT NULL REFERENCES students,
          recipient_id INTEGER NOT NULL REFERENCES students,
          visit_id INTEGER REFERENCES visit_logs,
          day TEXT NOT NULL,
          qid TEXT NOT NULL,
          version INTEGER NOT NULL,
          status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN('pending','completed')),
          phase TEXT NOT NULL DEFAULT 'main' CHECK(phase IN('main','extension','done')),
          trials INTEGER NOT NULL DEFAULT 0,
          rev INTEGER NOT NULL DEFAULT 0,
          coins_awarded INTEGER NOT NULL DEFAULT 0,
          exp_awarded INTEGER NOT NULL DEFAULT 0,
          ext_coins INTEGER NOT NULL DEFAULT 0,
          created_at INTEGER NOT NULL,
          completed_at INTEGER,
          UNIQUE(sender_id,recipient_id,day),
          CHECK(sender_id!=recipient_id)
        ) STRICT;
        CREATE INDEX IF NOT EXISTS lab_chal_recip ON lab_challenges(recipient_id,status,id DESC);
      `);

      db.exec('PRAGMA user_version = 10;');
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK');
      db.exec('PRAGMA foreign_keys = ON;');
      throw err;
    }
    db.exec('PRAGMA foreign_keys = ON;');
    const fkIssues = db.prepare('PRAGMA foreign_key_check').all();
    if (fkIssues.length > 0) {
      throw new Error(`Foreign key check failed after migration v10: ${JSON.stringify(fkIssues.slice(0, 5))}`);
    }
    version = 10;
  }
  if (version < 11) {
    // v11: add starter 'stool' (Bench Stool) in front of each student's starter bench
    db.exec('BEGIN IMMEDIATE');
    try {
      const stoolItem = catalogItems.find((i) => i.item_id === 'stool');
      if (stoolItem) {
        db.prepare(
          'INSERT INTO catalog_items(item_id, name, kind, min_level, price, is_free, w, d, height_tier, slot, glb_url) ' +
          'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ' +
          'ON CONFLICT(item_id) DO UPDATE SET name = excluded.name, kind = excluded.kind, min_level = excluded.min_level, ' +
          'price = excluded.price, is_free = excluded.is_free, w = excluded.w, d = excluded.d, height_tier = excluded.height_tier, ' +
          'slot = excluded.slot, glb_url = excluded.glb_url'
        ).run(
          stoolItem.item_id, stoolItem.name, stoolItem.kind, stoolItem.min_level, stoolItem.price,
          stoolItem.is_free ? 1 : 0, stoolItem.footprint[0], stoolItem.footprint[1],
          stoolItem.heightTier, stoolItem.slot ?? null, stoolItem.glbUrl ?? null
        );
        for (const v of stoolItem.variants) {
          db.prepare(
            'INSERT INTO item_variants(variant_id, item_id, name, overrides) VALUES (?, ?, ?, ?) ' +
            'ON CONFLICT(variant_id) DO UPDATE SET name = excluded.name, overrides = excluded.overrides'
          ).run(v.variant_id, stoolItem.item_id, v.name, JSON.stringify(v.variantMaterialOverrides));
        }
      }

      const now = Math.floor(Date.now() / 1000);
      const students = db.prepare('SELECT id FROM students').all();
      const findStoolInv = db.prepare("SELECT id FROM inventory WHERE student_id = ? AND item_id = 'stool' LIMIT 1");
      const insertStoolInv = db.prepare("INSERT INTO inventory(student_id, item_id, variant_id, source, acquired_at) VALUES(?, 'stool', 'stool_1', 'seed', ?)");
      const getLayout = db.prepare('SELECT placements FROM lab_layouts WHERE student_id = ?');
      const updLayout = db.prepare('UPDATE lab_layouts SET placements = ?, updated_at = ? WHERE student_id = ?');

      for (const stu of students) {
        let sInv = findStoolInv.get(stu.id);
        if (!sInv) {
          const ins = insertStoolInv.run(stu.id, now);
          sInv = { id: Number(ins.lastInsertRowid) };
        }
        const layout = getLayout.get(stu.id);
        if (!layout) continue;
        const placements = JSON.parse(layout.placements || '[]');
        if (placements.some((p) => p.id === sInv.id || p.item_id === 'stool')) continue;

        const bench = placements.find((p) => p.item_id === 'bench' && (!p.layer || p.layer === 'floor'));
        const bx = bench ? Number(bench.x) || 4 : 4;
        const bz = bench ? Number(bench.z) || 3 : 3;
        const candidates = [
          [bx + 0.5, bz + 1.1, 180],
          [bx, bz + 1.1, 180],
          [bx + 0.5, bz - 1.05, 0],
          [3.5, 4.5, 180],
          [5.5, 4.5, 180],
          [2.0, 5.0, 180],
          [6.0, 6.0, 180]
        ];
        const floorObbs = placements
          .filter((p) => !p.layer || p.layer === 'floor')
          .map((p) => getPlacementObb(p));
        let chosen = candidates[0];
        for (const cand of candidates) {
          const cx = Math.max(0.1, Math.min(8.9, cand[0]));
          const cz = Math.max(0.1, Math.min(8.9, cand[1]));
          const testObb = getPlacementObb({ x: cx, z: cz, w: 1, d: 1, rotation: cand[2] });
          if (!floorObbs.some((ex) => obbIntersects(testObb, ex))) {
            chosen = [cx, cz, cand[2]];
            break;
          }
        }
        placements.push({
          id: sInv.id,
          item_id: 'stool',
          variant_id: 'stool_1',
          x: Math.round(chosen[0] * 100) / 100,
          z: Math.round(chosen[1] * 100) / 100,
          rotation: chosen[2],
          w: 1,
          d: 1
        });
        updLayout.run(JSON.stringify(placements), now, stu.id);
      }

      db.exec('PRAGMA user_version = 11;');
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    version = 11;
  }
  if (version < 12) {
    db.exec('BEGIN IMMEDIATE');
    try {
      // Allow furniture & wear items to be granted as Daily Gift Box rewards (source = 'gift')
      db.exec(`
        DROP TRIGGER IF EXISTS grant_check;
        CREATE TRIGGER grant_check BEFORE INSERT ON inventory BEGIN
         SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM catalog_items c WHERE c.item_id=NEW.item_id AND
         ((NEW.source='free' AND c.is_free=1) OR (NEW.source='seed' AND c.kind='starter') OR
         (NEW.source='buy' AND c.price>0) OR (NEW.source='gift' AND c.kind IN ('skill','furniture','wear'))))
         THEN RAISE(ABORT,'SOURCE') END;
         SELECT CASE WHEN NEW.source='free' AND (SELECT free_items_claimed FROM students WHERE id=NEW.student_id)>=2
         THEN RAISE(ABORT,'FREE_LIMIT') END;
        END;
      `);

      const upsertItem = db.prepare(
        `INSERT INTO catalog_items(item_id, name, kind, min_level, price, is_free, w, d, height_tier, slot, glb_url)
         VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(item_id) DO UPDATE SET
           name=excluded.name, kind=excluded.kind, min_level=excluded.min_level, price=excluded.price,
           is_free=excluded.is_free, w=excluded.w, d=excluded.d, height_tier=excluded.height_tier,
           slot=excluded.slot, glb_url=excluded.glb_url`
      );
      const upsertVar = db.prepare(
        `INSERT INTO item_variants(variant_id, item_id, name, overrides)
         VALUES(?, ?, ?, ?)
         ON CONFLICT(variant_id) DO UPDATE SET name=excluded.name, overrides=excluded.overrides`
      );
      for (const it of catalogItems) {
        upsertItem.run(
          it.item_id, it.name, it.kind, it.min_level, it.price, it.is_free ? 1 : 0,
          it.footprint[0], it.footprint[1], it.heightTier, it.slot ?? null, it.glbUrl ?? null
        );
        for (const v of it.variants) {
          upsertVar.run(v.variant_id, it.item_id, v.name, JSON.stringify(v.variantMaterialOverrides));
        }
      }

      // Upgrade any existing teacher account to the authentic School Laboratory (still movable/decoratable)
      const teacher = db.prepare("SELECT id FROM students WHERE role = 'teacher' LIMIT 1").get();
      if (teacher) {
        const now = Math.floor(Date.now() / 1000);
        const layout = db.prepare('SELECT revision, placements, shell_style FROM lab_layouts WHERE student_id = ?').get(teacher.id);
        if (layout) {
          const prevShell = JSON.parse(layout.shell_style || '{}');
          if (prevShell.starterStyle !== 'school_lab') {
            const placements = JSON.parse(layout.placements || '[]');
            const findInv = db.prepare('SELECT id, variant_id FROM inventory WHERE student_id = ? AND item_id = ? LIMIT 1');
            const grantGift = db.prepare("INSERT INTO inventory(student_id, item_id, variant_id, source, acquired_at) VALUES(?, ?, ?, 'gift', ?)");
            const ensurePlaced = (itemId, varId, x, z, rot, w, d, extra = {}) => {
              if (placements.some((p) => p.item_id === itemId && (!extra.layer || p.layer === extra.layer))) return;
              let inv = findInv.get(teacher.id, itemId);
              if (!inv) {
                const r = grantGift.run(teacher.id, itemId, varId, now);
                inv = { id: Number(r.lastInsertRowid), variant_id: varId };
              }
              placements.push({ id: inv.id, item_id: itemId, variant_id: inv.variant_id, x, z, rotation: rot, w, d, ...extra });
            };
            const benchPlacement = placements.find((p) => p.item_id === 'bench' && (!p.layer || p.layer === 'floor'));
            if (benchPlacement) { benchPlacement.x = 5.0; benchPlacement.z = 2.3; benchPlacement.rotation = 0; }
            const stoolPlacement = placements.find((p) => p.item_id === 'stool' && (!p.layer || p.layer === 'floor'));
            if (stoolPlacement) { stoolPlacement.x = 5.5; stoolPlacement.z = 3.45; stoolPlacement.rotation = 180; }
            const cupPlacement = placements.find((p) => p.item_id === 'cupboard' && (!p.layer || p.layer === 'floor'));
            if (cupPlacement) { cupPlacement.x = 0.55; cupPlacement.z = 0.35; cupPlacement.rotation = 0; }
            const tapPlacement = placements.find((p) => p.item_id === 'tap' && (!p.layer || p.layer === 'floor'));
            if (tapPlacement) { tapPlacement.x = 9.8; tapPlacement.z = 0.55; tapPlacement.rotation = 0; }

            ensurePlaced('bench_extra', 'bench_extra_4', 4.9, 5.9, 0, 2, 1);
            ensurePlaced('hood', 'hood_1', 0.45, 4.2, 90, 1, 3);
            ensurePlaced('f08', 'f08_3', 10.2, 4.4, 270, 1, 2);
            if (benchPlacement) {
              ensurePlaced('f03', 'f03_1', 5.2, 2.3, 0, 1, 1, { layer: 'surface', hostId: benchPlacement.id });
            }

            const schoolShell = {
              ...prevShell,
              starterStyle: 'school_lab',
              styleChosen: true,
              wallStyle: 'school_tile',
              wallColor: 'cream',
              floorStyle: 'warm_oak',
              floorColor: 'honey',
              wallArt: 'periodic_classic',
              rugStyle: 'none',
              roomSize: 'expanded',
              roomShape: 'square',
              unlockedSizes: [...new Set(['standard', 'expanded', ...(prevShell.unlockedSizes || [])])],
              unlockedShapes: [...new Set(['square', ...(prevShell.unlockedShapes || [])])],
              unlockedWallDesigns: [...new Set(['school_tile', ...(prevShell.unlockedWallDesigns || [])])],
              unlockedFloorDesigns: [...new Set(['warm_oak', 'epoxy_lab', ...(prevShell.unlockedFloorDesigns || [])])],
              unlockedColorPacks: [...new Set(prevShell.unlockedColorPacks || [])]
            };
            db.prepare('UPDATE lab_layouts SET revision = revision + 1, placements = ?, shell_style = ?, updated_at = ? WHERE student_id = ?')
              .run(JSON.stringify(placements), JSON.stringify(schoolShell), now, teacher.id);
          }
        }
      }

      db.exec('PRAGMA user_version = 12;');
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    version = 12;
  }
  if (version < 13) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const stuCols = db.prepare('PRAGMA table_info(students)').all().map((c) => c.name);
      if (!stuCols.includes('onboarding_step')) {
        db.exec('ALTER TABLE students ADD COLUMN onboarding_step INTEGER NOT NULL DEFAULT 0 CHECK(onboarding_step BETWEEN 0 AND 3);');
        db.exec('UPDATE students SET onboarding_step = 3 WHERE must_change = 0;');
      }
      if (!stuCols.includes('class_id')) {
        db.exec("ALTER TABLE students ADD COLUMN class_id TEXT NOT NULL DEFAULT 'default';");
      }

      const assistCols = db.prepare('PRAGMA table_info(experiment_assists)').all().map((c) => c.name);
      if (!assistCols.includes('difficulty')) {
        db.exec("ALTER TABLE experiment_assists ADD COLUMN difficulty TEXT DEFAULT 'Basic';");
      }
      if (!assistCols.includes('apparatus')) {
        db.exec("ALTER TABLE experiment_assists ADD COLUMN apparatus TEXT DEFAULT 'beaker';");
      }

      db.exec(`
        CREATE TABLE IF NOT EXISTS lab_notes(
          id INTEGER PRIMARY KEY,
          host_id INTEGER NOT NULL REFERENCES students,
          author_id INTEGER NOT NULL REFERENCES students,
          class_id TEXT NOT NULL DEFAULT 'default',
          body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 120),
          is_read INTEGER NOT NULL DEFAULT 0 CHECK(is_read IN(0,1)),
          created_at INTEGER NOT NULL,
          deleted_at INTEGER
        ) STRICT;
        CREATE INDEX IF NOT EXISTS lab_notes_host_idx ON lab_notes(host_id,deleted_at,id DESC);
        CREATE TABLE IF NOT EXISTS answered_questions(
          id INTEGER PRIMARY KEY,
          student_id INTEGER NOT NULL REFERENCES students,
          qid TEXT NOT NULL,
          source_kind TEXT NOT NULL,
          topic TEXT NOT NULL DEFAULT 'General',
          difficulty TEXT NOT NULL DEFAULT 'Basic',
          apparatus TEXT,
          trials INTEGER NOT NULL DEFAULT 1,
          first_try INTEGER NOT NULL DEFAULT 1,
          ext_correct INTEGER,
          xp_awarded INTEGER NOT NULL DEFAULT 0,
          tokens_awarded INTEGER NOT NULL DEFAULT 0,
          answered_at INTEGER NOT NULL
        ) STRICT;
        CREATE INDEX IF NOT EXISTS ans_q_student_topic_idx ON answered_questions(student_id,topic,answered_at DESC);
      `);

      db.exec('PRAGMA user_version = 13;');
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    version = 13;
  }
  if (version < 14) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const legacyTeacher = db.prepare("SELECT id FROM students WHERE username = 'teacher' AND role = 'teacher'").get();
      const properTeacher = db.prepare("SELECT id FROM students WHERE username = 'Teacher'").get();
      if (legacyTeacher && !properTeacher) {
        db.prepare("UPDATE students SET username = 'Teacher' WHERE id = ?").run(legacyTeacher.id);
      }
      db.exec('PRAGMA user_version = 14;');
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    version = 14;
  }
  if (version < 15) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const teacher = db.prepare("SELECT id FROM students WHERE role = 'teacher'").get();
      if (teacher) {
        const layout = db.prepare('SELECT shell_style FROM lab_layouts WHERE student_id = ?').get(teacher.id);
        if (layout) {
          const shell = JSON.parse(layout.shell_style || '{}');
          if (shell.starterStyle === 'school_lab' && shell.wallColor === 'sage' && shell.floorColor === 'slate') {
            const brightShell = {
              ...shell,
              wallColor: 'cream',
              floorStyle: 'warm_oak',
              floorColor: 'honey',
              unlockedFloorDesigns: [...new Set(['warm_oak', ...(shell.unlockedFloorDesigns || [])])]
            };
            db.prepare('UPDATE lab_layouts SET revision = revision + 1, shell_style = ?, updated_at = ? WHERE student_id = ?')
              .run(JSON.stringify(brightShell), Math.floor(Date.now() / 1000), teacher.id);
          }
        }
      }
      db.exec('PRAGMA user_version = 15;');
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    version = 15;
  }
  if (version < 16) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const teacher = db.prepare("SELECT id, username, must_change FROM students WHERE role = 'teacher'").get();
      if (teacher) {
        if (teacher.username !== 'Teacher' && !db.prepare("SELECT id FROM students WHERE username = 'Teacher'").get()) {
          db.prepare("UPDATE students SET username = 'Teacher' WHERE id = ?").run(teacher.id);
        }
        if (teacher.must_change === 1) {
          const salt = randomBytes(16);
          const derived = scryptSync('pokemon', salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 });
          const hash = `scrypt$32768$8$3$${salt.toString('base64url')}$${derived.toString('base64url')}`;
          db.prepare('UPDATE students SET password_hash = ? WHERE id = ?').run(hash, teacher.id);
        }
        const layout = db.prepare('SELECT shell_style FROM lab_layouts WHERE student_id = ?').get(teacher.id);
        if (layout) {
          const shell = JSON.parse(layout.shell_style || '{}');
          if (shell.floorStyle === 'oak_plank') {
            shell.floorStyle = 'warm_oak';
            shell.unlockedFloorDesigns = [...new Set(['warm_oak', ...(shell.unlockedFloorDesigns || []).filter((x) => x !== 'oak_plank')])];
            db.prepare('UPDATE lab_layouts SET revision = revision + 1, shell_style = ?, updated_at = ? WHERE student_id = ?')
              .run(JSON.stringify(shell), Math.floor(Date.now() / 1000), teacher.id);
          }
        }
      }
      db.exec('PRAGMA user_version = 16;');
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    version = 16;
  }
  if (version < 17) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const teacher = db.prepare("SELECT id, username FROM students WHERE role = 'teacher'").get();
      if (teacher) {
        if (teacher.username !== 'Teacher' && !db.prepare("SELECT id FROM students WHERE username = 'Teacher'").get()) {
          db.prepare("UPDATE students SET username = 'Teacher' WHERE id = ?").run(teacher.id);
        }
        const salt = randomBytes(16);
        const derived = scryptSync('pokemon', salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 });
        const hash = `scrypt$32768$8$3$${salt.toString('base64url')}$${derived.toString('base64url')}`;
        db.prepare('UPDATE students SET password_hash = ?, must_change = 1 WHERE id = ?').run(hash, teacher.id);
        db.prepare('DELETE FROM sessions WHERE student_id = ?').run(teacher.id);
      }
      const insItem = db.prepare('INSERT OR IGNORE INTO catalog_items VALUES(?,?,?,?,?,?,?,?,?,?,?)');
      const insVar = db.prepare('INSERT OR IGNORE INTO item_variants VALUES(?,?,?,?)');
      for (const i of catalogItems) {
        insItem.run(i.item_id, i.name, i.kind, i.min_level, i.price, +i.is_free, ...i.footprint, i.heightTier, i.slot, i.glbUrl);
        for (const v of i.variants || []) {
          insVar.run(v.variant_id, i.item_id, v.name, JSON.stringify(v.variantMaterialOverrides));
        }
      }
      db.exec('PRAGMA user_version = 17;');
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    version = 17;
  }
  if (version < 18) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const insItem = db.prepare('INSERT OR IGNORE INTO catalog_items VALUES(?,?,?,?,?,?,?,?,?,?,?)');
      const updGlb = db.prepare('UPDATE catalog_items SET glb_url = ? WHERE item_id = ? AND (glb_url IS NULL OR glb_url != ?)');
      const insVar = db.prepare('INSERT OR IGNORE INTO item_variants VALUES(?,?,?,?)');
      for (const i of catalogItems) {
        insItem.run(i.item_id, i.name, i.kind, i.min_level, i.price, +i.is_free, ...i.footprint, i.heightTier, i.slot, i.glbUrl);
        if (i.glbUrl) updGlb.run(i.glbUrl, i.item_id, i.glbUrl);
        for (const v of i.variants || []) {
          insVar.run(v.variant_id, i.item_id, v.name, JSON.stringify(v.variantMaterialOverrides));
        }
      }
      db.exec('PRAGMA user_version = 18;');
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    version = 18;
  }
  if (version < 19) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const insItem = db.prepare('INSERT OR IGNORE INTO catalog_items VALUES(?,?,?,?,?,?,?,?,?,?,?)');
      const updGlb = db.prepare('UPDATE catalog_items SET glb_url = ? WHERE item_id = ? AND (glb_url IS NULL OR glb_url != ?)');
      const insVar = db.prepare('INSERT OR IGNORE INTO item_variants VALUES(?,?,?,?)');
      for (const i of catalogItems) {
        insItem.run(i.item_id, i.name, i.kind, i.min_level, i.price, +i.is_free, ...i.footprint, i.heightTier, i.slot, i.glbUrl);
        if (i.glbUrl) updGlb.run(i.glbUrl, i.item_id, i.glbUrl);
        for (const v of i.variants || []) {
          insVar.run(v.variant_id, i.item_id, v.name, JSON.stringify(v.variantMaterialOverrides));
        }
      }
      db.exec('PRAGMA user_version = 19;');
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    version = 19;
  }
  if (version < 20) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const cols = new Set(db.prepare('PRAGMA table_info(students)').all().map((c) => c.name));
      if (!cols.has('assist_energy')) db.exec('ALTER TABLE students ADD COLUMN assist_energy INTEGER NOT NULL DEFAULT 4 CHECK(assist_energy >= 0);');
      if (!cols.has('assist_energy_updated_at')) db.exec('ALTER TABLE students ADD COLUMN assist_energy_updated_at INTEGER NOT NULL DEFAULT 0;');
      if (!cols.has('teacher_challenge_at')) db.exec('ALTER TABLE students ADD COLUMN teacher_challenge_at INTEGER NOT NULL DEFAULT 0;');
      if (!cols.has('double_reward_charges')) db.exec('ALTER TABLE students ADD COLUMN double_reward_charges INTEGER NOT NULL DEFAULT 0 CHECK(double_reward_charges >= 0);');

      db.exec(`
        CREATE TABLE IF NOT EXISTS password_reset_requests(
          id INTEGER PRIMARY KEY,
          student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
          username TEXT NOT NULL,
          class_id TEXT NOT NULL DEFAULT 'default',
          status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN('pending','resolved')),
          created_at INTEGER NOT NULL,
          resolved_at INTEGER,
          resolved_by INTEGER REFERENCES students(id) ON DELETE SET NULL
        ) STRICT;
        CREATE INDEX IF NOT EXISTS prr_class_status_idx ON password_reset_requests(class_id,status,created_at DESC);
        CREATE TABLE IF NOT EXISTS lab_presence(
          lab_owner_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
          visitor_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
          x REAL NOT NULL DEFAULT 0,
          z REAL NOT NULL DEFAULT 0,
          yaw REAL NOT NULL DEFAULT 0,
          updated_at INTEGER NOT NULL,
          PRIMARY KEY(lab_owner_id,visitor_id)
        ) STRICT;
        CREATE INDEX IF NOT EXISTS lab_presence_owner_idx ON lab_presence(lab_owner_id,updated_at DESC);
      `);

      const insItem = db.prepare('INSERT OR IGNORE INTO catalog_items VALUES(?,?,?,?,?,?,?,?,?,?,?)');
      const updGlb = db.prepare('UPDATE catalog_items SET glb_url = ? WHERE item_id = ? AND (glb_url IS NULL OR glb_url != ?)');
      const insVar = db.prepare('INSERT OR IGNORE INTO item_variants VALUES(?,?,?,?)');
      for (const i of catalogItems) {
        insItem.run(i.item_id, i.name, i.kind, i.min_level, i.price, +i.is_free, ...i.footprint, i.heightTier, i.slot, i.glbUrl);
        if (i.glbUrl) updGlb.run(i.glbUrl, i.item_id, i.glbUrl);
        for (const v of i.variants || []) {
          insVar.run(v.variant_id, i.item_id, v.name, JSON.stringify(v.variantMaterialOverrides));
        }
      }
      db.exec('PRAGMA user_version = 20;');
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    version = 20;
  }
  if (version < 21) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const upsertVar = db.prepare(
        `INSERT INTO item_variants(variant_id, item_id, name, overrides)
         VALUES(?, ?, ?, ?)
         ON CONFLICT(variant_id) DO UPDATE SET name = excluded.name, overrides = excluded.overrides`
      );
      for (const i of catalogItems) {
        for (const v of i.variants || []) {
          upsertVar.run(v.variant_id, i.item_id, v.name, JSON.stringify(v.variantMaterialOverrides));
        }
      }
      db.exec('PRAGMA user_version = 21;');
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    version = 21;
  }
  if (version < 22) {
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS student_animal_skins(
          student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
          skin_id TEXT NOT NULL,
          acquired_at INTEGER NOT NULL,
          source TEXT NOT NULL DEFAULT 'starter' CHECK(source IN('starter','shop','gift')),
          PRIMARY KEY(student_id,skin_id)
        ) STRICT;
      `);
      const nowSec = Math.floor(Date.now() / 1000);
      const studentsWithoutSkins = db
        .prepare("SELECT id FROM students WHERE role = 'student' AND NOT EXISTS (SELECT 1 FROM student_animal_skins sas WHERE sas.student_id = students.id)")
        .all();
      const insSkin = db.prepare(
        "INSERT OR IGNORE INTO student_animal_skins(student_id, skin_id, acquired_at, source) VALUES(?, ?, ?, 'starter')"
      );
      for (const st of studentsWithoutSkins) {
        for (const skinId of pickStarterAnimalIds(2)) {
          insSkin.run(st.id, skinId, nowSec);
        }
      }
      db.exec('PRAGMA user_version = 22;');
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    version = 22;
  }
  if (version < 23) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const cols = new Set(db.prepare('PRAGMA table_info(students)').all().map((c) => c.name));
      if (!cols.has('notifications_seen_at')) {
        db.exec('ALTER TABLE students ADD COLUMN notifications_seen_at INTEGER NOT NULL DEFAULT 0;');
      }
      db.exec('PRAGMA user_version = 23;');
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    version = 23;
  }
  if (version < 24) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const beCols = new Set(db.prepare('PRAGMA table_info(bench_experiments)').all().map((c) => c.name));
      if (!beCols.has('slot_idx')) {
        db.exec('ALTER TABLE bench_experiments ADD COLUMN slot_idx INTEGER NOT NULL DEFAULT 0;');
      }
      db.exec(`
        CREATE TABLE IF NOT EXISTS teacher_board_messages(
          id INTEGER PRIMARY KEY,
          class_id TEXT NOT NULL DEFAULT 'default',
          author_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
          author_name TEXT NOT NULL,
          author_role TEXT NOT NULL DEFAULT 'student' CHECK(author_role IN('student','teacher','system')),
          kind TEXT NOT NULL DEFAULT 'chat' CHECK(kind IN('chat','award','notice')),
          body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 200),
          pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN(0,1)),
          created_at INTEGER NOT NULL,
          deleted_at INTEGER
        ) STRICT;
        CREATE INDEX IF NOT EXISTS tbm_class_idx ON teacher_board_messages(class_id,deleted_at,pinned DESC,id DESC);
        CREATE TABLE IF NOT EXISTS daily_assist_awards(
          id INTEGER PRIMARY KEY,
          day TEXT NOT NULL,
          student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
          assist_count INTEGER NOT NULL DEFAULT 0,
          visit_count INTEGER NOT NULL DEFAULT 0,
          claimed_at INTEGER,
          reward_json TEXT,
          UNIQUE(day,student_id)
        ) STRICT;
        CREATE INDEX IF NOT EXISTS daa_day_idx ON daily_assist_awards(day);
      `);
      db.exec('PRAGMA user_version = 24;');
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    version = 24;
  }
  if (version < 25) {
    const stuDef = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='students'").get()?.sql || '';
    const catDef = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='catalog_items'").get()?.sql || '';
    const needsStuRebuild = stuDef.includes('BETWEEN 1 AND 20') || !stuDef.includes('BETWEEN 1 AND 50');
    const needsCatRebuild = catDef.includes('BETWEEN 1 AND 20') || !catDef.includes('BETWEEN 1 AND 50');
    if (needsStuRebuild || needsCatRebuild) {
      db.exec('PRAGMA foreign_keys = OFF;');
      try {
        db.exec('BEGIN IMMEDIATE');
        try {
          db.exec(`
            DROP TRIGGER IF EXISTS grant_check;
            DROP TRIGGER IF EXISTS free_count;
          `);
          if (needsStuRebuild) {
            const stuCols = new Set(db.prepare('PRAGMA table_info(students)').all().map((c) => c.name));
            const colOrDefault = (name, defSql) => (stuCols.has(name) ? name : `${defSql} AS ${name}`);
            db.exec(`
              CREATE TABLE students_v25(
                id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
                must_change INTEGER NOT NULL DEFAULT 1 CHECK(must_change IN(0,1)),
                onboarding_step INTEGER NOT NULL DEFAULT 0 CHECK(onboarding_step BETWEEN 0 AND 3),
                class_id TEXT NOT NULL DEFAULT 'default',
                display_name TEXT NOT NULL CHECK(length(display_name) BETWEEN 1 AND 24),
                role TEXT NOT NULL DEFAULT 'student' CHECK(role IN('student','teacher')),
                free_items_claimed INTEGER NOT NULL DEFAULT 0 CHECK(free_items_claimed BETWEEN 0 AND 2),
                level INTEGER NOT NULL DEFAULT 1 CHECK(level BETWEEN 1 AND 50),
                exp INTEGER NOT NULL DEFAULT 0 CHECK(exp>=0), tokens INTEGER NOT NULL DEFAULT 0 CHECK(tokens>=0),
                avatar TEXT NOT NULL DEFAULT '{}' CHECK(json_type(avatar)='object'), avatar_rev INTEGER NOT NULL DEFAULT 0,
                assist_energy INTEGER NOT NULL DEFAULT 4 CHECK(assist_energy >= 0),
                assist_energy_updated_at INTEGER NOT NULL DEFAULT 0,
                teacher_challenge_at INTEGER NOT NULL DEFAULT 0,
                double_reward_charges INTEGER NOT NULL DEFAULT 0 CHECK(double_reward_charges >= 0),
                notifications_seen_at INTEGER NOT NULL DEFAULT 0
              ) STRICT;
              INSERT INTO students_v25(
                id, username, password_hash, must_change, onboarding_step, class_id, display_name, role,
                free_items_claimed, level, exp, tokens, avatar, avatar_rev,
                assist_energy, assist_energy_updated_at, teacher_challenge_at, double_reward_charges, notifications_seen_at
              )
              SELECT
                id, username, password_hash, must_change,
                ${colOrDefault('onboarding_step', '0')},
                ${colOrDefault('class_id', "'default'")},
                display_name, role,
                MIN(2, free_items_claimed),
                level, exp, tokens, avatar, avatar_rev,
                ${colOrDefault('assist_energy', '3')},
                ${colOrDefault('assist_energy_updated_at', '0')},
                ${colOrDefault('teacher_challenge_at', '0')},
                ${colOrDefault('double_reward_charges', '0')},
                ${colOrDefault('notifications_seen_at', '0')}
              FROM students;
              DROP TABLE students;
              ALTER TABLE students_v25 RENAME TO students;
              CREATE UNIQUE INDEX IF NOT EXISTS teacher_only ON students(role) WHERE role='teacher';
            `);
          }
          if (needsCatRebuild) {
            db.exec(`
              CREATE TABLE catalog_items_v25(
                item_id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN('starter','furniture','wear','theme','skill')),
                min_level INTEGER NOT NULL CHECK(min_level BETWEEN 1 AND 50), price INTEGER NOT NULL CHECK(price>=0),
                is_free INTEGER NOT NULL CHECK(is_free IN(0,1)), w INTEGER NOT NULL CHECK(w BETWEEN 1 AND 8),
                d INTEGER NOT NULL CHECK(d BETWEEN 1 AND 8), height_tier TEXT NOT NULL CHECK(height_tier IN('L','M','H')),
                slot TEXT, glb_url TEXT, CHECK((kind='starter' AND price=0 AND is_free=0) OR (kind!='starter' AND price>0))
              ) STRICT;
              INSERT INTO catalog_items_v25(item_id, name, kind, min_level, price, is_free, w, d, height_tier, slot, glb_url)
              SELECT item_id, name, kind, min_level, price, is_free, w, d, height_tier, slot, glb_url FROM catalog_items;
              DROP TABLE catalog_items;
              ALTER TABLE catalog_items_v25 RENAME TO catalog_items;
            `);
          }
          db.exec(`
            CREATE TRIGGER IF NOT EXISTS grant_check BEFORE INSERT ON inventory BEGIN
              SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM catalog_items c WHERE c.item_id=NEW.item_id AND
              ((NEW.source='free' AND c.is_free=1) OR (NEW.source='seed' AND c.kind='starter') OR
              (NEW.source='buy' AND c.price>0) OR (NEW.source='gift' AND c.kind IN ('skill','furniture','wear'))))
              THEN RAISE(ABORT,'SOURCE') END;
              SELECT CASE WHEN NEW.source='free' AND (SELECT free_items_claimed FROM students WHERE id=NEW.student_id)>=2
              THEN RAISE(ABORT,'FREE_LIMIT') END;
            END;
            CREATE TRIGGER IF NOT EXISTS free_count AFTER INSERT ON inventory WHEN NEW.source='free' BEGIN
              UPDATE students SET free_items_claimed=free_items_claimed+1 WHERE id=NEW.student_id;
            END;
          `);
          db.exec('PRAGMA user_version = 25;');
          db.exec('COMMIT;');
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
      } finally {
        db.exec('PRAGMA foreign_keys = ON;');
      }
    } else {
      db.exec('PRAGMA user_version = 25;');
    }
    version = 25;
  }
  if (version < 26) {
    db.exec("UPDATE students SET level = 50 WHERE role = 'teacher' AND level < 50;");
    db.exec('PRAGMA user_version = 26;');
    version = 26;
  }
  if (version < 27) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS pending_bonus_gifts(
        id INTEGER PRIMARY KEY,
        student_id INTEGER NOT NULL REFERENCES students,
        source_assist_id INTEGER,
        title TEXT NOT NULL,
        reward_type TEXT NOT NULL CHECK(reward_type IN('coins','skill')),
        reward_item_id TEXT,
        reward_amount INTEGER NOT NULL DEFAULT 0,
        reward_label TEXT NOT NULL,
        message TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        claimed_at INTEGER
      ) STRICT;
      CREATE INDEX IF NOT EXISTS pbg_stu_idx ON pending_bonus_gifts(student_id, claimed_at);
    `);
    db.exec('PRAGMA user_version = 27;');
    version = 27;
  }
  if (version < 28) {
    const hasSkinsTable = db
      .prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='student_animal_skins'")
      .get();
    if (hasSkinsTable) {
      const cols = db.prepare('PRAGMA table_info(student_animal_skins)').all().map((c) => c.name);
      if (!cols.includes('royal_unlocked')) {
        db.exec('ALTER TABLE student_animal_skins ADD COLUMN royal_unlocked INTEGER NOT NULL DEFAULT 0;');
      }
      if (!cols.includes('royal_unlocked_at')) {
        db.exec('ALTER TABLE student_animal_skins ADD COLUMN royal_unlocked_at INTEGER;');
      }
    }
    db.exec('PRAGMA user_version = 28;');
    version = 28;
  }
}
