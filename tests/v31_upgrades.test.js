import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '../server/main.js';
import { hashPassword } from '../server/services/auth.js';
import { ensureDailyAssistAward } from '../server/routes/visits.js';
import { getBenchSlotCount, isBenchItem } from '../config/gameRules.js';

function createTempDb() {
  const dir = mkdtempSync(join(tmpdir(), 'chemlab-v31-'));
  const dbPath = join(dir, 'test.sqlite');
  return { dir, dbPath };
}

function cookieHeader(res) {
  const setCookie = res.headers['set-cookie'];
  const arr = Array.isArray(setCookie) ? setCookie : [setCookie].filter(Boolean);
  return arr.map((c) => c.split(';')[0]).join('; ');
}

async function loginAs(app, username, password) {
  const res = await app.inject({
    method: 'POST',
    url: '/api/v1/sessions',
    payload: { username, password }
  });
  assert.equal(res.statusCode, 201, `login ${username} failed: ${res.body}`);
  const cookie = cookieHeader(res);
  const csrf = res.json().csrf;
  return {
    cookie,
    csrf,
    headers() {
      return { cookie, 'x-csrf-token': csrf, 'idempotency-key': randomUUID() };
    }
  };
}

test('v31 all benches support experiments, 2x1 dual slots, and level-locked concurrent limit', async () => {
  assert.equal(isBenchItem('bench_modern_glass'), true);
  assert.equal(isBenchItem('bench_compact_island'), true);
  assert.equal(getBenchSlotCount({ item_id: 'bench_modern_glass', w: 2, d: 1 }), 2);
  assert.equal(getBenchSlotCount({ item_id: 'bench_compact_island', w: 1, d: 1 }), 1);

  const { dir, dbPath } = createTempDb();
  const nowSec = 1_800_000_000;
  try {
    const app = await buildApp({ dbPath, now: () => nowSec });
    const h = await hashPassword('pass1234');
    // Lv.3 student can run 2 concurrent experiments; place a 2x1 bench_modern_glass
    app.db.prepare(
      "INSERT INTO students(username, password_hash, must_change, onboarding_step, display_name, role, level, exp, tokens) VALUES('s01', ?, 0, 3, 'Alice', 'student', 3, 540, 100)"
    ).run(h);
    const s1Id = app.db.prepare("SELECT id FROM students WHERE username = 's01'").get().id;

    const invIns = app.db.prepare(
      "INSERT INTO inventory(student_id, item_id, variant_id, acquired_at, source) VALUES(?, 'bench_modern_glass', 'bench_modern_glass_1', ?, 'buy')"
    ).run(s1Id, nowSec);
    const benchId = Number(invIns.lastInsertRowid);
    app.db.prepare('INSERT INTO lab_layouts(student_id, placements, revision, updated_at) VALUES(?, ?, 1, ?)').run(
      s1Id,
      JSON.stringify([{ id: benchId, item_id: 'bench_modern_glass', variant_id: 'bench_modern_glass_1', x: 4, z: 4, rotation: 0, w: 2, d: 1 }]),
      nowSec
    );

    // Give clean apparatus + materials for 2 simple experiments
    for (const appId of ['f02', 'filter_set', 'f02', 'filter_set']) {
      app.db.prepare("INSERT INTO student_apparatus(student_id, item_id, state) VALUES(?, ?, 'clean')").run(s1Id, appId);
    }
    app.db.prepare("INSERT INTO student_materials(student_id, material_id, qty) VALUES(?, 'mat_distilled', 10)").run(s1Id);
    app.db.prepare("INSERT INTO student_materials(student_id, material_id, qty) VALUES(?, 'mat_indicator', 10)").run(s1Id);
    app.db.prepare("INSERT INTO student_materials(student_id, material_id, qty) VALUES(?, 'mat_salt_mix', 10)").run(s1Id);

    const s1 = await loginAs(app, 's01', 'pass1234');
    const r0 = await app.inject({
      method: 'POST',
      url: '/api/v1/experiments/start',
      headers: s1.headers(),
      payload: { benchInvId: benchId, expId: 'filtration', slotIdx: 0 }
    });
    assert.equal(r0.statusCode, 201);
    assert.equal(r0.json().slot_idx, 0);

    const r1 = await app.inject({
      method: 'POST',
      url: '/api/v1/experiments/start',
      headers: s1.headers(),
      payload: { benchInvId: benchId, expId: 'filtration', slotIdx: 1 }
    });
    assert.equal(r1.statusCode, 201);
    assert.equal(r1.json().slot_idx, 1);

    // Downgrade to Lv.1 and try starting a 3rd -> EXPERIMENT_SLOT_LEVEL_LOCKED
    app.db.prepare('UPDATE students SET level = 1 WHERE id = ?').run(s1Id);
    const r2 = await app.inject({
      method: 'POST',
      url: '/api/v1/experiments/start',
      headers: s1.headers(),
      payload: { benchInvId: benchId, expId: 'filtration', slotIdx: 0 }
    });
    assert.equal(r2.statusCode, 409);
    assert.equal(r2.json().error.code, 'EXPERIMENT_SLOT_LEVEL_LOCKED');

    await app.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('v31 30m student re-assist cooldown, teacher board chat, daily golden award, and full wall height 3.15', async () => {
  const { dir, dbPath } = createTempDb();
  let nowSec = 1_800_000_000;
  try {
    const app = await buildApp({ dbPath, now: () => nowSec });
    const h = await hashPassword('pass1234');
    app.db.prepare(
      "INSERT INTO students(username, password_hash, must_change, onboarding_step, display_name, role, level, exp, tokens) VALUES('s01', ?, 0, 3, 'Alice', 'student', 3, 400, 100)"
    ).run(h);
    app.db.prepare(
      "INSERT INTO students(username, password_hash, must_change, onboarding_step, display_name, role, level, exp, tokens) VALUES('s02', ?, 0, 3, 'Bob', 'student', 3, 400, 100)"
    ).run(h);
    app.db.prepare(
      "INSERT INTO students(username, password_hash, must_change, onboarding_step, display_name, role, level, exp, tokens) VALUES('Teacher', ?, 0, 3, 'Chem Teacher', 'teacher', 20, 9999, 999)"
    ).run(h);

    const s1Id = app.db.prepare("SELECT id FROM students WHERE username = 's01'").get().id;
    const s2Id = app.db.prepare("SELECT id FROM students WHERE username = 's02'").get().id;

    // Seed yesterday assist for Alice (s01) so daily award picks Alice
    const yesterdayTs = nowSec - 86400;
    app.db.prepare(
      "INSERT INTO inventory(student_id, item_id, variant_id, acquired_at, source) VALUES(?, 'bench', 'bench_1', ?, 'seed')"
    ).run(s1Id, yesterdayTs);
    const b1Id = app.db.prepare("SELECT id FROM inventory WHERE student_id = ? AND item_id = 'bench'").get(s1Id).id;
    app.db.prepare(
      "INSERT INTO bench_experiments(student_id, bench_inv_id, exp_id, status, started_at, ready_at, base_mol, base_exp) VALUES(?, ?, 'filtration', 'running', ?, ?, 10, 20)"
    ).run(s1Id, b1Id, nowSec - 1000, nowSec + 42200);
    const expId = app.db.prepare('SELECT id FROM bench_experiments WHERE student_id = ?').get(s1Id).id;

    app.db.prepare(
      "INSERT INTO experiment_assists(bench_exp_id, host_id, visitor_id, qid, version, phase, started_at, solved_at) VALUES(?, ?, ?, 'q1', 1, 'done', ?, ?)"
    ).run(expId, s1Id, s2Id, yesterdayTs - 10, yesterdayTs);

    ensureDailyAssistAward(app.db, nowSec);
    const s1 = await loginAs(app, 's01', 'pass1234');
    const boot1 = (await app.inject({ method: 'GET', url: '/api/v1/bootstrap', headers: { cookie: s1.cookie } })).json();
    assert.ok(boot1.me.pendingGoldenGift, 'Alice should have pending Golden Gift');

    const claim = await app.inject({
      method: 'POST',
      url: '/api/v1/awards/golden-gift/claim',
      headers: s1.headers(),
      payload: { awardId: boot1.me.pendingGoldenGift.id }
    });
    assert.equal(claim.statusCode, 200);
    assert.ok(claim.json().coins >= 25 && claim.json().coins <= 40);

    // Teacher board: post & fetch (should include pinned Golden Award + chat)
    const s2 = await loginAs(app, 's02', 'pass1234');
    const postChat = await app.inject({
      method: 'POST',
      url: '/api/v1/teacher-board',
      headers: s2.headers(),
      payload: { body: 'Congrats Alice on the award!' }
    });
    assert.equal(postChat.statusCode, 201);
    const board = (await app.inject({ method: 'GET', url: '/api/v1/teacher-board', headers: { cookie: s1.cookie } })).json();
    assert.ok(board.messages.some((m) => m.kind === 'award'));
    assert.ok(board.messages.some((m) => m.body === 'Congrats Alice on the award!'));

    // 30-min re-assist: update solved_at to 10 min ago -> ASSIST_COOLDOWN; advance 31 min -> allowed
    app.db.prepare('UPDATE experiment_assists SET solved_at = ? WHERE bench_exp_id = ? AND visitor_id = ?').run(nowSec - 600, expId, s2Id);
    const visitRes = await app.inject({
      method: 'POST',
      url: '/api/v1/visits',
      headers: s2.headers(),
      payload: { hostId: s1Id }
    });
    const visitBody = visitRes.json();
    const visitId = visitBody.visitId || visitBody.id || visitBody.visit?.id;
    const cdFail = await app.inject({
      method: 'POST',
      url: `/api/v1/visits/${visitId}/assist`,
      headers: s2.headers(),
      payload: { benchExpId: expId, apparatus: 'beaker' }
    });
    assert.equal(cdFail.statusCode, 409);
    assert.equal(cdFail.json().error.code, 'ASSIST_COOLDOWN');

    nowSec += 1860; // +31 mins
    const cdOk = await app.inject({
      method: 'POST',
      url: `/api/v1/visits/${visitId}/assist`,
      headers: s2.headers(),
      payload: { benchExpId: expId, apparatus: 'beaker' }
    });
    assert.equal(cdOk.statusCode, 201);

    // Full wall height y = 3.15 accepted
    app.db.prepare('INSERT INTO lab_layouts(student_id, placements, revision, updated_at) VALUES(?, ?, 1, ?)').run(
      s1Id,
      JSON.stringify([{ id: b1Id, item_id: 'bench', variant_id: 'bench_1', x: 4, z: 4, rotation: 0, w: 2, d: 1 }]),
      nowSec
    );
    const wallInv = app.db.prepare(
      "INSERT INTO inventory(student_id, item_id, variant_id, acquired_at, source) VALUES(?, 'wall_clock_modern', 'wall_clock_modern_1', ?, 'buy')"
    ).run(s1Id, nowSec);
    const wallSave = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/lab',
      headers: s1.headers(),
      payload: {
        revision: 1,
        theme_id: null,
        placements: [
          { id: b1Id, item_id: 'bench', variant_id: 'bench_1', x: 4, z: 4, rotation: 0, w: 2, d: 1 },
          { id: Number(wallInv.lastInsertRowid), item_id: 'wall_clock_modern', variant_id: 'wall_clock_modern_1', x: 0, z: 0, rotation: 0, w: 1, d: 1, layer: 'wall', wallFace: 'back', wallU: 3.0, wallY: 3.15 }
        ]
      }
    });
    assert.equal(wallSave.statusCode, 200, wallSave.body);

    await app.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('v31 client files wire camera view, avatar collision, Home FAB, chat sidebar, yellow visit & move popover', () => {
  const roomJs = readFileSync(new URL('../client/src/room.js', import.meta.url), 'utf8');
  const avatarJs = readFileSync(new URL('../client/src/avatar.js', import.meta.url), 'utf8');
  const mainJs = readFileSync(new URL('../client/src/main.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../client/src/styles.css', import.meta.url), 'utf8');

  assert.match(roomJs, /setWallPreview/);
  assert.match(roomJs, /2\.55,\s*11\.6/);
  assert.match(avatarJs, /minSep\s*=\s*0\.68/);
  assert.match(mainJs, /visit-banner-home-btn/);
  assert.match(mainJs, /teacher-chat-sidebar/);
  assert.match(mainJs, /visit-badge-needs-assist/);
  assert.match(mainJs, /openSimpleMovePopover/);
  assert.match(css, /\.toast[\s\S]*bottom:\s*max\(84px/);
});
