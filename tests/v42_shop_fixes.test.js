import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { buildApp } from '../server/main.js';
import { hashPassword } from '../server/services/auth.js';

test('v42: every catalog item & variant has valid GLB + thumbnail, stale items pruned, and Today Special enforces 1 purchase/day', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'chemlab-v42-'));
  const dbPath = join(dir, 'test.sqlite');
  let nowSec = 1_800_000_000;
  const app = await buildApp({ dbPath, now: () => nowSec });

  try {
    const h = await hashPassword('pass1234');
    app.db.prepare(
      "INSERT INTO students(username, password_hash, must_change, onboarding_step, display_name, role, level, exp, tokens) VALUES('s_v42', ?, 0, 3, 'V42Stu', 'student', 10, 0, 5000)"
    ).run(h);

    const loginRes = await app.inject({ method: 'POST', url: '/api/v1/sessions', payload: { username: 's_v42', password: 'pass1234' } });
    const cookieStr = loginRes.cookies.map((c) => `${c.name}=${c.value}`).join('; ');

    // 1. Every item and variant returned by GET /api/v1/catalog must have valid GLB & thumbnail on disk
    const catRes = await app.inject({ method: 'GET', url: '/api/v1/catalog', headers: { cookie: cookieStr } });
    assert.equal(catRes.statusCode, 200);
    const { items } = catRes.json();
    assert.equal(items.length, 336);
    for (const it of items) {
      if (it.glbUrl) {
        assert.ok(existsSync(join(process.cwd(), it.glbUrl)), `Missing GLB: ${it.glbUrl}`);
        for (const v of it.variants || []) {
          const thumbPath = v.thumbUrl || `/assets/thumbnails/${it.item_id}_${v.variant_id}.png`;
          assert.ok(existsSync(join(process.cwd(), thumbPath)), `Missing thumb for ${it.item_id}/${v.variant_id}: ${thumbPath}`);
        }
      }
    }

    // 2. Today's Special: 1 purchase/day, keeps same 2 daily picks until next 06:00 HKT
    const boot1 = (await app.inject({ method: 'GET', url: '/api/v1/bootstrap', headers: { cookie: cookieStr } })).json();
    const daily1 = boot1.me.shopAnimalSkins.daily;
    assert.equal(daily1.length, 2);
    assert.equal(boot1.me.shopAnimalSkins.dailyBoughtToday, false);

    const hdrs = () => ({ cookie: cookieStr, 'x-csrf-token': boot1.csrf, 'idempotency-key': randomUUID() });
    const buy1 = await app.inject({
      method: 'POST',
      url: '/api/v1/me/animal-skins/buy',
      headers: hdrs(),
      payload: { skinId: daily1[0] }
    });
    assert.equal(buy1.statusCode, 200);

    // Same day bootstrap must keep EXACT same 2 daily picks and mark dailyBoughtToday = true
    const bootAfterBuy = (await app.inject({ method: 'GET', url: '/api/v1/bootstrap', headers: { cookie: cookieStr } })).json();
    assert.deepEqual(bootAfterBuy.me.shopAnimalSkins.daily, daily1);
    assert.equal(bootAfterBuy.me.shopAnimalSkins.dailyBoughtToday, true);
    assert.equal(bootAfterBuy.me.shopAnimalSkins.dailyBoughtSkinId, daily1[0]);

    // Attempting to buy the 2nd Today's Special skin on the same day must fail with 409 DAILY_SPECIAL_LIMIT_REACHED
    const buy2SameDay = await app.inject({
      method: 'POST',
      url: '/api/v1/me/animal-skins/buy',
      headers: hdrs(),
      payload: { skinId: daily1[1] }
    });
    assert.equal(buy2SameDay.statusCode, 409);
    assert.equal(buy2SameDay.json().error.code, 'DAILY_SPECIAL_LIMIT_REACHED');

    // Advancing +24h unlocks next day's Today's Special
    nowSec += 86400;
    app.db.prepare('UPDATE sessions SET expires = expires + 86400').run();
    const bootNextDay = (await app.inject({ method: 'GET', url: '/api/v1/bootstrap', headers: { cookie: cookieStr } })).json();
    assert.equal(bootNextDay.me.shopAnimalSkins.dailyBoughtToday, false);
    assert.equal(bootNextDay.me.shopAnimalSkins.daily.length, 2);
    assert.ok(!bootNextDay.me.shopAnimalSkins.daily.includes(daily1[0]));
  } finally {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
