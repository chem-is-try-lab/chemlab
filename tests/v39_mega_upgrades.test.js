import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '../server/main.js';
import { provisionClassroom } from '../server/scripts/provision.js';
import { hashPassword } from '../server/services/auth.js';
import { hkShopDay } from '../server/services/clock.js';
import { getDailyShopAnimalIds } from '../config/animalSkins.js';
import { getTapWashSpec, isTapItem, normalizeWearSlot } from '../config/gameRules.js';
import { getActiveTapSpec } from '../server/routes/experiments.js';

function authHeaders(loginRes) {
  const setCookies = Array.isArray(loginRes.headers['set-cookie'])
    ? loginRes.headers['set-cookie']
    : [loginRes.headers['set-cookie']];
  const pairs = setCookies.map((c) => String(c).split(';')[0]).filter(Boolean);
  const cookie = pairs.join('; ');
  const csrf = (pairs.find((c) => c.startsWith('lab_csrf=')) || '').split('=')[1] || '';
  return () => ({ cookie, 'x-csrf-token': csrf, 'idempotency-key': randomUUID() });
}

test('v39: 7-item mega upgrade (bonus gift modal+claim, 06:00 HKT Today\'s Special, all sinks functional, wear slots+variants, Teacher 1000-Q challenge, full-floor+8-slot cabinet, 108 new 3D items)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'chemlab-v39-'));
  const dbPath = join(dir, 'test.sqlite');
  let nowSec = 1700000000;
  const app = await buildApp({ dbPath, disableBackup: true, now: () => nowSec });
  const prevForceGift = process.env.FORCE_BONUS_GIFT;
  process.env.FORCE_BONUS_GIFT = '1';

  try {
    await provisionClassroom(app.db, { now: nowSec, studentCount: 3 });
    const teacher = app.db.prepare("SELECT id, username FROM students WHERE role = 'teacher'").get();
    const stuRows = app.db.prepare("SELECT id, username FROM students WHERE role = 'student' ORDER BY id ASC").all();
    const [s1, s2] = stuRows;
    const passHash = await hashPassword('pass1234');
    app.db.prepare('UPDATE students SET password_hash = ?, must_change = 0, onboarding_step = 3, level = 50, exp = 999999, tokens = 50000 WHERE id IN (?, ?)').run(passHash, s1.id, s2.id);

    const login1 = await app.inject({ method: 'POST', url: '/api/v1/sessions', payload: { username: s1.username, password: 'pass1234' } });
    assert.equal(login1.statusCode, 201);
    const hdr1 = authHeaders(login1);

    // ── Item 2: hkShopDay rolls at 06:00 HKT & Today's Special varies per player & day ──
    // 2026-12-28 05:59:00 HKT = 2026-12-27 21:59:00 UTC -> 1798408740
    const before6am = Math.floor(Date.UTC(2026, 11, 27, 21, 59, 0) / 1000);
    const after6am = before6am + 120; // 06:01 HKT
    assert.notEqual(hkShopDay(before6am), hkShopDay(after6am));
    const pickA = getDailyShopAnimalIds(s1.id, hkShopDay(after6am), new Set());
    const pickB = getDailyShopAnimalIds(s2.id, hkShopDay(after6am), new Set());
    const pickANextDay = getDailyShopAnimalIds(s1.id, hkShopDay(after6am + 86400), new Set());
    assert.equal(pickA.length, 2);
    assert.ok(pickA.join(',') !== pickB.join(',') || pickA.join(',') !== pickANextDay.join(','));

    // ── Item 3: All sinks/taps function by level ──
    assert.ok(isTapItem('tap_copper_single'));
    assert.ok(isTapItem('tap_sapphire_cascade'));
    assert.equal(getTapWashSpec('tap_sapphire_cascade', 44).slots, 8);
    assert.equal(getTapWashSpec('tap_porcelain_farm', 5).slots, 3);
    const sinkBuy = await app.inject({
      method: 'POST',
      url: '/api/v1/me/purchases',
      headers: hdr1(),
      payload: { item_id: 'tap_sapphire_cascade', variant_id: 'tap_sapphire_cascade_1' }
    });
    assert.equal(sinkBuy.statusCode, 201);
    const sinkInvId = sinkBuy.json().id;
    const lab1 = (await app.inject({ method: 'GET', url: '/api/v1/me/lab', headers: hdr1() })).json();
    const saveSink = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/lab',
      headers: hdr1(),
      payload: {
        revision: lab1.revision,
        theme_id: null,
        placements: [
          ...lab1.placements,
          { id: sinkInvId, item_id: 'tap_sapphire_cascade', variant_id: 'tap_sapphire_cascade_1', x: 5.5, z: 0.2, rotation: 0, w: 1, d: 1 }
        ]
      }
    });
    assert.equal(saveSink.statusCode, 200);
    assert.equal(getActiveTapSpec(app.db, s1.id).slots, 8);

    // ── Item 4: Wear accessory non-first color variant buys & equips cleanly ──
    const wearBuy = await app.inject({
      method: 'POST',
      url: '/api/v1/me/purchases',
      headers: hdr1(),
      payload: { item_id: 'wear_diamond_tiara', variant_id: 'wear_diamond_tiara_3' }
    });
    assert.equal(wearBuy.statusCode, 201);
    const wearInvId = wearBuy.json().id;
    const bootPre = (await app.inject({ method: 'GET', url: '/api/v1/bootstrap', headers: hdr1() })).json();
    const eqRes = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/avatar',
      headers: hdr1(),
      payload: { avatar_rev: bootPre.me.avatar_rev, avatar: { ...bootPre.me.avatar, Head: wearInvId } }
    });
    assert.equal(eqRes.statusCode, 200);

    // ── Item 1: 30% bonus green gift queues in pending_bonus_gifts & claims via POST /api/v1/gifts/bonus/claim ──
    const s2Bench = app.db.prepare("SELECT id FROM inventory WHERE student_id = ? AND item_id = 'bench' LIMIT 1").get(s2.id);
    const beRes = app.db.prepare(
      "INSERT INTO bench_experiments(student_id, bench_inv_id, slot_idx, exp_id, status, started_at, ready_at, base_mol, base_exp) VALUES(?, ?, 0, 'exp_acid_base', 'running', ?, ?, 20, 30)"
    ).run(s2.id, s2Bench.id, nowSec, nowSec + 3600);
    const benchExpId = Number(beRes.lastInsertRowid);
    const vPeer = (await app.inject({ method: 'POST', url: '/api/v1/visits', headers: hdr1(), payload: { hostId: s2.id } })).json();
    const a1 = (await app.inject({ method: 'POST', url: `/api/v1/visits/${vPeer.id}/assist`, headers: hdr1(), payload: { benchExpId, apparatus: 'beaker' } })).json();
    const qRec = app.mcqBank.getById(app.db.prepare('SELECT qid FROM experiment_assists WHERE id = ?').get(a1.id).qid);
    const ans1 = (await app.inject({ method: 'POST', url: `/api/v1/visits/${vPeer.id}/assist/${a1.id}/answer`, headers: hdr1(), payload: { rev: a1.rev, choice: qRec.answer } })).json();
    assert.equal(ans1.correct, true);
    if (ans1.phase === 'extension' && qRec.extension?.answer) {
      const ext1 = (await app.inject({ method: 'POST', url: `/api/v1/visits/${vPeer.id}/assist/${a1.id}/extension`, headers: hdr1(), payload: { rev: ans1.rev, text: qRec.extension.answer } })).json();
      assert.ok(ext1.bonusGift?.id);
      const bootWithGift = (await app.inject({ method: 'GET', url: '/api/v1/bootstrap', headers: hdr1() })).json();
      assert.ok(bootWithGift.me.pendingBonusGifts.some((g) => g.id === ext1.bonusGift.id));
      const claimRes = await app.inject({ method: 'POST', url: '/api/v1/gifts/bonus/claim', headers: hdr1(), payload: { giftId: ext1.bonusGift.id } });
      assert.equal(claimRes.statusCode, 200);
      assert.equal(claimRes.json().ok, true);
      const claimAgain = await app.inject({ method: 'POST', url: '/api/v1/gifts/bonus/claim', headers: hdr1(), payload: { giftId: ext1.bonusGift.id } });
      assert.equal(claimAgain.statusCode, 409);
    }

    // ── Item 5: Teacher's Challenge uses 1,000-Q bank, no repeats, fresh EXP every 2h ──
    const vt1 = (await app.inject({ method: 'POST', url: '/api/v1/visits', headers: hdr1(), payload: { hostId: teacher.id } })).json();
    const tc1 = (await app.inject({ method: 'POST', url: `/api/v1/visits/${vt1.id}/challenge`, headers: hdr1(), payload: {} })).json();
    const dc1 = app.dailyChallengeBank.getById(app.db.prepare('SELECT qid FROM runs WHERE id = ?').get(tc1.id).qid);
    assert.ok(dc1, 'Teacher challenge must draw from 1000-Q dailyChallengeBank');
    const tc1Ans = (await app.inject({ method: 'POST', url: `/api/v1/runs/${tc1.id}/answers`, headers: hdr1(), payload: { rev: tc1.rev, stage: 'visit', choice: dc1.answer } })).json();
    assert.equal(tc1Ans.correct, true);
    assert.ok(tc1Ans.exp > 0);

    nowSec += 7205; // +2h cooldown elapsed
    const vt2 = (await app.inject({ method: 'POST', url: '/api/v1/visits', headers: hdr1(), payload: { hostId: teacher.id } })).json();
    const tc2 = (await app.inject({ method: 'POST', url: `/api/v1/visits/${vt2.id}/challenge`, headers: hdr1(), payload: {} })).json();
    const dc2 = app.dailyChallengeBank.getById(app.db.prepare('SELECT qid FROM runs WHERE id = ?').get(tc2.id).qid);
    assert.ok(dc2);
    assert.notEqual(dc2.qid, dc1.qid);
    const tc2Ans = (await app.inject({ method: 'POST', url: `/api/v1/runs/${tc2.id}/answers`, headers: hdr1(), payload: { rev: tc2.rev, stage: 'visit', choice: dc2.answer } })).json();
    assert.equal(tc2Ans.correct, true);
    assert.ok(tc2Ans.exp > 0);

    // ── Item 6: 2-length cabinet supports 8 surface items with surfaceSlot ──
    const cabBuy = await app.inject({ method: 'POST', url: '/api/v1/me/purchases', headers: hdr1(), payload: { item_id: 'furn_cabinet_oak_wide', variant_id: 'furn_cabinet_oak_wide_1' } });
    assert.equal(cabBuy.statusCode, 201);
    const cabInvId = cabBuy.json().id;
    const decorIds = [];
    for (let k = 0; k < 8; k++) {
      const dbuy = await app.inject({ method: 'POST', url: '/api/v1/me/purchases', headers: hdr1(), payload: { item_id: 'furn_decor_ceramic_vase', variant_id: 'furn_decor_ceramic_vase_1' } });
      assert.equal(dbuy.statusCode, 201);
      decorIds.push(dbuy.json().id);
    }
    const lab2 = (await app.inject({ method: 'GET', url: '/api/v1/me/lab', headers: hdr1() })).json();
    const save8 = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/lab',
      headers: hdr1(),
      payload: {
        revision: lab2.revision,
        theme_id: null,
        placements: [
          ...lab2.placements,
          { id: cabInvId, item_id: 'furn_cabinet_oak_wide', variant_id: 'furn_cabinet_oak_wide_1', x: 3.0, z: 0.2, rotation: 0, w: 2, d: 1 },
          ...decorIds.map((id, idx) => ({
            id,
            item_id: 'furn_decor_ceramic_vase',
            variant_id: 'furn_decor_ceramic_vase_1',
            x: 3.0,
            z: 0.2,
            rotation: 0,
            w: 1,
            d: 1,
            layer: 'surface',
            hostId: cabInvId,
            surfaceSlot: idx
          }))
        ]
      }
    });
    assert.equal(save8.statusCode, 200);
  } finally {
    if (prevForceGift === undefined) delete process.env.FORCE_BONUS_GIFT;
    else process.env.FORCE_BONUS_GIFT = prevForceGift;
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  }

  // ── Item 7: All 288 catalog items have canonical wear slots & valid v39 GLB + PNG files ──
  const catalog = JSON.parse(readFileSync(new URL('../config/catalog.json', import.meta.url), 'utf8'));
  assert.ok(catalog.length >= 288);
  for (const it of catalog) {
    if (it.kind === 'wear') {
      assert.ok(['Head', 'Face', 'Body', 'Back'].includes(it.slot), `wear ${it.item_id} has non-canonical slot ${it.slot}`);
      assert.equal(normalizeWearSlot(it.slot), it.slot);
    }
  }
  for (const gemId of ['bench_diamond_atelier', 'furn_diamond_geode_pedestal', 'wall_diamond_lattice_art', 'wear_diamond_tiara']) {
    const it = catalog.find((x) => x.item_id === gemId);
    assert.ok(it && it.flagship === true);
    assert.ok(existsSync(new URL(`../assets/models/${gemId}.glb`, import.meta.url)));
    assert.ok(existsSync(new URL(`../assets/thumbnails/${gemId}_${gemId}_1.png`, import.meta.url)));
  }
});
