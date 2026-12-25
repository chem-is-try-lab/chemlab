import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { buildApp } from '../server/main.js';
import { provisionClassroom } from '../server/scripts/provision.js';
import { loadDailyChallengeBank } from '../server/services/dailyChallengeBank.js';

function cookieHeader(res) {
  const setCookie = res.headers['set-cookie'];
  const list = Array.isArray(setCookie) ? setCookie : [setCookie].filter(Boolean);
  return list.map((c) => c.split(';')[0]).join('; ');
}

function extractCsrf(res) {
  const setCookie = res.headers['set-cookie'];
  const list = Array.isArray(setCookie) ? setCookie : [setCookie].filter(Boolean);
  for (const c of list) {
    const m = /^lab_csrf=([^;]+)/.exec(c);
    if (m) return decodeURIComponent(m[1]);
  }
  return '';
}

async function loginAs(app, username, password) {
  const res = await app.inject({
    method: 'POST',
    url: '/api/v1/sessions',
    payload: { username, password }
  });
  assert.ok(res.statusCode === 200 || res.statusCode === 201, `Login failed for ${username}: ${res.body}`);
  return { cookie: cookieHeader(res), csrf: extractCsrf(res) };
}

test('v15 Upgrades: 1000-Q Daily Challenge, Teacher Stats, Reset All Data, Male/Female Hair & Free Wall Placement', async () => {
  const dcBank = loadDailyChallengeBank();
  assert.equal(dcBank.size, 1000, `Expected 1000 Daily Challenge questions, got ${dcBank.size}`);

  let nowSec = 1_780_000_000;
  const app = await buildApp({
    dbPath: ':memory:',
    quiet: true,
    now: () => nowSec
  });

  try {
    await provisionClassroom(app.db, { now: nowSec, studentCount: 3 });

    // 1. Login as s01 & change password (6-12 chars)
    let stu = await loginAs(app, 's01', 'student');
    const pwdRes = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/password',
      headers: { cookie: stu.cookie, 'x-csrf-token': stu.csrf },
      payload: { old: 'student', new: 'chem1234' }
    });
    assert.equal(pwdRes.statusCode, 200);
    stu = await loginAs(app, 's01', 'chem1234');

    // 2. Daily Practice draws from DC-* 1000-Q bank and records into answered_questions
    const pracRes = await app.inject({
      method: 'POST',
      url: '/api/v1/practice/basic',
      headers: { cookie: stu.cookie, 'x-csrf-token': stu.csrf, 'idempotency-key': randomUUID() },
      payload: {}
    });
    assert.equal(pracRes.statusCode, 201);
    const pracBody = pracRes.json();
    assert.ok(String(pracBody.qid).startsWith('DC-'), `Expected DC- question, got ${pracBody.qid}`);
    const dcRec = dcBank.getById(pracBody.qid);
    assert.ok(dcRec);

    const ansRes = await app.inject({
      method: 'POST',
      url: `/api/v1/practice/basic/${pracBody.id}/answer`,
      headers: { cookie: stu.cookie, 'x-csrf-token': stu.csrf, 'idempotency-key': randomUUID() },
      payload: { choice: dcRec.answer }
    });
    assert.equal(ansRes.statusCode, 200);
    assert.equal(ansRes.json().correct, true);

    // 3. Avatar Hair & Eye Validation (Student = female only; Teacher = male only; black eyes)
    const stuBadHair = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/avatar',
      headers: { cookie: stu.cookie, 'x-csrf-token': stu.csrf, 'idempotency-key': randomUUID() },
      payload: { avatar_rev: 0, avatar: { hairStyle: 'academic_wave' } }
    });
    assert.equal(stuBadHair.statusCode, 403);

    const stuGoodHair = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/avatar',
      headers: { cookie: stu.cookie, 'x-csrf-token': stu.csrf, 'idempotency-key': randomUUID() },
      payload: { avatar_rev: 0, avatar: { hairStyle: 'hime_cut', eyeStyle: 'starry', browStyle: 'angled' } }
    });
    assert.equal(stuGoodHair.statusCode, 200);

    // 4. Free continuous wall placement on back/left/right walls + overlap rejection
    // Give student tokens and buy wall_blackboard & wall_clock_modern
    app.db.prepare('UPDATE students SET tokens = 100 WHERE username = ?').run('s01');
    const buyBb = await app.inject({
      method: 'POST',
      url: '/api/v1/me/purchases',
      headers: { cookie: stu.cookie, 'x-csrf-token': stu.csrf, 'idempotency-key': randomUUID() },
      payload: { item_id: 'wall_blackboard', variant_id: 'wall_blackboard_1' }
    });
    assert.equal(buyBb.statusCode, 201);
    const bbInvId = buyBb.json().id;

    const buyClk = await app.inject({
      method: 'POST',
      url: '/api/v1/me/purchases',
      headers: { cookie: stu.cookie, 'x-csrf-token': stu.csrf, 'idempotency-key': randomUUID() },
      payload: { item_id: 'wall_clock_modern', variant_id: 'wall_clock_modern_1' }
    });
    assert.equal(buyClk.statusCode, 201);
    const clkInvId = buyClk.json().id;

    const labRes = await app.inject({
      method: 'GET',
      url: '/api/v1/me/lab',
      headers: { cookie: stu.cookie }
    });
    const lab = labRes.json();

    // Place blackboard on right wall and clock on back wall
    const goodWallSave = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/lab',
      headers: { cookie: stu.cookie, 'x-csrf-token': stu.csrf, 'idempotency-key': randomUUID() },
      payload: {
        revision: lab.revision,
        theme_id: null,
        placements: [
          ...lab.placements,
          { id: bbInvId, item_id: 'wall_blackboard', variant_id: 'wall_blackboard_1', x: 0, z: 0, rotation: 270, w: 2, d: 1, layer: 'wall', wallFace: 'right', wallU: 5.0, wallY: 1.9 },
          { id: clkInvId, item_id: 'wall_clock_modern', variant_id: 'wall_clock_modern_1', x: 0, z: 0, rotation: 0, w: 1, d: 1, layer: 'wall', wallFace: 'back', wallU: 3.2, wallY: 2.1 }
        ]
      }
    });
    assert.equal(goodWallSave.statusCode, 200);

    // Overlapping two wall items on same wallFace must fail with WALL_COLLISION
    const overlapWallSave = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/lab',
      headers: { cookie: stu.cookie, 'x-csrf-token': stu.csrf, 'idempotency-key': randomUUID() },
      payload: {
        revision: goodWallSave.json().revision,
        theme_id: null,
        placements: [
          ...lab.placements,
          { id: bbInvId, item_id: 'wall_blackboard', variant_id: 'wall_blackboard_1', x: 0, z: 0, rotation: 0, w: 2, d: 1, layer: 'wall', wallFace: 'back', wallU: 3.0, wallY: 2.0 },
          { id: clkInvId, item_id: 'wall_clock_modern', variant_id: 'wall_clock_modern_1', x: 0, z: 0, rotation: 0, w: 1, d: 1, layer: 'wall', wallFace: 'back', wallU: 3.2, wallY: 2.0 }
        ]
      }
    });
    assert.equal(overlapWallSave.statusCode, 422);
    assert.equal(overlapWallSave.json().error.code, 'WALL_COLLISION');

    // 5. Teacher login, male-only hair check, stats check, and reset-all-data
    let tch = await loginAs(app, 'Teacher', 'pokemon');
    await app.inject({
      method: 'PUT',
      url: '/api/v1/me/password',
      headers: { cookie: tch.cookie, 'x-csrf-token': tch.csrf },
      payload: { old: 'pokemon', new: 'teach123' }
    });
    tch = await loginAs(app, 'Teacher', 'teach123');

    const tchBadHair = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/avatar',
      headers: { cookie: tch.cookie, 'x-csrf-token': tch.csrf, 'idempotency-key': randomUUID() },
      payload: { avatar_rev: 0, avatar: { hairStyle: 'bob' } }
    });
    assert.equal(tchBadHair.statusCode, 403);

    const tchGoodHair = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/avatar',
      headers: { cookie: tch.cookie, 'x-csrf-token': tch.csrf, 'idempotency-key': randomUUID() },
      payload: { avatar_rev: 0, avatar: { hairStyle: 'academic_wave' } }
    });
    assert.equal(tchGoodHair.statusCode, 200);

    const statsRes = await app.inject({
      method: 'GET',
      url: '/api/v1/teacher/stats',
      headers: { cookie: tch.cookie }
    });
    assert.equal(statsRes.statusCode, 200);
    const stats = statsRes.json();
    assert.equal(stats.summary.totalStudents, 3);
    assert.equal(stats.summary.totalAnswered, 1);
    assert.equal(stats.questionStats.length, 1);
    assert.equal(stats.questionStats[0].qid, pracBody.qid);
    assert.equal(stats.questionStats[0].accuracyPct, 100);

    // Clear all data & student accounts
    const clearRes = await app.inject({
      method: 'POST',
      url: '/api/v1/teacher/reset-all-data',
      headers: { cookie: tch.cookie, 'x-csrf-token': tch.csrf },
      payload: { confirmText: 'RESET', mode: 'clear_all' }
    });
    assert.equal(clearRes.statusCode, 200);
    assert.equal(clearRes.json().deletedStudents, 3);

    const afterClear = await app.inject({
      method: 'GET',
      url: '/api/v1/teacher/stats',
      headers: { cookie: tch.cookie }
    });
    assert.equal(afterClear.statusCode, 200);
    assert.equal(afterClear.json().summary.totalStudents, 0);
    assert.equal(afterClear.json().summary.totalAnswered, 0);

    // Reset & re-seed fresh s01..s30
    const reseedRes = await app.inject({
      method: 'POST',
      url: '/api/v1/teacher/reset-all-data',
      headers: { cookie: tch.cookie, 'x-csrf-token': tch.csrf },
      payload: { confirmText: 'RESET', mode: 'reseed_clean' }
    });
    assert.equal(reseedRes.statusCode, 200);
    assert.equal(reseedRes.json().seededStudents, 30);

    // Verify re-seeded student can immediately log in with initial password 'student'
    const reseededStu = await loginAs(app, 's01', 'student');
    assert.ok(reseededStu.cookie);
    const s30Res = await app.inject({
      method: 'POST',
      url: '/api/v1/sessions',
      payload: { username: 's30', password: 'student' }
    });
    assert.ok(s30Res.statusCode === 200 || s30Res.statusCode === 201);
    assert.equal(s30Res.json().mustChange, true);
  } finally {
    await app.close();
  }
});
