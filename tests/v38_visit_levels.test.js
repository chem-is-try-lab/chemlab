import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '../server/main.js';
import { openDatabase } from '../server/db.js';
import { provisionClassroom } from '../server/scripts/provision.js';
import { hashPassword } from '../server/services/auth.js';

test('v38: teacher default level 50, migration v26, and classmate/teacher levels in Visit & Lab', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'chemlab-v38-'));
  const dbPath = join(dir, 'test.sqlite');

  // 1. Verify fresh provision sets teacher to Lv.50 and students to Lv.1
  let db = openDatabase(dbPath);
  await provisionClassroom(db, { now: 1700000000, studentCount: 3 });
  const teacherRow = db.prepare("SELECT id, level FROM students WHERE role = 'teacher'").get();
  const stuRows = db.prepare("SELECT id, username, level FROM students WHERE role = 'student' ORDER BY id ASC").all();
  assert.equal(teacherRow.level, 50);
  assert.ok(stuRows.length >= 2);
  assert.equal(stuRows[0].level, 1);

  // 2. Verify non-destructive migration v26 promotes an older Lv.1 teacher to Lv.50
  db.exec("UPDATE students SET level = 1 WHERE role = 'teacher'; PRAGMA user_version = 25;");
  db.exec('UPDATE students SET level = 14 WHERE id = ' + stuRows[1].id);
  db.close();

  const app = await buildApp({ dbPath, disableBackup: true });
  try {
    const promoted = app.db.prepare("SELECT level FROM students WHERE role = 'teacher'").get();
    assert.equal(promoted.level, 50);
    assert.equal(app.db.prepare('PRAGMA user_version').get().user_version, 26);

    // Log in as first student (set deterministic password & complete onboarding)
    const testHash = await hashPassword('pass1234');
    app.db.prepare('UPDATE students SET password_hash = ?, must_change = 0, onboarding_step = 3 WHERE id = ?').run(testHash, stuRows[0].id);
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/sessions',
      payload: { username: stuRows[0].username, password: 'pass1234' }
    });
    assert.equal(loginRes.statusCode, 201);
    const setCookies = Array.isArray(loginRes.headers['set-cookie']) ? loginRes.headers['set-cookie'] : [loginRes.headers['set-cookie']];
    const cookiePairs = setCookies.map((c) => String(c).split(';')[0]).filter(Boolean);
    const cookie = cookiePairs.join('; ');
    const csrfPair = cookiePairs.find((c) => c.startsWith('lab_csrf=')) || '';
    const csrf = csrfPair.split('=')[1] || '';

    const boot = (await app.inject({ method: 'GET', url: '/api/v1/bootstrap', headers: { cookie } })).json();
    const teacherMember = boot.members.find((m) => m.id === teacherRow.id);
    const peerMember = boot.members.find((m) => m.id === stuRows[1].id);
    assert.equal(teacherMember.level, 50);
    assert.equal(peerMember.level, 14);

    // Visit classmate -> host.level === 14
    const visitPeerRes = await app.inject({
      method: 'POST',
      url: '/api/v1/visits',
      headers: { cookie, 'x-csrf-token': csrf, 'idempotency-key': randomUUID() },
      payload: { hostId: stuRows[1].id }
    });
    assert.equal(visitPeerRes.statusCode, 201);
    assert.equal(visitPeerRes.json().host.level, 14);

    // Visit teacher -> host.level === 50
    const visitTeacherRes = await app.inject({
      method: 'POST',
      url: '/api/v1/visits',
      headers: { cookie, 'x-csrf-token': csrf, 'idempotency-key': randomUUID() },
      payload: { hostId: teacherRow.id }
    });
    assert.equal(visitTeacherRes.statusCode, 201);
    assert.equal(visitTeacherRes.json().host.level, 50);
  } finally {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  }

  // 3. Verify client UI & CSS wiring
  const mainJs = readFileSync(new URL('../client/src/main.js', import.meta.url), 'utf8');
  const stylesCss = readFileSync(new URL('../client/src/styles.css', import.meta.url), 'utf8');
  assert.ok(mainJs.includes('visit-member-name-row'));
  assert.ok(mainJs.includes('visit-lv-pill'));
  assert.ok(mainJs.includes('visit-host-chip'));
  assert.ok(mainJs.includes('Lv.${hostLevel}'));
  assert.ok(stylesCss.includes('.visit-lv-pill.teacher'));
  assert.ok(stylesCss.includes('.visit-host-chip'));
});

test('v38: re-assisting same bench setup after 30m cooldown succeeds on correct answer & extension without ledger collision', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'chemlab-v38-reassist-'));
  const dbPath = join(dir, 'test.sqlite');
  let nowSec = 1700000000;
  const app = await buildApp({ dbPath, disableBackup: true, now: () => nowSec });
  const prevForceGift = process.env.FORCE_BONUS_GIFT;
  process.env.FORCE_BONUS_GIFT = '1';
  try {
    await provisionClassroom(app.db, { now: nowSec, studentCount: 2 });
    const stuRows = app.db.prepare("SELECT id, username FROM students WHERE role = 'student' ORDER BY id ASC").all();
    const [hostStu, visitorStu] = stuRows;
    const testHash = await hashPassword('pass1234');
    app.db.prepare('UPDATE students SET password_hash = ?, must_change = 0, onboarding_step = 3 WHERE id IN (?, ?)').run(testHash, hostStu.id, visitorStu.id);

    // Give hostStu a running bench experiment directly
    const hostBench = app.db.prepare("SELECT id FROM inventory WHERE student_id = ? AND item_id = 'bench' LIMIT 1").get(hostStu.id);
    const expRes = app.db.prepare(
      "INSERT INTO bench_experiments(student_id, bench_inv_id, slot_idx, exp_id, status, started_at, ready_at, base_mol, base_exp) VALUES(?, ?, 0, 'exp_acid_base', 'running', ?, ?, 20, 30)"
    ).run(hostStu.id, hostBench.id, nowSec, nowSec + 3600);
    const benchExpId = Number(expRes.lastInsertRowid);

    // Log in as visitorStu
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/sessions',
      payload: { username: visitorStu.username, password: 'pass1234' }
    });
    assert.equal(loginRes.statusCode, 201);
    const setCookies = Array.isArray(loginRes.headers['set-cookie']) ? loginRes.headers['set-cookie'] : [loginRes.headers['set-cookie']];
    const cookiePairs = setCookies.map((c) => String(c).split(';')[0]).filter(Boolean);
    const cookie = cookiePairs.join('; ');
    const csrf = (cookiePairs.find((c) => c.startsWith('lab_csrf=')) || '').split('=')[1] || '';
    const hdrs = () => ({ cookie, 'x-csrf-token': csrf, 'idempotency-key': randomUUID() });

    // Helper to look up correct main/extension answer from mcqBank
    const solveAssist = async (visitId, assistBody) => {
      const qRec = app.mcqBank.getById(app.db.prepare('SELECT qid FROM experiment_assists WHERE id = ?').get(assistBody.id).qid);
      assert.ok(qRec, 'expected mcqBank record for assist');
      const ansRes = await app.inject({
        method: 'POST',
        url: `/api/v1/visits/${visitId}/assist/${assistBody.id}/answer`,
        headers: hdrs(),
        payload: { rev: assistBody.rev, choice: qRec.answer }
      });
      assert.equal(ansRes.statusCode, 200);
      const ansJson = ansRes.json();
      assert.equal(ansJson.correct, true);
      if (ansJson.phase === 'extension' && qRec.extension?.answer) {
        const extRes = await app.inject({
          method: 'POST',
          url: `/api/v1/visits/${visitId}/assist/${assistBody.id}/extension`,
          headers: hdrs(),
          payload: { rev: ansJson.rev, text: qRec.extension.answer }
        });
        assert.equal(extRes.statusCode, 200);
        assert.equal(extRes.json().phase, 'done');
      }
    };

    // 1st visit & assist
    const v1 = (await app.inject({ method: 'POST', url: '/api/v1/visits', headers: hdrs(), payload: { hostId: hostStu.id } })).json();
    const a1Res = await app.inject({ method: 'POST', url: `/api/v1/visits/${v1.id}/assist`, headers: hdrs(), payload: { benchExpId, apparatus: 'beaker' } });
    assert.equal(a1Res.statusCode, 201);
    const a1 = a1Res.json();
    await solveAssist(v1.id, a1);

    // Advance past 30-min cooldown (+31 min) and re-assist the SAME benchExpId
    nowSec += 1860;
    const v2 = (await app.inject({ method: 'POST', url: '/api/v1/visits', headers: hdrs(), payload: { hostId: hostStu.id } })).json();
    const a2Res = await app.inject({ method: 'POST', url: `/api/v1/visits/${v2.id}/assist`, headers: hdrs(), payload: { benchExpId, apparatus: 'beaker' } });
    assert.equal(a2Res.statusCode, 201);
    const a2 = a2Res.json();
    // SQLite reuses the deleted rowid (a2.id === a1.id), which previously caused SQLITE_CONSTRAINT_UNIQUE on ledger
    assert.equal(a2.id, a1.id);
    await solveAssist(v2.id, a2);
  } finally {
    if (prevForceGift === undefined) delete process.env.FORCE_BONUS_GIFT;
    else process.env.FORCE_BONUS_GIFT = prevForceGift;
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
