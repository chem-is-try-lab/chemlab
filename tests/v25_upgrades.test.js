import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '../server/main.js';
import { hashPassword } from '../server/services/auth.js';
import { items } from '../server/catalog.js';
import { WALL_DECOR_ITEM_IDS } from '../config/gameRules.js';

function parseSetCookie(res) {
  const raw = res.headers['set-cookie'];
  const arr = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const jar = new Map();
  for (const c of arr) {
    const first = c.split(';')[0];
    const eq = first.indexOf('=');
    if (eq > 0) jar.set(first.slice(0, eq).trim(), first.slice(eq + 1).trim());
  }
  return {
    cookie: [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; '),
    csrf: jar.get('lab_csrf') || ''
  };
}

test('v25: Teacher free & level-unlocked Shop purchases + 4 new wall art items', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'chemlab-v25-'));
  const dbPath = join(dir, 'class.sqlite');
  const app = await buildApp({ dbPath, classCode: '111111' });

  try {
    const hash = await hashPassword('pokemon');
    app.db.prepare(
      "INSERT INTO students(username, password_hash, must_change, onboarding_step, display_name, role, level, exp, tokens) VALUES('Teacher', ?, 0, 3, 'Chem Teacher', 'teacher', 1, 0, 0)"
    ).run(hash);

    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/sessions',
      payload: { username: 'Teacher', password: 'pokemon' }
    });
    assert.equal(loginRes.statusCode, 201);
    const { cookie, csrf: cookieCsrf } = parseSetCookie(loginRes);
    const csrf = loginRes.json().csrf || cookieCsrf;
    const headers = { cookie, 'x-csrf-token': csrf };

    // 1. All 4 new wall art items exist in catalog and WALL_DECOR_ITEM_IDS
    const newWallIds = ['wall_poster_periodic', 'wall_art_molecular', 'wall_frame_honor', 'wall_poster_flame'];
    for (const id of newWallIds) {
      assert.ok(WALL_DECOR_ITEM_IDS.includes(id), `Missing ${id} in WALL_DECOR_ITEM_IDS`);
      const catItem = items.find((i) => i.item_id === id);
      assert.ok(catItem, `Missing ${id} in catalog`);
      assert.equal(catItem.slot, 'wall');
      assert.equal(catItem.variants.length, 4);
    }

    // 2. Teacher with 0 tokens & Lv.1 can buy high-level wall art & materials for $0
    const buyWall = await app.inject({
      method: 'POST',
      url: '/api/v1/me/purchases',
      headers: { ...headers, 'idempotency-key': randomUUID() },
      payload: { item_id: 'wall_frame_honor', variant_id: 'wall_frame_honor_1' }
    });
    assert.equal(buyWall.statusCode, 201, buyWall.body);
    assert.equal(buyWall.json().price, 0);
    assert.equal(buyWall.json().tokens, 0);

    const buyMat = await app.inject({
      method: 'POST',
      url: '/api/v1/materials/buy',
      headers: { ...headers, 'idempotency-key': randomUUID() },
      payload: { materialId: 'mat_oxidizer', qty: 5 }
    });
    assert.equal(buyMat.statusCode, 201);
    assert.equal(buyMat.json().cost, 0);
    assert.equal(buyMat.json().qty, 5);
  } finally {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
