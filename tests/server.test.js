import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { openDatabase } from '../server/db.js';
import { buildApp } from '../server/main.js';
import { provisionClassroom } from '../server/scripts/provision.js';
import { runBackup } from '../server/scripts/backup.js';
import { restoreAndVerify } from '../server/scripts/restore.js';
import { dryRunValidateQuestions } from '../server/scripts/validate-questions.js';
import { assertProductionPaths, importQuestionsFromFile, validateQuestionsArray } from '../server/services/import.js';
import { gradeExtension } from '../server/services/grading.js';
import { examCountdown, hkDay } from '../server/services/clock.js';

const EXTRA_QUESTIONS = [
  {
    id: 'acid01',
    version: 1,
    unit: '酸與鹼',
    pool: 'main',
    stem: '25 °C 時，0.010 mol dm⁻³ HCl 完全電離，pH 是多少？',
    choices: { A: '1', B: '2', C: '3', D: '12' },
    answer: 'B',
    hint: '把濃度寫成十的冪。',
    formula: 'pH = -log10([H+])',
    unitNote: '1 dm3 = 1000 cm3',
    concept: {
      stem: '每摩爾 HCl 完全電離產生多少摩爾 H⁺？',
      choices: { A: '0', B: '1', C: '2', D: '3' },
      answer: 'B',
      hint: '留意 HCl 中氫的下標。'
    },
    extension: {
      stem: '稀釋十倍後如何變化？',
      points: [
        ['體積變為十倍', '體積變為10倍'],
        ['氫離子物質的量不變', '氫離子摩爾數不變'],
        ['濃度變為十分之一', '濃度變為原來的1/10'],
        ['pH增加1', 'pH上升一個單位'],
        ['pH=3', 'pH變為3']
      ],
      reference: '體積變為十倍，氫離子物質的量不變，濃度變為十分之一，pH增加1，即pH=3。'
    }
  },
  {
    id: 'acid02',
    version: 1,
    unit: '酸與鹼',
    pool: 'main',
    stem: '哪種指標在鹼性溶液中呈粉紅色？',
    choices: { A: '甲基橙', B: '酚酞', C: '石蕊', D: '溴百里酚藍' },
    answer: 'B',
    hint: '無色變粉紅。',
    concept: {
      stem: '酚酞在酸性溶液中是什麼顏色？',
      choices: { A: '無色', B: '藍色', C: '黃色', D: '綠色' },
      answer: 'A',
      hint: '滴定終點前為無色。'
    },
    extension: {
      stem: '簡述強酸強鹼滴定選用酚酞的原因。',
      points: [['突躍範圍', 'pH突躍'], ['終點變色明顯', '無色變粉紅']],
      reference: '強酸強鹼滴定的 pH 突躍範圍涵蓋酚酞變色區，終點由無色變粉紅十分明顯。'
    }
  },
  {
    id: 'redox01',
    version: 1,
    unit: '氧化還原',
    pool: 'main',
    stem: 'KMnO4 中 Mn 的氧化數是？',
    choices: { A: '+2', B: '+4', C: '+6', D: '+7' },
    answer: 'D',
    concept: {
      stem: '氧在一般化合物中的氧化數是？',
      choices: { A: '-1', B: '-2', C: '0', D: '+2' },
      answer: 'B',
      hint: '四個氧合共 -8。'
    },
    extension: {
      stem: '寫出氧化數計算。',
      points: [['+1', 'K為+1'], ['-2', 'O為-2']],
      reference: 'K為+1，四個O為-8，故Mn為+7。'
    }
  },
  {
    id: 'atom01',
    version: 1,
    unit: '原子結構',
    pool: 'visit',
    stem: '原子序為 6 的中性原子有多少個電子？',
    choices: { A: '3', B: '6', C: '12', D: '18' },
    answer: 'B'
  }
];

function createTempEnv(questions = EXTRA_QUESTIONS) {
  const dir = mkdtempSync(join(tmpdir(), 'chemlab-test-'));
  const dbPath = join(dir, 'class.sqlite');
  const qPath = join(dir, 'questions.json');
  writeFileSync(qPath, JSON.stringify(questions), 'utf8');
  return {
    dir,
    dbPath,
    qPath,
    cleanup() {
      rmSync(dir, { recursive: true, force: true });
    }
  };
}

function parseCookies(res) {
  const raw = res.headers['set-cookie'];
  if (!raw) return '';
  const arr = Array.isArray(raw) ? raw : [raw];
  return arr.map((s) => s.split(';')[0]).join('; ');
}

async function loginAs(app, username, password, { newPassword = null } = {}) {
  const res = await app.inject({
    method: 'POST',
    url: '/api/v1/sessions',
    headers: { origin: 'http://localhost:80' },
    payload: { username, password }
  });
  assert.equal(res.statusCode, 201);
  const body = res.json();
  let cookie = parseCookies(res);
  let csrf = body.csrf;

  if (body.mustChange && newPassword) {
    const chg = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/password',
      headers: { origin: 'http://localhost:80', cookie, 'x-csrf-token': csrf },
      payload: { old: password, new: newPassword }
    });
    assert.equal(chg.statusCode, 200);
    assert.equal(chg.json().loginAgain, true);

    // Old session must be revoked
    const oldCheck = await app.inject({
      method: 'GET',
      url: '/api/v1/bootstrap',
      headers: { cookie }
    });
    assert.equal(oldCheck.statusCode, 401);

    const relogin = await app.inject({
      method: 'POST',
      url: '/api/v1/sessions',
      headers: { origin: 'http://localhost:80' },
      payload: { username, password: newPassword }
    });
    assert.equal(relogin.statusCode, 201);
    cookie = parseCookies(relogin);
    csrf = relogin.json().csrf;
  }

  return {
    cookie,
    csrf,
    headers(withIdem = true) {
      return {
        origin: 'http://localhost:80',
        cookie,
        'x-csrf-token': csrf,
        ...(withIdem ? { 'idempotency-key': randomUUID() } : {})
      };
    }
  };
}

test('01 Baseline: production path checks, question validation, and HK countdown', () => {
  assert.throws(() => assertProductionPaths('', '/tmp/q.json'), /explicit/);
  assert.throws(() => assertProductionPaths('rel.sqlite', '/tmp/q.json'), /absolute/);
  const env = createTempEnv();
  try {
    assert.throws(
      () => assertProductionPaths(env.dbPath, join(process.cwd(), 'data/questions_sample.json')),
      /sample|project/
    );
    const checked = assertProductionPaths(env.dbPath, env.qPath);
    assert.equal(checked.dbPath.endsWith('class.sqlite'), true);
  } finally {
    env.cleanup();
  }

  assert.throws(() => validateQuestionsArray([]), /non-empty/);
  assert.throws(
    () => validateQuestionsArray([{ ...EXTRA_QUESTIONS[0] }, { ...EXTRA_QUESTIONS[0] }]),
    /duplicate/
  );
  assert.throws(
    () =>
      validateQuestionsArray([
        { ...EXTRA_QUESTIONS[0], extension: { ...EXTRA_QUESTIONS[0].extension, points: [] } }
      ]),
    /rubric points cannot be empty/
  );
  assert.throws(
    () => validateQuestionsArray([{ ...EXTRA_QUESTIONS[0], answer: 'Z' }]),
    /not one of choices/
  );
  const noConcept = { ...EXTRA_QUESTIONS[0] };
  delete noConcept.concept;
  assert.throws(() => validateQuestionsArray([noConcept]), /requires concept/);

  assert.equal(examCountdown('2027-01-10', '2027-04-20').days, 100);
  assert.match(examCountdown('2027-03-21', '2027-04-20').milestone, /30 days left/);
  assert.equal(examCountdown('2027-04-20', '2027-04-20').milestone, 'Exam Day — good luck!');
  assert.equal(examCountdown('2027-04-21', '2027-04-20').milestone, 'Exam completed — well done!');
  // HK 06:00 daily rollover: 2027-01-10T21:59:59Z is 2027-01-11 05:59:59+08:00 (still game day 2027-01-10)
  assert.equal(hkDay(Date.UTC(2027, 0, 10, 21, 59, 59) / 1000), '2027-01-10');
  assert.equal(hkDay(Date.UTC(2027, 0, 10, 22, 0, 0) / 1000), '2027-01-11');
});

test('02 Identity: 30+1 accounts, password change, nickname rules, static isolation', async () => {
  const env = createTempEnv();
  let nowSec = Math.floor(Date.UTC(2027, 0, 10, 4, 0, 0) / 1000);
  const db = openDatabase(env.dbPath);
  const accounts = await provisionClassroom(db, { now: nowSec });
  assert.equal(accounts.length, 31);
  const stuAccounts = accounts.filter((a) => a.role === 'student');
  assert.equal(stuAccounts.length, 30);
  for (const a of stuAccounts) {
    assert.match(a.username, /^student(0[1-9]|[12]\d|30)$/);
    assert.equal(a.password, a.username);
  }
  assert.throws(
    () => db.exec("INSERT INTO students(username,password_hash,display_name,role) VALUES('t2','x','T2','teacher')"),
    /UNIQUE/
  );

  const app = await buildApp({
    db,
    questionDbPath: env.qPath,
    now: () => nowSec,
    quiet: true
  });

  try {
    const s1Cred = accounts.find((a) => a.username === 'student01');
    const firstSess = await loginAs(app, s1Cred.username, s1Cred.password);

    // Must change password before accessing bootstrap full data or study
    const blocked = await app.inject({
      method: 'POST',
      url: '/api/v1/runs',
      headers: firstSess.headers(),
      payload: {}
    });
    assert.equal(blocked.statusCode, 403);
    assert.equal(blocked.json().error.code, 'MUST_CHANGE_PASSWORD');

    // Too short password rejected
    const shortPwd = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/password',
      headers: firstSess.headers(false),
      payload: { old: s1Cred.password, new: 'short123' }
    });
    assert.equal(shortPwd.statusCode, 422);

    const s1 = await loginAs(app, s1Cred.username, s1Cred.password, {
      newPassword: 'ChemistryLab2027!'
    });

    const boot = await app.inject({ method: 'GET', url: '/api/v1/bootstrap', headers: { cookie: s1.cookie } });
    assert.equal(boot.statusCode, 200);
    const bootJson = boot.json();
    assert.equal(bootJson.me.tokens, 0);
    assert.equal(bootJson.me.free_items_claimed, 0);
    assert.equal(bootJson.peers.length, 10);
    assert.equal(bootJson.peers.includes(bootJson.me.id), false);
    assert.equal(bootJson.peers.includes(bootJson.teacherId), false);
    assert.equal(bootJson.days, 100);

    // Nickname checks
    const badNick = await app.inject({
      method: 'PATCH',
      url: '/api/v1/me',
      headers: s1.headers(false),
      payload: { display_name: '化學老師2' }
    });
    assert.equal(badNick.statusCode, 422);

    const goodNick = await app.inject({
      method: 'PATCH',
      url: '/api/v1/me',
      headers: s1.headers(false),
      payload: { display_name: '  小晴_01  ' }
    });
    assert.equal(goodNick.statusCode, 200);
    assert.equal(goodNick.json().display_name, '小晴_01');

    // Static isolation: sensitive files never downloadable
    for (const secretPath of ['/data/questions_sample.json', '/config/catalog.json', '/server/schema.sql', '/class.sqlite']) {
      const r = await app.inject({ method: 'GET', url: secretPath });
      assert.equal(r.statusCode, 404);
    }

    // Experiment Video Theater endpoint + MP4 static serving
    const vidList = await app.inject({ method: 'GET', url: '/api/v1/videos', headers: { cookie: s1.cookie } });
    assert.equal(vidList.statusCode, 200);
    assert.ok(vidList.json().videos.length >= 4);
    const mp4Res = await app.inject({ method: 'GET', url: '/assets/videos/flame_test.mp4' });
    assert.equal(mp4Res.statusCode, 200);
    assert.ok(mp4Res.headers['content-type']?.includes('video/mp4'));
  } finally {
    await app.close();
    env.cleanup();
  }
});

test('03 Study: state machine, rewards, idempotency, extension rubric, and skills', async () => {
  // Direct rubric checks: 0, 49/50/79/80/100% + negation + digit boundary
  const pts = [['p1'], ['p2'], ['p3'], ['p4'], ['p5']];
  assert.equal(gradeExtension('', pts).percent, 0);
  assert.equal(gradeExtension('p1 p2', pts).token, 0); // 40%
  assert.equal(gradeExtension('p1 p2 p3', pts).token, 1); // 60%
  assert.equal(gradeExtension('p1 p2 p3 p4', pts).token, 2); // 80%
  assert.equal(gradeExtension('並非pH=3。pH=30。', [['pH=3']]).hits, 0);
  assert.equal(gradeExtension('體積變為十倍，濃度變為十分之一，pH=3', EXTRA_QUESTIONS[0].extension.points).percent, 60);

  const env = createTempEnv([EXTRA_QUESTIONS[0], EXTRA_QUESTIONS[1], EXTRA_QUESTIONS[3]]);
  let nowSec = 1_800_000_000;
  const db = openDatabase(env.dbPath);
  const accounts = await provisionClassroom(db, { now: nowSec, studentCount: 2 });
  const app = await buildApp({ db, questionDbPath: env.qPath, now: () => nowSec, quiet: true });

  try {
    const s1Cred = accounts.find((a) => a.username === 'student01');
    const s1 = await loginAs(app, s1Cred.username, s1Cred.password, { newPassword: 'StudentOnePass123!' });

    // Start run
    const r1 = await app.inject({ method: 'POST', url: '/api/v1/runs', headers: s1.headers(), payload: {} });
    assert.equal(r1.statusCode, 201);
    const run = r1.json();
    assert.equal(run.phase, 'main');
    assert.equal(run.answer, undefined);
    assert.equal(run.reference, undefined);

    // Wrong main -> concept
    const a1 = await app.inject({
      method: 'POST',
      url: `/api/v1/runs/${run.id}/answers`,
      headers: s1.headers(),
      payload: { rev: 0, stage: 'main', choice: 'A' }
    });
    assert.equal(a1.statusCode, 200);
    assert.equal(a1.json().correct, false);
    assert.equal(a1.json().phase, 'concept');

    // Stale rev rejected
    const stale = await app.inject({
      method: 'POST',
      url: `/api/v1/runs/${run.id}/answers`,
      headers: s1.headers(),
      payload: { rev: 0, stage: 'concept', choice: 'A' }
    });
    assert.equal(stale.statusCode, 409);

    // Wrong concept -> stays concept with hint
    const cAnswer = run.stem.includes('HCl') ? 'B' : 'A';
    const cWrong = cAnswer === 'A' ? 'B' : 'A';
    const a2 = await app.inject({
      method: 'POST',
      url: `/api/v1/runs/${run.id}/answers`,
      headers: s1.headers(),
      payload: { rev: 1, stage: 'concept', choice: cWrong }
    });
    assert.equal(a2.json().phase, 'concept');
    assert.ok(a2.json().hint);

    // Correct concept -> returns to main trial 2
    const a3 = await app.inject({
      method: 'POST',
      url: `/api/v1/runs/${run.id}/answers`,
      headers: s1.headers(),
      payload: { rev: 2, stage: 'concept', choice: cAnswer }
    });
    assert.equal(a3.json().phase, 'main');
    assert.equal(a3.json().trial, 2);

    // Correct main on trial 2 -> 3 tokens, 4 exp, done (no extension because trial > 1)
    const retryKey = randomUUID();
    const a4 = await app.inject({
      method: 'POST',
      url: `/api/v1/runs/${run.id}/answers`,
      headers: { ...s1.headers(false), 'idempotency-key': retryKey },
      payload: { rev: 3, stage: 'main', choice: 'B' }
    });
    assert.equal(a4.json().phase, 'done');
    assert.equal(a4.json().token, 3);
    assert.equal(a4.json().exp, 4);

    // Replay with same idempotency-key returns cached response without extra reward
    const replay = await app.inject({
      method: 'POST',
      url: `/api/v1/runs/${run.id}/answers`,
      headers: { ...s1.headers(false), 'idempotency-key': retryKey },
      payload: { rev: 3, stage: 'main', choice: 'B' }
    });
    assert.equal(replay.statusCode, 200);
    assert.equal(replay.json().token, 3);

    // Second question: buy hint skill, use it on main, answer 1st try -> extension!
    const buyHint = await app.inject({
      method: 'POST',
      url: '/api/v1/me/purchases',
      headers: s1.headers(),
      payload: { item_id: 'hint', variant_id: 'hint_1' }
    });
    assert.equal(buyHint.statusCode, 201);
    const hintInvId = buyHint.json().id;
    assert.equal(buyHint.json().tokens, 1);

    const r2 = await app.inject({ method: 'POST', url: '/api/v1/runs', headers: s1.headers(), payload: {} });
    const run2 = r2.json();
    const sk = await app.inject({
      method: 'POST',
      url: `/api/v1/runs/${run2.id}/skills`,
      headers: s1.headers(),
      payload: { inventoryId: hintInvId, rev: 0 }
    });
    assert.equal(sk.statusCode, 200);
    assert.ok(sk.json().hint);

    // Reusing consumed skill rejected
    const skReuse = await app.inject({
      method: 'POST',
      url: `/api/v1/runs/${run2.id}/skills`,
      headers: s1.headers(),
      payload: { inventoryId: hintInvId, rev: 0 }
    });
    assert.equal(skReuse.statusCode, 409);

    const firstRight = await app.inject({
      method: 'POST',
      url: `/api/v1/runs/${run2.id}/answers`,
      headers: s1.headers(),
      payload: { rev: 0, stage: 'main', choice: 'B' }
    });
    assert.equal(firstRight.json().phase, 'extension');
    assert.equal(firstRight.json().token, 4);

    const ext = await app.inject({
      method: 'POST',
      url: `/api/v1/runs/${run2.id}/extension`,
      headers: s1.headers(),
      payload: { rev: 1, text: '' }
    });
    assert.equal(ext.statusCode, 200);
    assert.equal(ext.json().percent, 0);
    assert.ok(ext.json().reference);
  } finally {
    await app.close();
    env.cleanup();
  }
});

test('04-07 Shop concurrency, layout validation, visits, checkins, sims, quests, and backup/restore', async () => {
  const env = createTempEnv();
  // 2027-01-10 05:59:00 HKT = 2027-01-09 21:59:00 UTC (1 min before 06:00 HKT reset)
  let nowSec = Math.floor(Date.UTC(2027, 0, 9, 21, 59, 0) / 1000);
  const db = openDatabase(env.dbPath);
  const accounts = await provisionClassroom(db, { now: nowSec, studentCount: 5 });
  const app = await buildApp({ db, questionDbPath: env.qPath, now: () => nowSec, quiet: true });

  try {
    const s1Cred = accounts.find((a) => a.username === 'student01');
    const s2Cred = accounts.find((a) => a.username === 'student02');
    const tCred = accounts.find((a) => a.username === 'teacher');

    const s1 = await loginAs(app, s1Cred.username, s1Cred.password, { newPassword: 'StudentOnePass123!' });
    const s2 = await loginAs(app, s2Cred.username, s2Cred.password, { newPassword: 'StudentTwoPass123!' });
    const teacher = await loginAs(app, tCred.username, tCred.password, { newPassword: 'TeacherPass2027!' });

    // 10 concurrent free claims on f02 -> exactly 1 succeeds (no repeat free claims)
    const freeResults = await Promise.all(
      Array.from({ length: 10 }, () =>
        app.inject({
          method: 'POST',
          url: '/api/v1/me/free',
          headers: s1.headers(),
          payload: { item_id: 'f02', variant_id: 'f02_1' }
        })
      )
    );
    const okCount = freeResults.filter((r) => r.statusCode === 201).length;
    const limitCount = freeResults.filter((r) => r.statusCode === 409).length;
    assert.equal(okCount, 1);
    assert.equal(limitCount, 9);
    const secondFree = await app.inject({ method: 'POST', url: '/api/v1/me/free', headers: s1.headers(), payload: { item_id: 'filter_set', variant_id: 'filter_set_1' } });
    assert.equal(secondFree.statusCode, 201);
    const thirdFree = await app.inject({ method: 'POST', url: '/api/v1/me/free', headers: s1.headers(), payload: { item_id: 'f02', variant_id: 'f02_1' } });
    assert.equal(thirdFree.statusCode, 409);

    // Check-in + sim across HK midnight (23:59 -> 00:01 still cooldown!)
    const chk1 = await app.inject({ method: 'POST', url: '/api/v1/me/checkins', headers: s1.headers(), payload: {} });
    assert.equal(chk1.statusCode, 201);
    assert.equal(chk1.json().streak, 1);

    const lab1 = (await app.inject({ method: 'GET', url: '/api/v1/me/lab', headers: { cookie: s1.cookie } })).json();
    const benchInvId = lab1.placements[0].id;
    const tapInvId = lab1.placements.find((p) => p.item_id === 'tap')?.id;
    assert.ok(tapInvId, 'Default seeded washing tap must be placed in every new lab');

    // Invalid placement: block entrance (9,9)
    const badEntrance = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/lab',
      headers: s1.headers(),
      payload: {
        revision: lab1.revision,
        theme_id: null,
        placements: [{ id: benchInvId, item_id: 'bench', variant_id: 'bench_1', x: 8, z: 9, rotation: 0 }]
      }
    });
    assert.equal(badEntrance.statusCode, 422);

    // Valid rotation 90 -> w=1, d=2 + shell_style persistence
    const goodRot = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/lab',
      headers: s1.headers(),
      payload: {
        revision: lab1.revision,
        theme_id: null,
        shell_style: {
          wallStyle: 'mint_tile',
          floorStyle: 'checkered_tile',
          wallArt: 'neon_molecules',
          rugStyle: 'sky_cloud'
        },
        placements: [{ id: benchInvId, item_id: 'bench', variant_id: 'bench_1', x: 3, z: 2, rotation: 90, w: 1, d: 2 }]
      }
    });
    assert.equal(goodRot.statusCode, 200);
    assert.equal(goodRot.json().revision, 1);

    // Place an already-claimed 1x1 f02 prop onto bench surface layer
    const invBefore = await app.inject({ method: 'GET', url: '/api/v1/me/inventory', headers: { cookie: s1.cookie } });
    const propInvId = invBefore.json().items.find((i) => i.item_id === 'f02').id;
    const surfaceSave = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/lab',
      headers: s1.headers(),
      payload: {
        revision: 1,
        theme_id: null,
        placements: [
          { id: benchInvId, item_id: 'bench', variant_id: 'bench_1', x: 3, z: 2, rotation: 90, w: 1, d: 2 },
          { id: propInvId, item_id: 'f02', variant_id: 'f02_1', x: 3, z: 2, rotation: 0, w: 1, d: 1, layer: 'surface', hostId: benchInvId }
        ]
      }
    });
    assert.equal(surfaceSave.statusCode, 200);
    assert.equal(surfaceSave.json().revision, 2);

    const labAfter = await app.inject({ method: 'GET', url: '/api/v1/me/lab', headers: { cookie: s1.cookie } });
    assert.equal(labAfter.statusCode, 200);
    assert.equal(labAfter.json().shell_style.wallStyle, 'mint_tile');
    assert.equal(labAfter.json().placements.find((p) => p.id === propInvId)?.layer, 'surface');

    // Freeform continuous non-grid coordinates + 15-degree rotation + starterStyle persistence
    const freeformSave = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/lab',
      headers: s1.headers(),
      payload: {
        revision: 2,
        theme_id: null,
        shell_style: {
          starterStyle: 'apothecary',
          styleChosen: true,
          wallStyle: 'vintage_brick',
          floorStyle: 'warm_oak',
          wallArt: 'periodic_classic',
          rugStyle: 'peach_woven'
        },
        placements: [
          { id: benchInvId, item_id: 'bench', variant_id: 'bench_1', x: 2.64, z: 2.38, rotation: 15, w: 2, d: 1 },
          { id: tapInvId, item_id: 'tap', variant_id: 'tap_1', x: 7.45, z: 1.15, rotation: 45, w: 1, d: 1 },
          { id: propInvId, item_id: 'f02', variant_id: 'f02_1', x: 5.15, z: 2.45, rotation: 30, w: 1, d: 1 }
        ]
      }
    });
    assert.equal(freeformSave.statusCode, 200);
    const freeLab = (await app.inject({ method: 'GET', url: '/api/v1/me/lab', headers: { cookie: s1.cookie } })).json();
    assert.equal(freeLab.shell_style.starterStyle, 'apothecary');
    assert.equal(freeLab.shell_style.styleChosen, true);
    assert.equal(freeLab.placements[0].x, 2.64);
    assert.equal(freeLab.placements[0].rotation, 15);
    assert.equal(freeLab.placements.find((p) => p.item_id === 'tap')?.x, 7.45);
    assert.equal(freeLab.placements.find((p) => p.item_id === 'tap')?.rotation, 45);

    // Overlapping freeform OBBs must reject with 422 TILE_COLLISION
    const overlapBad = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/lab',
      headers: s1.headers(),
      payload: {
        revision: 3,
        theme_id: null,
        placements: [
          { id: benchInvId, item_id: 'bench', variant_id: 'bench_1', x: 2.64, z: 2.38, rotation: 15, w: 2, d: 1 },
          { id: propInvId, item_id: 'f02', variant_id: 'f02_1', x: 3.10, z: 2.40, rotation: 0, w: 1, d: 1 }
        ]
      }
    });
    assert.equal(overlapBad.statusCode, 422);
    assert.equal(overlapBad.json().error.code, 'TILE_COLLISION');

    // Simulation at 23:59 HKT
    const simStart = await app.inject({
      method: 'POST',
      url: '/api/v1/simulations',
      headers: s1.headers(),
      payload: { inventoryId: benchInvId }
    });
    assert.equal(simStart.statusCode, 201);
    const simTask = simStart.json();
    const answerMap = { 'Na⁺': 'Golden Yellow', 'K⁺': 'Lilac', 'Ca²⁺': 'Brick Red' };
    const simSubmit = await app.inject({
      method: 'POST',
      url: `/api/v1/simulations/${simTask.id}/submit`,
      headers: s1.headers(),
      payload: { choice: answerMap[simTask.ion] }
    });
    assert.equal(simSubmit.statusCode, 200);
    assert.equal(simSubmit.json().passed, true);

    // Advance 2 minutes -> 2027-01-11 00:01 HKT: new day checkin works, sim still in 600s cooldown!
    nowSec += 120;
    const chk2 = await app.inject({ method: 'POST', url: '/api/v1/me/checkins', headers: s1.headers(), payload: {} });
    assert.equal(chk2.statusCode, 201);
    assert.equal(chk2.json().streak, 2);

    const simBlocked = await app.inject({
      method: 'POST',
      url: '/api/v1/simulations',
      headers: s1.headers(),
      payload: { inventoryId: benchInvId }
    });
    assert.equal(simBlocked.statusCode, 429);
    assert.ok(simBlocked.json().error.retryAfter > 400);

    // Teacher creates accuracy quest & student can't create quest
    const stuQuestAttempt = await app.inject({
      method: 'POST',
      url: '/api/v1/teacher/quests',
      headers: s1.headers(),
      payload: {
        title: 'Hack',
        kind: 'solve',
        target: 1,
        min_n: 1,
        starts: nowSec - 10,
        ends: nowSec + 100,
        claim_until: nowSec + 200,
        reward: 50
      }
    });
    assert.equal(stuQuestAttempt.statusCode, 403);

    const tQuest = await app.inject({
      method: 'POST',
      url: '/api/v1/teacher/quests',
      headers: teacher.headers(),
      payload: {
        title: '每日簽到挑戰',
        kind: 'streak',
        target: 2,
        min_n: 1,
        starts: nowSec - 86400,
        ends: nowSec + 3600,
        claim_until: nowSec + 7200,
        reward: 15
      }
    });
    assert.equal(tQuest.statusCode, 201);
    const questId = tQuest.json().id;

    const claim1 = await app.inject({
      method: 'POST',
      url: `/api/v1/quests/${questId}/claim`,
      headers: s1.headers(),
      payload: {}
    });
    assert.equal(claim1.statusCode, 200);
    assert.equal(claim1.json().token, 15);

    const claim2 = await app.inject({
      method: 'POST',
      url: `/api/v1/quests/${questId}/claim`,
      headers: s1.headers(),
      payload: {}
    });
    assert.equal(claim2.statusCode, 409);

    // Purchase wear a1_1 (10 tokens) and equip Face slot
    const buyWear = await app.inject({
      method: 'POST',
      url: '/api/v1/me/purchases',
      headers: s1.headers(),
      payload: { item_id: 'a1', variant_id: 'a1_1' }
    });
    assert.equal(buyWear.statusCode, 201);
    const wearId = buyWear.json().id;

    const dupWear = await app.inject({
      method: 'POST',
      url: '/api/v1/me/purchases',
      headers: s1.headers(),
      payload: { item_id: 'a1', variant_id: 'a1_1' }
    });
    assert.equal(dupWear.statusCode, 409);

    const eq = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/avatar',
      headers: s1.headers(),
      payload: { avatar_rev: 0, avatar: { Face: wearId, hairStyle: 'bun', hairColor: 'matcha' } }
    });
    assert.equal(eq.statusCode, 200);

    // Visit s1 as s2, like, and answer visit challenge
    const s1Boot = (await app.inject({ method: 'GET', url: '/api/v1/bootstrap', headers: { cookie: s1.cookie } })).json();
    const visitRes = await app.inject({
      method: 'POST',
      url: '/api/v1/visits',
      headers: s2.headers(),
      payload: { hostId: s1Boot.me.id }
    });
    assert.equal(visitRes.statusCode, 201);
    const visit = visitRes.json();
    assert.equal(visit.host.avatar.Face, 'a1_1');
    assert.equal(visit.host.avatar.hairStyle, 'bun');
    assert.equal(visit.host.avatar.hairColor, 'matcha');
    assert.equal(visit.lab.shell_style.wallStyle, 'vintage_brick');
    assert.equal(visit.lab.shell_style.starterStyle, 'apothecary');

    const likeRes = await app.inject({
      method: 'PUT',
      url: `/api/v1/visits/${visit.id}/like`,
      headers: s2.headers(),
      payload: { liked: true }
    });
    assert.equal(likeRes.json().liked, true);

    const chRes = await app.inject({
      method: 'POST',
      url: `/api/v1/visits/${visit.id}/challenge`,
      headers: s2.headers(),
      payload: {}
    });
    assert.equal(chRes.statusCode, 201);
    const ch = chRes.json();

    const chAns = await app.inject({
      method: 'POST',
      url: `/api/v1/runs/${ch.id}/answers`,
      headers: s2.headers(),
      payload: { rev: 0, stage: 'visit', choice: 'B' }
    });
    assert.equal(chAns.statusCode, 200);
    assert.equal(chAns.json().exp, 14);
    assert.equal(chAns.json().token, 8);

    const visitors = (await app.inject({ method: 'GET', url: '/api/v1/me/visitors', headers: { cookie: s1.cookie } })).json();
    assert.equal(visitors.rows.length, 1);
    assert.equal(visitors.rows[0].liked, true);
    assert.equal(visitors.rows[0].challenge_done, true);

    // Backup & Restore verification
    const backupDir = join(env.dir, 'backups');
    const bkp = await runBackup({ dbPath: env.dbPath, questionDbPath: env.qPath, backupDir });
    const restoredPath = join(env.dir, 'restored', 'class.sqlite');
    const check = restoreAndVerify({ backupFile: bkp.snapDb, targetDbPath: restoredPath });
    assert.equal(check.ok, true);
    assert.equal(check.studentCount, 6);
  } finally {
    await app.close();
    env.cleanup();
  }
});

test('08 Edge cases: 7-day checkin wrap, 4+ main retries = 1 token, expired sim, 4th visit 0 EXP, accuracy quest & __Host-lab cookie', async () => {
  const env = createTempEnv();
  // Start 2027-01-01 12:00 HKT (04:00 UTC)
  let nowSec = Math.floor(Date.UTC(2027, 0, 1, 4, 0, 0) / 1000);
  const db = openDatabase(env.dbPath);
  const accounts = await provisionClassroom(db, { now: nowSec, studentCount: 6 });
  const app = await buildApp({ db, questionDbPath: env.qPath, now: () => nowSec, quiet: true });

  try {
    const s1Cred = accounts.find((a) => a.username === 'student01');
    const tCred = accounts.find((a) => a.username === 'teacher');

    // HTTPS proxy header triggers __Host-lab cookie with Secure;HttpOnly;SameSite=Lax
    const httpsLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/sessions',
      headers: {
        origin: 'https://chemlab.local',
        'x-forwarded-proto': 'https',
        'x-forwarded-host': 'chemlab.local'
      },
      payload: { username: s1Cred.username, password: s1Cred.password }
    });
    assert.equal(httpsLogin.statusCode, 201);
    const setCookie = String(httpsLogin.headers['set-cookie']);
    assert.match(setCookie, /__Host-lab=/);
    assert.match(setCookie, /Secure/);
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /SameSite=Lax/);

    let s1 = await loginAs(app, s1Cred.username, s1Cred.password, { newPassword: 'StudentOnePass123!' });
    const teacher = await loginAs(app, tCred.username, tCred.password, { newPassword: 'TeacherPass2027!' });

    // 7-day checkin streak -> day 7 gives hint gift, day 8 wraps to tier 1, skip day 10 resets to 1
    let lastGift = null;
    for (let day = 1; day <= 8; day++) {
      if (day > 1) {
        s1 = await loginAs(app, s1Cred.username, 'StudentOnePass123!');
      }
      const r = await app.inject({ method: 'POST', url: '/api/v1/me/checkins', headers: s1.headers(), payload: {} });
      assert.equal(r.statusCode, 201);
      assert.equal(r.json().streak, day);
      if (day === 7) lastGift = r.json().gift;
      if (day === 8) assert.equal(r.json().token, 1);
      nowSec += 86400;
    }
    assert.equal(lastGift, 'hint');
    // Skip a day -> resets streak to 1
    nowSec += 86400;
    s1 = await loginAs(app, s1Cred.username, 'StudentOnePass123!');
    const resetChk = await app.inject({ method: 'POST', url: '/api/v1/me/checkins', headers: s1.headers(), payload: {} });
    assert.equal(resetChk.json().streak, 1);

    // 4+ main wrong retries -> final correct pays only 1 token, 2 exp
    const runRes = await app.inject({ method: 'POST', url: '/api/v1/runs', headers: s1.headers(), payload: {} });
    let run = runRes.json();
    const isHCl = run.stem.includes('HCl');
    const isIndicator = run.stem.includes('指標');
    const cAns = isHCl ? 'B' : isIndicator ? 'A' : 'B';
    for (let attempt = 1; attempt <= 4; attempt++) {
      const wMain = await app.inject({
        method: 'POST',
        url: `/api/v1/runs/${run.id}/answers`,
        headers: s1.headers(),
        payload: { rev: run.rev, stage: 'main', choice: 'C' }
      });
      assert.equal(wMain.statusCode, 200, JSON.stringify({ attempt, run, body: wMain.json() }));
      assert.equal(wMain.json().phase, 'concept');
      const rConcept = await app.inject({
        method: 'POST',
        url: `/api/v1/runs/${run.id}/answers`,
        headers: s1.headers(),
        payload: { rev: wMain.json().rev, stage: 'concept', choice: cAns }
      });
      assert.equal(rConcept.statusCode, 200, JSON.stringify({ attempt, body: rConcept.json() }));
      assert.equal(rConcept.json().phase, 'main');
      run = { ...run, rev: rConcept.json().rev };
    }
    const mAns = isHCl || isIndicator ? 'B' : 'D';
    const finalMain = await app.inject({
      method: 'POST',
      url: `/api/v1/runs/${run.id}/answers`,
      headers: s1.headers(),
      payload: { rev: run.rev, stage: 'main', choice: mAns }
    });
    assert.equal(finalMain.json().token, 1);
    assert.equal(finalMain.json().exp, 2);

    // Expired simulation rejected with 409
    const lab = (await app.inject({ method: 'GET', url: '/api/v1/me/lab', headers: { cookie: s1.cookie } })).json();
    const simStart = await app.inject({
      method: 'POST',
      url: '/api/v1/simulations',
      headers: s1.headers(),
      payload: { inventoryId: lab.placements[0].id }
    });
    assert.equal(simStart.statusCode, 201);
    nowSec += 125;
    const simExp = await app.inject({
      method: 'POST',
      url: `/api/v1/simulations/${simStart.json().id}/submit`,
      headers: s1.headers(),
      payload: { choice: simStart.json().options[0] }
    });
    assert.equal(simExp.statusCode, 409);
    assert.equal(simExp.json().error.code, 'SIM_EXPIRED');

    // Visit 4 distinct hosts on same HK day -> 4th gives 0 EXP
    const classList = (await app.inject({ method: 'GET', url: '/api/v1/class', headers: { cookie: s1.cookie } })).json();
    const s1Boot = (await app.inject({ method: 'GET', url: '/api/v1/bootstrap', headers: { cookie: s1.cookie } })).json();
    const hostIds = classList.members.filter((m) => m.id !== s1Boot.me.id && m.role === 'student').slice(0, 4).map((m) => m.id);
    const visitExps = [];
    for (const hid of hostIds) {
      const v = (await app.inject({ method: 'POST', url: '/api/v1/visits', headers: s1.headers(), payload: { hostId: hid } })).json();
      const ch = (await app.inject({ method: 'POST', url: `/api/v1/visits/${v.id}/challenge`, headers: s1.headers(), payload: {} })).json();
      const ans = (await app.inject({
        method: 'POST',
        url: `/api/v1/runs/${ch.id}/answers`,
        headers: s1.headers(),
        payload: { rev: 0, stage: 'visit', choice: 'B' }
      })).json();
      visitExps.push(ans.exp);
    }
    assert.deepEqual(visitExps, [14, 14, 14, 0]);

    // Accuracy quest: cannot claim before ends, eligible after ends if trial=1 accuracy >= target & >= min_n
    const freshTeacher = await loginAs(app, tCred.username, 'TeacherPass2027!');
    const qStart = nowSec - 3600;
    const qEnd = nowSec + 100;
    const accQuest = await app.inject({
      method: 'POST',
      url: '/api/v1/teacher/quests',
      headers: freshTeacher.headers(),
      payload: {
        title: '酸與鹼精準挑戰',
        kind: 'accuracy',
        unit: '酸與鹼',
        target: 50,
        min_n: 1,
        starts: qStart,
        ends: qEnd,
        claim_until: qEnd + 3600,
        reward: 20
      }
    });
    assert.equal(accQuest.statusCode, 201);
    const accId = accQuest.json().id;
    // Solve remaining main questions cleanly
    for (let i = 0; i < 2; i++) {
      const nr = await app.inject({ method: 'POST', url: '/api/v1/runs', headers: s1.headers(), payload: {} });
      const nq = nr.json();
      if (nq.phase === 'main') {
        const right = nq.stem.includes('HCl') || nq.stem.includes('指標') ? 'B' : 'D';
        const ansRes = await app.inject({
          method: 'POST',
          url: `/api/v1/runs/${nq.id}/answers`,
          headers: s1.headers(),
          payload: { rev: 0, stage: 'main', choice: right }
        });
        if (ansRes.json().phase === 'extension') {
          await app.inject({
            method: 'POST',
            url: `/api/v1/runs/${nq.id}/extension`,
            headers: s1.headers(),
            payload: { rev: ansRes.json().rev, text: '' }
          });
        }
      }
    }
    // Before qEnd -> cannot claim accuracy quest
    const earlyClaim = await app.inject({
      method: 'POST',
      url: `/api/v1/quests/${accId}/claim`,
      headers: s1.headers(),
      payload: {}
    });
    assert.equal(earlyClaim.statusCode, 409);

    // After qEnd -> claim succeeds!
    nowSec = qEnd + 10;
    const qList = (await app.inject({ method: 'GET', url: '/api/v1/quests', headers: { cookie: s1.cookie } })).json();
    const afterClaim = await app.inject({
      method: 'POST',
      url: `/api/v1/quests/${accId}/claim`,
      headers: s1.headers(),
      payload: {}
    });
    assert.equal(afterClaim.statusCode, 200, JSON.stringify({ body: afterClaim.json(), qList }));
    assert.equal(afterClaim.json().token, 20);
  } finally {
    await app.close();
    env.cleanup();
  }
});

test('09 Config overrides & validate-questions dry-run CLI', async () => {
  const sampleCheck = dryRunValidateQuestions(join(process.cwd(), 'data/questions_sample.json'));
  assert.equal(sampleCheck.ok, true);
  assert.equal(sampleCheck.summary.total, 51);
  assert.equal(sampleCheck.summary.mainCount, 1);
  assert.equal(sampleCheck.summary.visitCount, 6);

  // English extension grading: decimals preserved, English negation rejected, negative-phrased rubric matched
  const sampleBank = JSON.parse(
    (await import('node:fs')).readFileSync(join(process.cwd(), 'data/questions_sample.json'), 'utf8')
  );
  const engPoints = sampleBank[0].extension.points;
  const engGood = gradeExtension(
    'Volume increases tenfold. Moles of H+ do not change, so concentration is 0.001 mol dm-3 and pH = 3.',
    engPoints
  );
  assert.equal(engGood.hits, 4);
  assert.equal(engGood.token, 2);
  const engNegated = gradeExtension('pH is not 3 and pH = 30. Volume increases tenfold.', engPoints);
  assert.equal(engNegated.hits, 1); // only volume increases tenfold

  const env = createTempEnv([{ ...EXTRA_QUESTIONS[0], extension: { ...EXTRA_QUESTIONS[0].extension, points: [] } }]);
  try {
    const badCheck = dryRunValidateQuestions(env.qPath);
    assert.equal(badCheck.ok, false);
    assert.ok(badCheck.errors.some((e) => e.includes('rubric points cannot be empty')));

    const prevExam = process.env.EXAM_DATE;
    process.env.EXAM_DATE = '2028-04-15';
    const app = await buildApp({ db: openDatabase(':memory:'), skipQuestionImport: true, quiet: true });
    try {
      assert.equal(app.examDate, '2028-04-15');
      const accounts = await provisionClassroom(app.db, { studentCount: 2 });
      const tCred = accounts.find((a) => a.username === 'teacher');
      const sCred = accounts.find((a) => a.username === 'student01');
      const tSess = await loginAs(app, tCred.username, tCred.password, { newPassword: 'TeacherPass2028!' });
      const sSess = await loginAs(app, sCred.username, sCred.password, { newPassword: 'StudentPass2028!' });

      const stuDenied = await app.inject({
        method: 'GET',
        url: '/api/v1/teacher/overview',
        headers: { cookie: sSess.cookie }
      });
      assert.equal(stuDenied.statusCode, 403);

      const ov = await app.inject({
        method: 'GET',
        url: '/api/v1/teacher/overview',
        headers: { cookie: tSess.cookie }
      });
      assert.equal(ov.statusCode, 200);
      assert.equal(ov.json().summary.totalStudents, 2);
      assert.equal(ov.json().students.length, 2);
    } finally {
      await app.close();
      if (prevExam === undefined) delete process.env.EXAM_DATE;
      else process.env.EXAM_DATE = prevExam;
    }
  } finally {
    env.cleanup();
  }
});

test('10 CSRF bootstrap cookie sync recovers Visits and Simulations without CSRF_INVALID', async () => {
  const env = createTempEnv(EXTRA_QUESTIONS);
  const db = openDatabase(':memory:');
  const app = await buildApp({ db, questionDbPath: env.qPath, now: () => 1_750_000_000, quiet: true });
  try {
    const accounts = await provisionClassroom(db, { studentCount: 3 });
    const s1Cred = accounts.find((a) => a.username === 'student01');
    const s2Cred = accounts.find((a) => a.username === 'student02');
    const s1 = await loginAs(app, s1Cred.username, s1Cred.password, { newPassword: 'StudentOneCsrf2027!' });
    await loginAs(app, s2Cred.username, s2Cred.password, { newPassword: 'StudentTwoCsrf2027!' });

    // Simulate browser tab with session cookie only (no CSRF header or lab_csrf cookie yet)
    const sessionOnlyCookie = s1.cookie
      .split(';')
      .map((c) => c.trim())
      .filter((c) => !c.startsWith('lab_csrf='))
      .join('; ');
    const bootRes = await app.inject({
      method: 'GET',
      url: '/api/v1/bootstrap',
      headers: { cookie: sessionOnlyCookie }
    });
    assert.equal(bootRes.statusCode, 200);
    const bootBody = bootRes.json();
    assert.ok(bootBody.csrf && bootBody.csrf.length >= 16);
    const bootCookies = String(bootRes.headers['set-cookie']);
    assert.match(bootCookies, /lab_csrf=/);
    assert.match(bootCookies, /SameSite=Lax/);

    // Subsequent Visit and Simulation calls succeed using restored bootstrap CSRF token
    const visitRes = await app.inject({
      method: 'POST',
      url: '/api/v1/visits',
      headers: {
        cookie: s1.cookie,
        'x-csrf-token': bootBody.csrf,
        'idempotency-key': '11111111-1111-4111-8111-111111111111'
      },
      payload: { hostId: bootBody.peers[0] }
    });
    assert.equal(visitRes.statusCode, 201);

    const invRes = await app.inject({
      method: 'GET',
      url: '/api/v1/me/inventory',
      headers: { cookie: s1.cookie }
    });
    const bench = invRes.json().items.find((i) => i.item_id === 'bench');
    const simRes = await app.inject({
      method: 'POST',
      url: '/api/v1/simulations',
      headers: {
        cookie: s1.cookie,
        'x-csrf-token': bootBody.csrf,
        'idempotency-key': '22222222-2222-4222-8222-222222222222'
      },
      payload: { inventoryId: bench.id }
    });
    assert.equal(simRes.statusCode, 201);
  } finally {
    await app.close();
    env.cleanup();
  }
});
