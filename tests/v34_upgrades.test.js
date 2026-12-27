import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '../server/main.js';
import { hashPassword } from '../server/services/auth.js';

function cookieHeader(res) {
  const setCookie = res.headers['set-cookie'];
  const arr = Array.isArray(setCookie) ? setCookie : [setCookie].filter(Boolean);
  return arr.map((c) => c.split(';')[0]).join('; ');
}

test('v34 upgrades: emoji display_name + nameColor, starter stool matching, 5-day golden gift, UI & asset checks', async () => {
  // 1. Static & asset checks
  const mainJs = readFileSync(join(process.cwd(), 'client', 'src', 'main.js'), 'utf8');
  const css = readFileSync(join(process.cwd(), 'client', 'src', 'styles.css'), 'utf8');
  const tourJs = readFileSync(join(process.cwd(), 'client', 'src', 'tour.js'), 'utf8');
  const cinemaJs = readFileSync(join(process.cwd(), 'client', 'src', 'introCinema.js'), 'utf8');
  const skinsJs = readFileSync(join(process.cwd(), 'client', 'src', 'animalSkins.js'), 'utf8');
  const roomJs = readFileSync(join(process.cwd(), 'client', 'src', 'room.js'), 'utf8');

  assert.ok(mainJs.includes('visit-teacher-hero-card'));
  assert.ok(mainJs.includes("'data-tour': 'visit-top-bar'"));
  assert.ok(mainJs.includes('stoolVariantId: selectedStoolVar'));
  assert.ok(mainJs.includes('RUG_DESIGN_CHOICES.map'));
  assert.ok(css.includes('.teacher-chat-sidebar.above-dock'));
  assert.ok(tourJs.includes('enterTeacherLabForTour'));
  assert.ok(tourJs.includes('openTeacherAssistForTour'));
  assert.ok(cinemaJs.includes('renderer.toneMappingExposure = 0.96'));
  assert.ok(cinemaJs.includes('loadHost([1.18, 0, -1.18]'));
  assert.ok(cinemaJs.includes('terrarium.position.set(2.18, 0, -0.78)'));
  assert.ok(skinsJs.includes('crab claw pincers'));
  assert.ok(roomJs.includes('styleCupboardShowcase'));
  for (const t of [0, 1, 2]) {
    assert.equal(existsSync(join(process.cwd(), 'assets', 'thumbnails', 'animals', `leopard_gecko_${t}.png`)), true);
  }

  // 2. Server checks
  const dir = mkdtempSync(join(tmpdir(), 'chemlab-v34-'));
  const dbPath = join(dir, 'test.sqlite');
  let nowSec = 1_800_000_000;
  try {
    const app = await buildApp({ dbPath, now: () => nowSec });
    const h = await hashPassword('pass1234');
    app.db.prepare(
      "INSERT INTO students(username, password_hash, must_change, onboarding_step, display_name, role, level, exp, tokens) VALUES('s01', ?, 0, 2, 'Student 01', 'student', 5, 500, 500)"
    ).run(h);
    const s1Id = app.db.prepare("SELECT id FROM students WHERE username = 's01'").get().id;

    const insInv = app.db.prepare(
      'INSERT INTO inventory(student_id, item_id, variant_id, acquired_at, source) VALUES(?, ?, ?, ?, ?)'
    );
    const bId = Number(insInv.run(s1Id, 'bench', 'bench_1', nowSec, 'seed').lastInsertRowid);
    const stId = Number(insInv.run(s1Id, 'stool', 'stool_1', nowSec, 'seed').lastInsertRowid);
    const cId = Number(insInv.run(s1Id, 'cupboard', 'cupboard_1', nowSec, 'seed').lastInsertRowid);
    app.db.prepare(
      'INSERT INTO lab_layouts(student_id, placements, revision, updated_at) VALUES(?, ?, 1, ?)'
    ).run(
      s1Id,
      JSON.stringify([
        { id: bId, item_id: 'bench', variant_id: 'bench_1', x: 4, z: 4, rotation: 0, w: 2, d: 1, layer: 'floor' },
        { id: stId, item_id: 'stool', variant_id: 'stool_1', x: 4, z: 5, rotation: 0, w: 1, d: 1, layer: 'floor' },
        { id: cId, item_id: 'cupboard', variant_id: 'cupboard_1', x: 2, z: 0.2, rotation: 0, w: 2, d: 1, layer: 'floor' }
      ]),
      nowSec
    );

    const login = await app.inject({
      method: 'POST',
      url: '/api/v1/sessions',
      payload: { username: 's01', password: 'pass1234' }
    });
    assert.equal(login.statusCode, 201);
    let cookie = cookieHeader(login);
    let csrf = login.json().csrf;
    const hdrs = () => ({ cookie, 'x-csrf-token': csrf, 'idempotency-key': randomUUID() });

    // 2a. Emoji display_name + nameColor
    const profRes = await app.inject({
      method: 'PATCH',
      url: '/api/v1/me',
      headers: hdrs(),
      payload: { display_name: 'Chemist 🧪✨', nameColor: '#7C3AED' }
    });
    assert.equal(profRes.statusCode, 200, profRes.body);
    assert.equal(profRes.json().display_name, 'Chemist 🧪✨');

    const boot = (await app.inject({ method: 'GET', url: '/api/v1/bootstrap', headers: { cookie } })).json();
    assert.equal(boot.me.display_name, 'Chemist 🧪✨');
    assert.equal(boot.me.avatar.nameColor, '#7C3AED');
    const cls = (await app.inject({ method: 'GET', url: '/api/v1/class', headers: { cookie } })).json();
    const s1Pub = cls.members.find((m) => m.id === s1Id);
    assert.equal(s1Pub.avatar.nameColor, '#7C3AED');

    // 2b. style_package updates stool variant
    const pkgRes = await app.inject({
      method: 'POST',
      url: '/api/v1/me/room-upgrade',
      headers: hdrs(),
      payload: { type: 'style_package', value: 'classic', benchVariantId: 'bench_3', stoolVariantId: 'stool_3', cupboardVariantId: 'cupboard_3' }
    });
    assert.equal(pkgRes.statusCode, 200, pkgRes.body);
    const stoolPlaced = pkgRes.json().placements.find((p) => p.item_id === 'stool');
    assert.equal(stoolPlaced.variant_id, 'stool_3');

    // 2c. 5-day consecutive check-in awards Golden Gift Box on Day 5
    for (let d = 1; d <= 5; d++) {
      const cRes = await app.inject({
        method: 'POST',
        url: '/api/v1/me/checkins',
        headers: hdrs(),
        payload: {}
      });
      assert.equal(cRes.statusCode, 201, cRes.body);
      const body = cRes.json();
      assert.equal(body.streak, d);
      assert.equal(body.cycleDay, d);
      assert.equal(body.isGoldenDay, d === 5);
      if (d === 5) {
        assert.equal(body.giftBox.isGolden, true);
        assert.equal(body.giftBox.rarity, 'golden');
      }
      nowSec += 86400;
      if (d < 5) {
        const relog = await app.inject({
          method: 'POST',
          url: '/api/v1/sessions',
          payload: { username: 's01', password: 'pass1234' }
        });
        assert.equal(relog.statusCode, 201);
        cookie = cookieHeader(relog);
        csrf = relog.json().csrf;
      }
    }

    await app.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
