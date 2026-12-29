import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { buildApp } from '../server/main.js';
import { openDatabase } from '../server/db.js';
import { hashPassword } from '../server/services/auth.js';
import { ANIMAL_SKINS, ROYAL_TONE_ID, isRoyalAnimalTone } from '../config/animalSkins.js';
import { tryGrantRoyalAnimalSkin } from '../server/services/royalSkins.js';

test('v41: all 46 animal skins have a 4th Royal Edition tone, DB v28 migration, teacher full access, and Gift-Box-only owned unlock', async () => {
  assert.equal(ANIMAL_SKINS.length, 46);
  assert.equal(ROYAL_TONE_ID, '3');
  assert.equal(isRoyalAnimalTone('3'), true);
  assert.equal(isRoyalAnimalTone('2'), false);
  for (const skin of ANIMAL_SKINS) {
    assert.equal(skin.tones.length, 4, `${skin.id} must have 4 tones`);
    assert.equal(skin.tones[3].id, '3');
    assert.equal(skin.tones[3].royal, true);
    assert.ok(skin.tones[3].auraColor, `${skin.id} royal tone needs auraColor`);
  }

  const dir = mkdtempSync(join(tmpdir(), 'chemlab-v41-'));
  const dbPath = join(dir, 'test.sqlite');
  let nowSec = 1_800_000_000;
  const app = await buildApp({ dbPath, now: () => nowSec });

  try {
    const h = await hashPassword('pass1234');
    app.db.prepare(
      "INSERT INTO students(username, password_hash, must_change, onboarding_step, display_name, role, level, exp, tokens) VALUES('s_royal', ?, 0, 3, 'RoyalStu', 'student', 10, 0, 500)"
    ).run(h);
    app.db.prepare(
      "INSERT INTO students(username, password_hash, must_change, onboarding_step, display_name, role, level, exp, tokens) VALUES('t_royal', ?, 0, 3, 'MrRoyal', 'teacher', 50, 0, 9999)"
    ).run(h);

    const stu = app.db.prepare("SELECT id FROM students WHERE username = 's_royal'").get();
    // Grant 1 starter skin to student
    app.db.prepare(
      "INSERT INTO student_animal_skins(student_id, skin_id, acquired_at, source) VALUES(?, 'yellow_duck', ?, 'starter')"
    ).run(stu.id, nowSec);

    const loginStu = await app.inject({ method: 'POST', url: '/api/v1/sessions', payload: { username: 's_royal', password: 'pass1234' } });
    const stuCookieStr = loginStu.cookies.map((c) => `${c.name}=${c.value}`).join('; ');
    const bootStu = (await app.inject({ method: 'GET', url: '/api/v1/bootstrap', headers: { cookie: stuCookieStr } })).json();
    assert.deepEqual(bootStu.royalAnimalSkins, []);

    const hdrStu = () => ({ cookie: stuCookieStr, 'x-csrf-token': bootStu.csrf, 'idempotency-key': randomUUID() });

    // Student cannot equip tone '3' before winning it in a Gift Box
    const denyRes = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/avatar',
      headers: hdrStu(),
      payload: { avatar_rev: bootStu.me.avatar_rev, avatar: { animalSkin: 'yellow_duck', animalTone: '3' } }
    });
    assert.equal(denyRes.statusCode, 403);
    assert.equal(denyRes.json().error.code, 'ROYAL_TONE_NOT_UNLOCKED');

    // Teacher automatically has all 46 Royal skins unlocked and can equip any Royal tone
    const loginT = await app.inject({ method: 'POST', url: '/api/v1/sessions', payload: { username: 't_royal', password: 'pass1234' } });
    const tCookieStr = loginT.cookies.map((c) => `${c.name}=${c.value}`).join('; ');
    const bootT = (await app.inject({ method: 'GET', url: '/api/v1/bootstrap', headers: { cookie: tCookieStr } })).json();
    assert.equal(bootT.royalAnimalSkins.length, 46);
    const tEquip = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/avatar',
      headers: { cookie: tCookieStr, 'x-csrf-token': bootT.csrf, 'idempotency-key': randomUUID() },
      payload: { avatar_rev: bootT.me.avatar_rev, avatar: { animalSkin: 'dragon', animalTone: '3' } }
    });
    assert.equal(tEquip.statusCode, 200);

    // Daily check-in Gift Box with forced royal roll unlocks ONLY an owned animal skin ('yellow_duck')
    app.royalRollFn = () => 0.01; // < 0.04 normal checkin chance
    const checkinRes = await app.inject({
      method: 'POST',
      url: '/api/v1/me/checkins',
      headers: hdrStu()
    });
    assert.equal(checkinRes.statusCode, 201);
    const checkinBody = checkinRes.json();
    assert.equal(checkinBody.royalSkinUnlock?.skinId, 'yellow_duck');
    assert.equal(checkinBody.royalSkinUnlock?.toneId, '3');

    // No duplicate royal drop when all owned skins already unlocked
    const dupDrop = tryGrantRoyalAnimalSkin(app.db, stu.id, 1.0, nowSec + 10, () => 0.0);
    assert.equal(dupDrop, null);

    // Student can now equip tone '3' on yellow_duck
    const allowRes = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/avatar',
      headers: hdrStu(),
      payload: { avatar_rev: bootStu.me.avatar_rev, avatar: { animalSkin: 'yellow_duck', animalTone: '3' } }
    });
    assert.equal(allowRes.statusCode, 200);
    const bootAfter = (await app.inject({ method: 'GET', url: '/api/v1/bootstrap', headers: { cookie: stuCookieStr } })).json();
    assert.equal(bootAfter.me.avatar.animalTone, '3');
    assert.deepEqual(bootAfter.royalAnimalSkins, ['yellow_duck']);
  } finally {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  }

  // Test v27 -> v28 migration on an existing DB without royal_unlocked column
  const dir2 = mkdtempSync(join(tmpdir(), 'chemlab-v41-mig-'));
  const migPath = join(dir2, 'mig.sqlite');
  try {
    const legacy = new DatabaseSync(migPath);
    legacy.exec(`
      CREATE TABLE students(id INTEGER PRIMARY KEY, username TEXT UNIQUE, password_hash TEXT, role TEXT DEFAULT 'student', level INTEGER DEFAULT 1, exp INTEGER DEFAULT 0, tokens INTEGER DEFAULT 0, must_change INTEGER DEFAULT 0, free_items_claimed INTEGER DEFAULT 0, avatar_json TEXT DEFAULT '{}', avatar_rev INTEGER DEFAULT 1, onboarding_step INTEGER DEFAULT 0, display_name TEXT DEFAULT '', class_id TEXT DEFAULT 'default', created_at INTEGER DEFAULT 0);
      CREATE TABLE student_animal_skins(student_id INTEGER NOT NULL, skin_id TEXT NOT NULL, acquired_at INTEGER NOT NULL, source TEXT NOT NULL DEFAULT 'starter', PRIMARY KEY(student_id, skin_id));
      CREATE TABLE catalog_items(item_id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, slot TEXT, min_level INTEGER NOT NULL DEFAULT 1, price INTEGER NOT NULL DEFAULT 0, is_free INTEGER NOT NULL DEFAULT 0, flagship INTEGER NOT NULL DEFAULT 0, footprint_json TEXT NOT NULL DEFAULT '[1,1]', height_tier TEXT NOT NULL DEFAULT 'M', glb_url TEXT NOT NULL DEFAULT '');
      CREATE TABLE item_variants(variant_id TEXT PRIMARY KEY, item_id TEXT NOT NULL, name TEXT NOT NULL, overrides_json TEXT NOT NULL DEFAULT '{}');
      PRAGMA user_version = 27;
    `);
    legacy.close();
    const migrated = openDatabase(migPath);
    const cols = migrated.prepare('PRAGMA table_info(student_animal_skins)').all().map((c) => c.name);
    assert.ok(cols.includes('royal_unlocked'));
    assert.ok(cols.includes('royal_unlocked_at'));
    assert.equal(migrated.prepare('PRAGMA user_version').get().user_version, 28);
    migrated.close();
  } finally {
    rmSync(dir2, { recursive: true, force: true });
  }
});
