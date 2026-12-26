import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '../server/main.js';
import { hashPassword } from '../server/services/auth.js';

function createTempDb() {
  const dir = mkdtempSync(join(tmpdir(), 'chemlab-v30-'));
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

test('v30 notifications API aggregates visits, assists, challenges, and notes with unread tracking', async () => {
  const { dir, dbPath } = createTempDb();
  let nowSec = 1_800_000_000;
  try {
    const app = await buildApp({ dbPath, now: () => nowSec });
    const h = await hashPassword('pass1234');
    app.db.prepare(
      "INSERT INTO students(username, password_hash, must_change, onboarding_step, display_name, role, level, exp, tokens) VALUES('s01', ?, 0, 3, 'Alice', 'student', 2, 100, 50)"
    ).run(h);
    app.db.prepare(
      "INSERT INTO students(username, password_hash, must_change, onboarding_step, display_name, role, level, exp, tokens) VALUES('s02', ?, 0, 3, 'Ada', 'student', 2, 100, 50)"
    ).run(h);

    const s1Id = app.db.prepare("SELECT id FROM students WHERE username = 's01'").get().id;
    const s2Id = app.db.prepare("SELECT id FROM students WHERE username = 's02'").get().id;

    // Seed 4 interaction types for Alice (s01) from Ada (s02)
    app.db.prepare(
      "INSERT INTO visit_logs(visitor_id, host_id, visited_at, liked) VALUES(?, ?, ?, 1)"
    ).run(s2Id, s1Id, nowSec - 300);
    app.db.prepare(
      "INSERT INTO inventory(id, student_id, item_id, variant_id, acquired_at, source) VALUES(1, ?, 'bench', 'bench_1', ?, 'seed')"
    ).run(s1Id, nowSec - 700);
    app.db.prepare(
      "INSERT INTO bench_experiments(student_id, bench_inv_id, exp_id, status, started_at, ready_at, base_mol, base_exp) VALUES(?, 1, 'filtration', 'running', ?, ?, 10, 20)"
    ).run(s1Id, nowSec - 600, nowSec + 42600);
    const benchExpId = app.db.prepare("SELECT id FROM bench_experiments WHERE student_id = ?").get(s1Id).id;
    app.db.prepare(
      "INSERT INTO experiment_assists(bench_exp_id, host_id, visitor_id, qid, version, phase, started_at, solved_at) VALUES(?, ?, ?, 'q1', 1, 'done', ?, ?)"
    ).run(benchExpId, s1Id, s2Id, nowSec - 250, nowSec - 240);
    app.db.prepare(
      "INSERT INTO lab_challenges(sender_id, recipient_id, day, qid, version, status, created_at) VALUES(?, ?, '2026-12-27', 'q2', 1, 'pending', ?)"
    ).run(s2Id, s1Id, nowSec - 180);
    app.db.prepare(
      "INSERT INTO lab_notes(host_id, author_id, class_id, body, created_at) VALUES(?, ?, 'default', 'Great lab setup!', ?)"
    ).run(s1Id, s2Id, nowSec - 120);

    const s1 = await loginAs(app, 's01', 'pass1234');
    const boot1 = (await app.inject({ method: 'GET', url: '/api/v1/bootstrap', headers: { cookie: s1.cookie } })).json();
    assert.equal(boot1.me.unreadNotificationsCount, 4);

    const notifRes = await app.inject({
      method: 'GET',
      url: '/api/v1/notifications',
      headers: { cookie: s1.cookie }
    });
    assert.equal(notifRes.statusCode, 200);
    const body = notifRes.json();
    assert.equal(body.unreadCount, 4);
    assert.equal(body.items.length, 4);
    assert.equal(body.items[0].kind, 'note');
    assert.equal(body.items[1].kind, 'challenge');
    assert.equal(body.items[2].kind, 'assist');
    assert.equal(body.items[3].kind, 'visit');
    assert.match(body.items[0].text, /Ada left a note/);

    const readRes = await app.inject({
      method: 'POST',
      url: '/api/v1/notifications/read',
      headers: s1.headers(),
      payload: {}
    });
    assert.equal(readRes.statusCode, 200);
    assert.equal(readRes.json().ok, true);

    const boot2 = (await app.inject({ method: 'GET', url: '/api/v1/bootstrap', headers: { cookie: s1.cookie } })).json();
    assert.equal(boot2.me.unreadNotificationsCount, 0);

    await app.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('v30 client modules wire interactive tour, 3D visit pointers, notification popover, and onboarding skin silhouettes', () => {
  const mainJs = readFileSync(new URL('../client/src/main.js', import.meta.url), 'utf8');
  const tourJs = readFileSync(new URL('../client/src/tour.js', import.meta.url), 'utf8');
  const avatarJs = readFileSync(new URL('../client/src/avatar.js', import.meta.url), 'utf8');
  const benchSimJs = readFileSync(new URL('../client/src/benchSim.js', import.meta.url), 'utf8');

  assert.match(mainJs, /notif-popover/);
  assert.match(mainJs, /data-notif-btn/);
  assert.match(mainJs, /shop-skin-teaser-strip/);
  assert.match(mainJs, /syncHostActionPointer/);
  assert.match(tourJs, /interactive:\s*true/);
  assert.match(tourJs, /tour-tap-hint/);
  assert.match(avatarJs, /setActionPointer/);
  assert.match(avatarJs, /visit-action-pointer/);
  assert.match(benchSimJs, /visit-assist-ready/);
});
