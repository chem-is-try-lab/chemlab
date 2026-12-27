import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '../server/main.js';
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
