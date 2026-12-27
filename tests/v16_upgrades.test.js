import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '../server/main.js';
import { openDatabase } from '../server/db.js';
import { hashPassword } from '../server/services/auth.js';
import worker from '../deploy/cloudflare-worker.js';

function createTempDb() {
  const dir = mkdtempSync(join(tmpdir(), 'chemlab-v16-'));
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
  const body = res.json();
  return {
    cookie: cookieHeader(res),
    csrf: body.csrf,
    headers(extra = {}) {
      return {
        cookie: this.cookie,
        'x-csrf-token': this.csrf,
        'idempotency-key': randomUUID(),
        ...extra
      };
    }
  };
}

test('v16 migration, staySignedIn password change, forgot-password + teacher reset', async () => {
  const { dir, dbPath } = createTempDb();
  let nowSec = 1_800_000_000;
  try {
    const app = await buildApp({ dbPath, now: () => nowSec });
    assert.equal(app.db.prepare('PRAGMA user_version').get().user_version, 25);

    // Seed s01 (must_change=1, password='student') & Teacher
    const studHash = await hashPassword('student');
    const teachHash = await hashPassword('pokemon');
    app.db.prepare(
      "INSERT INTO students(username, password_hash, must_change, onboarding_step, display_name, role, level, exp, tokens) VALUES('s01', ?, 1, 0, 's01', 'student', 1, 0, 50)"
    ).run(studHash);
    app.db.prepare(
      "INSERT INTO students(username, password_hash, must_change, onboarding_step, display_name, role, level, exp, tokens) VALUES('Teacher', ?, 0, 3, 'Chem Teacher', 'teacher', 10, 500, 100)"
    ).run(teachHash);

    const s1 = await loginAs(app, 's01', 'student');
    const chg = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/password',
      headers: s1.headers(),
      payload: { old: 'student', new: 'newpass1', staySignedIn: true }
    });
    assert.equal(chg.statusCode, 200);
    const chgBody = chg.json();
    assert.equal(chgBody.autoSignedIn, true);
    assert.ok(chgBody.csrf);

    // New session cookie works immediately for /bootstrap without re-login
    const newCookie = cookieHeader(chg);
    const boot = await app.inject({
      method: 'GET',
      url: '/api/v1/bootstrap',
      headers: { cookie: newCookie }
    });
    assert.equal(boot.statusCode, 200);
    assert.equal(boot.json().me.must_change, false);

    // Forgot password -> Teacher reset back to 'student'
    const reqReset = await app.inject({
      method: 'POST',
      url: '/api/v1/password-reset-requests',
      payload: { username: 's01' }
    });
    assert.equal(reqReset.statusCode, 200);

    const teacher = await loginAs(app, 'Teacher', 'pokemon');
    const listRes = await app.inject({
      method: 'GET',
      url: '/api/v1/teacher/reset-requests',
      headers: { cookie: teacher.cookie }
    });
    assert.equal(listRes.statusCode, 200);
    const reqs = listRes.json().requests;
    assert.equal(reqs.length, 1);
    assert.equal(reqs[0].username, 's01');

    const doReset = await app.inject({
      method: 'POST',
      url: '/api/v1/teacher/reset-student-password',
      headers: teacher.headers(),
      payload: { studentId: reqs[0].student_id }
    });
    assert.equal(doReset.statusCode, 200);
    assert.equal(doReset.json().temporaryPassword, 'student');

    // s01 can log in with 'student' again
    const s1Again = await loginAs(app, 's01', 'student');
    assert.ok(s1Again.csrf);

    await app.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('v16 assist stamina, coin refill, skill cards, washing auto-queue + speedup, presence & worker gate', async () => {
  const { dir, dbPath } = createTempDb();
  let nowSec = 1_800_000_000;
  try {
    const app = await buildApp({ dbPath, now: () => nowSec });
    const h = await hashPassword('pass1234');
    app.db.prepare(
      "INSERT INTO students(username, password_hash, must_change, onboarding_step, display_name, role, level, exp, tokens, assist_energy, assist_energy_updated_at) VALUES('s01', ?, 0, 3, 'Alice', 'student', 2, 100, 100, 2, ?)"
    ).run(h, nowSec - 600); // 1200s remaining until next regen (1 coin / 10 min -> 2 coins)
    app.db.prepare(
      "INSERT INTO students(username, password_hash, must_change, onboarding_step, display_name, role, level, exp, tokens) VALUES('s02', ?, 0, 3, 'Bob', 'student', 2, 100, 50)"
    ).run(h);
    const s1Id = app.db.prepare("SELECT id FROM students WHERE username = 's01'").get().id;
    const s2Id = app.db.prepare("SELECT id FROM students WHERE username = 's02'").get().id;

    const s1 = await loginAs(app, 's01', 'pass1234');

    // Assist energy refill
    const refill = await app.inject({
      method: 'POST',
      url: '/api/v1/assist-energy/refill',
      headers: s1.headers(),
      payload: {}
    });
    assert.equal(refill.statusCode, 200);
    assert.equal(refill.json().energy, 3);
    assert.equal(refill.json().cost, 2);

    // Regen +1 after 1800s (capped at Lv.2 max = 3)
    nowSec += 1800;
    const boot = (await app.inject({ method: 'GET', url: '/api/v1/bootstrap', headers: { cookie: s1.cookie } })).json();
    assert.equal(boot.me.assistEnergy, 3);

    // Skill cards: skill_assist_energy & skill_double_reward
    app.db.prepare("INSERT INTO inventory(student_id, item_id, variant_id, acquired_at, source) VALUES(?, 'skill_assist_energy', 'skill_assist_energy_1', ?, 'buy')").run(s1Id, nowSec);
    app.db.prepare("INSERT INTO inventory(student_id, item_id, variant_id, acquired_at, source) VALUES(?, 'skill_double_reward', 'skill_double_reward_1', ?, 'buy')").run(s1Id, nowSec);
    app.db.prepare("INSERT INTO inventory(student_id, item_id, variant_id, acquired_at, source) VALUES(?, 'skill_fast_10h', 'skill_fast_10h_1', ?, 'buy')").run(s1Id, nowSec);

    const useEn = await app.inject({
      method: 'POST',
      url: '/api/v1/skills/use-card',
      headers: s1.headers(),
      payload: { itemId: 'skill_assist_energy' }
    });
    assert.equal(useEn.statusCode, 200);
    assert.equal(useEn.json().assistEnergy, 5);

    const useDbl = await app.inject({
      method: 'POST',
      url: '/api/v1/skills/use-card',
      headers: s1.headers(),
      payload: { itemId: 'skill_double_reward' }
    });
    assert.equal(useDbl.statusCode, 200);
    assert.equal(useDbl.json().doubleRewardCharges, 1);

    // Washing auto-queue (>2 slots on default tap) + washing speedup
    const appIds = [];
    for (let i = 0; i < 3; i++) {
      const r = app.db.prepare("INSERT INTO student_apparatus(student_id, item_id, state) VALUES(?, 'app_beaker_set', 'dirty')").run(s1Id);
      appIds.push(Number(r.lastInsertRowid));
    }
    const washStart = await app.inject({
      method: 'POST',
      url: '/api/v1/washing/start',
      headers: s1.headers(),
      payload: { apparatusIds: appIds }
    });
    assert.equal(washStart.statusCode, 200);
    assert.equal(washStart.json().activeNow, 2);
    assert.equal(washStart.json().queued, 1);

    const washSpeed = await app.inject({
      method: 'POST',
      url: '/api/v1/washing/speedup',
      headers: s1.headers(),
      payload: { skillItemId: 'skill_fast_10h' }
    });
    assert.equal(washSpeed.statusCode, 200);
    assert.ok(washSpeed.json().completed >= 2);

    // Live presence heartbeat
    const s2 = await loginAs(app, 's02', 'pass1234');
    await app.inject({
      method: 'POST',
      url: '/api/v1/presence/heartbeat',
      headers: s2.headers(),
      payload: { labOwnerId: s1Id, x: 1.5, z: 2.0, yaw: 0.5 }
    });
    const p1 = await app.inject({
      method: 'POST',
      url: '/api/v1/presence/heartbeat',
      headers: s1.headers(),
      payload: { labOwnerId: s1Id, x: 0, z: 1, yaw: 0 }
    });
    assert.equal(p1.statusCode, 200);
    assert.equal(p1.json().peers.length, 1);
    assert.equal(p1.json().peers[0].id, s2Id);

    // Cloudflare Worker public intro + JSON class code gate
    const env = {
      CLASS_CODE: 'CHEM2027',
      COOKIE_SECRET: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
      EDGE_SECRET: 'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210',
      ORIGIN_URL: 'https://example.com'
    };
    const gateStatus0 = await worker.fetch(new Request('https://lab.example.com/__gate-status'), env);
    assert.equal((await gateStatus0.json()).passed, false);

    const apiBlocked = await worker.fetch(new Request('https://lab.example.com/api/v1/bootstrap'), env);
    assert.equal(apiBlocked.status, 401);

    const gatePass = await worker.fetch(
      new Request('https://lab.example.com/__gate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: 'CHEM2027' })
      }),
      env
    );
    assert.equal(gatePass.status, 200);
    const gateCookie = gatePass.headers.get('Set-Cookie').split(';')[0];
    const gateStatus1 = await worker.fetch(
      new Request('https://lab.example.com/__gate-status', { headers: { Cookie: gateCookie } }),
      env
    );
    assert.equal((await gateStatus1.json()).passed, true);

    await app.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
