import {
  assertAllowedFields,
  authenticate,
  getDuplicateDisplayNames,
  publicDisplayName,
  resolvePublicAvatar
} from '../http.js';
import { samplePeers } from './classroom.js';
import { ApiError, creditStudent, runIdempotentTx } from '../services/transactions.js';
import { tryGrantRoyalAnimalSkin } from '../services/royalSkins.js';
import { computeCheerReward } from '../services/rewards.js';
import { gradeExtension } from '../services/grading.js';
import { hkDay, hkDayBounds } from '../services/clock.js';
import { ASSIST_RULES, CHALLENGE_REWARD, EXPERIMENTS_BY_ID, GREET_REWARD, LIMITED_GIFT_ITEM_IDS } from '../../config/gameConfig.js';
import {
  ensureTeacherDemoExperiment,
  getHostActiveExperiments,
  getMaterialsMap,
  getVisitorSummary,
  hkDayStartSec
} from './experiments.js';

export function ensureDailyAssistAward(db, now) {
  const prevDay = hkDay(now - 86400);
  const existing = db.prepare('SELECT id FROM daily_assist_awards WHERE day = ? LIMIT 1').get(prevDay);
  if (existing) return;

  const { startSec, endSec } = hkDayBounds(prevDay);
  const counts = db
    .prepare(
      `SELECT ea.host_id AS student_id, COUNT(*) AS assist_count,
              s.username, s.display_name, s.class_id
       FROM experiment_assists ea
       JOIN students s ON s.id = ea.host_id
       WHERE ea.solved_at >= ? AND ea.solved_at < ? AND s.role = 'student'
       GROUP BY ea.host_id
       ORDER BY assist_count DESC`
    )
    .all(startSec, endSec);
  if (counts.length === 0) return;

  const maxAssist = Number(counts[0].assist_count || 0);
  if (maxAssist <= 0) return;
  let tied = counts.filter((c) => Number(c.assist_count) === maxAssist);

  const visitStmt = db.prepare(
    'SELECT COUNT(*) AS n FROM visit_logs WHERE host_id = ? AND visited_at >= ? AND visited_at < ?'
  );
  tied = tied.map((c) => ({ ...c, visit_count: Number(visitStmt.get(c.student_id, startSec, endSec)?.n || 0) }));
  if (tied.length > 1) {
    const maxVisits = Math.max(...tied.map((c) => c.visit_count));
    tied = tied.filter((c) => c.visit_count === maxVisits);
  }
  if (tied.length > 3) {
    // Shuffle deterministically or randomly and pick 3
    for (let i = tied.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [tied[i], tied[j]] = [tied[j], tied[i]];
    }
    tied = tied.slice(0, 3);
  }

  const dupes = getDuplicateDisplayNames(db);
  const insAward = db.prepare(
    'INSERT OR IGNORE INTO daily_assist_awards(day, student_id, assist_count, visit_count) VALUES(?, ?, ?, ?)'
  );
  const winnerNames = [];
  for (const w of tied) {
    insAward.run(prevDay, w.student_id, maxAssist, w.visit_count);
    winnerNames.push(publicDisplayName(w.username, w.display_name, dupes));
  }

  const classId = tied[0]?.class_id || 'default';
  const msg = `Award (${prevDay.slice(5)}): ${winnerNames.join(', ')} (${maxAssist} assists) won Golden Gift!`;
  db.prepare(
    "INSERT INTO teacher_board_messages(class_id, author_id, author_name, author_role, kind, body, pinned, created_at) VALUES(?, NULL, 'ChemLab Award', 'system', 'award', ?, 1, ?)"
  ).run(classId, msg.slice(0, 200), now);
}

export default async function visitRoutes(fastify) {
  // In-memory live presence (zero SQLite disk writes on heartbeat; 30s profile cache)
  const presenceRooms = new Map();
  const profileCache = new Map();
  const MAX_VISIBLE_PEERS = 12;

  function getCachedPublicProfile(userId) {
    const nowMs = Date.now();
    const cached = profileCache.get(userId);
    if (cached && nowMs - cached.ts < 30_000) return cached.data;
    const row = fastify.db
      .prepare('SELECT id, username, display_name, avatar FROM students WHERE id = ?')
      .get(userId);
    if (!row) return null;
    const dupes = getDuplicateDisplayNames(fastify.db);
    const data = {
      id: row.id,
      display_name: publicDisplayName(row.username, row.display_name, dupes),
      avatar: resolvePublicAvatar(fastify.db, row.id, JSON.parse(row.avatar || '{}'))
    };
    profileCache.set(userId, { ts: nowMs, data });
    return data;
  }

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
          .prepare('SELECT id, username, display_name, role, level, avatar FROM students WHERE id = ?')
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
        const greetedToday = Boolean(
          db.prepare('SELECT 1 FROM ledger WHERE student_id = ? AND event = ?')
            .get(auth.user.id, `greet:${today}:${hostId}`)
        );
        const challengedOwnerToday = Boolean(
          db.prepare('SELECT 1 FROM lab_challenges WHERE sender_id = ? AND recipient_id = ? AND day = ?')
            .get(auth.user.id, hostId, today)
        );

        return {
          status: 201,
          body: {
            id: Number(ins.lastInsertRowid),
            greetedToday,
            challengedOwnerToday,
            host: {
              id: host.id,
              role: host.role,
              level: host.role === 'teacher' ? Math.max(50, Number(host.level) || 50) : Math.max(1, Number(host.level) || 1),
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
        const visit = db.prepare('SELECT id, visitor_id, host_id FROM visit_logs WHERE id = ?').get(visitId);
        if (!visit) throw new ApiError(404, 'VISIT_NOT_FOUND');
        if (visit.visitor_id !== auth.user.id) throw new ApiError(403, 'FORBIDDEN');
        const host = db.prepare('SELECT id, role FROM students WHERE id = ?').get(visit.host_id);
        const isTeacherHost = host?.role === 'teacher';

        const existingRun = db
          .prepare(
            `SELECT r.id, r.qid, r.phase, r.rev, q.payload
             FROM runs r
             LEFT JOIN questions_sample q ON q.qid = r.qid AND q.version = r.version
             WHERE r.visit_id = ?
             ORDER BY r.id DESC LIMIT 1`
          )
          .get(visitId);

        if (existingRun && existingRun.phase !== 'done') {
          const dcExisting = fastify.dailyChallengeBank?.getById?.(existingRun.qid);
          if (dcExisting) {
            return {
              status: 200,
              body: {
                id: existingRun.id,
                rev: existingRun.rev,
                phase: 'visit',
                ...fastify.dailyChallengeBank.toClientPayload(dcExisting)
              }
            };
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

        if (isTeacherHost) {
          const st = db.prepare('SELECT teacher_challenge_at FROM students WHERE id = ?').get(auth.user.id);
          const lastAt = Number(st?.teacher_challenge_at || 0);
          const nextAllowedAt = lastAt + 7200;
          if (lastAt > 0 && now < nextAllowedAt) {
            throw new ApiError(409, 'TEACHER_CHALLENGE_COOLDOWN', {
              nextSec: nextAllowedAt - now,
              nextAllowedAt
            });
          }
        } else if (existingRun && existingRun.phase === 'done') {
          throw new ApiError(409, 'CHALLENGE_ALREADY_COMPLETED');
        }

        if (isTeacherHost && fastify.dailyChallengeBank?.size > 0) {
          const seenRuns = db.prepare('SELECT qid FROM runs WHERE student_id = ?').all(auth.user.id);
          const seenAns = db.prepare("SELECT qid FROM answered_questions WHERE student_id = ? AND qid LIKE 'dc:%'").all(auth.user.id);
          const excludeIds = new Set([...seenRuns.map((r) => r.qid), ...seenAns.map((r) => r.qid)]);
          const excludeCoreIds = new Set(
            [...excludeIds].map((qid) => fastify.dailyChallengeBank.getById(qid)?.coreId).filter(Boolean)
          );
          const dcPick = fastify.dailyChallengeBank.pickForChallenge({ excludeIds, excludeCoreIds });
          if (dcPick) {
            db.prepare(
              "INSERT OR IGNORE INTO questions_sample(qid, version, unit, pool, payload) VALUES(?, 1, ?, 'visit', '{}')"
            ).run(dcPick.qid, dcPick.topic || 'General');
            const res = db
              .prepare(
                `INSERT INTO runs(student_id, qid, version, visit_id, phase, trials, rev, started_at)
                 VALUES(?, ?, 1, ?, 'visit', 0, 0, ?)`
              )
              .run(auth.user.id, dcPick.qid, visitId, now);
            if (isTeacherHost) {
              db.prepare('UPDATE students SET teacher_challenge_at = ? WHERE id = ?').run(now, auth.user.id);
            }
            return {
              status: 201,
              body: {
                id: Number(res.lastInsertRowid),
                rev: 0,
                phase: 'visit',
                ...fastify.dailyChallengeBank.toClientPayload(dcPick)
              }
            };
          }
        }

        const nextQ = db
          .prepare(
            `SELECT q.qid, q.version, q.payload
             FROM questions_sample q
             INNER JOIN (
               SELECT qid, MAX(version) AS max_ver FROM questions_sample WHERE pool = 'visit' GROUP BY qid
             ) latest ON latest.qid = q.qid AND latest.max_ver = q.version
             WHERE q.qid NOT IN (SELECT qid FROM runs WHERE student_id = ?)
             ORDER BY random() LIMIT 1`
          )
          .get(auth.user.id) || db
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
        if (isTeacherHost) {
          db.prepare('UPDATE students SET teacher_challenge_at = ? WHERE id = ?').run(now, auth.user.id);
        }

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

  // -------- Greet / Cheer Classmate or Teacher (1/5 Standard: 4 XP, 2 Coins; daily cap + per-host cooldown) --------
  fastify.post('/visits/:id/greet', async (req, reply) => {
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
        const visit = db.prepare('SELECT id, visitor_id, host_id FROM visit_logs WHERE id = ?').get(visitId);
        if (!visit) throw new ApiError(404, 'VISIT_NOT_FOUND');
        if (visit.visitor_id !== auth.user.id) throw new ApiError(403, 'FORBIDDEN');
        const host = db.prepare('SELECT id, username, display_name, role FROM students WHERE id = ?').get(visit.host_id);
        if (!host) throw new ApiError(404, 'HOST_NOT_FOUND');

        const today = hkDay(now);
        const eventKey = `greet:${today}:${host.id}`;
        const exists = db.prepare('SELECT 1 FROM ledger WHERE student_id = ? AND event = ?').get(auth.user.id, eventKey);
        if (exists) throw new ApiError(409, 'ALREADY_GREETED_TODAY');

        const cheersToday = db
          .prepare('SELECT COUNT(*) AS n FROM ledger WHERE student_id = ? AND event LIKE ?')
          .get(auth.user.id, `greet:${today}:%`).n;
        const dailyCap = GREET_REWARD.dailyCap || 5;
        if (cheersToday >= dailyCap) {
          throw new ApiError(409, 'CHEER_DAILY_LIMIT', { dailyCap });
        }

        const isTeacher = host.role === 'teacher';
        const { exp: expGain, tokens: coinGain } = computeCheerReward();
        const balance = creditStudent(db, auth.user.id, eventKey, coinGain, expGain, now);
        const dupes = getDuplicateDisplayNames(db);
        return {
          status: 200,
          body: {
            greeted: true,
            isTeacher,
            exp: expGain,
            mol: coinGain,
            token: coinGain,
            cheersToday: cheersToday + 1,
            dailyCap,
            hostName: publicDisplayName(host.username, host.display_name, dupes),
            balance
          }
        };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });

  // -------- Visit Guestbook / Lab Notes (class_id isolation, 120 chars, profanity filter, anti-spam cooldown) --------
  const NOTE_BLOCKED_TERMS = [
    'fuck', 'shit', 'bitch', 'asshole', 'cunt', 'dick', 'slut', 'whore',
    'kill yourself', 'kys', 'idiot', 'stupid',
    '屌', '撚', '鳩', '柒', '屄', '操你', '幹你', '白痴', '智障', '去死'
  ];

  fastify.post('/visits/:id/note', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    const visitId = Number(req.params.id);
    if (!Number.isInteger(visitId) || visitId < 1) throw new ApiError(400, 'INVALID_VISIT_ID');
    assertAllowedFields(req.body, ['body']);
    const rawBody = typeof req.body.body === 'string' ? req.body.body.normalize('NFKC').trim().replace(/\s+/g, ' ') : '';
    if (!rawBody || rawBody.length > 120) {
      throw new ApiError(422, 'INVALID_NOTE_LENGTH');
    }
    const lower = rawBody.toLowerCase();
    for (const term of NOTE_BLOCKED_TERMS) {
      if (lower.includes(term)) {
        throw new ApiError(422, 'NOTE_FORBIDDEN_CONTENT');
      }
    }

    const key = req.headers['idempotency-key'];
    const now = fastify.now();

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body },
      (db) => {
        const visit = db.prepare('SELECT id, visitor_id, host_id FROM visit_logs WHERE id = ?').get(visitId);
        if (!visit) throw new ApiError(404, 'VISIT_NOT_FOUND');
        if (visit.visitor_id !== auth.user.id) throw new ApiError(403, 'FORBIDDEN');

        const host = db.prepare('SELECT id, class_id, username, display_name FROM students WHERE id = ?').get(visit.host_id);
        if (!host) throw new ApiError(404, 'HOST_NOT_FOUND');
        const authorClass = auth.user.class_id || 'default';
        const hostClass = host.class_id || 'default';
        if (authorClass !== hostClass) {
          throw new ApiError(403, 'CLASS_MISMATCH');
        }

        // Anti-spam: 5-minute cooldown per host + max 10 notes/day per author
        const recent = db
          .prepare('SELECT created_at FROM lab_notes WHERE author_id = ? AND host_id = ? AND deleted_at IS NULL ORDER BY id DESC LIMIT 1')
          .get(auth.user.id, host.id);
        if (recent && now - recent.created_at < 300) {
          throw new ApiError(429, 'NOTE_COOLDOWN', { retryAfter: 300 - (now - recent.created_at) });
        }
        const dayStart = hkDayStartSec(now);
        const todayCount = db
          .prepare('SELECT COUNT(*) AS n FROM lab_notes WHERE author_id = ? AND created_at >= ? AND deleted_at IS NULL')
          .get(auth.user.id, dayStart).n;
        if (todayCount >= 10) {
          throw new ApiError(409, 'NOTE_DAILY_LIMIT');
        }

        const ins = db
          .prepare(
            `INSERT INTO lab_notes(host_id, author_id, class_id, body, is_read, created_at)
             VALUES(?, ?, ?, ?, 0, ?)`
          )
          .run(host.id, auth.user.id, hostClass, rawBody, now);

        return {
          status: 201,
          body: {
            id: Number(ins.lastInsertRowid),
            host_id: host.id,
            body: rawBody,
            created_at: now
          }
        };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });

  fastify.get('/me/notes', async (req) => {
    const auth = authenticate(fastify.db, req);
    const dupes = getDuplicateDisplayNames(fastify.db);
    const rows = fastify.db
      .prepare(
        `SELECT n.id, n.host_id, n.author_id, n.class_id, n.body, n.is_read, n.created_at,
                s.username, s.display_name, s.role
         FROM lab_notes n
         JOIN students s ON s.id = n.author_id
         WHERE n.host_id = ? AND n.deleted_at IS NULL
         ORDER BY n.id DESC
         LIMIT 50`
      )
      .all(auth.user.id);

    const unreadCount = rows.filter((r) => r.is_read === 0).length;
    return {
      unreadCount,
      notes: rows.map((r) => ({
        id: r.id,
        author_id: r.author_id,
        author_name: publicDisplayName(r.username, r.display_name, dupes),
        author_role: r.role,
        body: r.body,
        is_read: r.is_read === 1,
        created_at: r.created_at
      }))
    };
  });

  fastify.post('/me/notes/read', async (req) => {
    const auth = authenticate(fastify.db, req);
    assertAllowedFields(req.body ?? {}, []);
    fastify.db
      .prepare('UPDATE lab_notes SET is_read = 1 WHERE host_id = ? AND deleted_at IS NULL AND is_read = 0')
      .run(auth.user.id);
    return { ok: true, unreadCount: 0 };
  });

  fastify.delete('/me/notes/:noteId', async (req) => {
    const auth = authenticate(fastify.db, req);
    const noteId = Number(req.params.noteId);
    if (!Number.isInteger(noteId) || noteId < 1) throw new ApiError(400, 'INVALID_NOTE_ID');
    const note = fastify.db.prepare('SELECT id, host_id, author_id, deleted_at FROM lab_notes WHERE id = ?').get(noteId);
    if (!note || note.deleted_at !== null) throw new ApiError(404, 'NOTE_NOT_FOUND');
    if (note.host_id !== auth.user.id && note.author_id !== auth.user.id && auth.user.role !== 'teacher') {
      throw new ApiError(403, 'FORBIDDEN');
    }
    fastify.db.prepare('UPDATE lab_notes SET deleted_at = ? WHERE id = ?').run(fastify.now(), noteId);
    return { ok: true, id: noteId };
  });

  // -------- Send a slightly difficult challenge question to the Lab Owner --------
  fastify.post('/visits/:id/challenge-owner', async (req, reply) => {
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
        const visit = db.prepare('SELECT id, visitor_id, host_id FROM visit_logs WHERE id = ?').get(visitId);
        if (!visit) throw new ApiError(404, 'VISIT_NOT_FOUND');
        if (visit.visitor_id !== auth.user.id) throw new ApiError(403, 'FORBIDDEN');
        const host = db.prepare('SELECT id, username, display_name FROM students WHERE id = ?').get(visit.host_id);
        if (!host) throw new ApiError(404, 'HOST_NOT_FOUND');

        const today = hkDay(now);
        const dup = db
          .prepare('SELECT id FROM lab_challenges WHERE sender_id = ? AND recipient_id = ? AND day = ?')
          .get(auth.user.id, host.id, today);
        if (dup) throw new ApiError(409, 'ALREADY_CHALLENGED_OWNER_TODAY');

        const recipientDailyCount = db
          .prepare('SELECT COUNT(*) AS n FROM lab_challenges WHERE recipient_id = ? AND day = ?')
          .get(host.id, today).n;
        if (recipientDailyCount >= 5) {
          throw new ApiError(409, 'RECIPIENT_CHALLENGE_LIMIT', { dailyCap: 5 });
        }

        if (fastify.dailyChallengeBank?.size > 0) {
          const seenRows = db
            .prepare('SELECT DISTINCT qid FROM lab_challenges WHERE recipient_id = ?')
            .all(host.id);
          const excludeIds = new Set(seenRows.map((r) => r.qid));
          const excludeCoreIds = new Set(
            seenRows.map((r) => fastify.dailyChallengeBank.getById(r.qid)?.coreId).filter(Boolean)
          );
          const dcPick = fastify.dailyChallengeBank.pickForChallenge({ excludeIds, excludeCoreIds });
          if (dcPick) {
            const ins = db
              .prepare(
                `INSERT INTO lab_challenges(sender_id, recipient_id, visit_id, day, qid, version, status, phase, trials, rev, created_at)
                 VALUES(?, ?, ?, ?, ?, 1, 'pending', 'main', 0, 0, ?)`
              )
              .run(auth.user.id, host.id, visit.id, today, dcPick.id, now);
            const dupes = getDuplicateDisplayNames(db);
            return {
              status: 201,
              body: {
                id: Number(ins.lastInsertRowid),
                recipientName: publicDisplayName(host.username, host.display_name, dupes),
                unit: dcPick.topic
              }
            };
          }
        }

        const nextQ = db
          .prepare(
            `SELECT q.qid, q.version, q.unit
             FROM questions_sample q
             WHERE q.pool IN ('visit', 'teacher', 'main')
               AND q.qid NOT IN (SELECT qid FROM lab_challenges WHERE recipient_id = ?)
               AND q.qid NOT IN (SELECT qid FROM runs WHERE student_id = ?)
             ORDER BY CASE WHEN q.pool = 'visit' THEN 0 WHEN q.pool = 'main' THEN 1 ELSE 2 END, random()
             LIMIT 1`
          )
          .get(host.id, host.id) || db
          .prepare(
            `SELECT q.qid, q.version, q.unit
             FROM questions_sample q
             WHERE q.pool IN ('visit', 'teacher', 'main')
             ORDER BY random() LIMIT 1`
          )
          .get();

        if (!nextQ) throw new ApiError(404, 'NO_VISIT_QUESTIONS');

        const ins = db
          .prepare(
            `INSERT INTO lab_challenges(sender_id, recipient_id, visit_id, day, qid, version, status, phase, trials, rev, created_at)
             VALUES(?, ?, ?, ?, ?, ?, 'pending', 'main', 0, 0, ?)`
          )
          .run(auth.user.id, host.id, visit.id, today, nextQ.qid, nextQ.version, now);

        const dupes = getDuplicateDisplayNames(db);
        return {
          status: 201,
          body: {
            id: Number(ins.lastInsertRowid),
            recipientName: publicDisplayName(host.username, host.display_name, dupes),
            unit: nextQ.unit
          }
        };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });

  // -------- Incoming Lab Challenges Inbox & Accept/Answer/Extension --------
  fastify.get('/me/challenges', async (req) => {
    const auth = authenticate(fastify.db, req);
    const dupes = getDuplicateDisplayNames(fastify.db);
    const rows = fastify.db
      .prepare(
        `SELECT c.*, s.username, s.display_name, q.unit AS sample_unit
         FROM lab_challenges c
         JOIN students s ON s.id = c.sender_id
         LEFT JOIN questions_sample q ON q.qid = c.qid AND q.version = c.version
         WHERE c.recipient_id = ?
         ORDER BY CASE WHEN c.status = 'pending' THEN 0 ELSE 1 END, c.id DESC
         LIMIT 40`
      )
      .all(auth.user.id);

    const mapped = rows.map((r) => {
      const dc = fastify.dailyChallengeBank?.getById(r.qid);
      return {
        id: r.id,
        sender_id: r.sender_id,
        sender_name: publicDisplayName(r.username, r.display_name, dupes),
        unit: dc?.topic || r.sample_unit || 'Chemistry',
        status: r.status,
        phase: r.phase,
        coins_awarded: r.coins_awarded + r.ext_coins,
        exp_awarded: r.exp_awarded,
        created_at: r.created_at,
        completed_at: r.completed_at
      };
    });
    const today = hkDay(fastify.now());
    const todayCount = fastify.db
      .prepare('SELECT COUNT(*) AS n FROM lab_challenges WHERE recipient_id = ? AND day = ?')
      .get(auth.user.id, today).n;
    return {
      pending: mapped.filter((x) => x.status === 'pending'),
      completed: mapped.filter((x) => x.status === 'completed'),
      todayCount,
      dailyCap: 5
    };
  });

  fastify.post('/challenges/:id/accept', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    const chalId = Number(req.params.id);
    if (!Number.isInteger(chalId) || chalId < 1) throw new ApiError(400, 'INVALID_CHALLENGE_ID');
    assertAllowedFields(req.body ?? {}, []);

    const row = fastify.db
      .prepare(
        `SELECT c.*, s.username, s.display_name, q.payload, q.unit AS sample_unit
         FROM lab_challenges c
         JOIN students s ON s.id = c.sender_id
         LEFT JOIN questions_sample q ON q.qid = c.qid AND q.version = c.version
         WHERE c.id = ? AND c.recipient_id = ?`
      )
      .get(chalId, auth.user.id);
    if (!row) throw new ApiError(404, 'CHALLENGE_NOT_FOUND');
    if (row.status === 'completed') throw new ApiError(409, 'CHALLENGE_ALREADY_COMPLETED');

    const dupes = getDuplicateDisplayNames(fastify.db);
    const dc = fastify.dailyChallengeBank?.getById(row.qid);
    if (dc) {
      return reply.code(200).send({
        id: row.id,
        rev: row.rev,
        phase: 'main',
        trials: row.trials,
        senderName: publicDisplayName(row.username, row.display_name, dupes),
        ...fastify.dailyChallengeBank.toClientPayload(dc)
      });
    }
    if (!row.payload) throw new ApiError(404, 'QUESTION_NOT_FOUND');
    const q = JSON.parse(row.payload);
    if (row.phase === 'extension' && q.extension) {
      return reply.code(200).send({
        id: row.id,
        rev: row.rev,
        phase: 'extension',
        senderName: publicDisplayName(row.username, row.display_name, dupes),
        unit: row.sample_unit,
        stem: q.extension.stem
      });
    }
    return reply.code(200).send({
      id: row.id,
      rev: row.rev,
      phase: 'main',
      trials: row.trials,
      senderName: publicDisplayName(row.username, row.display_name, dupes),
      unit: row.sample_unit,
      stem: q.stem,
      choices: q.choices
    });
  });

  fastify.post('/challenges/:id/answer', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    const chalId = Number(req.params.id);
    if (!Number.isInteger(chalId) || chalId < 1) throw new ApiError(400, 'INVALID_CHALLENGE_ID');
    assertAllowedFields(req.body, ['rev', 'choice']);
    const { rev, choice } = req.body;
    if (!Number.isInteger(rev) || rev < 0) throw new ApiError(400, 'INVALID_REV');
    if (typeof choice !== 'string') throw new ApiError(422, 'INVALID_CHOICE');

    const key = req.headers['idempotency-key'];
    const now = fastify.now();

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body },
      (db) => {
        const row = db
          .prepare(
            `SELECT c.*, q.payload, q.unit AS sample_unit
             FROM lab_challenges c
             LEFT JOIN questions_sample q ON q.qid = c.qid AND q.version = c.version
             WHERE c.id = ? AND c.recipient_id = ?`
          )
          .get(chalId, auth.user.id);
        if (!row) throw new ApiError(404, 'CHALLENGE_NOT_FOUND');
        if (row.status === 'completed') throw new ApiError(409, 'CHALLENGE_ALREADY_COMPLETED');
        if (row.rev !== rev) throw new ApiError(409, 'STALE_REV', { rev: row.rev, phase: row.phase });
        if (row.phase !== 'main') throw new ApiError(422, 'INVALID_STAGE');

        const dc = fastify.dailyChallengeBank?.getById(row.qid);
        const q = dc
          ? { unit: dc.topic, choices: dc.choices, answer: dc.answer, explanation: dc.explanation }
          : row.payload
            ? { ...JSON.parse(row.payload), unit: row.sample_unit }
            : null;
        if (!q) throw new ApiError(404, 'QUESTION_NOT_FOUND');
        if (!Object.prototype.hasOwnProperty.call(q.choices, choice)) {
          throw new ApiError(422, 'INVALID_CHOICE');
        }

        const nextTrials = row.trials + 1;
        const nextRev = row.rev + 1;
        if (choice !== q.answer) {
          db.prepare(
            "UPDATE lab_challenges SET status = 'completed', phase = 'done', trials = ?, rev = ?, coins_awarded = 0, exp_awarded = 0, completed_at = ? WHERE id = ?"
          ).run(nextTrials, nextRev, now, chalId);
          db.prepare(
            `INSERT INTO answered_questions(student_id, qid, source_kind, topic, difficulty, apparatus, trials, first_try, xp_awarded, tokens_awarded, answered_at)
             VALUES(?, ?, 'challenge', ?, 'Basic', 'beaker', ?, 0, 0, 0, ?)`
          ).run(auth.user.id, row.qid, q.unit || 'General', nextTrials, now);
          return {
            status: 200,
            body: {
              correct: false,
              phase: 'done',
              rev: nextRev,
              trials: nextTrials,
              token: 0,
              exp: 0,
              answer: q.answer,
              explanation: q.explanation || ''
            }
          };
        }

        const [coins, exp] = CHALLENGE_REWARD.rewardByTrial(nextTrials);
        const balance = creditStudent(db, auth.user.id, `lab_chal:${chalId}`, coins, exp, now);
        db.prepare(
          "UPDATE lab_challenges SET status = 'completed', phase = 'done', trials = ?, rev = ?, coins_awarded = ?, exp_awarded = ?, completed_at = ? WHERE id = ?"
        ).run(nextTrials, nextRev, coins, exp, now, chalId);
        db.prepare(
          `INSERT INTO answered_questions(student_id, qid, source_kind, topic, difficulty, apparatus, trials, first_try, xp_awarded, tokens_awarded, answered_at)
           VALUES(?, ?, 'challenge', ?, 'Basic', 'beaker', ?, ?, ?, ?, ?)`
        ).run(auth.user.id, row.qid, q.unit || 'General', nextTrials, nextTrials === 1 ? 1 : 0, exp, coins, now);
        return {
          status: 200,
          body: {
            correct: true,
            phase: 'done',
            rev: nextRev,
            token: coins,
            exp,
            answer: q.answer,
            explanation: q.explanation || '',
            balance
          }
        };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });

  fastify.post('/challenges/:id/extension', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    const chalId = Number(req.params.id);
    if (!Number.isInteger(chalId) || chalId < 1) throw new ApiError(400, 'INVALID_CHALLENGE_ID');
    assertAllowedFields(req.body, ['rev', 'text']);
    const { rev, text } = req.body;
    if (!Number.isInteger(rev) || rev < 0) throw new ApiError(400, 'INVALID_REV');
    if (typeof text !== 'string' || text.length > 600) throw new ApiError(422, 'INVALID_EXTENSION');

    const key = req.headers['idempotency-key'];
    const now = fastify.now();

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body },
      (db) => {
        const row = db
          .prepare(
            `SELECT c.*, q.payload
             FROM lab_challenges c
             JOIN questions_sample q ON q.qid = c.qid AND q.version = c.version
             WHERE c.id = ? AND c.recipient_id = ?`
          )
          .get(chalId, auth.user.id);
        if (!row) throw new ApiError(404, 'CHALLENGE_NOT_FOUND');
        if (row.rev !== rev || row.phase !== 'extension') throw new ApiError(409, 'STALE_REV');

        const q = JSON.parse(row.payload);
        const graded = gradeExtension(text, q.extension);
        const extCoins = CHALLENGE_REWARD.extensionBonus(graded.hits, graded.total);
        const balance = extCoins > 0
          ? creditStudent(db, auth.user.id, `lab_chal_ext:${chalId}`, extCoins, 0, now)
          : db.prepare('SELECT tokens, exp, level FROM students WHERE id = ?').get(auth.user.id);

        db.prepare(
          "UPDATE lab_challenges SET status = 'completed', phase = 'done', rev = rev + 1, ext_coins = ?, completed_at = ? WHERE id = ?"
        ).run(extCoins, now, chalId);

        return {
          status: 200,
          body: {
            token: extCoins,
            hits: graded.hits,
            total: graded.total,
            percent: graded.percent,
            points: graded.points,
            reference: q.extension.reference,
            balance
          }
        };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });

  // -------- Live Lab Multiplayer Presence Heartbeat --------
  fastify.post('/presence/heartbeat', async (req) => {
    const auth = authenticate(fastify.db, req);
    assertAllowedFields(req.body, ['labOwnerId', 'x', 'z', 'yaw']);
    const labOwnerId = Number(req.body?.labOwnerId);
    if (!Number.isInteger(labOwnerId) || labOwnerId < 1) {
      throw new ApiError(400, 'INVALID_LAB_OWNER_ID');
    }
    const x = Number.isFinite(Number(req.body?.x)) ? Number(req.body.x) : 0;
    const z = Number.isFinite(Number(req.body?.z)) ? Number(req.body.z) : 0;
    const yaw = Number.isFinite(Number(req.body?.yaw)) ? Number(req.body.yaw) : 0;
    const now = fastify.now();

    let room = presenceRooms.get(labOwnerId);
    if (!room) {
      room = new Map();
      presenceRooms.set(labOwnerId, room);
    }
    room.set(auth.user.id, { id: auth.user.id, x, z, yaw, updatedAt: now });

    // Prune stale visitors (>15s) across rooms in RAM
    const activePeers = [];
    for (const [rId, rMap] of presenceRooms.entries()) {
      for (const [vId, entry] of rMap.entries()) {
        if (entry.updatedAt < now - 15) {
          rMap.delete(vId);
        }
      }
      if (rMap.size === 0) {
        presenceRooms.delete(rId);
      }
    }

    const currentRoom = presenceRooms.get(labOwnerId);
    if (currentRoom) {
      for (const entry of currentRoom.values()) {
        if (entry.id !== auth.user.id) activePeers.push(entry);
      }
    }
    activePeers.sort((a, b) => b.updatedAt - a.updatedAt);

    const peers = [];
    for (const entry of activePeers.slice(0, MAX_VISIBLE_PEERS)) {
      const prof = getCachedPublicProfile(entry.id);
      if (!prof) continue;
      peers.push({
        id: prof.id,
        display_name: prof.display_name,
        avatar: prof.avatar,
        x: entry.x,
        z: entry.z,
        yaw: entry.yaw
      });
    }
    return { peers };
  });

  fastify.get('/notifications', async (req) => {
    const auth = authenticate(fastify.db, req);
    const uid = auth.user.id;
    const seenAt = Number(auth.user.notifications_seen_at || 0);
    const dupes = getDuplicateDisplayNames(fastify.db);
    const items = [];

    const visits = fastify.db
      .prepare(
        `SELECT vl.id, vl.visited_at, vl.liked, s.username, s.display_name, s.role
         FROM visit_logs vl
         JOIN students s ON s.id = vl.visitor_id
         WHERE vl.host_id = ? AND vl.visitor_id != ?
         ORDER BY vl.visited_at DESC LIMIT 20`
      )
      .all(uid, uid);
    for (const v of visits) {
      const actor = publicDisplayName(v.username, v.display_name, dupes);
      items.push({
        id: `visit:${v.id}`,
        kind: 'visit',
        actorName: actor,
        actorRole: v.role,
        at: Number(v.visited_at),
        text: v.liked ? `${actor} visited & liked your lab` : `${actor} visited your lab`,
        action: 'log'
      });
    }

    const assists = fastify.db
      .prepare(
        `SELECT ea.id, ea.solved_at, be.exp_id, s.username, s.display_name, s.role
         FROM experiment_assists ea
         JOIN bench_experiments be ON be.id = ea.bench_exp_id
         JOIN students s ON s.id = ea.visitor_id
         WHERE ea.host_id = ? AND ea.visitor_id != ? AND ea.solved_at IS NOT NULL
         ORDER BY ea.solved_at DESC LIMIT 20`
      )
      .all(uid, uid);
    for (const a of assists) {
      const actor = publicDisplayName(a.username, a.display_name, dupes);
      const expName = EXPERIMENTS_BY_ID.get(a.exp_id)?.name || 'experiment';
      items.push({
        id: `assist:${a.id}`,
        kind: 'assist',
        actorName: actor,
        actorRole: a.role,
        at: Number(a.solved_at),
        text: `${actor} assisted your ${expName} (+20% bonus)`,
        action: 'log'
      });
    }

    const challenges = fastify.db
      .prepare(
        `SELECT lc.id, lc.created_at, lc.status, s.username, s.display_name, s.role
         FROM lab_challenges lc
         JOIN students s ON s.id = lc.sender_id
         WHERE lc.recipient_id = ? AND lc.sender_id != ?
         ORDER BY lc.created_at DESC LIMIT 20`
      )
      .all(uid, uid);
    for (const c of challenges) {
      const actor = publicDisplayName(c.username, c.display_name, dupes);
      items.push({
        id: `challenge:${c.id}`,
        kind: 'challenge',
        actorName: actor,
        actorRole: c.role,
        status: c.status,
        at: Number(c.created_at),
        text: c.status === 'pending' ? `${actor} sent you a challenge` : `${actor} sent a challenge (completed)`,
        action: 'challenges'
      });
    }

    const notes = fastify.db
      .prepare(
        `SELECT ln.id, ln.created_at, ln.body, s.username, s.display_name, s.role
         FROM lab_notes ln
         JOIN students s ON s.id = ln.author_id
         WHERE ln.host_id = ? AND ln.author_id != ? AND ln.deleted_at IS NULL
         ORDER BY ln.created_at DESC LIMIT 20`
      )
      .all(uid, uid);
    for (const n of notes) {
      const actor = publicDisplayName(n.username, n.display_name, dupes);
      const snippet = n.body.length > 44 ? `${n.body.slice(0, 44)}…` : n.body;
      items.push({
        id: `note:${n.id}`,
        kind: 'note',
        actorName: actor,
        actorRole: n.role,
        at: Number(n.created_at),
        text: `${actor} left a note: "${snippet}"`,
        action: 'notes'
      });
    }

    items.sort((a, b) => b.at - a.at);
    const sliced = items.slice(0, 30);
    const unreadCount = sliced.filter((it) => it.at > seenAt).length;
    return { items: sliced, unreadCount, seenAt };
  });

  fastify.post('/notifications/read', async (req) => {
    const auth = authenticate(fastify.db, req);
    assertAllowedFields(req.body ?? {}, []);
    const now = fastify.now();
    fastify.db.prepare('UPDATE students SET notifications_seen_at = ? WHERE id = ?').run(now, auth.user.id);
    return { ok: true, seenAt: now };
  });

  fastify.get('/teacher-board', async (req) => {
    const auth = authenticate(fastify.db, req);
    const now = fastify.now();
    ensureDailyAssistAward(fastify.db, now);
    const classId = auth.user.class_id || 'default';
    const rows = fastify.db
      .prepare(
        `SELECT m.id, m.author_id, m.author_name, m.author_role, m.kind, m.body, m.pinned, m.created_at,
                json_extract(s.avatar, '$.nameColor') AS author_name_color
         FROM teacher_board_messages m
         LEFT JOIN students s ON s.id = m.author_id
         WHERE m.class_id = ? AND m.deleted_at IS NULL
         ORDER BY m.pinned DESC, m.id DESC
         LIMIT 50`
      )
      .all(classId);
    return { messages: rows };
  });

  fastify.post('/teacher-board', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    assertAllowedFields(req.body ?? {}, ['body', 'kind']);
    const raw = typeof req.body?.body === 'string' ? req.body.body.trim().replace(/\s+/g, ' ') : '';
    if (!raw || raw.length > 200) {
      throw new ApiError(400, 'INVALID_MESSAGE_BODY');
    }
    const kind = auth.user.role === 'teacher' && req.body?.kind === 'notice' ? 'notice' : 'chat';
    const pinned = kind === 'notice' ? 1 : 0;
    const now = fastify.now();
    const classId = auth.user.class_id || 'default';
    const last = fastify.db
      .prepare('SELECT created_at FROM teacher_board_messages WHERE author_id = ? AND deleted_at IS NULL ORDER BY id DESC LIMIT 1')
      .get(auth.user.id);
    if (last && now - Number(last.created_at) < 3) {
      throw new ApiError(429, 'CHAT_COOLDOWN');
    }
    const dupes = getDuplicateDisplayNames(fastify.db);
    const authorName = publicDisplayName(auth.user.username, auth.user.display_name, dupes);
    const ins = fastify.db
      .prepare(
        'INSERT INTO teacher_board_messages(class_id, author_id, author_name, author_role, kind, body, pinned, created_at) VALUES(?, ?, ?, ?, ?, ?, ?, ?)'
      )
      .run(classId, auth.user.id, authorName, auth.user.role, kind, raw, pinned, now);
    return reply.code(201).send({
      id: Number(ins.lastInsertRowid),
      author_id: auth.user.id,
      author_name: authorName,
      author_role: auth.user.role,
      kind,
      body: raw,
      pinned,
      created_at: now
    });
  });

  fastify.delete('/teacher-board/:id', async (req) => {
    const auth = authenticate(fastify.db, req);
    const msgId = Number(req.params.id);
    if (!Number.isInteger(msgId) || msgId < 1) throw new ApiError(400, 'INVALID_MESSAGE_ID');
    const row = fastify.db.prepare('SELECT id, author_id FROM teacher_board_messages WHERE id = ? AND deleted_at IS NULL').get(msgId);
    if (!row) throw new ApiError(404, 'MESSAGE_NOT_FOUND');
    if (auth.user.role !== 'teacher' && row.author_id !== auth.user.id) {
      throw new ApiError(403, 'FORBIDDEN');
    }
    fastify.db.prepare('UPDATE teacher_board_messages SET deleted_at = ? WHERE id = ?').run(fastify.now(), msgId);
    return { ok: true };
  });

  fastify.post('/awards/golden-gift/claim', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    assertAllowedFields(req.body ?? {}, ['awardId']);
    const awardId = Number(req.body?.awardId);
    if (!Number.isInteger(awardId) || awardId < 1) throw new ApiError(400, 'INVALID_AWARD_ID');
    const key = req.headers['idempotency-key'];
    const now = fastify.now();

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body },
      (db) => {
        const award = db
          .prepare('SELECT * FROM daily_assist_awards WHERE id = ? AND student_id = ?')
          .get(awardId, auth.user.id);
        if (!award) throw new ApiError(404, 'AWARD_NOT_FOUND');
        if (award.claimed_at) throw new ApiError(409, 'AWARD_ALREADY_CLAIMED');

        const bonusCoins = 25 + Math.floor(Math.random() * 16); // 25..40 coins
        const bonusExp = 35;
        const balance = creditStudent(db, auth.user.id, `golden_gift:${award.day}`, bonusCoins, bonusExp, now);

        let specialReward = null;
        if (Math.random() < 0.35 && LIMITED_GIFT_ITEM_IDS.length > 0) {
          const pickId = LIMITED_GIFT_ITEM_IDS[Math.floor(Math.random() * LIMITED_GIFT_ITEM_IDS.length)];
          const cat = db
            .prepare(
              `SELECT c.item_id, c.name, v.variant_id
               FROM catalog_items c
               JOIN item_variants v ON v.item_id = c.item_id
               WHERE c.item_id = ? LIMIT 1`
            )
            .get(pickId);
          if (cat) {
            db.prepare(
              "INSERT INTO inventory(student_id, item_id, variant_id, acquired_at, source) VALUES(?, ?, ?, ?, 'gift')"
            ).run(auth.user.id, cat.item_id, cat.variant_id, now);
            specialReward = { item_id: cat.item_id, name: cat.name, variant_id: cat.variant_id };
          }
        }

        const royalSkinUnlock = tryGrantRoyalAnimalSkin(db, auth.user.id, 0.20, now, fastify.royalRollFn);
        const reward = { coins: bonusCoins, exp: bonusExp, specialReward, ...(royalSkinUnlock ? { royalSkinUnlock } : {}) };
        db.prepare('UPDATE daily_assist_awards SET claimed_at = ?, reward_json = ? WHERE id = ?')
          .run(now, JSON.stringify(reward), award.id);

        return {
          status: 200,
          body: {
            awardId: award.id,
            day: award.day,
            assistCount: award.assist_count,
            ...reward,
            balance
          }
        };
      }
    );
    return reply.code(outcome.status).send(outcome.body);
  });
}
