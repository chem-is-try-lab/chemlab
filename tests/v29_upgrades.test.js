import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { levels } from '../config/gameRules.js';
import { computeLevel } from '../server/services/transactions.js';
import { buildApp } from '../server/main.js';
import { hashPassword } from '../server/services/auth.js';

function createTempDb() {
  const dir = mkdtempSync(join(tmpdir(), 'chemlab-v29-'));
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

test('v29 tiered EXP level curve matches exact Lv.50 60-day steps', () => {
  assert.equal(levels.length, 50);
  const expectedDeltas = [
    ...Array(7).fill(270),
    ...Array(7).fill(360),
    ...Array(10).fill(760),
    ...Array(10).fill(1100),
    ...Array(7).fill(1750),
    ...Array(8).fill(2250)
  ];
  for (let i = 1; i < levels.length; i += 1) {
    assert.equal(levels[i] - levels[i - 1], expectedDeltas[i - 1], `Lv.${i} -> Lv.${i + 1} delta`);
  }
  assert.equal(computeLevel(0), 1);
  assert.equal(computeLevel(269), 1);
  assert.equal(computeLevel(270), 2);
  assert.equal(computeLevel(1890), 8);
  assert.equal(computeLevel(4410), 15);
  assert.equal(computeLevel(12010), 25);
  assert.equal(computeLevel(23010), 35);
  assert.equal(computeLevel(35260), 42);
  assert.equal(computeLevel(53260), 50);
});

test('v29 energy refill is 1 coin per 10 min left and bootstrap members include avatar thumbnails', async () => {
  const { dir, dbPath } = createTempDb();
  const nowSec = 1_800_000_000;
  try {
    const app = await buildApp({ dbPath, now: () => nowSec });
    const h = await hashPassword('pass1234');
    // 600s left -> 1 coin; 1200s left -> 2 coins; 1800s left -> 3 coins
    app.db.prepare(
      "INSERT INTO students(username, password_hash, must_change, onboarding_step, display_name, role, level, exp, tokens, assist_energy, assist_energy_updated_at, avatar) VALUES('s01', ?, 0, 3, 'Alice', 'student', 2, 100, 50, 1, ?, ?)"
    ).run(h, nowSec - 1200, JSON.stringify({ animalSkin: 'red_panda', animalTone: '1' }));
    app.db.prepare(
      "INSERT INTO students(username, password_hash, must_change, onboarding_step, display_name, role, level, exp, tokens, avatar) VALUES('Teacher', ?, 0, 3, 'Chem Teacher', 'teacher', 20, 9999, 999, ?)"
    ).run(h, JSON.stringify({ animalSkin: 'human', animalTone: '0' }));

    const s1 = await loginAs(app, 's01', 'pass1234');

    const boot = (await app.inject({ method: 'GET', url: '/api/v1/bootstrap', headers: { cookie: s1.cookie } })).json();
    const aliceMember = boot.members.find((m) => m.display_name === 'Alice');
    const teacherMember = boot.members.find((m) => m.role === 'teacher');
    assert.equal(aliceMember?.avatar?.animalSkin, 'red_panda');
    assert.equal(teacherMember?.avatar?.animalSkin, 'human');

    // First refill: 600s left -> 1 coin
    const r1 = await app.inject({
      method: 'POST',
      url: '/api/v1/assist-energy/refill',
      headers: s1.headers(),
      payload: {}
    });
    assert.equal(r1.statusCode, 200);
    assert.equal(r1.json().cost, 1);
    assert.equal(r1.json().energy, 2);

    await app.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('v29 client code deduplicates host presence, stacks visit banner, renders visit thumbs, and upgrades tour & sound', () => {
  const mainJs = readFileSync(new URL('../client/src/main.js', import.meta.url), 'utf8');
  const tourJs = readFileSync(new URL('../client/src/tour.js', import.meta.url), 'utf8');
  const soundJs = readFileSync(new URL('../client/src/sound.js', import.meta.url), 'utf8');

  assert.match(mainJs, /topStack\.appendChild\(\s*el\('div',\s*\{\s*class:\s*'visit-banner visit-hud-bar'/);
  assert.match(mainJs, /rawPeers\.filter\(\(p\)\s*=>\s*p\.id\s*!==\s*myId\s*&&\s*p\.id\s*!==\s*visitHostId\)/);
  assert.match(mainJs, /state\.hostLiveTarget/);
  assert.match(mainJs, /visit-member-thumb/);
  assert.match(tourJs, /\[data-tour="visit-teacher-card"\]/);
  assert.match(tourJs, /selector:\s*'\.drawer-body'/);
  assert.match(soundJs, /_voice\(/);
  assert.match(soundJs, /_noiseTick\(/);
});
