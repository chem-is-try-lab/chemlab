import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '../server/main.js';
import { hashPassword } from '../server/services/auth.js';
import { ANIMAL_SKIN_BY_ID, TOP_TIER_ANIMAL_SKINS } from '../config/animalSkins.js';

test('v37: 4 new animal skins (Unicorn Top Tier Lv.42, Pug Tier 2, Lobster & Squid Tier 1), 6-tier Top Tier ladder, Bronze/Silver/Gold metals & ?v=37 cache-busting', async () => {
  const expectedTop = [
    ['white_gorilla', 8, 180, 'bronze'],
    ['tiger', 16, 350, 'bronze'],
    ['lion', 24, 600, 'silver'],
    ['dinosaur', 32, 1000, 'silver'],
    ['unicorn', 42, 1350, 'gold'],
    ['dragon', 50, 1800, 'gold']
  ];
  assert.equal(TOP_TIER_ANIMAL_SKINS.length, expectedTop.length);
  for (let i = 0; i < expectedTop.length; i++) {
    const [id, minLv, price, metal] = expectedTop[i];
    assert.equal(TOP_TIER_ANIMAL_SKINS[i].id, id);
    assert.equal(TOP_TIER_ANIMAL_SKINS[i].min_level, minLv);
    assert.equal(TOP_TIER_ANIMAL_SKINS[i].price, price);
    assert.equal(TOP_TIER_ANIMAL_SKINS[i].preciousMetal, metal);
  }

  assert.equal(ANIMAL_SKIN_BY_ID.get('pug').rarity, 'tier2');
  assert.equal(ANIMAL_SKIN_BY_ID.get('pug').price, 75);
  for (const id of ['lobster', 'squid']) {
    assert.equal(ANIMAL_SKIN_BY_ID.get(id).rarity, 'tier1');
    assert.equal(ANIMAL_SKIN_BY_ID.get(id).price, 35);
  }

  for (const id of ['unicorn', 'pug', 'lobster', 'squid']) {
    assert.equal(existsSync(join(process.cwd(), 'assets', 'models', 'animals', `${id}.glb`)), true, `${id}.glb missing`);
    for (const t of ['0', '1', '2']) {
      assert.equal(existsSync(join(process.cwd(), 'assets', 'thumbnails', 'animals', `${id}_${t}.png`)), true, `${id}_${t}.png missing`);
    }
  }

  const modelsJs = readFileSync(join(process.cwd(), 'client', 'models.js'), 'utf8');
  const mainJs = readFileSync(join(process.cwd(), 'client', 'src', 'main.js'), 'utf8');
  const animalsJs = readFileSync(join(process.cwd(), 'client', 'src', 'animalSkins.js'), 'utf8');
  assert.equal(modelsJs.includes('?v=37'), true);
  assert.equal(mainJs.includes('?v=37'), true);
  assert.equal(animalsJs.includes('?v=38'), true);

  // Verify /api/v1/bootstrap returns all 6 Precious Skins including unicorn
  const dir = mkdtempSync(join(tmpdir(), 'chemlab-v37-shop-'));
  const dbPath = join(dir, 'test.sqlite');
  try {
    const app = await buildApp({ dbPath, now: () => 1_800_000_000 });
    const h = await hashPassword('pass1234');
    app.db.prepare(
      "INSERT INTO students(username, password_hash, must_change, onboarding_step, display_name, role, level, exp, tokens) VALUES('s01', ?, 0, 3, 'Stu', 'student', 1, 0, 100)"
    ).run(h);
    const login = await app.inject({ method: 'POST', url: '/api/v1/sessions', payload: { username: 's01', password: 'pass1234' } });
    const cookie = (Array.isArray(login.headers['set-cookie']) ? login.headers['set-cookie'] : [login.headers['set-cookie']]).map((c) => c.split(';')[0]).join('; ');
    const boot = (await app.inject({ method: 'GET', url: '/api/v1/bootstrap', headers: { cookie } })).json();
    assert.deepEqual(boot.me.shopAnimalSkins.topTier, ['white_gorilla', 'tiger', 'lion', 'dinosaur', 'unicorn', 'dragon']);
    await app.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
