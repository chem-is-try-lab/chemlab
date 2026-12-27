import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { buildApp } from '../server/main.js';
import { openDatabase } from '../server/db.js';
import { hashPassword } from '../server/services/auth.js';
import { MAX_LEVEL, getMaxBenchesForLevel, getMaxEnergyForLevel, levels } from '../config/gameRules.js';
import { ANIMAL_SKIN_BY_ID } from '../config/animalSkins.js';

function cookieHeader(res) {
  const setCookie = res.headers['set-cookie'];
  const arr = Array.isArray(setCookie) ? setCookie : [setCookie].filter(Boolean);
  return arr.map((c) => c.split(';')[0]).join('; ');
}

test('v36 Lv.50 60-day economy, level-scaled Energy 3->10, and +67 new 3D Shop items with 15 Flagships', async () => {
  // 1. Level curve & Energy cap
  assert.equal(MAX_LEVEL, 50);
  assert.equal(levels.length, 50);
  assert.equal(levels[49], 53260);
  assert.equal(getMaxEnergyForLevel(1), 3);
  assert.equal(getMaxEnergyForLevel(4), 3);
  assert.equal(getMaxEnergyForLevel(5), 4);
  assert.equal(getMaxEnergyForLevel(10), 5);
  assert.equal(getMaxEnergyForLevel(20), 6);
  assert.equal(getMaxEnergyForLevel(22), 7);
  assert.equal(getMaxEnergyForLevel(30), 8);
  assert.equal(getMaxEnergyForLevel(38), 9);
  assert.equal(getMaxEnergyForLevel(45), 10);
  assert.equal(getMaxEnergyForLevel(50), 10);
  assert.equal(getMaxBenchesForLevel(44), 6);

  // 2. Animal skin pricing & Lv.50 Dragon
  assert.equal(ANIMAL_SKIN_BY_ID.get('yellow_duck').price, 35);
  assert.equal(ANIMAL_SKIN_BY_ID.get('leopard_gecko').price, 75);
  assert.equal(ANIMAL_SKIN_BY_ID.get('dragon').min_level, 50);
  assert.equal(ANIMAL_SKIN_BY_ID.get('dragon').price, 1800);

  // 3. Catalog + 67 new 3D GLBs & PNGs + 15 Flagships
  const rawCat = JSON.parse(readFileSync(join(process.cwd(), 'config', 'catalog.json'), 'utf8'));
  const items = Array.isArray(rawCat) ? rawCat : rawCat.items;
  assert.equal(items.length, 180);
  const flagships = items.filter((i) => i.flagship === true);
  assert.equal(flagships.length, 15);
  for (const f of flagships) {
    assert.equal(existsSync(join(process.cwd(), 'assets', 'models', `${f.item_id}.glb`)), true);
    assert.equal(existsSync(join(process.cwd(), 'assets', 'thumbnails', `${f.item_id}_${f.item_id}_1.png`)), true);
  }

  // 4. Server /bootstrap Energy cap at Lv.1 (3) vs Lv.45 (10)
  const dir = mkdtempSync(join(tmpdir(), 'chemlab-v36-'));
  const dbPath = join(dir, 'test.sqlite');
  try {
    const app = await buildApp({ dbPath, now: () => 1_800_000_000 });
    const h = await hashPassword('pass1234');
    app.db.prepare(
      "INSERT INTO students(username, password_hash, must_change, onboarding_step, display_name, role, level, exp, tokens) VALUES('s01', ?, 0, 3, 'Lv1', 'student', 1, 0, 500)"
    ).run(h);
    app.db.prepare(
      "INSERT INTO students(username, password_hash, must_change, onboarding_step, display_name, role, level, exp, tokens) VALUES('s02', ?, 0, 3, 'Lv45', 'student', 45, 44260, 5000)"
    ).run(h);

    const l1 = await app.inject({ method: 'POST', url: '/api/v1/sessions', payload: { username: 's01', password: 'pass1234' } });
    const b1 = (await app.inject({ method: 'GET', url: '/api/v1/bootstrap', headers: { cookie: cookieHeader(l1) } })).json();
    assert.equal(b1.me.assistEnergyMax, 3);
    assert.equal(b1.me.assistEnergy, 3);

    const l2 = await app.inject({ method: 'POST', url: '/api/v1/sessions', payload: { username: 's02', password: 'pass1234' } });
    const b2 = (await app.inject({ method: 'GET', url: '/api/v1/bootstrap', headers: { cookie: cookieHeader(l2) } })).json();
    assert.equal(b2.me.assistEnergyMax, 10);

    await app.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('v36 non-destructive migration upgrades legacy user_version=24 DB (BETWEEN 1 AND 20 -> 50) without FK errors', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'chemlab-v25-mig-'));
  const dbPath = join(dir, 'legacy.sqlite');
  try {
    const legacy = new DatabaseSync(dbPath);
    legacy.exec(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE students(
        id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
        must_change INTEGER NOT NULL DEFAULT 1 CHECK(must_change IN(0,1)),
        onboarding_step INTEGER NOT NULL DEFAULT 0 CHECK(onboarding_step BETWEEN 0 AND 3),
        class_id TEXT NOT NULL DEFAULT 'default',
        display_name TEXT NOT NULL CHECK(length(display_name) BETWEEN 1 AND 24),
        role TEXT NOT NULL DEFAULT 'student' CHECK(role IN('student','teacher')),
        free_items_claimed INTEGER NOT NULL DEFAULT 0 CHECK(free_items_claimed BETWEEN 0 AND 2),
        level INTEGER NOT NULL DEFAULT 1 CHECK(level BETWEEN 1 AND 20),
        exp INTEGER NOT NULL DEFAULT 0 CHECK(exp>=0), tokens INTEGER NOT NULL DEFAULT 0 CHECK(tokens>=0),
        avatar TEXT NOT NULL DEFAULT '{}' CHECK(json_type(avatar)='object'), avatar_rev INTEGER NOT NULL DEFAULT 0,
        assist_energy INTEGER NOT NULL DEFAULT 4 CHECK(assist_energy >= 0),
        assist_energy_updated_at INTEGER NOT NULL DEFAULT 0,
        teacher_challenge_at INTEGER NOT NULL DEFAULT 0,
        double_reward_charges INTEGER NOT NULL DEFAULT 0 CHECK(double_reward_charges >= 0),
        notifications_seen_at INTEGER NOT NULL DEFAULT 0
      ) STRICT;
      CREATE UNIQUE INDEX teacher_only ON students(role) WHERE role='teacher';
      CREATE TABLE catalog_items(
        item_id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN('starter','furniture','wear','theme','skill')),
        min_level INTEGER NOT NULL CHECK(min_level BETWEEN 1 AND 20), price INTEGER NOT NULL CHECK(price>=0),
        is_free INTEGER NOT NULL CHECK(is_free IN(0,1)), w INTEGER NOT NULL CHECK(w BETWEEN 1 AND 8),
        d INTEGER NOT NULL CHECK(d BETWEEN 1 AND 8), height_tier TEXT NOT NULL CHECK(height_tier IN('L','M','H')),
        slot TEXT, glb_url TEXT, CHECK((kind='starter' AND price=0 AND is_free=0) OR (kind!='starter' AND price>0))
      ) STRICT;
      CREATE TABLE item_variants(
        variant_id TEXT PRIMARY KEY, item_id TEXT NOT NULL REFERENCES catalog_items, name TEXT NOT NULL,
        overrides TEXT NOT NULL CHECK(json_type(overrides)='object'), UNIQUE(item_id,variant_id)
      ) STRICT;
      CREATE TABLE inventory(
        id INTEGER PRIMARY KEY, student_id INTEGER NOT NULL REFERENCES students, item_id TEXT NOT NULL, variant_id TEXT NOT NULL,
        source TEXT NOT NULL CHECK(source IN('seed','free','buy','gift')), acquired_at INTEGER NOT NULL, used_at INTEGER,
        FOREIGN KEY(item_id,variant_id) REFERENCES item_variants(item_id,variant_id)
      ) STRICT;
      INSERT INTO students(id, username, password_hash, must_change, onboarding_step, display_name, role, level, exp, tokens)
      VALUES(1, 's01', 'hash', 0, 3, 'LegacyStu', 'student', 18, 2500, 120);
      INSERT INTO catalog_items(item_id, name, kind, min_level, price, is_free, w, d, height_tier, slot, glb_url)
      VALUES('bench', 'Starter Bench', 'starter', 1, 0, 0, 2, 1, 'M', NULL, '/assets/models/bench.glb');
      INSERT INTO item_variants(variant_id, item_id, name, overrides)
      VALUES('bench_1', 'bench', 'Default', '{}');
      INSERT INTO inventory(id, student_id, item_id, variant_id, source, acquired_at)
      VALUES(1, 1, 'bench', 'bench_1', 'seed', 1700000000);
      PRAGMA user_version = 24;
    `);
    legacy.close();

    const db = openDatabase(dbPath);
    try {
      const catCount = db.prepare('SELECT COUNT(*) AS n FROM catalog_items').get().n;
      assert.equal(catCount, 180);
      const fountain = db.prepare("SELECT min_level FROM catalog_items WHERE item_id = 'tap_astral_fountain'").get();
      assert.equal(fountain.min_level, 48);

      const stu = db.prepare("SELECT display_name, level FROM students WHERE username = 's01'").get();
      assert.equal(stu.display_name, 'LegacyStu');
      assert.equal(stu.level, 18);
      db.prepare("UPDATE students SET level = 50 WHERE username = 's01'").run();
      assert.equal(db.prepare("SELECT level FROM students WHERE username = 's01'").get().level, 50);

      const fkViolations = db.prepare('PRAGMA foreign_key_check').all();
      assert.deepEqual(fkViolations, []);
      assert.equal(db.prepare('PRAGMA user_version').get().user_version, 25);
    } finally {
      db.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
