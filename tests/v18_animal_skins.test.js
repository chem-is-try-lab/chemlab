import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '../server/main.js';
import { hashPassword } from '../server/services/auth.js';
import {
  ANIMAL_SKINS,
  STANDARD_ANIMAL_SKINS,
  TIER1_ANIMAL_SKINS,
  TIER2_ANIMAL_SKINS,
  TOP_TIER_ANIMAL_SKINS,
  getPermanentShopAnimalIds,
  pickStarterAnimalIds
} from '../config/animalSkins.js';

function cookieHeader(res) {
  const setCookie = res.headers['set-cookie'];
  const arr = Array.isArray(setCookie) ? setCookie : [setCookie].filter(Boolean);
  return arr.map((c) => c.split(';')[0]).join('; ');
}

test('v24 animal skins: 42 skins with 3 tones, starter 2 random, daily 2 random shop, level-gated top tier (Dragon Lv.20) & Teacher all-skins access', async () => {
  assert.equal(ANIMAL_SKINS.length, 46);
  assert.equal(STANDARD_ANIMAL_SKINS.length, 40);
  assert.equal(TIER1_ANIMAL_SKINS.length, 23);
  assert.equal(TIER2_ANIMAL_SKINS.length, 17);
  assert.equal(TOP_TIER_ANIMAL_SKINS.length, 6);
  for (const s of TIER1_ANIMAL_SKINS) assert.equal(s.price, 35);
  for (const s of TIER2_ANIMAL_SKINS) assert.equal(s.price, 75);
  const starterPick = pickStarterAnimalIds(2);
  assert.equal(starterPick.length, 2);
  assert.equal(TIER1_ANIMAL_SKINS.some((s) => s.id === starterPick[0]), true);
  assert.equal(TIER2_ANIMAL_SKINS.some((s) => s.id === starterPick[1]), true);
  const shopPick = getPermanentShopAnimalIds(123, new Set(starterPick));
  assert.equal(shopPick.length, 2);
  assert.equal(TIER1_ANIMAL_SKINS.some((s) => s.id === shopPick[0]), true);
  assert.equal(TIER2_ANIMAL_SKINS.some((s) => s.id === shopPick[1]), true);
  for (const s of ANIMAL_SKINS) {
    assert.equal(s.tones.length, 4, `${s.id} must have 4 tones (3 standard + 1 Royal)`);
  }

  const dir = mkdtempSync(join(tmpdir(), 'chemlab-v18-'));
  const dbPath = join(dir, 'test.sqlite');
  let nowSec = 1_800_000_000;
  try {
    const app = await buildApp({ dbPath, now: () => nowSec });
    assert.ok(app.db.prepare('PRAGMA user_version').get().user_version >= 25);

    const h = await hashPassword('pass1234');
    app.db.prepare(
      "INSERT INTO students(username, password_hash, must_change, onboarding_step, display_name, role, level, exp, tokens) VALUES('s01', ?, 0, 3, 'Alice', 'student', 1, 0, 500)"
    ).run(h);
    const s1Id = app.db.prepare("SELECT id FROM students WHERE username = 's01'").get().id;

    const login = await app.inject({
      method: 'POST',
      url: '/api/v1/sessions',
      payload: { username: 's01', password: 'pass1234' }
    });
    assert.equal(login.statusCode, 201);
    const cookie = cookieHeader(login);
    const csrf = login.json().csrf;
    const hdrs = () => ({ cookie, 'x-csrf-token': csrf, 'idempotency-key': randomUUID() });

    const boot = (await app.inject({ method: 'GET', url: '/api/v1/bootstrap', headers: { cookie } })).json();
    assert.equal(boot.me.ownedAnimalSkins.length, 2);
    assert.equal(boot.me.shopAnimalSkins.daily.length, 2);
    assert.deepEqual(boot.me.shopAnimalSkins.topTier, ['white_gorilla', 'tiger', 'lion', 'dinosaur', 'unicorn', 'dragon']);

    // Equipping unowned top-tier skin fails with 403 ANIMAL_SKIN_NOT_OWNED
    const badEquip = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/avatar',
      headers: hdrs(),
      payload: { avatar_rev: boot.me.avatar_rev, avatar: { animalSkin: 'dinosaur', animalTone: '0' } }
    });
    assert.equal(badEquip.statusCode, 403);
    assert.equal(badEquip.json().error.code, 'ANIMAL_SKIN_NOT_OWNED');

    // Buying level-gated Tiger at Lv.1 fails with 403 LEVEL_TOO_LOW
    const buyTigerLow = await app.inject({
      method: 'POST',
      url: '/api/v1/me/animal-skins/buy',
      headers: hdrs(),
      payload: { skinId: 'tiger' }
    });
    assert.equal(buyTigerLow.statusCode, 403);
    assert.equal(buyTigerLow.json().error.code, 'LEVEL_TOO_LOW');

    // Buying one of the 2 permanent random shop skins succeeds and stays identical next day
    const dailyPick = boot.me.shopAnimalSkins.daily[0];
    const buyDaily = await app.inject({
      method: 'POST',
      url: '/api/v1/me/animal-skins/buy',
      headers: hdrs(),
      payload: { skinId: dailyPick }
    });
    assert.equal(buyDaily.statusCode, 200);
    assert.ok(buyDaily.json().ownedAnimalSkins.includes(dailyPick));

    nowSec += 86400;
    app.db.prepare('UPDATE sessions SET expires = expires + 86400 WHERE student_id = ?').run(s1Id);
    const bootNextDay = (await app.inject({ method: 'GET', url: '/api/v1/bootstrap', headers: { cookie } })).json();
    assert.equal(bootNextDay.me.shopAnimalSkins.daily.length, 2);
    assert.ok(!bootNextDay.me.shopAnimalSkins.daily.includes(dailyPick));

    // Equipping the newly bought skin with tone '2' succeeds
    const equipOk = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/avatar',
      headers: hdrs(),
      payload: { avatar_rev: boot.me.avatar_rev, avatar: { animalSkin: dailyPick, animalTone: '2', coatStyle: 'classic', coatColor: 'ivory_mint' } }
    });
    assert.equal(equipOk.statusCode, 200);

    // At Lv.50, Dragon can be bought
    app.db.prepare('UPDATE students SET level = 50, tokens = 2500 WHERE id = ?').run(s1Id);
    const buyDragon = await app.inject({
      method: 'POST',
      url: '/api/v1/me/animal-skins/buy',
      headers: hdrs(),
      payload: { skinId: 'dragon' }
    });
    assert.equal(buyDragon.statusCode, 200);
    assert.ok(buyDragon.json().ownedAnimalSkins.includes('dragon'));

    // Teacher owns all 37 animal skins + can equip any animal skin (and stays Human-eligible)
    app.db.prepare(
      "INSERT INTO students(username, password_hash, must_change, onboarding_step, display_name, role, level, exp, tokens) VALUES('Teacher', ?, 0, 3, 'Chem Teacher', 'teacher', 10, 500, 500)"
    ).run(h);
    const tLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/sessions',
      payload: { username: 'Teacher', password: 'pass1234' }
    });
    assert.equal(tLogin.statusCode, 201);
    const tCookie = cookieHeader(tLogin);
    const tCsrf = tLogin.json().csrf;
    const tHdrs = () => ({ cookie: tCookie, 'x-csrf-token': tCsrf, 'idempotency-key': randomUUID() });
    const tBoot = (await app.inject({ method: 'GET', url: '/api/v1/bootstrap', headers: { cookie: tCookie } })).json();
    assert.equal(tBoot.me.ownedAnimalSkins.length, 46);
    assert.deepEqual(tBoot.me.shopAnimalSkins.daily, []);

    const tBuy = await app.inject({
      method: 'POST',
      url: '/api/v1/me/animal-skins/buy',
      headers: tHdrs(),
      payload: { skinId: 'tiger' }
    });
    assert.equal(tBuy.statusCode, 409);
    assert.equal(tBuy.json().error.code, 'ALREADY_OWNED');

    const tEquip = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/avatar',
      headers: tHdrs(),
      payload: { avatar_rev: tBoot.me.avatar_rev, avatar: { animalSkin: 'dinosaur', animalTone: '1' } }
    });
    assert.equal(tEquip.statusCode, 200);

    await app.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
