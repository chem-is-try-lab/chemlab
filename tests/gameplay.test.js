import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { openDatabase } from '../server/db.js';
import { buildApp } from '../server/main.js';
import { provisionClassroom } from '../server/scripts/provision.js';
import { computeLevel, creditStudent } from '../server/services/transactions.js';
import { getMaxBenchesForLevel, EXTRA_BENCH_TIERS, EXPERIMENTS, TAP_WASH_SPECS } from '../config/gameConfig.js';

function parseCookies(res) {
  const raw = res.headers['set-cookie'];
  if (!raw) return '';
  const arr = Array.isArray(raw) ? raw : [raw];
  return arr.map((s) => s.split(';')[0]).join('; ');
}

async function loginAndActivate(app, username, initPwd, newPwd) {
  const r = await app.inject({ method: 'POST', url: '/api/v1/sessions', payload: { username, password: initPwd } });
  assert.equal(r.statusCode, 201);
  const cookie = parseCookies(r);
  const csrf = r.json().csrf;
  const h = () => ({ cookie, 'x-csrf-token': csrf, 'idempotency-key': randomUUID() });
  if (r.json().mustChange) {
    const ch = await app.inject({ method: 'PUT', url: '/api/v1/me/password', headers: h(), payload: { old: initPwd, new: newPwd } });
    assert.equal(ch.statusCode, 200);
    const r2 = await app.inject({ method: 'POST', url: '/api/v1/sessions', payload: { username, password: newPwd } });
    assert.equal(r2.statusCode, 201);
    const c2 = parseCookies(r2);
    const csrf2 = r2.json().csrf;
    return { cookie: c2, csrf: csrf2, headers: () => ({ cookie: c2, 'x-csrf-token': csrf2, 'idempotency-key': randomUUID() }) };
  }
  return { cookie, csrf, headers: h };
}

test('Game Rules: Lv.1-20 progression, bench unlocks, 15 experiments, cupboard, 6h->2h wash, visits, teacher hard Q, basic 5/day', async () => {
  // Pure rule checks
  assert.equal(computeLevel(0), 1);
  assert.equal(computeLevel(270), 2);
  assert.equal(computeLevel(53260), 50);
  assert.equal(computeLevel(99999), 50);
  assert.deepEqual([1, 2, 3, 9, 10, 19, 20, 32, 44].map(getMaxBenchesForLevel), [1, 1, 2, 2, 3, 3, 4, 5, 6]);
  assert.equal(EXPERIMENTS.length, 15);
  assert.equal(EXPERIMENTS.filter((e) => e.tier === 'simple').length, 5);
  assert.equal(EXPERIMENTS.filter((e) => e.tier === 'moderate').length, 5);
  assert.equal(EXPERIMENTS.filter((e) => e.tier === 'advanced').length, 5);
  assert.equal(TAP_WASH_SPECS.tap.hours, 6);
  assert.equal(TAP_WASH_SPECS.tap.slots, 2);
  assert.equal(TAP_WASH_SPECS.tap_crystal.hours, 2);
  assert.equal(TAP_WASH_SPECS.tap_crystal.slots, 6);

  const dir = mkdtempSync(join(tmpdir(), 'chemlab-rules-'));
  const dbPath = join(dir, 'class.sqlite');
  const qPath = join(dir, 'questions.json');
  writeFileSync(qPath, readFileSync('data/questions_sample.json', 'utf8'));

  let nowSec = Math.floor(Date.UTC(2027, 2, 1, 2, 0, 0) / 1000); // 10:00 HKT
  const db = openDatabase(dbPath);
  const accounts = await provisionClassroom(db, { now: nowSec, studentCount: 6 });
  const teacherCred = accounts.find((a) => a.role === 'teacher');

  const app = await buildApp({
    db,
    questionDbPath: qPath,
    now: () => nowSec,
    quiet: true
  });

  try {
    let s1 = await loginAndActivate(app, 's01', 'student', 'Pass01!');
    let s2 = await loginAndActivate(app, 's02', 'student', 'Pass02!');
    let s3 = await loginAndActivate(app, 's03', 'student', 'Pass03!');
    let s4 = await loginAndActivate(app, 's04', 'student', 'Pass04!');
    let s5 = await loginAndActivate(app, 's05', 'student', 'Pass05!');

    // 1. Starter pack & default cupboard placement + claim 2 free apparatus (f02 + filter_set)
    const lab1 = (await app.inject({ method: 'GET', url: '/api/v1/me/lab', headers: { cookie: s1.cookie } })).json();
    assert.ok(lab1.placements.some((p) => p.item_id === 'bench'));
    assert.ok(lab1.placements.some((p) => p.item_id === 'tap'));
    assert.ok(lab1.placements.some((p) => p.item_id === 'cupboard'), 'Default cupboard must be placed');

    for (const [uname, hdrs] of [['s01', s1], ['s02', s2], ['s03', s3], ['s04', s4], ['s05', s5]]) {
      const cf1 = await app.inject({ method: 'POST', url: '/api/v1/me/free', headers: hdrs.headers(), payload: { item_id: 'f02', variant_id: 'f02_1' } });
      assert.equal(cf1.statusCode, 201, `f02 free claim failed for ${uname}`);
      const cf2 = await app.inject({ method: 'POST', url: '/api/v1/me/free', headers: hdrs.headers(), payload: { item_id: 'filter_set', variant_id: 'filter_set_1' } });
      assert.equal(cf2.statusCode, 201, `filter_set free claim failed for ${uname}`);
      const sRowId = db.prepare('SELECT id FROM students WHERE username = ?').get(uname).id;
      creditStudent(db, sRowId, `test:seed_buy:${uname}`, 20, 0, nowSec);
      const buyF06 = await app.inject({ method: 'POST', url: '/api/v1/me/purchases', headers: hdrs.headers(), payload: { item_id: 'f06', variant_id: 'f06_1' } });
      assert.equal(buyF06.statusCode, 201, `f06 purchase failed for ${uname}`);
    }

    // Buying a repeat copy of a free-claimable item with CHEM coins succeeds
    const buyRepeat = await app.inject({ method: 'POST', url: '/api/v1/me/purchases', headers: s1.headers(), payload: { item_id: 'f02', variant_id: 'f02_1' } });
    assert.equal(buyRepeat.statusCode, 201);

    const ls1 = (await app.inject({ method: 'GET', url: '/api/v1/me/lab-state', headers: { cookie: s1.cookie } })).json();
    assert.equal(ls1.materials.mat_distilled, 4);
    assert.equal(ls1.materials.mat_salt_mix, 4);
    assert.equal(ls1.materials.mat_indicator, 2);
    assert.ok(ls1.apparatus.some((a) => a.item_id === 'f06' && a.state === 'clean'));
    assert.ok(ls1.apparatus.some((a) => a.item_id === 'filter_set' && a.state === 'clean'));

    // 2. Daily Check-In Gift Box grants raw materials + mol + EXP
    const chk = await app.inject({ method: 'POST', url: '/api/v1/me/checkins', headers: s1.headers(), payload: {} });
    assert.equal(chk.statusCode, 201);
    assert.ok(chk.json().materialsGranted.mat_distilled >= 1);

    // 3. Start Simple 12h Flame Test on clear starter bench
    const benchInvId = lab1.placements.find((p) => p.item_id === 'bench').id;
    const startRes = await app.inject({
      method: 'POST',
      url: '/api/v1/experiments/start',
      headers: s1.headers(),
      payload: { benchInvId, expId: 'flame_test' }
    });
    assert.equal(startRes.statusCode, 201);
    const expId = startRes.json().id;
    assert.equal(startRes.json().ready_at - startRes.json().started_at, 12 * 3600);

    // Verify apparatus locked in_use and materials deducted
    const lsRunning = (await app.inject({ method: 'GET', url: '/api/v1/me/lab-state', headers: { cookie: s1.cookie } })).json();
    assert.equal(lsRunning.apparatus.find((a) => a.item_id === 'f06').state, 'in_use');
    assert.equal(lsRunning.materials.mat_salt_mix, 4 + chk.json().materialsGranted.mat_salt_mix - 1);

    // Cannot collect before 12h
    const earlyCol = await app.inject({ method: 'POST', url: `/api/v1/experiments/${expId}/collect`, headers: s1.headers(), payload: {} });
    assert.equal(earlyCol.statusCode, 409);
    assert.equal(earlyCol.json().error.code, 'EXPERIMENT_NOT_READY');

    // 4. Classmate s2 visits s1 & assists bench (wrong -> hint -> retry correct = diminishing reward)
    const s1Id = (await app.inject({ method: 'GET', url: '/api/v1/bootstrap', headers: { cookie: s1.cookie } })).json().me.id;
    const visitS2 = (await app.inject({ method: 'POST', url: '/api/v1/visits', headers: s2.headers(), payload: { hostId: s1Id } })).json();
    assert.equal(visitS2.lab.experiments.length, 1);

    const assist2 = (await app.inject({
      method: 'POST',
      url: `/api/v1/visits/${visitS2.id}/assist`,
      headers: s2.headers(),
      payload: { benchExpId: expId }
    })).json();
    // Native MCQ bank quality guarantees: no full-page scan URLs, no placeholder wording
    assert.ok(app.mcqBank.size === 2206, `Expected 2206 playable ASTRA 6.3 MCQs, got ${app.mcqBank.size}`);
    assert.ok(assist2.stem && assist2.stem.length > 0, 'Assist question must have a stem');
    assert.ok(!(assist2.images || []).some((u) => u.startsWith('/assets/mcq/')), 'Must never serve raw /assets/mcq/ full-page scans');
    const rawScanCheck = await app.inject({ method: 'GET', url: '/assets/mcq/2013-1A-2.jpg' });
    assert.equal(rawScanCheck.statusCode, 404, 'Raw full-page scan endpoint /assets/mcq/ must be removed');
    const allAssistFigs = [
      ...(assist2.figures || []),
      ...(assist2.choiceFigures ? Object.values(assist2.choiceFigures) : [])
    ];
    for (const figUrl of allAssistFigs) {
      assert.ok(figUrl.startsWith('/assets/mcq-figures/'), `Unexpected figure URL: ${figUrl}`);
      const figRes = await app.inject({ method: 'GET', url: figUrl });
      assert.equal(figRes.statusCode, 200, `Figure ${figUrl} must serve 200 OK`);
    }
    const has4TextChoices = ['A', 'B', 'C', 'D'].every((k) => {
      const v = String(assist2.choices?.[k] || '').trim();
      return v.length > 0 && v !== k;
    });
    const has4VisualChoices = assist2.choiceFigures && ['A', 'B', 'C', 'D'].every((k) => Boolean(assist2.choiceFigures[k]));
    assert.ok(has4TextChoices || has4VisualChoices, 'Assist question must have 4 native text choices or 4 cropped visual choices');

    const aRow2 = db.prepare('SELECT qid, version FROM experiment_assists WHERE id = ?').get(assist2.id);
    const q2 = aRow2.qid.startsWith('mcq:')
      ? app.mcqBank.getById(aRow2.qid)
      : JSON.parse(db.prepare('SELECT payload FROM questions_sample WHERE qid = ? AND version = ?').get(aRow2.qid, aRow2.version).payload);
    const wrongKey2 = Object.keys(q2.choices).find((k) => k !== q2.answer);

    const wRes = (await app.inject({
      method: 'POST',
      url: `/api/v1/visits/${visitS2.id}/assist/${assist2.id}/answer`,
      headers: s2.headers(),
      payload: { rev: 0, choice: wrongKey2 }
    })).json();
    assert.equal(wRes.correct, false);
    assert.ok(wRes.hint);

    const retryOk = (await app.inject({
      method: 'POST',
      url: `/api/v1/visits/${visitS2.id}/assist/${assist2.id}/answer`,
      headers: s2.headers(),
      payload: { rev: wRes.rev, choice: q2.answer }
    })).json();
    assert.equal(retryOk.correct, true);
    assert.equal(retryOk.mol, 7); // 60% of 12 Coins on 2nd try (Basic)
    assert.equal(retryOk.exp, 18); // 60% of 30 EXP on 2nd try (Basic)
    assert.equal(retryOk.phase, 'done');
    assert.equal(retryOk.extensionChoices,undefined);
    assert.ok(retryOk.explanation);

    // 5. Classmate s3 visits s1 & solves 1st-try + extension bonus!
    const visitS3 = (await app.inject({ method: 'POST', url: '/api/v1/visits', headers: s3.headers(), payload: { hostId: s1Id } })).json();
    const assist3 = (await app.inject({
      method: 'POST',
      url: `/api/v1/visits/${visitS3.id}/assist`,
      headers: s3.headers(),
      payload: { benchExpId: expId }
    })).json();
    const aRow3 = db.prepare('SELECT qid, version FROM experiment_assists WHERE id = ?').get(assist3.id);
    const q3IsMcq = aRow3.qid.startsWith('mcq:');
    const q3 = q3IsMcq
      ? app.mcqBank.getById(aRow3.qid)
      : JSON.parse(db.prepare('SELECT payload FROM questions_sample WHERE qid = ? AND version = ?').get(aRow3.qid, aRow3.version).payload);
    const firstOk = (await app.inject({
      method: 'POST',
      url: `/api/v1/visits/${visitS3.id}/assist/${assist3.id}/answer`,
      headers: s3.headers(),
      payload: { rev: 0, choice: q3.answer }
    })).json();
    assert.equal(firstOk.correct, true);
    assert.equal(firstOk.mol, 12);
    assert.equal(firstOk.exp, 30);
    if (!q3IsMcq) {
      assert.equal(firstOk.phase, 'extension');
      const extOk = (await app.inject({
        method: 'POST',
        url: `/api/v1/visits/${visitS3.id}/assist/${assist3.id}/extension`,
        headers: s3.headers(),
        payload: { rev: firstOk.rev, text: q3.extension.reference }
      })).json();
      assert.ok(extOk.mol >= 1);
    } else {
      assert.equal(firstOk.phase, 'extension');
      assert.deepEqual(firstOk.extensionChoices, q3.extension.choices);
      assert.equal(firstOk.explanation, undefined);
      assert.equal(firstOk.answer, undefined);
      assert.equal(assist3.extensionChoices, undefined);
      const url = '/api/v1/visits/' + visitS3.id + '/assist';
      const resume = (await app.inject({method:'POST',url,headers:s3.headers(),payload:{benchExpId:expId}})).json();
      assert.deepEqual(resume.extensionChoices, firstOk.extensionChoices);
      assert.equal(resume.phase,'extension');
      assert.equal(resume.answer,undefined);
      const attempt = text => app.inject({method:'POST',url:url+'/'+assist3.id+'/extension',headers:s3.headers(),payload:{rev:firstOk.rev,text}});
      assert.equal((await attempt('X')).statusCode,422);
      const result = (await attempt(q3.extension.answer)).json();
      assert.equal(result.correct,true);
      assert.equal(result.mol,6);
      assert.equal(result.reference,q3.extension.reference);
      assert.equal((await attempt(q3.extension.answer)).statusCode,409);
    }

    // 6. Verify Host Visitor & Assist summary on s1!
    const vLog = (await app.inject({ method: 'GET', url: '/api/v1/me/visitors', headers: { cookie: s1.cookie } })).json();
    assert.equal(vLog.summary.totalVisits, 2);
    assert.equal(vLog.summary.totalAssists, 2);
    assert.ok(vLog.rows.every((r) => r.assisted_exp_id === 'flame_test'));

    // 7. Advance 12h & collect with +40% Host Assist Bonus (2 assists)
    nowSec += 12 * 3600 + 5;
    s1 = await loginAndActivate(app, 's01', 'Pass01!', 'Pass01!');
    const colRes = (await app.inject({ method: 'POST', url: `/api/v1/experiments/${expId}/collect`, headers: s1.headers(), payload: {} })).json();
    assert.equal(colRes.collected, true);
    assert.equal(colRes.assistCount, 2);
    assert.equal(colRes.bonusPct, 40);
    assert.equal(colRes.mol, Math.round(18 * 1.4));
    assert.equal(colRes.exp, Math.round(35 * 1.4));

    // Verify Bunsen burner (f06) stays CLEAN (non-washable!)
    const lsAfterFlame = (await app.inject({ method: 'GET', url: '/api/v1/me/lab-state', headers: { cookie: s1.cookie } })).json();
    const f06 = lsAfterFlame.apparatus.find((a) => a.item_id === 'f06');
    assert.equal(colRes.dirtyCount, 0);
    assert.equal(f06.state, 'clean');

    // Reject washing a non-washable Bunsen burner
    const badWash = await app.inject({ method: 'POST', url: '/api/v1/washing/start', headers: s1.headers(), payload: { apparatusIds: [f06.id] } });
    assert.equal(badWash.statusCode, 409);
    assert.equal(badWash.json().error.code, 'APPARATUS_NOT_WASHABLE');

    // Run Gravity Filtration -> f02 & filter_set become DIRTY and washable!
    const filtStart = (await app.inject({
      method: 'POST',
      url: '/api/v1/experiments/start',
      headers: s1.headers(),
      payload: { benchInvId, expId: 'filtration' }
    })).json();
    nowSec += 12 * 3600 + 5;
    s1 = await loginAndActivate(app, 's01', 'Pass01!', 'Pass01!');
    const filtCol = (await app.inject({ method: 'POST', url: `/api/v1/experiments/${filtStart.id}/collect`, headers: s1.headers(), payload: {} })).json();
    assert.equal(filtCol.dirtyCount, 2);

    const lsDirty = (await app.inject({ method: 'GET', url: '/api/v1/me/lab-state', headers: { cookie: s1.cookie } })).json();
    const dirtyFilter = lsDirty.apparatus.find((a) => a.item_id === 'filter_set' && a.state === 'dirty');
    assert.ok(dirtyFilter);

    // 8. Start washing filter_set at default tap (6h duration, 2 slots)
    const washStart = (await app.inject({
      method: 'POST',
      url: '/api/v1/washing/start',
      headers: s1.headers(),
      payload: { apparatusIds: [dirtyFilter.id] }
    })).json();
    assert.equal(washStart.hours, 6);
    assert.equal(washStart.slots, 2);

    // Advance 6h -> filter_set automatically becomes CLEAN again
    nowSec += 6 * 3600 + 5;
    s1 = await loginAndActivate(app, 's01', 'Pass01!', 'Pass01!');
    s2 = await loginAndActivate(app, 's02', 'Pass02!', 'Pass02!');
    s3 = await loginAndActivate(app, 's03', 'Pass03!', 'Pass03!');
    s4 = await loginAndActivate(app, 's04', 'Pass04!', 'Pass04!');
    s5 = await loginAndActivate(app, 's05', 'Pass05!', 'Pass05!');
    const lsClean = (await app.inject({ method: 'GET', url: '/api/v1/me/lab-state', headers: { cookie: s1.cookie } })).json();
    assert.equal(lsClean.apparatus.find((a) => a.id === dirtyFilter.id).state, 'clean');

    // 9. Buy raw material with mol
    const matBuy = await app.inject({
      method: 'POST',
      url: '/api/v1/materials/buy',
      headers: s1.headers(),
      payload: { materialId: 'mat_distilled', qty: 2 }
    });
    assert.equal(matBuy.statusCode, 201);
    assert.equal(matBuy.json().cost, 4);

    // 10. Teacher separate daily challenge (harder question, higher reward)
    const teacherId = (await app.inject({ method: 'GET', url: '/api/v1/bootstrap', headers: { cookie: s1.cookie } })).json().teacherId;
    const tVisit = (await app.inject({ method: 'POST', url: '/api/v1/visits', headers: s1.headers(), payload: { hostId: teacherId } })).json();
    assert.equal(tVisit.host.role, 'teacher');
    assert.ok(tVisit.lab.experiments.length >= 1, 'Teacher lab always has an active setup');
    const tAssist = (await app.inject({
      method: 'POST',
      url: `/api/v1/visits/${tVisit.id}/assist`,
      headers: s1.headers(),
      payload: { benchExpId: tVisit.lab.experiments[0].id }
    })).json();
    assert.equal(tAssist.isTeacherHost, true);
    const tAssistRow = db.prepare('SELECT qid, version FROM experiment_assists WHERE id = ?').get(tAssist.id);
    const tAnswer = tAssistRow.qid.startsWith('mcq:')
      ? app.mcqBank.getById(tAssistRow.qid).answer
      : JSON.parse(db.prepare('SELECT payload FROM questions_sample WHERE qid = ? AND version = ?').get(tAssistRow.qid, tAssistRow.version).payload).answer;
    const tAns = (await app.inject({
      method: 'POST',
      url: `/api/v1/visits/${tVisit.id}/assist/${tAssist.id}/answer`,
      headers: s1.headers(),
      payload: { rev: 0, choice: tAnswer }
    })).json();
    assert.equal(tAns.mol, 15);
    assert.equal(tAns.exp, 38);
    assert.equal(tAns.phase,'extension');
    const bonus = app.mcqBank.getById(tAssistRow.qid).extension;
    const wrongLetter = Object.keys(bonus.choices).find(letter => letter !== bonus.answer);
    const failedBonus = (await app.inject({
      method:'POST',url:'/api/v1/visits/'+tVisit.id+'/assist/'+tAssist.id+'/extension',
      headers:s1.headers(),payload:{rev:tAns.rev,text:wrongLetter}
    })).json();
    assert.equal(failedBonus.correct,false);
    assert.equal(failedBonus.mol,0);
    assert.equal(failedBonus.reference,bonus.reference);
    assert.equal(failedBonus.answer,bonus.answer);
    assert.equal(db.prepare('SELECT visitor_mol FROM experiment_assists WHERE id = ?').get(tAssist.id).visitor_mol,15);

    // 11. Classmate 4-assist stamina cap check on s1 visiting s02..s05, 5th blocked
    const ids = {};
    for (const uname of ['s02', 's03', 's04', 's05']) {
      ids[uname] = db.prepare('SELECT id FROM students WHERE username = ?').get(uname).id;
    }
    const benchIds = {};
    for (const [uname, hdrs] of [['s02', s2], ['s03', s3], ['s04', s4], ['s05', s5]]) {
      const l = (await app.inject({ method: 'GET', url: '/api/v1/me/lab', headers: { cookie: hdrs.cookie } })).json();
      benchIds[uname] = (await app.inject({
        method: 'POST',
        url: '/api/v1/experiments/start',
        headers: hdrs.headers(),
        payload: { benchInvId: l.placements.find((p) => p.item_id === 'bench').id, expId: 'flame_test' }
      })).json().id;
    }

    db.prepare("UPDATE students SET level = 5, assist_energy = 4 WHERE username = 's01'").run();
    for (const uname of ['s02', 's03', 's04', 's05']) {
      const v = (await app.inject({ method: 'POST', url: '/api/v1/visits', headers: s1.headers(), payload: { hostId: ids[uname] } })).json();
      const a = (await app.inject({ method: 'POST', url: `/api/v1/visits/${v.id}/assist`, headers: s1.headers(), payload: { benchExpId: benchIds[uname] } })).json();
      const aRow = db.prepare('SELECT qid, version FROM experiment_assists WHERE id = ?').get(a.id);
      const aAnswer = aRow.qid.startsWith('mcq:')
        ? app.mcqBank.getById(aRow.qid).answer
        : JSON.parse(db.prepare('SELECT payload FROM questions_sample WHERE qid = ? AND version = ?').get(aRow.qid, aRow.version).payload).answer;
      const ans = await app.inject({ method: 'POST', url: `/api/v1/visits/${v.id}/assist/${a.id}/answer`, headers: s1.headers(), payload: { rev: 0, choice: aAnswer } });
      assert.equal(ans.statusCode, 200);
    }
    // 5th classmate assist blocked by 0 assist energy
    const s6Row = db.prepare("SELECT id FROM students WHERE username = 's06'").get();
    if (s6Row) {
      const tNow = app.now();
      const s6Exp = db.prepare(
        "INSERT INTO bench_experiments(student_id, bench_inv_id, exp_id, status, started_at, ready_at, assist_count, base_mol, base_exp) VALUES(?, 1, 'flame_test', 'running', ?, ?, 0, 14, 28)"
      ).run(s6Row.id, tNow, tNow + 3600);
      const v6 = (await app.inject({ method: 'POST', url: '/api/v1/visits', headers: s1.headers(), payload: { hostId: s6Row.id } })).json();
      const blocked = await app.inject({ method: 'POST', url: `/api/v1/visits/${v6.id}/assist`, headers: s1.headers(), payload: { benchExpId: Number(s6Exp.lastInsertRowid) } });
      assert.equal(blocked.statusCode, 409);
      assert.equal(blocked.json().error.code, 'NO_ASSIST_ENERGY');
    }

    // 12. Solo Daily Practice strictly 1/day, EXP only, NEVER repeating across days (06:00 HKT reset)
    const seenBasicQids = new Set();
    const bp1 = (await app.inject({ method: 'POST', url: '/api/v1/practice/basic', headers: s1.headers(), payload: {} })).json();
    const runRow1 = db.prepare('SELECT qid, version FROM basic_practice_runs WHERE id = ?').get(bp1.id);
    const ans1 = app.dailyChallengeBank?.getById(runRow1.qid)?.answer ||
      JSON.parse(db.prepare('SELECT payload FROM questions_sample WHERE qid = ? AND version = ?').get(runRow1.qid, runRow1.version).payload).answer;
    seenBasicQids.add(runRow1.qid);
    const bAns1 = (await app.inject({ method: 'POST', url: `/api/v1/practice/basic/${bp1.id}/answer`, headers: s1.headers(), payload: { choice: ans1 } })).json();
    assert.equal(bAns1.correct, true);
    assert.equal(bAns1.exp, 15);
    assert.equal(bAns1.countToday, 1);
    assert.equal(bAns1.dailyCap, 1);

    const secondSameDay = await app.inject({ method: 'POST', url: '/api/v1/practice/basic', headers: s1.headers(), payload: {} });
    assert.equal(secondSameDay.statusCode, 409);
    assert.equal(secondSameDay.json().error.code, 'BASIC_DAILY_LIMIT');

    // Advance 24h past 06:00 HKT -> completely different basic question
    nowSec += 24 * 3600;
    s1 = await loginAndActivate(app, 's01', 'Pass01!', 'Pass01!');
    const bp2 = (await app.inject({ method: 'POST', url: '/api/v1/practice/basic', headers: s1.headers(), payload: {} })).json();
    const runRow2 = db.prepare('SELECT qid, version FROM basic_practice_runs WHERE id = ?').get(bp2.id);
    const ans2 = app.dailyChallengeBank?.getById(runRow2.qid)?.answer ||
      JSON.parse(db.prepare('SELECT payload FROM questions_sample WHERE qid = ? AND version = ?').get(runRow2.qid, runRow2.version).payload).answer;
    assert.equal(seenBasicQids.has(runRow2.qid), false, `Repeated basic question ${runRow2.qid} on Day 2`);
    const bAns2 = (await app.inject({ method: 'POST', url: `/api/v1/practice/basic/${bp2.id}/answer`, headers: s1.headers(), payload: { choice: ans2 } })).json();
    assert.equal(bAns2.correct, true);

    // 12b. Greet classmate (+10 EXP) & teacher (+15 EXP), plus send challenge to lab owner -> accept & earn +8 CHEM coins / +14 EXP!
    s2 = await loginAndActivate(app, 's02', 'Pass02!', 'Pass02!');
    const vGreet = (await app.inject({ method: 'POST', url: '/api/v1/visits', headers: s2.headers(), payload: { hostId: s1Id } })).json();
    const greetRes = await app.inject({ method: 'POST', url: `/api/v1/visits/${vGreet.id}/greet`, headers: s2.headers(), payload: {} });
    assert.equal(greetRes.statusCode, 200);
    assert.equal(greetRes.json().exp, 6);
    const greetDup = await app.inject({ method: 'POST', url: `/api/v1/visits/${vGreet.id}/greet`, headers: s2.headers(), payload: {} });
    assert.equal(greetDup.statusCode, 409);

    const tGreetVisit = (await app.inject({ method: 'POST', url: '/api/v1/visits', headers: s2.headers(), payload: { hostId: teacherId } })).json();
    const tGreet = await app.inject({ method: 'POST', url: `/api/v1/visits/${tGreetVisit.id}/greet`, headers: s2.headers(), payload: {} });
    assert.equal(tGreet.statusCode, 200);
    assert.equal(tGreet.json().exp, 6);

    const sendChal = await app.inject({ method: 'POST', url: `/api/v1/visits/${vGreet.id}/challenge-owner`, headers: s2.headers(), payload: {} });
    assert.equal(sendChal.statusCode, 201);
    const chalId = sendChal.json().id;
    const inbox = (await app.inject({ method: 'GET', url: '/api/v1/me/challenges', headers: { cookie: s1.cookie } })).json();
    assert.ok(inbox.pending.some((c) => c.id === chalId));

    const acc = (await app.inject({ method: 'POST', url: `/api/v1/challenges/${chalId}/accept`, headers: s1.headers(), payload: {} })).json();
    const lcRow = db.prepare('SELECT qid, version FROM lab_challenges WHERE id = ?').get(chalId);
    const cAnswer = app.dailyChallengeBank?.getById(lcRow.qid)?.answer ||
      JSON.parse(db.prepare('SELECT payload FROM questions_sample WHERE qid = ? AND version = ?').get(lcRow.qid, lcRow.version).payload).answer;
    const cAns = (await app.inject({ method: 'POST', url: `/api/v1/challenges/${chalId}/answer`, headers: s1.headers(), payload: { rev: acc.rev, choice: cAnswer } })).json();
    assert.equal(cAns.correct, true);
    assert.equal(cAns.token, 10);
    assert.equal(cAns.exp, 22);

    // 13. Extra bench tiered purchase (Lv.3 -> 30 mol)
    db.prepare("UPDATE students SET exp = MAX(exp, 600), level = MAX(level, 3), tokens = MAX(tokens, 100) WHERE username = 's01'").run();
    const buyBench = await app.inject({
      method: 'POST',
      url: '/api/v1/me/purchases',
      headers: s1.headers(),
      payload: { item_id: 'bench_extra', variant_id: 'bench_extra_1' }
    });
    assert.equal(buyBench.statusCode, 201);
    assert.equal(buyBench.json().price, 30);

    // Prevent placing 3rd bench at Lv.2
    assert.equal(EXTRA_BENCH_TIERS[1].min_level, 10);
    assert.equal(Boolean(teacherCred), true);

    // 14. All-girl wardrobe (hairStyle, hairColor, coatStyle, coatColor) + legacy spiky -> ponytail
    const preLab = (await app.inject({ method: 'GET', url: '/api/v1/me/lab', headers: { cookie: s1.cookie } })).json();
    const saveGirl = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/avatar',
      headers: s1.headers(),
      payload: {
        avatar_rev: preLab.avatar_rev ?? 0,
        avatar: {
          hairStyle: 'pigtails',
          hairColor: 'sakura',
          coatStyle: 'ribbon',
          coatColor: 'blush_sakura'
        }
      }
    });
    assert.equal(saveGirl.statusCode, 200);
    const newRev = saveGirl.json().avatar_rev;
    const afterGirl = (await app.inject({ method: 'GET', url: '/api/v1/me/lab', headers: { cookie: s1.cookie } })).json();
    assert.equal(afterGirl.avatar.hairStyle, 'pigtails');
    assert.equal(afterGirl.avatar.hairColor, 'sakura');
    assert.equal(afterGirl.avatar.coatStyle, 'ribbon');
    assert.equal(afterGirl.avatar.coatColor, 'blush_sakura');

    const saveLegacy = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/avatar',
      headers: s1.headers(),
      payload: {
        avatar_rev: newRev,
        avatar: { hairStyle: 'spiky', coatStyle: 'blazer', coatColor: 'sage_botanic' }
      }
    });
    assert.equal(saveLegacy.statusCode, 200);
    const afterLegacy = (await app.inject({ method: 'GET', url: '/api/v1/me/lab', headers: { cookie: s1.cookie } })).json();
    assert.equal(afterLegacy.avatar.hairStyle, 'ponytail');
    assert.equal(afterLegacy.avatar.coatStyle, 'blazer');
    assert.equal(afterLegacy.avatar.coatColor, 'sage_botanic');

    // 15. Purchase a new stylized Lab Decor item (top up mol first since bench_extra was just bought)
    creditStudent(db, s1Id, 'test:decor_bonus', 120, 120, nowSec);
    const buyDecor = await app.inject({
      method: 'POST',
      url: '/api/v1/me/purchases',
      headers: s1.headers(),
      payload: { item_id: 'decor_arch_lamp', variant_id: 'decor_arch_lamp_1' }
    });
    assert.equal(buyDecor.statusCode, 201);
    assert.equal(buyDecor.json().price, 24);
    const decorInvId = buyDecor.json().id;

    // 16. Full-package style switch: 1st free (0 mol), subsequent costs 5 mol, direct PUT bypass rejected
    const firstStyle = await app.inject({
      method: 'POST',
      url: '/api/v1/me/room-upgrade',
      headers: s1.headers(),
      payload: { type: 'style_package', value: 'greenhouse' }
    });
    assert.equal(firstStyle.statusCode, 200);
    assert.equal(firstStyle.json().price, 0);

    const bypass = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/lab',
      headers: s1.headers(),
      payload: {
        revision: firstStyle.json().revision,
        theme_id: null,
        placements: firstStyle.json().placements,
        shell_style: { ...firstStyle.json().shell_style, starterStyle: 'marine' }
      }
    });
    assert.equal(bypass.statusCode, 409);
    assert.equal(bypass.json().error.code, 'STYLE_SWITCH_REQUIRES_UPGRADE');

    const secondStyle = await app.inject({
      method: 'POST',
      url: '/api/v1/me/room-upgrade',
      headers: s1.headers(),
      payload: { type: 'style_package', value: 'marine' }
    });
    assert.equal(secondStyle.statusCode, 200);
    assert.equal(secondStyle.json().price, 5);
    assert.equal(secondStyle.json().shell_style.starterStyle, 'marine');

    // 17. Room Shape ('wide' = 20 mol) & Size ('expanded' 12x12 = 35 mol, Lv.3+) + place item in expanded zone
    db.prepare('UPDATE students SET exp = MAX(exp, 380), level = MAX(level, 3) WHERE id = ?').run(s1Id);
    const unlockShape = await app.inject({
      method: 'POST',
      url: '/api/v1/me/room-upgrade',
      headers: s1.headers(),
      payload: { type: 'room_shape', value: 'wide' }
    });
    assert.equal(unlockShape.statusCode, 200);
    assert.equal(unlockShape.json().price, 20);

    const unlockSize = await app.inject({
      method: 'POST',
      url: '/api/v1/me/room-upgrade',
      headers: s1.headers(),
      payload: { type: 'room_size', value: 'expanded' }
    });
    assert.equal(unlockSize.statusCode, 200);
    assert.equal(unlockSize.json().price, 35);
    // expanded (12) + wide (+2, -1) => 14x11m
    const expandedPlacements = [
      ...unlockSize.json().placements,
      { id: decorInvId, item_id: 'decor_arch_lamp', variant_id: 'decor_arch_lamp_1', x: 11.5, z: 2.0, rotation: 0, w: 1, d: 1 }
    ];
    const placeExp = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/lab',
      headers: s1.headers(),
      payload: {
        revision: unlockSize.json().revision,
        theme_id: null,
        placements: expandedPlacements,
        shell_style: unlockSize.json().shell_style
      }
    });
    assert.equal(placeExp.statusCode, 200);

    // Switching back to unlocked standard size is FREE
    const switchFree = await app.inject({
      method: 'POST',
      url: '/api/v1/me/room-upgrade',
      headers: s1.headers(),
      payload: { type: 'room_size', value: 'standard' }
    });
    assert.equal(switchFree.statusCode, 200);
    assert.equal(switchFree.json().price, 0);
  } finally {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('free placement of cupboard in room center, separated design+color, and movable backdrop/rug poses', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'chemlab-freeplace-'));
  const dbPath = join(dir, 'class.sqlite');
  const qPath = join(dir, 'questions.json');
  writeFileSync(qPath, readFileSync('data/questions_sample.json', 'utf8'));
  const nowSec = Math.floor(Date.UTC(2027, 2, 1, 2, 0, 0) / 1000);
  const db = openDatabase(dbPath);
  await provisionClassroom(db, { now: nowSec, studentCount: 2 });
  const app = await buildApp({ db, questionDbPath: qPath, now: () => nowSec, quiet: true });
  try {
    const s1 = await loginAndActivate(app, 's01', 'student', 'SafePass01!');
    const labRes = await app.inject({ method: 'GET', url: '/api/v1/me/lab', headers: s1.headers() });
    assert.equal(labRes.statusCode, 200);
    const lab = labRes.json();

    // Place cupboard (heightTier 'H') right in the middle of the room (4.5, 4.5) and push bench + stool clear
    const nextPlacements = lab.placements.map((p) => {
      if (p.item_id === 'cupboard') return { ...p, x: 4.5, z: 4.5, rotation: 0 };
      if (p.item_id === 'bench') return { ...p, x: 1.0, z: 1.0, rotation: 0 };
      if (p.item_id === 'stool') return { ...p, x: 1.5, z: 2.1, rotation: 180 };
      return p;
    });

    const saveRes = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/lab',
      headers: s1.headers(),
      payload: {
        revision: lab.revision,
        theme_id: lab.theme_id ?? null,
        placements: nextPlacements,
        shell_style: {
          ...lab.shell_style,
          wallStyle: 'vintage_brick',
          wallColor: 'sage',
          floorStyle: 'checkered_tile',
          floorColor: 'sky',
          rugStyle: 'sky_cloud',
          rugColor: 'rose',
          backdropPose: { x: 5.5, z: 4.0, rotation: 45 },
          rugPose: { x: 3.5, z: 6.5, rotation: 15 }
        }
      }
    });
    assert.equal(saveRes.statusCode, 200, saveRes.body);

    const afterRes = await app.inject({ method: 'GET', url: '/api/v1/me/lab', headers: s1.headers() });
    assert.equal(afterRes.statusCode, 200);
    const after = afterRes.json();
    const cup = after.placements.find((p) => p.item_id === 'cupboard');
    assert.equal(cup.x, 4.5);
    assert.equal(cup.z, 4.5);
    assert.equal(after.shell_style.wallStyle, 'vintage_brick');
    assert.equal(after.shell_style.wallColor, 'sage');
    assert.equal(after.shell_style.floorStyle, 'checkered_tile');
    assert.equal(after.shell_style.floorColor, 'sky');
    assert.equal(after.shell_style.rugStyle, 'sky_cloud');
    assert.equal(after.shell_style.rugColor, 'rose');
    assert.deepEqual(after.shell_style.backdropPose, { x: 5.5, z: 4.0, rotation: 45 });
    assert.deepEqual(after.shell_style.rugPose, { x: 3.5, z: 6.5, rotation: 15 });

    // Switching full style package clears custom overrides & backdrop/rug poses
    const pkgRes = await app.inject({
      method: 'POST',
      url: '/api/v1/me/room-upgrade',
      headers: s1.headers(),
      payload: { type: 'style_package', value: 'greenhouse' }
    });
    assert.equal(pkgRes.statusCode, 200, pkgRes.body);
    const pkgShell = pkgRes.json().shell_style;
    assert.equal(pkgShell.wallColor, 'sage');
    assert.equal(pkgShell.floorColor, 'sage_stone');
    assert.equal(pkgShell.rugColor, 'olive');
    assert.equal(pkgShell.backdropPose, null);
    assert.equal(pkgShell.rugPose, null);
  } finally {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Verified ASTRA 6.3 Chemistry MCQ bank powers Assist in Lab with figures, sources, progressive hints, and safe static images', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'chemlab-mcq-'));
  const dbPath = join(dir, 'class.sqlite');
  const qPath = join(dir, 'questions.json');
  writeFileSync(qPath, readFileSync('data/questions_sample.json', 'utf8'));
  const nowSec = Math.floor(Date.UTC(2027, 2, 1, 2, 0, 0) / 1000);
  const db = openDatabase(dbPath);
  await provisionClassroom(db, { now: nowSec, studentCount: 2 });
  const app = await buildApp({ db, questionDbPath: qPath, now: () => nowSec, quiet: true });
  try {
    // 1. ASTRA 6.3 Chemistry MCQ Cropped bank loaded (2206 playable / 2207 total; zero raw PDF page scans)
    assert.equal(app.mcqBank.size, 2206);
    assert.equal(app.mcqBank.totalSize, 2207);

    const s1 = await loginAndActivate(app, 's01', 'student', 'SafePass01!');
    const teacherId = (await app.inject({ method: 'GET', url: '/api/v1/bootstrap', headers: { cookie: s1.cookie } })).json().teacherId;
    const tVisit = (await app.inject({ method: 'POST', url: '/api/v1/visits', headers: s1.headers(), payload: { hostId: teacherId } })).json();
    const assistRes = await app.inject({
      method: 'POST',
      url: `/api/v1/visits/${tVisit.id}/assist`,
      headers: s1.headers(),
      payload: { benchExpId: tVisit.lab.experiments[0].id }
    });
    assert.equal(assistRes.statusCode, 201, assistRes.body);
    const assist = assistRes.json();
    assert.ok(assist.qid.startsWith('mcq:'));
    assert.equal(assist.verified, true);
    assert.ok(assist.sourceLabel.includes('Paper'));
    assert.ok(assist.stem && assist.stem.length > 0);
    assert.ok(Array.isArray(assist.figures));
    assert.ok(!(assist.images || []).some((u) => u.startsWith('/assets/mcq/')));
    assert.equal(assist.answer, undefined, 'Answer key must never leak to client');
    assert.equal(assist.totalHints, 2);
    assert.deepEqual(assist.hints, []);

    // 2. Teacher lab picks Paper 1B or Paper 2 only
    assert.ok(assist.source.paper === '1B' || assist.source.paper === '2', `Unexpected teacher paper: ${assist.source.paper}`);

    // 3. Raw full-page scan route & private answers are strictly blocked (404); cropped buttons/clips serve 200 PNG
    const rawPdfScanRes = await app.inject({ method: 'GET', url: '/assets/mcq/2013-1A-2.jpg' });
    assert.equal(rawPdfScanRes.statusCode, 404);
    const btnRes = await app.inject({ method: 'GET', url: '/assets/mcq-figures/buttons/2013-1A-01-stem.png' });
    assert.equal(btnRes.statusCode, 200);
    assert.match(btnRes.headers['content-type'] || '', /image\/png/i);
    const clipRes = await app.inject({ method: 'GET', url: '/assets/mcq-figures/clips/fig-2-14-166.png' });
    assert.equal(clipRes.statusCode, 200);
    assert.match(clipRes.headers['content-type'] || '', /image\/png/i);
    for (const u of assist.figures) {
      assert.ok(u.startsWith('/assets/mcq-figures/'));
      assert.equal((await app.inject({ method: 'GET', url: u })).statusCode, 200);
    }
    const leakRes = await app.inject({ method: 'GET', url: '/assets/mcq-figures/../private/answers.json' });
    assert.equal(leakRes.statusCode, 404);
    const leakRes2 = await app.inject({ method: 'GET', url: '/assets/mcq-figures/answers.json' });
    assert.equal(leakRes2.statusCode, 404);

    // 4. Progressive prepared hints on failed attempts 1 & 2, then correct on attempt 3
    const rec = app.mcqBank.getById(assist.qid);
    const wrongChoices = Object.keys(assist.choices).filter((k) => k !== rec.answer);
    const fail1 = (await app.inject({
      method: 'POST',
      url: `/api/v1/visits/${tVisit.id}/assist/${assist.id}/answer`,
      headers: s1.headers(),
      payload: { rev: 0, choice: wrongChoices[0] }
    })).json();
    assert.equal(fail1.correct, false);
    assert.equal(fail1.hints.length, 1);
    assert.equal(fail1.hints[0], rec.hints[0]);

    const fail2 = (await app.inject({
      method: 'POST',
      url: `/api/v1/visits/${tVisit.id}/assist/${assist.id}/answer`,
      headers: s1.headers(),
      payload: { rev: 1, choice: wrongChoices[1] }
    })).json();
    assert.equal(fail2.correct, false);
    assert.equal(fail2.hints.length, 2);
    assert.equal(fail2.hints[1], rec.hints[1]);
    assert.equal(fail2.hint, rec.hints[1]);

    const resumeRes = await app.inject({
      method: 'POST',
      url: `/api/v1/visits/${tVisit.id}/assist`,
      headers: s1.headers(),
      payload: { benchExpId: tVisit.lab.experiments[0].id }
    });
    assert.equal(resumeRes.statusCode, 200, resumeRes.body);
    assert.deepEqual(resumeRes.json().hints, []);
    assert.equal(resumeRes.json().trials, 2);

    const pass3 = (await app.inject({
      method: 'POST',
      url: `/api/v1/visits/${tVisit.id}/assist/${assist.id}/answer`,
      headers: s1.headers(),
      payload: { rev: 2, choice: rec.answer }
    })).json();
    assert.equal(pass3.correct, true);
    assert.equal(pass3.trials, 3);
    assert.ok(pass3.mol > 0 && pass3.exp > 0);
    assert.equal(pass3.sourceLabel, rec.sourceLabel);

    // 5. Unfinished legacy sample assist auto-upgrades to verified mcq:* on resume
    db.prepare("UPDATE experiment_assists SET qid = 'visit_neut01', version = 1, phase = 'main', trials = 0, rev = 0 WHERE id = ?").run(assist.id);
    const upgradedRes = await app.inject({
      method: 'POST',
      url: `/api/v1/visits/${tVisit.id}/assist`,
      headers: s1.headers(),
      payload: { benchExpId: tVisit.lab.experiments[0].id }
    });
    assert.equal(upgradedRes.statusCode, 200, upgradedRes.body);
    assert.ok(upgradedRes.json().qid.startsWith('mcq:'), 'Legacy unfinished assist must auto-upgrade to verified mcq:*');
    assert.equal(upgradedRes.json().verified, true);

    // 5b. Revisiting the same host (new visit_logs.id) can resume and submit answer without ASSIST_NOT_FOUND
    const tVisit2 = (await app.inject({ method: 'POST', url: '/api/v1/visits', headers: s1.headers(), payload: { hostId: teacherId } })).json();
    assert.notEqual(tVisit2.id, tVisit.id);
    const resumed2Res = await app.inject({
      method: 'POST',
      url: `/api/v1/visits/${tVisit2.id}/assist`,
      headers: s1.headers(),
      payload: { benchExpId: tVisit2.lab.experiments[0].id }
    });
    assert.equal(resumed2Res.statusCode, 200, resumed2Res.body);
    const resumed2 = resumed2Res.json();
    const rec2 = app.mcqBank.getById(resumed2.qid);
    const wrong2 = Object.keys(resumed2.choices).find((k) => k !== rec2.answer);
    const ansOnVisit2 = await app.inject({
      method: 'POST',
      url: `/api/v1/visits/${tVisit2.id}/assist/${resumed2.id}/answer`,
      headers: s1.headers(),
      payload: { rev: resumed2.rev, choice: wrong2 }
    });
    assert.equal(ansOnVisit2.statusCode, 200, ansOnVisit2.body);
    assert.equal(ansOnVisit2.json().correct, false);

    // 6. Daily Basic Practice & Owner Challenge continue using simple concept questions (not mcq:)
    const basicRes = (await app.inject({ method: 'POST', url: '/api/v1/practice/basic', headers: s1.headers(), payload: {} })).json();
    assert.ok(!String(basicRes.qid || '').startsWith('mcq:'));
    const chalSend = await app.inject({ method: 'POST', url: `/api/v1/visits/${tVisit.id}/challenge-owner`, headers: s1.headers(), payload: {} });
    assert.equal(chalSend.statusCode, 201);
    const chalRow = db.prepare('SELECT qid FROM lab_challenges WHERE id = ?').get(chalSend.json().id);
    assert.ok(!chalRow.qid.startsWith('mcq:'));
  } finally {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Starter bench stool, individual propPoses persistence, and X-Edge-Secret gate', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'chemlab-publish-'));
  const dbPath = join(dir, 'class.sqlite');
  const qPath = join(dir, 'questions.json');
  writeFileSync(qPath, readFileSync('data/questions_sample.json', 'utf8'));
  const nowSec = Math.floor(Date.UTC(2027, 2, 1, 2, 0, 0) / 1000);
  const db = openDatabase(dbPath);
  await provisionClassroom(db, { now: nowSec, studentCount: 2 });
  const secret = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
  const app = await buildApp({ db, questionDbPath: qPath, now: () => nowSec, edgeGateSecret: secret, quiet: true });
  try {
    // 1. Edge gate blocks missing or wrong X-Edge-Secret with 403
    const blocked = await app.inject({ method: 'GET', url: '/api/v1/health' });
    assert.equal(blocked.statusCode, 403);
    assert.equal(blocked.json().error.code, 'EDGE_GATE_REQUIRED');
    const wrongHdr = await app.inject({ method: 'GET', url: '/api/v1/health', headers: { 'x-edge-secret': 'wrong' } });
    assert.equal(wrongHdr.statusCode, 403);
    const okHealth = await app.inject({ method: 'GET', url: '/api/v1/health', headers: { 'x-edge-secret': secret } });
    assert.equal(okHealth.statusCode, 200);
    assert.equal(okHealth.json().ok, true);

    // 2. Starter bench stool is provisioned & placed right in front of bench
    const r = await app.inject({ method: 'POST', url: '/api/v1/sessions', headers: { 'x-edge-secret': secret }, payload: { username: 's01', password: 'student' } });
    assert.equal(r.statusCode, 201);
    const rawCookie = r.headers['set-cookie'];
    const c1 = (Array.isArray(rawCookie) ? rawCookie : [rawCookie]).map((s) => s.split(';')[0]).join('; ');
    const csrf1 = r.json().csrf;
    const h1 = () => ({ cookie: c1, 'x-csrf-token': csrf1, 'x-edge-secret': secret, 'idempotency-key': randomUUID() });
    await app.inject({ method: 'PUT', url: '/api/v1/me/password', headers: h1(), payload: { old: 'student', new: 'SafePass01!' } });
    const r2 = await app.inject({ method: 'POST', url: '/api/v1/sessions', headers: { 'x-edge-secret': secret }, payload: { username: 's01', password: 'SafePass01!' } });
    const rawC2 = r2.headers['set-cookie'];
    const c2 = (Array.isArray(rawC2) ? rawC2 : [rawC2]).map((s) => s.split(';')[0]).join('; ');
    const csrf2 = r2.json().csrf;
    const h2 = () => ({ cookie: c2, 'x-csrf-token': csrf2, 'x-edge-secret': secret, 'idempotency-key': randomUUID() });

    const lab = (await app.inject({ method: 'GET', url: '/api/v1/me/lab', headers: h2() })).json();
    const stool = lab.placements.find((p) => p.item_id === 'stool');
    assert.ok(stool, 'Starter bench stool must be present in default lab');
    assert.equal(stool.variant_id, 'stool_1');

    // 3. Individual propPoses validate & persist cleanly (poster & rug movable; walls stay fixed)
    const saveRes = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/lab',
      headers: h2(),
      payload: {
        revision: lab.revision,
        theme_id: lab.theme_id ?? null,
        placements: lab.placements,
        shell_style: {
          ...lab.shell_style,
          propPoses: {
            periodic_poster: { x: 2.5, z: 1.2, rotation: 90 },
            rug: { x: 6.0, z: 6.5, rotation: 15 }
          }
        }
      }
    });
    assert.equal(saveRes.statusCode, 200, saveRes.body);
    const after = (await app.inject({ method: 'GET', url: '/api/v1/me/lab', headers: h2() })).json();
    assert.deepEqual(after.shell_style.propPoses.periodic_poster, { x: 2.5, z: 1.2, rotation: 90 });
    assert.deepEqual(after.shell_style.propPoses.rug, { x: 6.0, z: 6.5, rotation: 15 });

    // Unknown prop id (e.g. trying to move a wall) is rejected with 422
    const badProp = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/lab',
      headers: h2(),
      payload: {
        revision: after.revision,
        theme_id: after.theme_id ?? null,
        placements: after.placements,
        shell_style: { ...after.shell_style, propPoses: { back_wall: { x: 2, z: 2, rotation: 0 } } }
      }
    });
    assert.equal(badProp.statusCode, 422);
  } finally {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Teacher Q&A Bank, School Lab, Starter Bench/Cupboard Variants, Shop Textures & Colour Packs, and Daily Gift Box (90/10)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'chemlab-v12-'));
  const dbPath = join(dir, 'class.sqlite');
  const qPath = join(dir, 'questions.json');
  writeFileSync(qPath, readFileSync('data/questions_sample.json', 'utf8'));
  const nowSec = Math.floor(Date.UTC(2027, 2, 10, 4, 0, 0) / 1000);
  const db = openDatabase(dbPath);
  const accounts = await provisionClassroom(db, { now: nowSec, studentCount: 3 });
  const teacherCred = accounts.find((a) => a.role === 'teacher');

  let rollValue = 5;
  const app = await buildApp({
    db,
    questionDbPath: qPath,
    now: () => nowSec,
    giftRollFn: () => rollValue,
    quiet: true
  });

  try {
    const teacher = await loginAndActivate(app, teacherCred.username, teacherCred.password, 'TeachPass12');
    const s1 = await loginAndActivate(app, 's01', 'student', 'Pass01!');
    const s2 = await loginAndActivate(app, 's02', 'student', 'Pass02!');

    // 1. Teacher Q&A Bank: 200 for teacher with 2207 HKDSE (2206 playable, 0 unkeyed) + answers + hints + concepts; 403 for student
    const tBankRes = await app.inject({
      method: 'GET',
      url: '/api/v1/teacher/question-bank',
      headers: { cookie: teacher.cookie }
    });
    assert.equal(tBankRes.statusCode, 200, tBankRes.body);
    const tBank = tBankRes.json();
    assert.equal(tBank.summary.hkdseTotal, 2207);
    assert.equal(tBank.summary.playableTotal, 2206);
    assert.equal(tBank.summary.unkeyedTotal, 0);
    const keyedQs = tBank.hkdse.filter((q) => q.status === 'keyed');
    const unkeyedQs = tBank.hkdse.filter((q) => q.status === 'unkeyed');
    assert.equal(keyedQs.length, 2206);
    assert.equal(unkeyedQs.length, 0);
    assert.ok(keyedQs.every((q) => Boolean(q.answer) && Array.isArray(q.hints)));
    assert.ok(unkeyedQs.every((q) => q.answer === null && Array.isArray(q.hints)));
    assert.ok(tBank.concepts.length > 0);
    assert.ok(tBank.concepts.every((q) => Boolean(q.answer)));

    const sBankRes = await app.inject({
      method: 'GET',
      url: '/api/v1/teacher/question-bank',
      headers: { cookie: s1.cookie }
    });
    assert.equal(sBankRes.statusCode, 403);
    assert.equal(sBankRes.json().error.code, 'TEACHER_ONLY');

    // 2. Teacher provisions with authentic school_lab (12x12 expanded) and movable furniture
    const tLabRes = await app.inject({ method: 'GET', url: '/api/v1/me/lab', headers: { cookie: teacher.cookie } });
    assert.equal(tLabRes.statusCode, 200);
    const tLab = tLabRes.json();
    assert.equal(tLab.shell_style.starterStyle, 'school_lab');
    assert.equal(tLab.shell_style.roomSize, 'grand');
    for (const coreId of ['bench', 'cupboard', 'tap', 'stool']) {
      assert.ok(tLab.placements.some((p) => p.item_id === coreId), `teacher school_lab should include movable ${coreId}`);
    }
    const movedPlacements = tLab.placements.map((p) =>
      p.item_id === 'stool' ? { ...p, x: 5, z: 7 } : p
    );
    const tSave = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/lab',
      headers: teacher.headers(),
      payload: {
        revision: tLab.revision,
        theme_id: tLab.theme_id ?? null,
        placements: movedPlacements,
        shell_style: tLab.shell_style
      }
    });
    assert.equal(tSave.statusCode, 200, tSave.body);

    // 3. Student chooses starter style package with custom Bench & Cupboard variants
    const pkgRes = await app.inject({
      method: 'POST',
      url: '/api/v1/me/room-upgrade',
      headers: s1.headers(),
      payload: {
        type: 'style_package',
        value: 'greenhouse',
        benchVariantId: 'bench_3',
        cupboardVariantId: 'cupboard_4'
      }
    });
    assert.equal(pkgRes.statusCode, 200, pkgRes.body);
    const pkg = pkgRes.json();
    assert.equal(pkg.shell_style.starterStyle, 'greenhouse');
    assert.equal(pkg.placements.find((p) => p.item_id === 'bench')?.variant_id, 'bench_3');
    assert.equal(pkg.placements.find((p) => p.item_id === 'cupboard')?.variant_id, 'cupboard_4');
    const s1Inv = (await app.inject({ method: 'GET', url: '/api/v1/me/inventory', headers: { cookie: s1.cookie } })).json().items;
    assert.equal(s1Inv.find((i) => i.item_id === 'bench')?.variant_id, 'bench_3');
    assert.equal(s1Inv.find((i) => i.item_id === 'cupboard')?.variant_id, 'cupboard_4');

    // Non-teacher cannot switch to school_lab
    const forbidSchool = await app.inject({
      method: 'POST',
      url: '/api/v1/me/room-upgrade',
      headers: s1.headers(),
      payload: { type: 'style_package', value: 'school_lab' }
    });
    assert.equal(forbidSchool.statusCode, 403);

    // 4. Shop decoration upgrades: wall_design, floor_design, color_pack
    const s1Id = db.prepare('SELECT id FROM students WHERE username = ?').get('s01').id;
    creditStudent(db, s1Id, 'test:decor_seed', 500, 1200, nowSec);

    const wRes = await app.inject({
      method: 'POST',
      url: '/api/v1/me/room-upgrade',
      headers: s1.headers(),
      payload: { type: 'wall_design', value: 'hex_lab_tile' }
    });
    assert.equal(wRes.statusCode, 200, wRes.body);
    assert.ok(wRes.json().shell_style.unlockedWallDesigns.includes('hex_lab_tile'));
    assert.equal(wRes.json().shell_style.wallStyle, 'hex_lab_tile');

    const fRes = await app.inject({
      method: 'POST',
      url: '/api/v1/me/room-upgrade',
      headers: s1.headers(),
      payload: { type: 'floor_design', value: 'epoxy_lab' }
    });
    assert.equal(fRes.statusCode, 200, fRes.body);
    assert.ok(fRes.json().shell_style.unlockedFloorDesigns.includes('epoxy_lab'));
    assert.equal(fRes.json().shell_style.floorStyle, 'epoxy_lab');

    const pRes = await app.inject({
      method: 'POST',
      url: '/api/v1/me/room-upgrade',
      headers: s1.headers(),
      payload: { type: 'color_pack', value: 'pack_academy' }
    });
    assert.equal(pRes.statusCode, 200, pRes.body);
    assert.ok(pRes.json().shell_style.unlockedColorPacks.includes('pack_academy'));

    // 5. Daily Gift Box: 10% Limited-Edition drop vs 90% Basic drop, and Shop blocks buying Limited items
    rollValue = 5;
    const limCheckin = await app.inject({
      method: 'POST',
      url: '/api/v1/me/checkins',
      headers: s1.headers(),
      payload: {}
    });
    assert.equal(limCheckin.statusCode, 201, limCheckin.body);
    const limGb = limCheckin.json().giftBox;
    assert.equal(limGb.rarity, 'limited');
    assert.ok(limGb.itemId);
    const s1InvAfter = (await app.inject({ method: 'GET', url: '/api/v1/me/inventory', headers: { cookie: s1.cookie } })).json().items;
    assert.ok(s1InvAfter.some((i) => i.item_id === limGb.itemId && i.source === 'gift'));

    const buyLimited = await app.inject({
      method: 'POST',
      url: '/api/v1/me/purchases',
      headers: s1.headers(),
      payload: { item_id: 'lim_gold_burner', variant_id: 'lim_gold_burner_1' }
    });
    assert.equal(buyLimited.statusCode, 403);
    assert.equal(buyLimited.json().error.code, 'LIMITED_GIFT_ONLY');

    rollValue = 50;
    const basicCheckin = await app.inject({
      method: 'POST',
      url: '/api/v1/me/checkins',
      headers: s2.headers(),
      payload: {}
    });
    assert.equal(basicCheckin.statusCode, 201, basicCheckin.body);
    assert.equal(basicCheckin.json().giftBox.rarity, 'basic');
  } finally {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
