import {
  assertAllowedFields,
  authenticate,
  getDuplicateDisplayNames,
  publicDisplayName,
  resolvePublicAvatar
} from '../http.js';
import { samplePeers } from './classroom.js';
import { ApiError, runIdempotentTx } from '../services/transactions.js';
import { hkDay } from '../services/clock.js';
import { ASSIST_RULES, EXPERIMENTS_BY_ID } from '../../config/gameConfig.js';
import {
  ensureTeacherDemoExperiment,
  getHostActiveExperiments,
  getMaterialsMap,
  getVisitorSummary,
  hkDayStartSec
} from './experiments.js';

export default async function visitRoutes(fastify) {
  fastify.post('/peers/refresh', async (req) => {
    const auth = authenticate(fastify.db, req);
    assertAllowedFields(req.body ?? {}, []);
    const teacher = fastify.db
      .prepare("SELECT id FROM students WHERE role = 'teacher'")
      .get();
    return {
      ids: samplePeers(fastify.db, auth.user.id),
      teacherId: teacher?.id ?? null
    };
  });

  fastify.post('/visits', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    assertAllowedFields(req.body, ['hostId']);
    const { hostId } = req.body;
    if (!Number.isInteger(hostId) || hostId < 1) {
      throw new ApiError(400, 'INVALID_HOST_ID');
    }
    if (hostId === auth.user.id) {
      throw new ApiError(422, 'CANNOT_VISIT_SELF');
    }

    const key = req.headers['idempotency-key'];
    const now = fastify.now();

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body },
      (db) => {
        const host = db
          .prepare('SELECT id, username, display_name, role, avatar FROM students WHERE id = ?')
          .get(hostId);
        if (!host) throw new ApiError(404, 'HOST_NOT_FOUND');

        if (host.role === 'teacher') {
          ensureTeacherDemoExperiment(db, host.id, now);
        }

        const dupes = getDuplicateDisplayNames(db);
        const ins = db
          .prepare('INSERT INTO visit_logs(visitor_id, host_id, visited_at, liked, challenge_done) VALUES(?, ?, ?, 0, 0)')
          .run(auth.user.id, hostId, now);

        const layout = db
          .prepare('SELECT revision, theme_id, placements, shell_style FROM lab_layouts WHERE student_id = ?')
          .get(hostId);

        let themeVariant = null;
        if (layout?.theme_id) {
          const inv = db
            .prepare('SELECT variant_id FROM inventory WHERE id = ? AND student_id = ?')
            .get(layout.theme_id, hostId);
          themeVariant = inv?.variant_id ?? null;
        }

        const hostExperiments = getHostActiveExperiments(db, hostId, auth.user.id, now);
        const hostApparatus = db
          .prepare('SELECT id, item_id, state FROM student_apparatus WHERE student_id = ? ORDER BY id ASC')
          .all(hostId);
        const hostMaterials = getMaterialsMap(db, hostId);
        const today = hkDay(now);
        const daily = db
          .prepare('SELECT classmate_visits, teacher_visited FROM daily_logs WHERE student_id = ? AND day = ?')
          .get(auth.user.id, today);

        return {
          status: 201,
          body: {
            id: Number(ins.lastInsertRowid),
            host: {
              id: host.id,
              role: host.role,
              display_name: publicDisplayName(host.username, host.display_name, dupes),
              avatar: resolvePublicAvatar(db, host.id, JSON.parse(host.avatar))
            },
            lab: {
              revision: layout?.revision ?? 0,
              theme: themeVariant,
              placements: layout ? JSON.parse(layout.placements) : [],
              shell_style: layout?.shell_style ? JSON.parse(layout.shell_style) : {},
              experiments: hostExperiments,
              apparatus: hostApparatus,
              materials: hostMaterials
            },
            visitQuota: {
              classmateToday: daily?.classmate_visits ?? 0,
              classmateCap: ASSIST_RULES.maxClassmateVisitsPerDay,
              teacherVisitedToday: Boolean(daily?.teacher_visited),
              teacherCap: ASSIST_RULES.maxTeacherVisitsPerDay
            }
          }
        };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });

  fastify.put('/visits/:id/like', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    const visitId = Number(req.params.id);
    if (!Number.isInteger(visitId) || visitId < 1) throw new ApiError(400, 'INVALID_VISIT_ID');
    assertAllowedFields(req.body, ['liked']);
    if (typeof req.body.liked !== 'boolean') throw new ApiError(400, 'INVALID_LIKED');

    const key = req.headers['idempotency-key'];
    const likedInt = req.body.liked ? 1 : 0;

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body },
      (db) => {
        const visit = db.prepare('SELECT visitor_id FROM visit_logs WHERE id = ?').get(visitId);
        if (!visit) throw new ApiError(404, 'VISIT_NOT_FOUND');
        if (visit.visitor_id !== auth.user.id) throw new ApiError(403, 'FORBIDDEN');

        db.prepare('UPDATE visit_logs SET liked = ? WHERE id = ?').run(likedInt, visitId);
        return { status: 200, body: { liked: req.body.liked } };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });

  fastify.get('/me/visitors', async (req) => {
    const auth = authenticate(fastify.db, req);
    const rawLimit = req.query?.limit !== undefined ? Number(req.query.limit) : 20;
    const limit = Number.isInteger(rawLimit) && rawLimit >= 1 && rawLimit <= 50 ? rawLimit : 20;
    const cursor = req.query?.cursor;

    let rows;
    if (typeof cursor === 'string' && cursor.includes(',')) {
      const [tsStr, idStr] = cursor.split(',');
      const cTs = Number(tsStr);
      const cId = Number(idStr);
      if (!Number.isInteger(cTs) || !Number.isInteger(cId)) {
        throw new ApiError(400, 'INVALID_CURSOR');
      }
      rows = fastify.db
        .prepare(
          `SELECT v.id, v.visitor_id, v.visited_at, v.liked, v.challenge_done,
                  s.username, s.display_name, s.avatar
           FROM visit_logs v
           JOIN students s ON s.id = v.visitor_id
           WHERE v.host_id = ? AND (v.visited_at < ? OR (v.visited_at = ? AND v.id < ?))
           ORDER BY v.visited_at DESC, v.id DESC
           LIMIT ?`
        )
        .all(auth.user.id, cTs, cTs, cId, limit + 1);
    } else {
      rows = fastify.db
        .prepare(
          `SELECT v.id, v.visitor_id, v.visited_at, v.liked, v.challenge_done,
                  s.username, s.display_name, s.avatar
           FROM visit_logs v
           JOIN students s ON s.id = v.visitor_id
           WHERE v.host_id = ?
           ORDER BY v.visited_at DESC, v.id DESC
           LIMIT ?`
        )
        .all(auth.user.id, limit + 1);
    }

    let next = null;
    if (rows.length > limit) {
      rows.pop();
      const tail = rows[rows.length - 1];
      next = `${tail.visited_at},${tail.id}`;
    }

    const dupes = getDuplicateDisplayNames(fastify.db);
    const assistByVisitStmt = fastify.db.prepare(
      `SELECT ea.solved_at, be.exp_id
       FROM experiment_assists ea
       JOIN bench_experiments be ON be.id = ea.bench_exp_id
       WHERE ea.visit_id = ? AND ea.solved_at IS NOT NULL LIMIT 1`
    );
    const todayStart = hkDayStartSec(fastify.now());
    const summary = getVisitorSummary(fastify.db, auth.user.id, todayStart);

    return {
      summary,
      rows: rows.map((r) => {
        const assist = assistByVisitStmt.get(r.id);
        const expDef = assist ? EXPERIMENTS_BY_ID.get(assist.exp_id) : null;
        return {
          id: r.id,
          visitorId: r.visitor_id,
          display_name: publicDisplayName(r.username, r.display_name, dupes),
          avatar: resolvePublicAvatar(fastify.db, r.visitor_id, JSON.parse(r.avatar)),
          visited_at: r.visited_at,
          liked: r.liked === 1,
          challenge_done: r.challenge_done === 1,
          assisted_exp_id: assist?.exp_id ?? null,
          assisted_exp_name: expDef?.name ?? null
        };
      }),
      next
    };
  });

  fastify.post('/visits/:id/challenge', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    const visitId = Number(req.params.id);
    if (!Number.isInteger(visitId) || visitId < 1) throw new ApiError(400, 'INVALID_VISIT_ID');
    assertAllowedFields(req.body ?? {}, []);

    const key = req.headers['idempotency-key'];
    const now = fastify.now();

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body ?? {} },
      (db) => {
        const visit = db.prepare('SELECT id, visitor_id FROM visit_logs WHERE id = ?').get(visitId);
        if (!visit) throw new ApiError(404, 'VISIT_NOT_FOUND');
        if (visit.visitor_id !== auth.user.id) throw new ApiError(403, 'FORBIDDEN');

        const existingRun = db
          .prepare(
            `SELECT r.id, r.phase, r.rev, q.payload
             FROM runs r
             JOIN questions_sample q ON q.qid = r.qid AND q.version = r.version
             WHERE r.visit_id = ?`
          )
          .get(visitId);

        if (existingRun) {
          if (existingRun.phase === 'done') {
            throw new ApiError(409, 'CHALLENGE_ALREADY_COMPLETED');
          }
          const q = JSON.parse(existingRun.payload);
          return {
            status: 200,
            body: {
              id: existingRun.id,
              rev: existingRun.rev,
              phase: 'visit',
              unit: q.unit,
              stem: q.stem,
              choices: q.choices
            }
          };
        }

        const nextQ = db
          .prepare(
            `SELECT q.qid, q.version, q.payload
             FROM questions_sample q
             INNER JOIN (
               SELECT qid, MAX(version) AS max_ver FROM questions_sample WHERE pool = 'visit' GROUP BY qid
             ) latest ON latest.qid = q.qid AND latest.max_ver = q.version
             ORDER BY random() LIMIT 1`
          )
          .get();

        if (!nextQ) throw new ApiError(404, 'NO_VISIT_QUESTIONS');

        const res = db
          .prepare(
            `INSERT INTO runs(student_id, qid, version, visit_id, phase, trials, rev, started_at)
             VALUES(?, ?, ?, ?, 'visit', 0, 0, ?)`
          )
          .run(auth.user.id, nextQ.qid, nextQ.version, visitId, now);

        const q = JSON.parse(nextQ.payload);
        return {
          status: 201,
          body: {
            id: Number(res.lastInsertRowid),
            rev: 0,
            phase: 'visit',
            unit: q.unit,
            stem: q.stem,
            choices: q.choices
          }
        };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });
}
