import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '../server/main.js';
import { hashPassword } from '../server/services/auth.js';
import { ANIMAL_SKIN_BY_ID } from '../config/animalSkins.js';

function cookieHeader(res) {
  const setCookie = res.headers['set-cookie'];
  const arr = Array.isArray(setCookie) ? setCookie : [setCookie].filter(Boolean);
  return arr.map((c) => c.split(';')[0]).join('; ');
}

test('v33 upgrades: 4-wall high hanging, 4-item cabinet placement, 1x1 busy bench guard, 2 new animal skins & UI/Tour checks', async () => {
  // 1. New animal skins & 6 Blender PNGs
  const duck = ANIMAL_SKIN_BY_ID.get('yellow_duck');
  const gecko = ANIMAL_SKIN_BY_ID.get('leopard_gecko');
  assert.ok(duck, 'yellow_duck must exist');
  assert.equal(duck.rarity, 'tier1');
  assert.equal(duck.price, 35);
  assert.equal(duck.tones.length, 3);
  assert.ok(gecko, 'leopard_gecko must exist');
  assert.equal(gecko.rarity, 'tier2');
  assert.equal(gecko.price, 75);
  assert.equal(gecko.tones.length, 3);
  for (const id of ['yellow_duck', 'leopard_gecko']) {
    for (const t of [0, 1, 2]) {
      assert.equal(existsSync(join(process.cwd(), 'assets', 'thumbnails', 'animals', `${id}_${t}.png`)), true);
    }
  }

  // 2. Static client checks
  const mainJs = readFileSync(join(process.cwd(), 'client', 'src', 'main.js'), 'utf8');
  assert.ok(mainJs.includes("el('img', { src: makeRoomFinishPreviewSvg(draftShell)"), 'Step 3 SVG must render inside <img>');
  assert.ok(mainJs.includes('if (state.visiting) {'), 'updateProximityPrompt must hide bottom prompt when visiting');
  const tourJs = readFileSync(join(process.cwd(), 'client', 'src', 'tour.js'), 'utf8');
  assert.ok(tourJs.includes('[data-tour="hud-level"]'));
  assert.ok(tourJs.includes('[data-tour="hud-coins"]'));
  assert.ok(tourJs.includes('[data-tour="hud-energy"]'));

  // 3. Server layout API checks
  const dir = mkdtempSync(join(tmpdir(), 'chemlab-v33-'));
  const dbPath = join(dir, 'test.sqlite');
  const nowSec = 1_800_000_000;
  try {
    const app = await buildApp({ dbPath, now: () => nowSec });
    const h = await hashPassword('pass1234');
    app.db.prepare(
      "INSERT INTO students(username, password_hash, must_change, onboarding_step, display_name, role, level, exp, tokens) VALUES('s01', ?, 0, 3, 'Tom', 'student', 5, 500, 500)"
    ).run(h);
    const s1Id = app.db.prepare("SELECT id FROM students WHERE username = 's01'").get().id;

    const insInv = app.db.prepare(
      'INSERT INTO inventory(student_id, item_id, variant_id, acquired_at, source) VALUES(?, ?, ?, ?, ?)'
    );
    const b1Id = Number(insInv.run(s1Id, 'bench_compact_island', 'bench_compact_island_1', nowSec, 'buy').lastInsertRowid);
    const cup1Id = Number(insInv.run(s1Id, 'cupboard', 'cupboard_1', nowSec, 'seed').lastInsertRowid);
    const wall1Id = Number(insInv.run(s1Id, 'wall_clock_modern', 'wall_clock_modern_1', nowSec, 'buy').lastInsertRowid);
    const p1Id = Number(insInv.run(s1Id, 'f03', 'f03_1', nowSec, 'buy').lastInsertRowid);
    const p2Id = Number(insInv.run(s1Id, 'digital_balance', 'digital_balance_1', nowSec, 'buy').lastInsertRowid);
    const p3Id = Number(insInv.run(s1Id, 'magnetic_stirrer', 'magnetic_stirrer_1', nowSec, 'buy').lastInsertRowid);
    const p4Id = Number(insInv.run(s1Id, 'lamp_desk_brass', 'lamp_desk_brass_1', nowSec, 'buy').lastInsertRowid);

    const basePlacements = [
      { id: b1Id, item_id: 'bench_compact_island', variant_id: 'bench_compact_island_1', x: 2.0, z: 2.0, rotation: 0, w: 1, d: 1, layer: 'floor' },
      { id: cup1Id, item_id: 'cupboard', variant_id: 'cupboard_1', x: 4.0, z: 0.2, rotation: 0, w: 2, d: 1, layer: 'floor' }
    ];
    app.db.prepare(
      'INSERT INTO lab_layouts(student_id, placements, revision, updated_at) VALUES(?, ?, 1, ?)'
    ).run(s1Id, JSON.stringify(basePlacements), nowSec);

    app.db.prepare(
      "INSERT INTO bench_experiments(student_id, bench_inv_id, exp_id, status, started_at, ready_at, base_mol, base_exp) VALUES(?, ?, 'filtration', 'running', ?, ?, 10, 20)"
    ).run(s1Id, b1Id, nowSec - 1000, nowSec + 42200);

    const login = await app.inject({
      method: 'POST',
      url: '/api/v1/sessions',
      payload: { username: 's01', password: 'pass1234' }
    });
    assert.equal(login.statusCode, 201);
    const cookie = cookieHeader(login);
    const csrf = login.json().csrf;
    const hdrs = () => ({ cookie, 'x-csrf-token': csrf, 'idempotency-key': randomUUID() });

    // 3a. Front wall high placement (wallY: 3.45) + 4 items on cupboard
    const okLayout = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/lab',
      headers: hdrs(),
      payload: {
        revision: 1,
        theme_id: null,
        placements: [
          ...basePlacements,
          { id: wall1Id, item_id: 'wall_clock_modern', variant_id: 'wall_clock_modern_1', x: 0, z: 0, rotation: 180, w: 1, d: 1, layer: 'wall', wallFace: 'front', wallU: 5.0, wallY: 3.45 },
          { id: p1Id, item_id: 'f03', variant_id: 'f03_1', x: 4.0, z: 0.2, rotation: 0, w: 1, d: 1, layer: 'surface', hostId: cup1Id },
          { id: p2Id, item_id: 'digital_balance', variant_id: 'digital_balance_1', x: 4.0, z: 0.2, rotation: 0, w: 1, d: 1, layer: 'surface', hostId: cup1Id },
          { id: p3Id, item_id: 'magnetic_stirrer', variant_id: 'magnetic_stirrer_1', x: 4.0, z: 0.2, rotation: 0, w: 1, d: 1, layer: 'surface', hostId: cup1Id },
          { id: p4Id, item_id: 'lamp_desk_brass', variant_id: 'lamp_desk_brass_1', x: 4.0, z: 0.2, rotation: 0, w: 1, d: 1, layer: 'surface', hostId: cup1Id }
        ]
      }
    });
    assert.equal(okLayout.statusCode, 200, okLayout.body);

    // 3b. 1x1 busy bench rejects surface prop placement
    const busyLayout = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/lab',
      headers: hdrs(),
      payload: {
        revision: 2,
        theme_id: null,
        placements: [
          ...basePlacements,
          { id: p1Id, item_id: 'f03', variant_id: 'f03_1', x: 2.0, z: 2.0, rotation: 0, w: 1, d: 1, layer: 'surface', hostId: b1Id }
        ]
      }
    });
    assert.equal(busyLayout.statusCode, 409);
    assert.equal(busyLayout.json().error.code, 'BENCH_BUSY_NO_PROPS');

    await app.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
