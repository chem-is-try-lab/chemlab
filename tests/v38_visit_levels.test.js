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
