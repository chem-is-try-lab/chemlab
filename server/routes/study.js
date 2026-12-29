import { assertAllowedFields, authenticate } from '../http.js';
import { hkDay } from '../services/clock.js';
import { gradeExtension } from '../services/grading.js';
import { ApiError, creditStudent, runIdempotentTx } from '../services/transactions.js';
import { caps, reward } from '../../config/gameConfig.js';

function stageView(run, q) {
  if (run.phase === 'main') {
    return {
      id: run.id,
      rev: run.rev,
      phase: 'main',
      trial: run.trials + 1,
      unit: q.unit,
      stem: q.stem,
      choices: q.choices
    };
  }
  if (run.phase === 'concept') {
    return {
      id: run.id,
      rev: run.rev,
      phase: 'concept',
      unit: q.unit,
      stem: q.concept.stem,
      choices: q.concept.choices
    };
  }
  if (run.phase === 'extension') {
    return {
      id: run.id,
      rev: run.rev,
      phase: 'extension',
      unit: q.unit,
      stem: q.extension.stem
    };
  }
  if (run.phase === 'visit') {
    return {
      id: run.id,
      rev: run.rev,
      phase: 'visit',
      unit: q.unit,
      stem: q.stem,
      choices: q.choices
    };
  }
  return { id: run.id, rev: run.rev, phase: 'done' };
}

export default async function studyRoutes(fastify) {
  fastify.post('/runs', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    assertAllowedFields(req.body ?? {}, []);
    const key = req.headers['idempotency-key'];
    const now = fastify.now();

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body ?? {} },
      (db) => {
        const active = db
          .prepare(
            `SELECT r.id, r.qid, r.version, r.phase, r.trials, r.rev, q.payload
             FROM runs r
             JOIN questions_sample q ON q.qid = r.qid AND q.version = r.version
             WHERE r.student_id = ? AND r.visit_id IS NULL AND r.phase != 'done'`
          )
          .get(auth.user.id);

        if (active) {
          const q = JSON.parse(active.payload);
          return { status: 200, body: stageView(active, q) };
        }

        const nextQ = db
          .prepare(
            `SELECT q.qid, q.version, q.payload
             FROM questions_sample q
             INNER JOIN (
               SELECT qid, MAX(version) AS max_ver FROM questions_sample WHERE pool = 'main' GROUP BY qid
             ) latest ON latest.qid = q.qid AND latest.max_ver = q.version
             WHERE q.qid NOT IN (SELECT qid FROM runs WHERE student_id = ? AND visit_id IS NULL)
             ORDER BY random() LIMIT 1`
          )
          .get(auth.user.id);

        if (!nextQ) {
          return { status: 200, body: { phase: 'empty' } };
        }

        const res = db
          .prepare(
            `INSERT INTO runs(student_id, qid, version, visit_id, phase, trials, rev, started_at)
             VALUES(?, ?, ?, NULL, 'main', 0, 0, ?)`
          )
          .run(auth.user.id, nextQ.qid, nextQ.version, now);

        const q = JSON.parse(nextQ.payload);
        return {
          status: 201,
          body: {
            id: Number(res.lastInsertRowid),
            rev: 0,
            phase: 'main',
            trial: 1,
            unit: q.unit,
            stem: q.stem,
            choices: q.choices
          }
        };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });

  fastify.get('/runs/:id', async (req) => {
    const auth = authenticate(fastify.db, req);
    const runId = Number(req.params.id);
    if (!Number.isInteger(runId) || runId < 1) throw new ApiError(400, 'INVALID_RUN_ID');

    const run = fastify.db
      .prepare(
        `SELECT r.*, q.payload
         FROM runs r
         JOIN questions_sample q ON q.qid = r.qid AND q.version = r.version
         WHERE r.id = ? AND r.student_id = ?`
      )
      .get(runId, auth.user.id);

    if (!run) throw new ApiError(404, 'RUN_NOT_FOUND');
    const q = JSON.parse(run.payload);
    const view = stageView(run, q);

    if (run.phase === 'done' && q.extension) {
      const extAttempt = fastify.db
        .prepare("SELECT response, hits, total FROM question_attempts WHERE run_id = ? AND stage = 'extension'")
        .get(run.id);
      if (extAttempt) {
        const graded = gradeExtension(extAttempt.response, q.extension.points);
        view.extensionReview = {
          text: extAttempt.response,
          percent: graded.percent,
          reference: q.extension.reference,
          points: graded.points
        };
      }
    }
    return view;
  });

  fastify.post('/runs/:id/answers', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    const runId = Number(req.params.id);
    if (!Number.isInteger(runId) || runId < 1) throw new ApiError(400, 'INVALID_RUN_ID');
    assertAllowedFields(req.body, ['rev', 'stage', 'choice']);

    const { rev, stage, choice } = req.body;
    if (!Number.isInteger(rev) || rev < 0) throw new ApiError(400, 'INVALID_REV');
    if (!['main', 'concept', 'visit'].includes(stage)) throw new ApiError(422, 'INVALID_STAGE');
    if (typeof choice !== 'string') throw new ApiError(422, 'INVALID_CHOICE');

    const key = req.headers['idempotency-key'];
    const now = fastify.now();

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body },
      (db) => {
        const run = db
          .prepare(
            `SELECT r.*, q.payload
             FROM runs r
             LEFT JOIN questions_sample q ON q.qid = r.qid AND q.version = r.version
             WHERE r.id = ? AND r.student_id = ?`
          )
          .get(runId, auth.user.id);

        if (!run) throw new ApiError(404, 'RUN_NOT_FOUND');
        if (run.rev !== rev) throw new ApiError(409, 'STALE_REV', { rev: run.rev, phase: run.phase });
        if (run.phase !== stage) throw new ApiError(422, 'INVALID_STAGE', { phase: run.phase });

        const dc = fastify.dailyChallengeBank?.getById?.(run.qid);
        const q = dc
          ? { unit: dc.topic, stem: dc.stem, choices: dc.choices, answer: dc.answer, explanation: dc.explanation }
          : (run.payload ? JSON.parse(run.payload) : null);
        if (!q) throw new ApiError(404, 'QUESTION_NOT_FOUND');
        const target = stage === 'concept' ? q.concept : q;
        if (!Object.prototype.hasOwnProperty.call(target.choices, choice)) {
          throw new ApiError(422, 'INVALID_CHOICE');
        }

        const correct = choice === target.answer ? 1 : 0;
        const seq = run.rev + 1;
        const nextRev = run.rev + 1;

        if (stage === 'main') {
          const nextTrials = run.trials + 1;
          db.prepare(
            `INSERT INTO question_attempts(run_id, seq, stage, trial, response, correct, hits, total, created_at)
             VALUES(?, ?, 'main', ?, ?, ?, NULL, NULL, ?)`
          ).run(run.id, seq, nextTrials, choice, correct, now);

          if (!correct) {
            db.prepare("UPDATE runs SET phase = 'concept', trials = ?, rev = ? WHERE id = ?")
              .run(nextTrials, nextRev, run.id);
            return {
              status: 200,
              body: {
                correct: false,
                phase: 'concept',
                rev: nextRev,
                stem: q.concept.stem,
                choices: q.concept.choices
              }
            };
          }

          const [tok, exp] = reward(nextTrials);
          const updated = creditStudent(db, auth.user.id, `main:${run.qid}`, tok, exp, now);

          if (nextTrials === 1 && q.extension) {
            db.prepare("UPDATE runs SET phase = 'extension', trials = ?, rev = ?, solved_at = ? WHERE id = ?")
              .run(nextTrials, nextRev, now, run.id);
            return {
              status: 200,
              body: {
                correct: true,
                phase: 'extension',
                rev: nextRev,
                token: tok,
                exp,
                balance: updated,
                stem: q.extension.stem
              }
            };
          }

          db.prepare("UPDATE runs SET phase = 'done', trials = ?, rev = ?, solved_at = ? WHERE id = ?")
            .run(nextTrials, nextRev, now, run.id);
          return {
            status: 200,
            body: {
              correct: true,
              phase: 'done',
              rev: nextRev,
              token: tok,
              exp,
              balance: updated
            }
          };
        }

        if (stage === 'concept') {
          db.prepare(
            `INSERT INTO question_attempts(run_id, seq, stage, trial, response, correct, hits, total, created_at)
             VALUES(?, ?, 'concept', ?, ?, ?, NULL, NULL, ?)`
          ).run(run.id, seq, run.trials, choice, correct, now);

          if (!correct) {
            db.prepare('UPDATE runs SET rev = ? WHERE id = ?').run(nextRev, run.id);
            return {
              status: 200,
              body: {
                correct: false,
                phase: 'concept',
                rev: nextRev,
                hint: q.concept.hint || null
              }
            };
          }

          db.prepare("UPDATE runs SET phase = 'main', rev = ? WHERE id = ?").run(nextRev, run.id);
          return {
            status: 200,
            body: {
              correct: true,
              phase: 'main',
              rev: nextRev,
              trial: run.trials + 1,
              stem: q.stem,
              choices: q.choices
            }
          };
        }

        // stage === 'visit'
        db.prepare(
          `INSERT INTO question_attempts(run_id, seq, stage, trial, response, correct, hits, total, created_at)
           VALUES(?, ?, 'visit', 1, ?, ?, NULL, NULL, ?)`
        ).run(run.id, seq, choice, correct, now);

        db.prepare("UPDATE runs SET phase = 'done', trials = 1, rev = ?, solved_at = ? WHERE id = ?")
          .run(nextRev, now, run.id);

        if (!correct) {
          return {
            status: 200,
            body: { correct: false, phase: 'done', rev: nextRev, exp: 0, token: 0, answer: q.answer }
          };
        }

        const visit = db.prepare('SELECT id, host_id FROM visit_logs WHERE id = ?').get(run.visit_id);
        db.prepare('UPDATE visit_logs SET challenge_done = 1 WHERE id = ?').run(visit.id);
        const host = db.prepare('SELECT role FROM students WHERE id = ?').get(visit.host_id);
        const isTeacherHost = host?.role === 'teacher';

        const today = hkDay(now);
        db.prepare('INSERT OR IGNORE INTO daily_logs(student_id, day) VALUES(?, ?)').run(auth.user.id, today);
        const daily = db
          .prepare('SELECT visit_count FROM daily_logs WHERE student_id = ? AND day = ?')
          .get(auth.user.id, today);

        const [maxVisits, , tokGain, expGain] = caps.visit;
        db.prepare(
          `INSERT INTO answered_questions(student_id, qid, source_kind, topic, difficulty, apparatus, trials, first_try, xp_awarded, tokens_awarded, answered_at)
           VALUES(?, ?, ?, ?, 'Basic', 'beaker', 1, 1, ?, ?, ?)`
        ).run(auth.user.id, run.qid, isTeacherHost ? 'teacher_challenge' : 'visit', q.unit || 'General', expGain, tokGain, now);

        if (isTeacherHost) {
          const updated = creditStudent(db, auth.user.id, `teacher_chal:${run.id}`, tokGain, expGain, now);
          return {
            status: 200,
            body: { correct: true, phase: 'done', rev: nextRev, exp: expGain, token: tokGain, answer: q.answer, balance: updated }
          };
        }

        const hostEvent = `visit_day:${today}:${visit.host_id}`;
        const alreadyRewardedHost = db
          .prepare('SELECT 1 FROM ledger WHERE student_id = ? AND event = ?')
          .get(auth.user.id, hostEvent);

        if (!alreadyRewardedHost && daily.visit_count < maxVisits) {
          db.prepare('UPDATE daily_logs SET visit_count = visit_count + 1 WHERE student_id = ? AND day = ?')
            .run(auth.user.id, today);
          const updated = creditStudent(db, auth.user.id, hostEvent, tokGain, expGain, now);
          return {
            status: 200,
            body: { correct: true, phase: 'done', rev: nextRev, exp: expGain, token: tokGain, answer: q.answer, balance: updated }
          };
        }

        return {
          status: 200,
          body: { correct: true, phase: 'done', rev: nextRev, exp: 0, token: 0, answer: q.answer }
        };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });

  fastify.post('/runs/:id/extension', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    const runId = Number(req.params.id);
    if (!Number.isInteger(runId) || runId < 1) throw new ApiError(400, 'INVALID_RUN_ID');
    assertAllowedFields(req.body, ['rev', 'text']);

    const { rev, text } = req.body;
    if (!Number.isInteger(rev) || rev < 0) throw new ApiError(400, 'INVALID_REV');
    if (typeof text !== 'string') throw new ApiError(400, 'INVALID_EXTENSION_TEXT');

    const key = req.headers['idempotency-key'];
    const now = fastify.now();

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body },
      (db) => {
        const run = db
          .prepare(
            `SELECT r.*, q.payload
             FROM runs r
             JOIN questions_sample q ON q.qid = r.qid AND q.version = r.version
             WHERE r.id = ? AND r.student_id = ?`
          )
          .get(runId, auth.user.id);

        if (!run) throw new ApiError(404, 'RUN_NOT_FOUND');
        if (run.rev !== rev) throw new ApiError(409, 'STALE_REV', { rev: run.rev, phase: run.phase });
        if (run.phase !== 'extension') throw new ApiError(422, 'INVALID_STAGE', { phase: run.phase });

        const q = JSON.parse(run.payload);
        const graded = gradeExtension(text, q.extension.points);

        db.prepare(
          `INSERT INTO question_attempts(run_id, seq, stage, trial, response, correct, hits, total, created_at)
           VALUES(?, ?, 'extension', 1, ?, NULL, ?, ?, ?)`
        ).run(run.id, run.rev + 1, text, graded.hits, graded.total, now);

        db.prepare("UPDATE runs SET phase = 'done', rev = ? WHERE id = ?").run(run.rev + 1, run.id);

        let balance;
        if (graded.token > 0) {
          balance = creditStudent(db, auth.user.id, `ext:${run.qid}`, graded.token, 0, now);
        }

        return {
          status: 200,
          body: {
            phase: 'done',
            percent: graded.percent,
            token: graded.token,
            reference: q.extension.reference,
            points: graded.points,
            ...(balance ? { balance } : {})
          }
        };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });

  fastify.post('/runs/:id/skills', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    const runId = Number(req.params.id);
    if (!Number.isInteger(runId) || runId < 1) throw new ApiError(400, 'INVALID_RUN_ID');
    assertAllowedFields(req.body, ['inventoryId', 'rev']);

    const { inventoryId, rev } = req.body;
    if (!Number.isInteger(inventoryId) || inventoryId < 1) throw new ApiError(400, 'INVALID_INVENTORY_ID');
    if (!Number.isInteger(rev) || rev < 0) throw new ApiError(400, 'INVALID_REV');

    const key = req.headers['idempotency-key'];
    const now = fastify.now();

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body },
      (db) => {
        const run = db
          .prepare(
            `SELECT r.*, q.payload
             FROM runs r
             JOIN questions_sample q ON q.qid = r.qid AND q.version = r.version
             WHERE r.id = ? AND r.student_id = ?`
          )
          .get(runId, auth.user.id);

        if (!run) throw new ApiError(404, 'RUN_NOT_FOUND');
        if (run.rev !== rev) throw new ApiError(409, 'STALE_REV', { rev: run.rev, phase: run.phase });
        if (run.phase !== 'main') throw new ApiError(422, 'INVALID_STAGE', { phase: run.phase });

        const inv = db
          .prepare(
            `SELECT i.id, i.item_id, i.used_at, c.kind
             FROM inventory i
             JOIN catalog_items c ON c.item_id = i.item_id
             WHERE i.id = ? AND i.student_id = ?`
          )
          .get(inventoryId, auth.user.id);

        if (!inv || inv.kind !== 'skill') throw new ApiError(404, 'SKILL_NOT_FOUND');
        if (inv.used_at !== null) throw new ApiError(409, 'SKILL_ALREADY_USED');

        const q = JSON.parse(run.payload);
        const fieldMap = { hint: 'hint', formula: 'formula', unit: 'unitNote' };
        const field = fieldMap[inv.item_id];
        if (!field || typeof q[field] !== 'string' || !q[field].trim()) {
          throw new ApiError(422, 'SKILL_DATA_UNAVAILABLE');
        }

        const upd = db
          .prepare('UPDATE inventory SET used_at = ? WHERE id = ? AND student_id = ? AND used_at IS NULL')
          .run(now, inv.id, auth.user.id);
        if (Number(upd.changes) !== 1) {
          throw new ApiError(409, 'SKILL_ALREADY_USED');
        }

        return { status: 200, body: { [field]: q[field] } };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });
}
