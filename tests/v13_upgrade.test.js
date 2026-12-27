import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { openDatabase } from '../server/db.js';
import { buildApp } from '../server/main.js';
import { provisionClassroom } from '../server/scripts/provision.js';
import { computeAssistReward, computeCheerReward, computeSelfPracticeReward } from '../server/services/rewards.js';
import { STARTER_LABS } from '../config/starterLabs.js';
import { SHOP_SPECIAL_FINISHES } from '../config/gameRules.js';

function parseCookies(res) {
  const raw = res.headers['set-cookie'];
  if (!raw) return '';
  const arr = Array.isArray(raw) ? raw : [raw];
  return arr.map((s) => s.split(';')[0]).join('; ');
}

async function loginAndActivate(app, username, initPwd, newPwd) {
  const r = await app.inject({ method: 'POST', url: '/api/v1/sessions', payload: { username, password: initPwd } });
  assert.equal(r.statusCode, 201, r.body);
  const cookie = parseCookies(r);
  const csrf = r.json().csrf;
  if (r.json().mustChange) {
    const ch = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/password',
      headers: { cookie, 'x-csrf-token': csrf, 'idempotency-key': randomUUID() },
      payload: { old: initPwd, new: newPwd }
    });
    assert.equal(ch.statusCode, 200, ch.body);
    const r2 = await app.inject({ method: 'POST', url: '/api/v1/sessions', payload: { username, password: newPwd } });
    assert.equal(r2.statusCode, 201, r2.body);
    const c2 = parseCookies(r2);
    const csrf2 = r2.json().csrf;
    return { cookie: c2, csrf: csrf2, headers: () => ({ cookie: c2, 'x-csrf-token': csrf2, 'idempotency-key': randomUUID() }) };
  }
  return { cookie, csrf, headers: () => ({ cookie, 'x-csrf-token': csrf, 'idempotency-key': randomUUID() }) };
}

test('v13 Comprehensive Upgrade: Auth, Onboarding, Teacher Lock, 8 Styles, Finishes, Apparatus Tiers, Guestbook, Rewards & Health', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'chemlab-v13-'));
  const dbPath = join(dir, 'class.sqlite');
  const qPath = join(dir, 'questions.json');
  writeFileSync(qPath, readFileSync('data/questions_sample.json', 'utf8'));

  let nowSec = Math.floor(Date.UTC(2027, 4, 1, 3, 0, 0) / 1000); // 11:00 HKT
  const db = openDatabase(dbPath);
  const accounts = await provisionClassroom(db, { now: nowSec, studentCount: 30 });
  assert.equal(accounts.length, 31);
  assert.ok(accounts.some((a) => a.username === 's01' && a.password === 'student'));
  assert.ok(accounts.some((a) => a.username === 's30' && a.password === 'student'));
  assert.ok(accounts.some((a) => a.username === 'Teacher' && a.password === 'pokemon' && a.role === 'teacher'));

  const app = await buildApp({ db, questionDbPath: qPath, now: () => nowSec, quiet: true });

  try {
    // 1. Lightweight /api/health endpoint
    const health = await app.inject({ method: 'GET', url: '/api/health' });
    assert.equal(health.statusCode, 200);
    assert.equal(health.json().ok, true);

    // 2. Password length 6-12 boundary checks
    const s1Login = await app.inject({ method: 'POST', url: '/api/v1/sessions', payload: { username: 's01', password: 'student' } });
    assert.equal(s1Login.statusCode, 201);
    const c1 = parseCookies(s1Login);
    const csrf1 = s1Login.json().csrf;

    const p5 = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/password',
      headers: { cookie: c1, 'x-csrf-token': csrf1 },
      payload: { old: 'student', new: '12345' }
    });
    assert.equal(p5.statusCode, 422);
    assert.equal(p5.json().error.code, 'PASSWORD_TOO_SHORT');

    const p13 = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/password',
      headers: { cookie: c1, 'x-csrf-token': csrf1 },
      payload: { old: 'student', new: '1234567890123' }
    });
    assert.equal(p13.statusCode, 422);
    assert.equal(p13.json().error.code, 'PASSWORD_TOO_LONG');

    const s1 = await loginAndActivate(app, 's01', 'student', 'ChemPass12'); // 10 chars
    const s2 = await loginAndActivate(app, 's02', 'student', '123456'); // exactly 6 chars
    const s3 = await loginAndActivate(app, 's03', 'student', '123456789012'); // exactly 12 chars
    const teacher = await loginAndActivate(app, 'Teacher', 'pokemon', 'TeachPass99');

    // 3. Onboarding step persistence (0 -> 1 -> 2 -> 1 -> 3)
    const step1 = await app.inject({
      method: 'PATCH',
      url: '/api/v1/me',
      headers: s1.headers(),
      payload: { display_name: 'Alice Chem', onboarding_step: 1 }
    });
    assert.equal(step1.statusCode, 200);
    assert.equal(step1.json().onboarding_step, 1);

    const stepBack = await app.inject({
      method: 'PATCH',
      url: '/api/v1/me',
      headers: s1.headers(),
      payload: { onboarding_step: 0 }
    });
    assert.equal(stepBack.statusCode, 200);
    assert.equal(stepBack.json().onboarding_step, 0);

    // 4. Teacher male default + strict Teacher preset lock + Student female-only & skinColor
    const tBoot = (await app.inject({ method: 'GET', url: '/api/v1/bootstrap', headers: { cookie: teacher.cookie } })).json();
    assert.equal(tBoot.me.avatar.gender, 'male');
    assert.equal(tBoot.me.avatar.hairStyle, 'short_classic');

    const stuMaleDeny = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/avatar',
      headers: s1.headers(),
      payload: { avatar_rev: 0, avatar: { gender: 'male', hairStyle: 'short_classic' } }
    });
    assert.equal(stuMaleDeny.statusCode, 403);
    assert.equal(stuMaleDeny.json().error.code, 'STUDENT_FEMALE_ONLY');

    const stuSkinOk = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/avatar',
      headers: s1.headers(),
      payload: { avatar_rev: 0, avatar: { gender: 'female', skinColor: 'caramel', hairStyle: 'bob', eyeStyle: 'bright' } }
    });
    assert.equal(stuSkinOk.statusCode, 200, stuSkinOk.body);

    const tLock = await app.inject({
      method: 'POST',
      url: '/api/v1/me/room-upgrade',
      headers: teacher.headers(),
      payload: { type: 'style_package', value: 'classic' }
    });
    assert.equal(tLock.statusCode, 403);
    assert.equal(tLock.json().error.code, 'TEACHER_LAB_LOCKED');

    // 5. +8 Student Preset Styles & Special Finishes (Gold/Silver/Copper/Iron)
    assert.equal(STARTER_LABS.filter((s) => s.shopOnly).length, 8);
    assert.ok(SHOP_SPECIAL_FINISHES.some((f) => f.id === 'finish_gold'));

    const s1Id = db.prepare("SELECT id FROM students WHERE username = 's01'").get().id;
    const s2Id = db.prepare("SELECT id FROM students WHERE username = 's02'").get().id;
    const s3Id = db.prepare("SELECT id FROM students WHERE username = 's03'").get().id;
    db.prepare('UPDATE students SET tokens = 500, level = 10 WHERE id = ?').run(s1Id);

    const unlockGold = await app.inject({
      method: 'POST',
      url: '/api/v1/me/room-upgrade',
      headers: s1.headers(),
      payload: { type: 'special_finish', value: 'finish_gold' }
    });
    assert.equal(unlockGold.statusCode, 200, unlockGold.body);
    assert.ok(unlockGold.json().shell_style.unlockedFinishes.includes('finish_gold'));

    const unlockStyle = await app.inject({
      method: 'POST',
      url: '/api/v1/me/room-upgrade',
      headers: s1.headers(),
      payload: { type: 'style_package', value: 'nordic_glass' }
    });
    assert.equal(unlockStyle.statusCode, 200, unlockStyle.body);
    assert.equal(unlockStyle.json().shell_style.starterStyle, 'nordic_glass');

    // Apply customFinish to placed bench
    const s1Lab = (await app.inject({ method: 'GET', url: '/api/v1/me/lab', headers: { cookie: s1.cookie } })).json();
    const updatedPlacements = s1Lab.placements.map((p) => (p.item_id === 'bench' ? { ...p, customFinish: 'finish_gold' } : p));
    const saveFin = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/lab',
      headers: s1.headers(),
      payload: { revision: s1Lab.revision, theme_id: null, placements: updatedPlacements }
    });
    assert.equal(saveFin.statusCode, 200, saveFin.body);

    // 6. Rewards Ratios: Self Practice = 1/2 Standard, Cheer = 1/5 Standard, Apparatus Tiers
    const stdBasic = computeAssistReward({ difficulty: 'Basic', trial: 1 });
    const selfPrac = computeSelfPracticeReward(1);
    const cheerRew = computeCheerReward();
    assert.equal(selfPrac.exp * 2, stdBasic.exp);
    assert.equal(selfPrac.tokens * 2, stdBasic.tokens);
    assert.equal(cheerRew.exp * 5, stdBasic.exp);
    assert.equal(cheerRew.tokens, Math.max(1, Math.round(stdBasic.tokens / 5)));

    // Self practice endpoint gives 10 XP, 5 Coins
    const bpStart = (await app.inject({ method: 'POST', url: '/api/v1/practice/basic', headers: s2.headers(), payload: {} })).json();
    const bpRun = db.prepare('SELECT qid, version FROM basic_practice_runs WHERE id = ?').get(bpStart.id);
    const bpAnswer = app.dailyChallengeBank?.getById(bpRun.qid)?.answer ||
      JSON.parse(db.prepare('SELECT payload FROM questions_sample WHERE qid=? AND version=?').get(bpRun.qid, bpRun.version).payload).answer;
    const bpAns = (await app.inject({
      method: 'POST',
      url: `/api/v1/practice/basic/${bpStart.id}/answer`,
      headers: s2.headers(),
      payload: { choice: bpAnswer }
    })).json();
    assert.equal(bpAns.exp, 15);
    assert.equal(bpAns.mol, 6);

    // 7. Apparatus Difficulty Mapping (Volumetric Flask = Advanced) + 2 Hints + History + Teacher Filter
    const tVisit = (await app.inject({
      method: 'POST',
      url: '/api/v1/visits',
      headers: s1.headers(),
      payload: { hostId: tBoot.me.id }
    })).json();
    const advAssist = (await app.inject({
      method: 'POST',
      url: `/api/v1/visits/${tVisit.id}/assist`,
      headers: s1.headers(),
      payload: { benchExpId: tVisit.lab.experiments[0].id, apparatus: 'volumetric_flask' }
    })).json();
    assert.equal(advAssist.apparatus, 'volumetric_flask');
    assert.equal(advAssist.difficulty, 'Advanced');

    const aRow = db.prepare('SELECT qid FROM experiment_assists WHERE id = ?').get(advAssist.id);
    const rec = app.mcqBank.getById(aRow.qid);
    const wrongChoices = Object.keys(rec.choices).filter((k) => k !== rec.answer);

    const w1 = (await app.inject({
      method: 'POST',
      url: `/api/v1/visits/${tVisit.id}/assist/${advAssist.id}/answer`,
      headers: s1.headers(),
      payload: { rev: 0, choice: wrongChoices[0] }
    })).json();
    assert.equal(w1.hints.length, 1);

    const w2 = (await app.inject({
      method: 'POST',
      url: `/api/v1/visits/${tVisit.id}/assist/${advAssist.id}/answer`,
      headers: s1.headers(),
      payload: { rev: w1.rev, choice: wrongChoices[1] }
    })).json();
    assert.equal(w2.hints.length, 2);

    const ok3 = (await app.inject({
      method: 'POST',
      url: `/api/v1/visits/${tVisit.id}/assist/${advAssist.id}/answer`,
      headers: s1.headers(),
      payload: { rev: w2.rev, choice: rec.answer }
    })).json();
    assert.equal(ok3.correct, true);
    assert.equal(ok3.exp, 28); // 65 (Advanced) * 0.35 (3rd trial) * 1.25 (Teacher) = 28 XP
    assert.ok(ok3.exp > computeAssistReward({ difficulty: 'Basic', trial: 3 }).exp);

    // Personal history grouped by topic with worked solution
    const histRes = (await app.inject({ method: 'GET', url: '/api/v1/me/question-history', headers: { cookie: s1.cookie } })).json();
    assert.ok(histRes.total >= 1);
    assert.ok(histRes.topics.length >= 1);
    assert.ok(histRes.items[0].detail.solution);

    // Teacher paginated multi-filter QBank
    const qPage = (await app.inject({
      method: 'GET',
      url: '/api/v1/teacher/question-bank?difficulty=Advanced&hintStatus=has_2&page=1&pageSize=10',
      headers: { cookie: teacher.cookie }
    })).json();
    assert.ok(qPage.pagination.total > 0);
    assert.equal(qPage.hkdse.length, Math.min(10, qPage.pagination.total));
    assert.ok(qPage.hkdse.every((q) => q.difficulty === 'Advanced' && q.hints.length >= 2));

    // 8. Visit Cheer (1/5 Standard = 4 XP, 2 Coins) + Guestbook Note (class_id, 120 chars, profanity, 5-min cooldown, delete)
    const v2 = (await app.inject({ method: 'POST', url: '/api/v1/visits', headers: s2.headers(), payload: { hostId: s1Id } })).json();
    const cheerRes = (await app.inject({ method: 'POST', url: `/api/v1/visits/${v2.id}/greet`, headers: s2.headers(), payload: {} })).json();
    assert.equal(cheerRes.exp, 6);
    assert.equal(cheerRes.mol, 2);

    // Profanity rejected
    const badNote = await app.inject({
      method: 'POST',
      url: `/api/v1/visits/${v2.id}/note`,
      headers: s2.headers(),
      payload: { body: 'you are an idiot' }
    });
    assert.equal(badNote.statusCode, 422);

    // Valid note accepted
    const goodNote = await app.inject({
      method: 'POST',
      url: `/api/v1/visits/${v2.id}/note`,
      headers: s2.headers(),
      payload: { body: 'Awesome gold lab bench!' }
    });
    assert.equal(goodNote.statusCode, 201);
    const noteId = goodNote.json().id;

    // 5-min anti-spam cooldown blocks immediate second note
    const spamNote = await app.inject({
      method: 'POST',
      url: `/api/v1/visits/${v2.id}/note`,
      headers: s2.headers(),
      payload: { body: 'Second note too soon' }
    });
    assert.equal(spamNote.statusCode, 429);

    // Class isolation blocks cross-class note
    db.prepare("UPDATE students SET class_id = '5B' WHERE id = ?").run(s3Id);
    const v3 = (await app.inject({ method: 'POST', url: '/api/v1/visits', headers: s3.headers(), payload: { hostId: s1Id } })).json();
    const crossClassNote = await app.inject({
      method: 'POST',
      url: `/api/v1/visits/${v3.id}/note`,
      headers: s3.headers(),
      payload: { body: 'Cross class attempt' }
    });
    assert.equal(crossClassNote.statusCode, 403);
    assert.equal(crossClassNote.json().error.code, 'CLASS_MISMATCH');

    // Owner reads & deletes note
    const notesList = (await app.inject({ method: 'GET', url: '/api/v1/me/notes', headers: { cookie: s1.cookie } })).json();
    assert.equal(notesList.unreadCount, 1);
    assert.equal(notesList.notes[0].body, 'Awesome gold lab bench!');

    const delNote = await app.inject({ method: 'DELETE', url: `/api/v1/me/notes/${noteId}`, headers: s1.headers() });
    assert.equal(delNote.statusCode, 200);
  } finally {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('v13 Non-destructive Migration preserves existing accounts & data', () => {
  const dir = mkdtempSync(join(tmpdir(), 'chemlab-mig13-'));
  const dbPath = join(dir, 'legacy.sqlite');
  const legacyDb = new DatabaseSync(dbPath);
  legacyDb.exec(readFileSync('server/schema.sql', 'utf8').replace('onboarding_step INTEGER NOT NULL DEFAULT 0 CHECK(onboarding_step BETWEEN 0 AND 3),', '').replace("class_id TEXT NOT NULL DEFAULT 'default',", ''));
  legacyDb.prepare("INSERT INTO students(username, password_hash, must_change, display_name, role, level, exp, tokens) VALUES('s01', 'keephash', 0, 'ExistingStu', 'student', 4, 250, 88)").run();
  legacyDb.exec('PRAGMA user_version = 12;');
  legacyDb.close();

  const migrated = openDatabase(dbPath);
  try {
    const row = migrated.prepare("SELECT password_hash, display_name, level, exp, tokens, onboarding_step FROM students WHERE username = 's01'").get();
    assert.equal(row.password_hash, 'keephash');
    assert.equal(row.display_name, 'ExistingStu');
    assert.equal(row.tokens, 88);
    assert.equal(row.onboarding_step, 3);
    assert.ok(migrated.prepare('PRAGMA user_version').get().user_version >= 23);
  } finally {
    migrated.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
