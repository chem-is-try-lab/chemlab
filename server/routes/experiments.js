import { assertAllowedFields, authenticate, getDuplicateDisplayNames, publicDisplayName } from '../http.js';
import { hkDay, hkDayBounds } from '../services/clock.js';
import { gradeExtension } from '../services/grading.js';
import { MCQ_PREFIX } from '../services/mcqBank.js';
import { ApiError, creditStudent, runIdempotentTx } from '../services/transactions.js';
import { tryGrantRoyalAnimalSkin } from '../services/royalSkins.js';
import {
  apparatusToDifficulty,
  computeAssistReward,
  computeExtensionReward,
  computeSelfPracticeReward,
  normalizeApparatus
} from '../services/rewards.js';
import {
  ASSIST_RULES,
  BASIC_PRACTICE_RULES,
  EXPERIMENTS_BY_ID,
  EXTRA_BENCH_TIERS,
  RAW_MATERIALS_BY_ID,
  TAP_WASH_SPECS,
  getBenchSlotCount,
  getMaxBenchesForLevel,
  getMaxEnergyForLevel,
  getTapWashSpec,
  isBenchItem,
  isTapItem,
  isWashableApparatus
} from '../../config/gameConfig.js';

export const ASSIST_MAX_ENERGY = 3;
export const ASSIST_REGEN_SEC = 1800;
export const TEACHER_CHALLENGE_COOLDOWN_SEC = 7200;

export function syncAssistEnergy(db, studentId, now) {
  const row = db
    .prepare('SELECT level, assist_energy, assist_energy_updated_at FROM students WHERE id = ?')
    .get(studentId);
  if (!row) return { energy: 0, max: ASSIST_MAX_ENERGY, nextSec: 0 };
  const maxEnergy = getMaxEnergyForLevel(Number(row.level || 1));
  let energy = Number(row.assist_energy ?? maxEnergy);
  let updatedAt = Number(row.assist_energy_updated_at ?? 0);
  if (updatedAt === 0 && energy > maxEnergy) {
    energy = maxEnergy;
    db.prepare('UPDATE students SET assist_energy = ?, assist_energy_updated_at = ? WHERE id = ?')
      .run(energy, now, studentId);
    return { energy, max: maxEnergy, nextSec: 0 };
  }

  if (energy >= maxEnergy) {
    if (updatedAt !== now) {
      db.prepare('UPDATE students SET assist_energy_updated_at = ? WHERE id = ?').run(now, studentId);
    }
    return { energy, max: maxEnergy, nextSec: 0 };
  }

  if (updatedAt <= 0 || updatedAt > now) {
    updatedAt = now;
    db.prepare('UPDATE students SET assist_energy_updated_at = ? WHERE id = ?').run(now, studentId);
  }

  const elapsed = Math.max(0, now - updatedAt);
  const gained = Math.floor(elapsed / ASSIST_REGEN_SEC);
  if (gained > 0) {
    energy = Math.min(maxEnergy, energy + gained);
    updatedAt = energy >= maxEnergy ? now : updatedAt + gained * ASSIST_REGEN_SEC;
    db.prepare('UPDATE students SET assist_energy = ?, assist_energy_updated_at = ? WHERE id = ?')
      .run(energy, updatedAt, studentId);
  }
  const nextSec = energy >= maxEnergy ? 0 : Math.max(0, ASSIST_REGEN_SEC - (now - updatedAt));
  return { energy, max: maxEnergy, nextSec };
}

function consumeDoubleRewardCharge(db, studentId) {
  const res = db
    .prepare('UPDATE students SET double_reward_charges = double_reward_charges - 1 WHERE id = ? AND double_reward_charges > 0')
    .run(studentId);
  return res.changes > 0;
}

const ENCOURAGING_GIFT_MESSAGES = [
  'Brilliant lab work! Your precision earned a surprise lab gift!',
  'Outstanding chemistry mastery! Keep shining in the lab!',
  'First-try perfection + bonus follow-up! Here is a special reward!',
  'Your analytical skills are top-tier! Enjoy this bonus gift!'
];

function maybeGrantBonusGift(db, studentId, assistId, now) {
  const roll = process.env.FORCE_BONUS_GIFT === '1' ? 0.05 : Math.random();
  if (roll >= 0.30) return null;
  const pool = [
    { type: 'coins', amount: 15, title: 'Bonus Lab Stipend', rewardLabel: '+15 CHEM Coins' },
    { type: 'coins', amount: 22, title: 'Research Grant', rewardLabel: '+22 CHEM Coins' },
    { type: 'skill', itemId: 'skill_fast_2h', title: 'Catalyst Gift', rewardLabel: 'Speed Catalyst (+2h) Card' },
    { type: 'skill', itemId: 'skill_assist_energy', title: 'Lab Espresso Gift', rewardLabel: 'Assist Energy Drink (+2) Card' }
  ];
  const pick = pool[Math.floor(Math.random() * pool.length)];
  const message = ENCOURAGING_GIFT_MESSAGES[Math.floor(Math.random() * ENCOURAGING_GIFT_MESSAGES.length)];
  const ins = db
    .prepare(
      `INSERT INTO pending_bonus_gifts(student_id, source_assist_id, title, reward_type, reward_item_id, reward_amount, reward_label, message, created_at)
       VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      studentId,
      assistId,
      pick.title,
      pick.type,
      pick.type === 'skill' ? pick.itemId : null,
      pick.type === 'coins' ? pick.amount : 0,
      pick.rewardLabel,
      message,
      now
    );
  return {
    id: Number(ins.lastInsertRowid),
    title: pick.title,
    rewardType: pick.type,
    rewardAmount: pick.type === 'coins' ? pick.amount : 0,
    rewardItemId: pick.type === 'skill' ? pick.itemId : null,
    rewardLabel: pick.rewardLabel,
    message
  };
}

function publicExtension(resolved) {
  const { stem, choices } = resolved.extension;
  return resolved.isMcq ? { stem, extensionChoices: choices } : { stem };
}

function resolveAssistQuestion(db, mcqBank, assistRow) {
  if (!assistRow) return null;
  if (typeof assistRow.qid === 'string' && assistRow.qid.startsWith(MCQ_PREFIX)) {
    const rec = mcqBank?.getById(assistRow.qid);
    if (!rec) return null;
    return { isMcq: true, rec, answer: rec.answer, hints: rec.hints, sourceLabel: rec.sourceLabel, extension: rec.extension };
  }
  const row = db
    .prepare('SELECT payload FROM questions_sample WHERE qid = ? AND version = ?')
    .get(assistRow.qid, assistRow.version);
  if (!row) return null;
  const q = JSON.parse(row.payload);
  return {
    isMcq: false,
    q,
    answer: q.answer,
    hints: q.hint || q.concept?.hint ? [q.hint || q.concept?.hint] : [],
    sourceLabel: q.source || null,
    extension: q.extension || null
  };
}

export function completeDueWashes(db, studentId, now) {
  db.prepare(
    `UPDATE student_apparatus
     SET state = 'clean', wash_started_at = NULL, wash_ready_at = NULL
     WHERE student_id = ? AND state = 'washing' AND wash_ready_at IS NOT NULL AND wash_ready_at <= ?`
  ).run(studentId, now);
}

export function getActiveTapSpec(db, studentId) {
  const layout = db.prepare('SELECT placements FROM lab_layouts WHERE student_id = ?').get(studentId);
  const placements = layout ? JSON.parse(layout.placements || '[]') : [];
  const tapPlacements = placements.filter((p) => isTapItem(p.item_id));
  if (tapPlacements.length === 0) {
    return { item_id: 'tap', ...TAP_WASH_SPECS.tap };
  }
  let best = null;
  const catStmt = db.prepare('SELECT min_level FROM catalog_items WHERE item_id = ?');
  for (const tp of tapPlacements) {
    const minLv = catStmt.get(tp.item_id)?.min_level ?? 1;
    const spec = getTapWashSpec(tp.item_id, minLv);
    if (!best || spec.durationSec < best.durationSec || (spec.durationSec === best.durationSec && spec.slots > best.slots)) {
      best = spec;
    }
  }
  return best || { item_id: 'tap', ...TAP_WASH_SPECS.tap };
}

export function getMaterialsMap(db, studentId) {
  const rows = db.prepare('SELECT material_id, qty FROM student_materials WHERE student_id = ?').all(studentId);
  const out = {};
  for (const r of rows) out[r.material_id] = r.qty;
  return out;
}

export function getVisitorSummary(db, hostId, todayStartSec) {
  const totalVisits = db.prepare('SELECT COUNT(*) AS n FROM visit_logs WHERE host_id = ?').get(hostId).n;
  const todayVisits = db
    .prepare('SELECT COUNT(*) AS n FROM visit_logs WHERE host_id = ? AND visited_at >= ?')
    .get(hostId, todayStartSec).n;
  const totalAssists = db
    .prepare("SELECT COUNT(*) AS n FROM experiment_assists WHERE host_id = ? AND solved_at IS NOT NULL")
    .get(hostId).n;
  const todayAssists = db
    .prepare("SELECT COUNT(*) AS n FROM experiment_assists WHERE host_id = ? AND solved_at IS NOT NULL AND solved_at >= ?")
    .get(hostId, todayStartSec).n;
  const activeSetupAssists = db
    .prepare("SELECT COALESCE(SUM(assist_count), 0) AS n FROM bench_experiments WHERE student_id = ? AND status = 'running'")
    .get(hostId).n;
  return { totalVisits, todayVisits, totalAssists, todayAssists, activeSetupAssists };
}

export function hkDayStartSec(nowSec) {
  const day = hkDay(nowSec);
  const [y, m, d] = day.split('-').map(Number);
  // 06:00:00 HKT (UTC+8) = 22:00:00 UTC previous day = 00:00 UTC minus 2h
  return Math.floor(Date.UTC(y, m - 1, d, 0, 0, 0) / 1000) - 2 * 3600;
}

/**
 * Guarantee the Teacher lab always has an active bench experiment running so students can visit and tackle hard challenges.
 */
export function ensureTeacherDemoExperiment(db, teacherId, now) {
  if (!teacherId) return;
  const teacher = db.prepare("SELECT id, role FROM students WHERE id = ? AND role = 'teacher'").get(teacherId);
  if (!teacher) return;
  const running = db
    .prepare("SELECT id FROM bench_experiments WHERE student_id = ? AND status = 'running' LIMIT 1")
    .get(teacherId);
  if (running) return;
  const layout = db.prepare('SELECT placements FROM lab_layouts WHERE student_id = ?').get(teacherId);
  const placements = layout ? JSON.parse(layout.placements || '[]') : [];
  const bench = placements.find((p) => p.item_id === 'bench' || p.item_id === 'bench_extra');
  if (!bench) return;
  const exp = EXPERIMENTS_BY_ID.get('esterification') || EXPERIMENTS_BY_ID.get('titration');
  db.prepare(
    `INSERT INTO bench_experiments(student_id, bench_inv_id, exp_id, status, started_at, ready_at, assist_count, base_mol, base_exp)
     VALUES(?, ?, ?, 'running', ?, ?, 0, ?, ?)`
  ).run(teacherId, bench.id, exp.id, now, now + exp.durationSec, exp.rewardMol, exp.rewardExp);
}

export function getHostActiveExperiments(db, hostId, viewerId, now) {
  const hostRow = db.prepare('SELECT role FROM students WHERE id = ?').get(hostId);
  const isTeacherHost = hostRow?.role === 'teacher';
  const today = hkDay(now);
  const nextResetAt = hkDayBounds(today).endSec;
  const rows = db
    .prepare(
      `SELECT id, bench_inv_id, slot_idx, exp_id, started_at, ready_at, assist_count, base_mol, base_exp
       FROM bench_experiments
       WHERE student_id = ? AND status = 'running'
       ORDER BY id ASC`
    )
    .all(hostId);

  const dupes = getDuplicateDisplayNames(db);
  const assistListStmt = db.prepare(
    `SELECT ea.visitor_id, ea.solved_at, s.username, s.display_name
     FROM experiment_assists ea
     JOIN students s ON s.id = ea.visitor_id
     WHERE ea.bench_exp_id = ? AND ea.solved_at IS NOT NULL
     ORDER BY ea.solved_at DESC LIMIT 12`
  );
  const myAssistStmt = db.prepare(
    'SELECT id, phase, rev, trials, solved_at FROM experiment_assists WHERE bench_exp_id = ? AND visitor_id = ?'
  );

  return rows.map((r) => {
    const def = EXPERIMENTS_BY_ID.get(r.exp_id);
    const remainingSec = Math.max(0, r.ready_at - now);
    const mult = ASSIST_RULES.hostBonusMultiplier(r.assist_count);
    const bonusPct = Math.round((mult - 1) * 100);
    const myAssist = viewerId && viewerId !== hostId ? myAssistStmt.get(r.id, viewerId) : null;
    let assistedByMe = false;
    let reassistInSec = 0;
    if (myAssist && myAssist.phase === 'done' && myAssist.solved_at) {
      if (isTeacherHost) {
        if (hkDay(myAssist.solved_at) === today) {
          assistedByMe = true;
          reassistInSec = Math.max(0, nextResetAt - now);
        }
      } else {
        const elapsed = now - Number(myAssist.solved_at);
        if (elapsed < ASSIST_REGEN_SEC) {
          assistedByMe = true;
          reassistInSec = ASSIST_REGEN_SEC - elapsed;
        }
      }
    }
    const assisters = assistListStmt.all(r.id).map((a) => ({
      display_name: publicDisplayName(a.username, a.display_name, dupes),
      solved_at: a.solved_at
    }));
    return {
      id: r.id,
      bench_inv_id: r.bench_inv_id,
      slot_idx: Number(r.slot_idx || 0),
      exp_id: r.exp_id,
      name: def?.name || r.exp_id,
      tier: def?.tier || 'simple',
      equation: def?.equation || '',
      started_at: r.started_at,
      ready_at: r.ready_at,
      remainingSec,
      isReady: remainingSec === 0,
      assist_count: r.assist_count,
      bonusPct,
      base_mol: r.base_mol,
      base_exp: r.base_exp,
      projected_mol: Math.round(r.base_mol * mult),
      projected_exp: Math.round(r.base_exp * mult),
      assisters,
      assistedByMe,
      reassistInSec,
      myAssistPhase: myAssist && myAssist.phase !== 'done' ? myAssist.phase : null
    };
  });
}

function buildLabStatePayload(db, user, now) {
  completeDueWashes(db, user.id, now);
  const today = hkDay(now);
  const todayStart = hkDayStartSec(now);
  const layout = db.prepare('SELECT placements FROM lab_layouts WHERE student_id = ?').get(user.id);
  const placements = layout ? JSON.parse(layout.placements || '[]') : [];
  const placedBenches = placements.filter(
    (p) => (!p.layer || p.layer === 'floor') && isBenchItem(p.item_id)
  );
  const activeExperiments = getHostActiveExperiments(db, user.id, user.id, now);
  const expByBench = new Map(activeExperiments.map((e) => [e.bench_inv_id, e]));

  const ownedExtraBenches = db
    .prepare("SELECT COUNT(*) AS n FROM inventory WHERE student_id = ? AND item_id = 'bench_extra' AND used_at IS NULL")
    .get(user.id).n;

  const apparatus = db
    .prepare(
      'SELECT id, item_id, state, bench_exp_id, wash_started_at, wash_ready_at, inv_id FROM student_apparatus WHERE student_id = ? ORDER BY id ASC'
    )
    .all(user.id)
    .map((a) => ({
      ...a,
      washRemainingSec: a.state === 'washing' && a.wash_ready_at ? Math.max(0, a.wash_ready_at - now) : 0
    }));

  const materials = getMaterialsMap(db, user.id);
  const tapSpec = getActiveTapSpec(db, user.id);
  const daily = db
    .prepare('SELECT basic_count, classmate_visits, teacher_visited FROM daily_logs WHERE student_id = ? AND day = ?')
    .get(user.id, today);

  const nextBenchTier = EXTRA_BENCH_TIERS.find((t) => t.slot === ownedExtraBenches + 2) || null;
  const maxBenches = getMaxBenchesForLevel(user.level);

  return {
    now,
    benches: placedBenches.map((b) => ({
      bench_inv_id: b.id,
      item_id: b.item_id,
      x: b.x,
      z: b.z,
      rotation: b.rotation,
      experiment: expByBench.get(b.id) || null
    })),
    experiments: activeExperiments,
    apparatus,
    materials,
    tapSpec,
    benchLimits: {
      level: user.level,
      maxBenches,
      ownedBenches: 1 + ownedExtraBenches,
      placedBenches: placedBenches.length,
      nextTier: nextBenchTier
    },
    visitorSummary: getVisitorSummary(db, user.id, todayStart),
    pendingChallengesCount: db
      .prepare("SELECT COUNT(*) AS n FROM lab_challenges WHERE recipient_id = ? AND status = 'pending'")
      .get(user.id).n,
    basicPractice: {
      countToday: daily?.basic_count ?? 0,
      dailyCap: BASIC_PRACTICE_RULES.dailyCap
    },
    visitQuota: {
      classmateToday: daily?.classmate_visits ?? 0,
      classmateCap: ASSIST_RULES.maxClassmateVisitsPerDay,
      teacherVisitedToday: Boolean(daily?.teacher_visited),
      teacherCap: ASSIST_RULES.maxTeacherVisitsPerDay
    },
    fastForwardEnabled: process.env.DEMO_FAST_FORWARD === '1'
  };
}

export default async function experimentRoutes(fastify) {
  fastify.get('/me/lab-state', async (req) => {
    const auth = authenticate(fastify.db, req);
    return buildLabStatePayload(fastify.db, auth.user, fastify.now());
  });

  fastify.post('/experiments/start', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    assertAllowedFields(req.body, ['benchInvId', 'expId', 'slotIdx']);
    const { benchInvId, expId } = req.body;
    const slotIdx = req.body.slotIdx === undefined ? 0 : Number(req.body.slotIdx);
    if (!Number.isInteger(benchInvId) || benchInvId < 1) throw new ApiError(400, 'INVALID_BENCH_ID');
    if (!Number.isInteger(slotIdx) || slotIdx < 0 || slotIdx > 1) throw new ApiError(400, 'INVALID_SLOT_IDX');
    if (typeof expId !== 'string' || !EXPERIMENTS_BY_ID.has(expId)) throw new ApiError(422, 'UNKNOWN_EXPERIMENT');

    const key = req.headers['idempotency-key'];
    const now = fastify.now();

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body },
      (db) => {
        completeDueWashes(db, auth.user.id, now);
        const expDef = EXPERIMENTS_BY_ID.get(expId);
        const stu = db.prepare('SELECT level FROM students WHERE id = ?').get(auth.user.id);
        if (stu.level < expDef.min_level) {
          throw new ApiError(409, 'LEVEL_TOO_LOW', { min_level: expDef.min_level });
        }

        const benchInv = db
          .prepare('SELECT id, item_id FROM inventory WHERE id = ? AND student_id = ? AND used_at IS NULL')
          .get(benchInvId, auth.user.id);
        if (!benchInv || !isBenchItem(benchInv.item_id)) {
          throw new ApiError(422, 'INVALID_BENCH_ID');
        }
        const catBench = db
          .prepare('SELECT item_id, w, d FROM catalog_items WHERE item_id = ?')
          .get(benchInv.item_id);
        const slotCount = getBenchSlotCount(catBench || { item_id: benchInv.item_id, w: 2, d: 1 });
        if (slotIdx >= slotCount) {
          throw new ApiError(422, 'INVALID_SLOT_IDX', { slotCount });
        }

        const layout = db.prepare('SELECT placements FROM lab_layouts WHERE student_id = ?').get(auth.user.id);
        const placements = layout ? JSON.parse(layout.placements || '[]') : [];
        if (!placements.some((p) => p.id === benchInvId && (!p.layer || p.layer === 'floor'))) {
          throw new ApiError(422, 'FURNITURE_NOT_PLACED');
        }

        const activeCount = db
          .prepare("SELECT COUNT(*) AS n FROM bench_experiments WHERE student_id = ? AND status = 'running'")
          .get(auth.user.id).n;
        const maxConcurrent = getMaxBenchesForLevel(stu.level);
        if (activeCount >= maxConcurrent) {
          const nextTier = EXTRA_BENCH_TIERS.find((t) => t.slot === maxConcurrent + 1);
          throw new ApiError(409, 'EXPERIMENT_SLOT_LEVEL_LOCKED', {
            maxActive: maxConcurrent,
            nextLevel: nextTier?.min_level || 50
          });
        }

        const busy = db
          .prepare("SELECT id FROM bench_experiments WHERE student_id = ? AND bench_inv_id = ? AND slot_idx = ? AND status = 'running'")
          .get(auth.user.id, benchInvId, slotIdx);
        if (busy) throw new ApiError(409, 'BENCH_BUSY');

        // Verify required clean apparatus
        const chosenAppIds = [];
        for (const reqItem of expDef.apparatus) {
          const row = db
            .prepare(
              `SELECT id FROM student_apparatus
               WHERE student_id = ? AND item_id = ? AND state = 'clean'
               ORDER BY id ASC LIMIT 1`
            )
            .get(auth.user.id, reqItem);
          if (!row) {
            throw new ApiError(409, 'MISSING_APPARATUS', { item_id: reqItem });
          }
          chosenAppIds.push(row.id);
        }

        // Verify required consumable raw materials
        for (const [matId, needed] of Object.entries(expDef.materials)) {
          const mRow = db
            .prepare('SELECT qty FROM student_materials WHERE student_id = ? AND material_id = ?')
            .get(auth.user.id, matId);
          if (!mRow || mRow.qty < needed) {
            throw new ApiError(409, 'MISSING_MATERIALS', { material_id: matId, needed, have: mRow?.qty ?? 0 });
          }
        }

        // Deduct raw materials
        const updMat = db.prepare('UPDATE student_materials SET qty = qty - ? WHERE student_id = ? AND material_id = ?');
        for (const [matId, needed] of Object.entries(expDef.materials)) {
          updMat.run(needed, auth.user.id, matId);
        }

        // Create running experiment (12h)
        const readyAt = now + expDef.durationSec;
        const ins = db
          .prepare(
            `INSERT INTO bench_experiments(student_id, bench_inv_id, slot_idx, exp_id, status, started_at, ready_at, assist_count, base_mol, base_exp)
             VALUES(?, ?, ?, ?, 'running', ?, ?, 0, ?, ?)`
          )
          .run(auth.user.id, benchInvId, slotIdx, expId, now, readyAt, expDef.rewardMol, expDef.rewardExp);
        const benchExpId = Number(ins.lastInsertRowid);

        // Lock apparatus as in_use
        const lockApp = db.prepare("UPDATE student_apparatus SET state = 'in_use', bench_exp_id = ? WHERE id = ?");
        for (const appId of chosenAppIds) {
          lockApp.run(benchExpId, appId);
        }

        return {
          status: 201,
          body: {
            id: benchExpId,
            bench_inv_id: benchInvId,
            slot_idx: slotIdx,
            exp_id: expId,
            started_at: now,
            ready_at: readyAt,
            apparatusIds: chosenAppIds
          }
        };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });

  const SKILL_SPEEDUP_SEC = {
    skill_fast_2h: 2 * 3600,
    skill_fast_5h: 5 * 3600,
    skill_fast_10h: 10 * 3600
  };

  fastify.post('/experiments/:id/speedup', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    const benchExpId = Number(req.params.id);
    if (!Number.isInteger(benchExpId) || benchExpId < 1) throw new ApiError(400, 'INVALID_EXPERIMENT_ID');
    assertAllowedFields(req.body, ['skillItemId']);
    const { skillItemId } = req.body;
    const reduceSec = SKILL_SPEEDUP_SEC[skillItemId];
    if (!reduceSec) throw new ApiError(422, 'INVALID_SKILL_CARD');

    const key = req.headers['idempotency-key'];
    const now = fastify.now();

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body },
      (db) => {
        const exp = db
          .prepare('SELECT id, student_id, status, ready_at FROM bench_experiments WHERE id = ?')
          .get(benchExpId);
        if (!exp) throw new ApiError(404, 'EXPERIMENT_NOT_FOUND');
        if (exp.student_id !== auth.user.id) throw new ApiError(403, 'FORBIDDEN');
        if (exp.status !== 'running') throw new ApiError(409, 'EXPERIMENT_NOT_RUNNING');
        if (exp.ready_at <= now) throw new ApiError(409, 'EXPERIMENT_ALREADY_READY');

        const inv = db
          .prepare('SELECT id FROM inventory WHERE student_id = ? AND item_id = ? ORDER BY id ASC LIMIT 1')
          .get(auth.user.id, skillItemId);
        if (!inv) throw new ApiError(409, 'NO_SKILL_CARD');

        db.prepare('DELETE FROM inventory WHERE id = ?').run(inv.id);
        const nextReadyAt = Math.max(now, exp.ready_at - reduceSec);
        db.prepare('UPDATE bench_experiments SET ready_at = ? WHERE id = ?').run(nextReadyAt, benchExpId);

        return {
          status: 200,
          body: {
            id: benchExpId,
            ready_at: nextReadyAt,
            remainingSec: Math.max(0, nextReadyAt - now),
            isReady: nextReadyAt <= now
          }
        };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });

  fastify.post('/experiments/:id/collect', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    const benchExpId = Number(req.params.id);
    if (!Number.isInteger(benchExpId) || benchExpId < 1) throw new ApiError(400, 'INVALID_EXPERIMENT_ID');
    assertAllowedFields(req.body ?? {}, []);

    const key = req.headers['idempotency-key'];
    const now = fastify.now();

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body ?? {} },
      (db) => {
        const exp = db
          .prepare('SELECT * FROM bench_experiments WHERE id = ? AND student_id = ?')
          .get(benchExpId, auth.user.id);
        if (!exp) throw new ApiError(404, 'EXPERIMENT_NOT_FOUND');
        if (exp.status !== 'running') throw new ApiError(409, 'ALREADY_COLLECTED');
        if (now < exp.ready_at) {
          throw new ApiError(409, 'EXPERIMENT_NOT_READY', { remainingSec: exp.ready_at - now });
        }

        const mult = ASSIST_RULES.hostBonusMultiplier(exp.assist_count);
        const finalMol = Math.round(exp.base_mol * mult);
        const finalExp = Math.round(exp.base_exp * mult);
        const bonusPct = Math.round((mult - 1) * 100);

        db.prepare("UPDATE bench_experiments SET status = 'collected', collected_at = ? WHERE id = ?")
          .run(now, benchExpId);

        // Only washable glassware/apparatus become dirty; burners, balances, fume hoods stay clean
        const usedRows = db
          .prepare('SELECT id, item_id FROM student_apparatus WHERE student_id = ? AND bench_exp_id = ?')
          .all(auth.user.id, benchExpId);
        const setDirty = db.prepare("UPDATE student_apparatus SET state = 'dirty', bench_exp_id = NULL WHERE id = ?");
        const setClean = db.prepare("UPDATE student_apparatus SET state = 'clean', bench_exp_id = NULL WHERE id = ?");
        let dirtyCount = 0;
        for (const r of usedRows) {
          if (isWashableApparatus(r.item_id)) {
            setDirty.run(r.id);
            dirtyCount++;
          } else {
            setClean.run(r.id);
          }
        }

        const balance = creditStudent(db, auth.user.id, `exp:${benchExpId}`, finalMol, finalExp, now);

        return {
          status: 200,
          body: {
            collected: true,
            mol: finalMol,
            exp: finalExp,
            baseMol: exp.base_mol,
            baseExp: exp.base_exp,
            assistCount: exp.assist_count,
            bonusPct,
            dirtyCount,
            balance
          }
        };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });

  fastify.post('/washing/start', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    assertAllowedFields(req.body, ['apparatusIds']);
    const { apparatusIds } = req.body;
    if (!Array.isArray(apparatusIds) || apparatusIds.length === 0 || apparatusIds.some((id) => !Number.isInteger(id) || id < 1)) {
      throw new ApiError(400, 'INVALID_APPARATUS_IDS');
    }

    const key = req.headers['idempotency-key'];
    const now = fastify.now();

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body },
      (db) => {
        completeDueWashes(db, auth.user.id, now);
        const tapSpec = getActiveTapSpec(db, auth.user.id);
        const washingRows = db
          .prepare("SELECT wash_ready_at FROM student_apparatus WHERE student_id = ? AND state = 'washing' ORDER BY wash_ready_at ASC")
          .all(auth.user.id);

        const uniqueIds = [...new Set(apparatusIds)];
        const checkStmt = db.prepare('SELECT id, item_id, state FROM student_apparatus WHERE id = ? AND student_id = ?');
        for (const id of uniqueIds) {
          const row = checkStmt.get(id, auth.user.id);
          if (!row) throw new ApiError(404, 'APPARATUS_NOT_FOUND');
          if (!isWashableApparatus(row.item_id)) throw new ApiError(409, 'APPARATUS_NOT_WASHABLE');
          if (row.state !== 'dirty') throw new ApiError(409, 'APPARATUS_NOT_DIRTY');
        }

        // Build min-heap / sorted slot completion times of length tapSpec.slots
        const slotTimes = washingRows.slice(0, tapSpec.slots).map((r) => Number(r.wash_ready_at || now));
        while (slotTimes.length < tapSpec.slots) slotTimes.push(now);
        // Any previously queued items beyond slots also advance slotTimes
        for (let i = tapSpec.slots; i < washingRows.length; i++) {
          slotTimes.sort((a, b) => a - b);
          slotTimes[0] = Math.max(slotTimes[0], Number(washingRows[i].wash_ready_at || now));
        }

        const upd = db.prepare(
          "UPDATE student_apparatus SET state = 'washing', wash_started_at = ?, wash_ready_at = ? WHERE id = ? AND student_id = ?"
        );
        let activeNow = 0;
        let queued = 0;
        let maxReadyAt = now;
        for (const id of uniqueIds) {
          slotTimes.sort((a, b) => a - b);
          const startAt = Math.max(now, slotTimes[0]);
          const readyAt = startAt + tapSpec.durationSec;
          slotTimes[0] = readyAt;
          upd.run(startAt, readyAt, id, auth.user.id);
          if (startAt <= now) activeNow++;
          else queued++;
          if (readyAt > maxReadyAt) maxReadyAt = readyAt;
        }

        return {
          status: 200,
          body: {
            started: uniqueIds.length,
            activeNow,
            queued,
            durationSec: tapSpec.durationSec,
            hours: tapSpec.hours,
            slots: tapSpec.slots,
            washReadyAt: maxReadyAt
          }
        };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });

  fastify.post('/washing/speedup', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    assertAllowedFields(req.body, ['skillItemId']);
    const { skillItemId } = req.body;
    const reduceSec = SKILL_SPEEDUP_SEC[skillItemId];
    if (!reduceSec) throw new ApiError(422, 'INVALID_SKILL_CARD');

    const key = req.headers['idempotency-key'];
    const now = fastify.now();

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body },
      (db) => {
        completeDueWashes(db, auth.user.id, now);
        const washing = db
          .prepare("SELECT id, wash_started_at, wash_ready_at FROM student_apparatus WHERE student_id = ? AND state = 'washing'")
          .all(auth.user.id);
        if (!washing.length) throw new ApiError(409, 'NOTHING_WASHING');

        const inv = db
          .prepare('SELECT id FROM inventory WHERE student_id = ? AND item_id = ? ORDER BY id ASC LIMIT 1')
          .get(auth.user.id, skillItemId);
        if (!inv) throw new ApiError(409, 'NO_SKILL_CARD');
        db.prepare('DELETE FROM inventory WHERE id = ?').run(inv.id);

        const upd = db.prepare(
          'UPDATE student_apparatus SET wash_started_at = ?, wash_ready_at = ? WHERE id = ? AND student_id = ?'
        );
        for (const w of washing) {
          const nextStart = Math.max(0, Number(w.wash_started_at || now) - reduceSec);
          const nextReady = Math.max(now, Number(w.wash_ready_at || now) - reduceSec);
          upd.run(nextStart, nextReady, w.id, auth.user.id);
        }
        completeDueWashes(db, auth.user.id, now);
        const remainingWashing = db
          .prepare("SELECT COUNT(*) AS n FROM student_apparatus WHERE student_id = ? AND state = 'washing'")
          .get(auth.user.id).n;
        const completed = Math.max(0, washing.length - remainingWashing);

        return {
          status: 200,
          body: {
            ok: true,
            completed,
            remainingWashing
          }
        };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });

  fastify.post('/assist-energy/refill', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    assertAllowedFields(req.body ?? {}, []);
    const key = req.headers['idempotency-key'];
    const now = fastify.now();

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body ?? {} },
      (db) => {
        const st = syncAssistEnergy(db, auth.user.id, now);
        if (st.energy >= st.max) {
          throw new ApiError(409, 'ASSIST_ENERGY_FULL');
        }
        const cost = Math.max(1, Math.min(3, Math.ceil(st.nextSec / 600)));
        const balance = creditStudent(db, auth.user.id, `assist_refill:${now}`, -cost, 0, now);
        const newEnergy = st.energy + 1;
        const newUpdatedAt = newEnergy >= st.max ? now : undefined;
        if (newUpdatedAt !== undefined) {
          db.prepare('UPDATE students SET assist_energy = ?, assist_energy_updated_at = ? WHERE id = ?')
            .run(newEnergy, newUpdatedAt, auth.user.id);
        } else {
          db.prepare('UPDATE students SET assist_energy = ? WHERE id = ?').run(newEnergy, auth.user.id);
        }
        const after = syncAssistEnergy(db, auth.user.id, now);
        return {
          status: 200,
          body: {
            energy: after.energy,
            max: after.max,
            nextSec: after.nextSec,
            cost,
            balance
          }
        };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });

  fastify.post('/skills/use-card', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    assertAllowedFields(req.body, ['itemId']);
    const { itemId } = req.body;
    if (itemId !== 'skill_assist_energy' && itemId !== 'skill_double_reward') {
      throw new ApiError(422, 'INVALID_SKILL_CARD');
    }
    const key = req.headers['idempotency-key'];
    const now = fastify.now();

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body },
      (db) => {
        const inv = db
          .prepare('SELECT id FROM inventory WHERE student_id = ? AND item_id = ? ORDER BY id ASC LIMIT 1')
          .get(auth.user.id, itemId);
        if (!inv) throw new ApiError(409, 'NO_SKILL_CARD');
        db.prepare('DELETE FROM inventory WHERE id = ?').run(inv.id);

        if (itemId === 'skill_assist_energy') {
          const st = syncAssistEnergy(db, auth.user.id, now);
          const nextEnergy = Math.min(st.max + 2, st.energy + 2);
          db.prepare('UPDATE students SET assist_energy = ? WHERE id = ?').run(nextEnergy, auth.user.id);
          return {
            status: 200,
            body: { ok: true, itemId, assistEnergy: nextEnergy, max: st.max }
          };
        }
        db.prepare('UPDATE students SET double_reward_charges = double_reward_charges + 1 WHERE id = ?')
          .run(auth.user.id);
        const row = db.prepare('SELECT double_reward_charges FROM students WHERE id = ?').get(auth.user.id);
        return {
          status: 200,
          body: { ok: true, itemId, doubleRewardCharges: row.double_reward_charges }
        };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });

  fastify.post('/materials/buy', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    assertAllowedFields(req.body, ['materialId', 'qty']);
    const { materialId, qty = 1 } = req.body;
    if (typeof materialId !== 'string' || !RAW_MATERIALS_BY_ID.has(materialId)) {
      throw new ApiError(422, 'UNKNOWN_MATERIAL');
    }
    if (!Number.isInteger(qty) || qty < 1 || qty > 20) {
      throw new ApiError(400, 'INVALID_QTY');
    }

    const key = req.headers['idempotency-key'];
    const now = fastify.now();

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body },
      (db) => {
        const isTeacher = auth.user.role === 'teacher';
        const mat = RAW_MATERIALS_BY_ID.get(materialId);
        const stu = db.prepare('SELECT level, tokens FROM students WHERE id = ?').get(auth.user.id);
        if (!isTeacher && stu.level < mat.min_level) {
          throw new ApiError(409, 'LEVEL_TOO_LOW', { min_level: mat.min_level });
        }
        const cost = isTeacher ? 0 : mat.price * qty;
        if (cost > 0) {
          const upd = db
            .prepare('UPDATE students SET tokens = tokens - ? WHERE id = ? AND tokens >= ?')
            .run(cost, auth.user.id, cost);
          if (Number(upd.changes) !== 1) {
            throw new ApiError(409, 'INSUFFICIENT_TOKENS');
          }
        }

        db.prepare(
          `INSERT INTO student_materials(student_id, material_id, qty) VALUES(?, ?, ?)
           ON CONFLICT(student_id, material_id) DO UPDATE SET qty = qty + excluded.qty`
        ).run(auth.user.id, materialId, qty);

        db.prepare('INSERT INTO ledger(student_id, event, dt, dx, created_at) VALUES(?, ?, ?, 0, ?)')
          .run(auth.user.id, `mat:${materialId}:${key}`, -cost, now);

        const after = db.prepare('SELECT tokens FROM students WHERE id = ?').get(auth.user.id);
        const matAfter = db
          .prepare('SELECT qty FROM student_materials WHERE student_id = ? AND material_id = ?')
          .get(auth.user.id, materialId);

        return {
          status: 201,
          body: {
            materialId,
            qty: matAfter.qty,
            cost,
            tokens: after.tokens
          }
        };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });

  // -------- Solo Basic Practice (5 questions/day, extra EXP only) --------
  fastify.post('/practice/basic', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    assertAllowedFields(req.body ?? {}, []);
    const key = req.headers['idempotency-key'];
    const now = fastify.now();

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body ?? {} },
      (db) => {
        const today = hkDay(now);
        db.prepare('INSERT OR IGNORE INTO daily_logs(student_id, day) VALUES(?, ?)').run(auth.user.id, today);
        const daily = db.prepare('SELECT basic_count FROM daily_logs WHERE student_id = ? AND day = ?').get(auth.user.id, today);

        // Resume any open unsolved run from today
        const active = db
          .prepare(
            `SELECT b.id, b.qid, b.version, b.trials
             FROM basic_practice_runs b
             WHERE b.student_id = ? AND b.day = ? AND b.solved = 0
             ORDER BY b.id DESC LIMIT 1`
          )
          .get(auth.user.id, today);

        if (active) {
          const dc = fastify.dailyChallengeBank?.getById(active.qid);
          if (dc) {
            return {
              status: 200,
              body: {
                id: active.id,
                ...fastify.dailyChallengeBank.toClientPayload(dc),
                trials: active.trials,
                countToday: daily.basic_count,
                dailyCap: BASIC_PRACTICE_RULES.dailyCap
              }
            };
          }
          const qRow = db
            .prepare('SELECT payload FROM questions_sample WHERE qid = ? AND version = ?')
            .get(active.qid, active.version);
          if (qRow) {
            const q = JSON.parse(qRow.payload);
            return {
              status: 200,
              body: {
                id: active.id,
                unit: q.unit,
                stem: q.stem,
                choices: q.choices,
                trials: active.trials,
                countToday: daily.basic_count,
                dailyCap: BASIC_PRACTICE_RULES.dailyCap
              }
            };
          }
        }

        if (daily.basic_count >= BASIC_PRACTICE_RULES.dailyCap) {
          throw new ApiError(409, 'BASIC_DAILY_LIMIT', { dailyCap: BASIC_PRACTICE_RULES.dailyCap });
        }

        if (fastify.dailyChallengeBank?.size > 0) {
          const seenRows = db
            .prepare('SELECT DISTINCT qid FROM basic_practice_runs WHERE student_id = ?')
            .all(auth.user.id);
          const excludeIds = new Set(seenRows.map((r) => r.qid));
          const excludeCoreIds = new Set(
            seenRows.map((r) => fastify.dailyChallengeBank.getById(r.qid)?.coreId).filter(Boolean)
          );
          const dcPick = fastify.dailyChallengeBank.pickForDailyPractice({ excludeIds, excludeCoreIds });
          if (dcPick) {
            const ins = db
              .prepare(
                `INSERT INTO basic_practice_runs(student_id, day, qid, version, trials, solved, exp_awarded, created_at)
                 VALUES(?, ?, ?, 1, 0, 0, 0, ?)`
              )
              .run(auth.user.id, today, dcPick.id, now);
            return {
              status: 201,
              body: {
                id: Number(ins.lastInsertRowid),
                ...fastify.dailyChallengeBank.toClientPayload(dcPick),
                trials: 0,
                countToday: daily.basic_count,
                dailyCap: BASIC_PRACTICE_RULES.dailyCap
              }
            };
          }
        }

        const nextQ = db
          .prepare(
            `SELECT q.qid, q.version, q.payload
             FROM questions_sample q
             INNER JOIN (
               SELECT qid, MAX(version) AS max_ver FROM questions_sample WHERE pool = 'basic' GROUP BY qid
             ) latest ON latest.qid = q.qid AND latest.max_ver = q.version
             WHERE q.qid NOT IN (SELECT DISTINCT qid FROM basic_practice_runs WHERE student_id = ?)
             ORDER BY random() LIMIT 1`
          )
          .get(auth.user.id);

        if (!nextQ) throw new ApiError(409, 'BASIC_BANK_EXHAUSTED');

        const ins = db
          .prepare(
            `INSERT INTO basic_practice_runs(student_id, day, qid, version, trials, solved, exp_awarded, created_at)
             VALUES(?, ?, ?, ?, 0, 0, 0, ?)`
          )
          .run(auth.user.id, today, nextQ.qid, nextQ.version, now);

        const q = JSON.parse(nextQ.payload);
        return {
          status: 201,
          body: {
            id: Number(ins.lastInsertRowid),
            unit: q.unit,
            stem: q.stem,
            choices: q.choices,
            trials: 0,
            countToday: daily.basic_count,
            dailyCap: BASIC_PRACTICE_RULES.dailyCap
          }
        };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });

  fastify.post('/practice/basic/:id/answer', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    const runId = Number(req.params.id);
    if (!Number.isInteger(runId) || runId < 1) throw new ApiError(400, 'INVALID_RUN_ID');
    assertAllowedFields(req.body, ['choice']);
    const { choice } = req.body;
    if (typeof choice !== 'string') throw new ApiError(422, 'INVALID_CHOICE');

    const key = req.headers['idempotency-key'];
    const now = fastify.now();

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body },
      (db) => {
        const run = db
          .prepare(
            `SELECT b.*
             FROM basic_practice_runs b
             WHERE b.id = ? AND b.student_id = ?`
          )
          .get(runId, auth.user.id);
        if (!run) throw new ApiError(404, 'RUN_NOT_FOUND');
        if (run.solved) throw new ApiError(409, 'ALREADY_SOLVED');

        const dc = fastify.dailyChallengeBank?.getById(run.qid);
        let q = null;
        if (dc) {
          q = {
            unit: dc.topic,
            stem: dc.stem,
            choices: dc.choices,
            answer: dc.answer,
            hint: dc.explanation,
            concept: { explanation: dc.explanation }
          };
        } else {
          const qRow = db
            .prepare('SELECT payload FROM questions_sample WHERE qid = ? AND version = ?')
            .get(run.qid, run.version);
          if (!qRow) throw new ApiError(404, 'QUESTION_NOT_FOUND');
          q = JSON.parse(qRow.payload);
        }
        if (!Object.prototype.hasOwnProperty.call(q.choices, choice)) {
          throw new ApiError(422, 'INVALID_CHOICE');
        }

        const nextTrials = run.trials + 1;
        if (choice !== q.answer) {
          db.prepare('UPDATE basic_practice_runs SET trials = ? WHERE id = ?').run(nextTrials, runId);
          return {
            status: 200,
            body: {
              correct: false,
              trials: nextTrials,
              hint: q.hint || 'Re-read the fundamental chemistry rule carefully and try again.'
            }
          };
        }

        const today = hkDay(now);
        const { exp: expGain, tokens: tokenGain } = computeSelfPracticeReward(nextTrials);
        db.prepare('UPDATE basic_practice_runs SET trials = ?, solved = 1, exp_awarded = ?, solved_at = ? WHERE id = ?')
          .run(nextTrials, expGain, now, runId);
        db.prepare('INSERT OR IGNORE INTO daily_logs(student_id, day) VALUES(?, ?)').run(auth.user.id, today);
        db.prepare('UPDATE daily_logs SET basic_count = basic_count + 1 WHERE student_id = ? AND day = ?')
          .run(auth.user.id, today);

        db.prepare(
          `INSERT INTO answered_questions(student_id, qid, source_kind, topic, difficulty, apparatus, trials, first_try, xp_awarded, tokens_awarded, answered_at)
           VALUES(?, ?, 'self_practice', ?, 'Basic', 'beaker', ?, ?, ?, ?, ?)`
        ).run(auth.user.id, run.qid, q.unit || 'Basic Concepts', nextTrials, nextTrials === 1 ? 1 : 0, expGain, tokenGain, now);

        const balance = creditStudent(db, auth.user.id, `basic:${runId}`, tokenGain, expGain, now);
        const daily = db.prepare('SELECT basic_count FROM daily_logs WHERE student_id = ? AND day = ?').get(auth.user.id, today);

        return {
          status: 200,
          body: {
            correct: true,
            trials: nextTrials,
            exp: expGain,
            mol: tokenGain,
            token: tokenGain,
            explanation: q.concept?.explanation || q.extension?.reference || q.hint || '',
            countToday: daily.basic_count,
            dailyCap: BASIC_PRACTICE_RULES.dailyCap,
            balance
          }
        };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });

  // -------- Bench Assist during Classmate (3/day) & Teacher (1/day, harder) Visits --------
  fastify.post('/visits/:visitId/assist', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    const visitId = Number(req.params.visitId);
    if (!Number.isInteger(visitId) || visitId < 1) throw new ApiError(400, 'INVALID_VISIT_ID');
    assertAllowedFields(req.body, ['benchExpId', 'apparatus']);
    const { benchExpId } = req.body;
    if (!Number.isInteger(benchExpId) || benchExpId < 1) throw new ApiError(400, 'INVALID_EXPERIMENT_ID');
    const chosenApparatus = normalizeApparatus(req.body.apparatus);
    const chosenDifficulty = apparatusToDifficulty(chosenApparatus);

    const key = req.headers['idempotency-key'];
    const now = fastify.now();

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body },
      (db) => {
        const visit = db.prepare('SELECT id, visitor_id, host_id FROM visit_logs WHERE id = ?').get(visitId);
        if (!visit) throw new ApiError(404, 'VISIT_NOT_FOUND');
        if (visit.visitor_id !== auth.user.id) throw new ApiError(403, 'FORBIDDEN');

        const host = db.prepare('SELECT id, role FROM students WHERE id = ?').get(visit.host_id);
        const isTeacherHost = host?.role === 'teacher';
        const benchExp = db
          .prepare("SELECT * FROM bench_experiments WHERE id = ? AND student_id = ? AND status = 'running'")
          .get(benchExpId, visit.host_id);
        if (!benchExp) throw new ApiError(404, 'EXPERIMENT_NOT_FOUND');

        const existing = db
          .prepare('SELECT * FROM experiment_assists WHERE bench_exp_id = ? AND visitor_id = ?')
          .get(benchExpId, auth.user.id);

        if (existing) {
          if (existing.phase === 'done') {
            if (isTeacherHost) {
              if (existing.solved_at && hkDay(existing.solved_at) === hkDay(now)) {
                const nextResetAt = hkDayBounds(hkDay(now)).endSec;
                throw new ApiError(409, 'DAILY_TEACHER_VISIT_LIMIT', {
                  nextAssistSec: Math.max(0, nextResetAt - now)
                });
              }
            } else if (existing.solved_at && now - Number(existing.solved_at) < ASSIST_REGEN_SEC) {
              throw new ApiError(409, 'ASSIST_COOLDOWN', {
                nextAssistSec: ASSIST_REGEN_SEC - (now - Number(existing.solved_at))
              });
            }
            // Cooldown elapsed: remove previous completed record so a fresh assist can start
            db.prepare('DELETE FROM experiment_assists WHERE id = ?').run(existing.id);
          } else {
            if (existing.visit_id !== visitId) {
              db.prepare('UPDATE experiment_assists SET visit_id = ? WHERE id = ?').run(visitId, existing.id);
            }
            const resolved = resolveAssistQuestion(db, fastify.mcqBank, existing);
          if (!resolved) {
            if (existing.phase === 'main' && fastify.mcqBank?.size > 0) {
              const seenRows = db
                .prepare("SELECT DISTINCT qid FROM answered_questions WHERE student_id = ? AND first_try = 1 AND qid LIKE 'mcq:%'")
                .all(auth.user.id);
              const excludeIds = new Set(seenRows.map((r) => r.qid));
              const rec = fastify.mcqBank.pickForAssist({ isTeacherHost, difficulty: isTeacherHost ? null : (existing.difficulty || chosenDifficulty), excludeIds });
              if (rec) {
                db.prepare('UPDATE experiment_assists SET qid = ?, version = 1, trials = 0, rev = 0 WHERE id = ?')
                  .run(rec.qid, existing.id);
                return {
                  status: 200,
                  body: {
                    id: existing.id,
                    rev: 0,
                    phase: 'main',
                    trials: 0,
                    isTeacherHost,
                    apparatus: existing.apparatus || chosenApparatus,
                    difficulty: existing.difficulty || chosenDifficulty,
                    ...fastify.mcqBank.toClientPayload(rec)
                  }
                };
              }
            }
            throw new ApiError(404, 'QUESTION_NOT_FOUND');
          }
          if (existing.phase === 'extension' && resolved.extension) {
            return {
              status: 200,
              body: {
                id: existing.id,
                rev: existing.rev,
                phase: 'extension',
                isTeacherHost,
                apparatus: existing.apparatus || chosenApparatus,
                difficulty: existing.difficulty || chosenDifficulty,
                ...(resolved.isMcq ? fastify.mcqBank.toClientPayload(resolved.rec) : { unit: resolved.q.unit }),
                ...publicExtension(resolved),
                originalStem: resolved.rec?.stem,
                lastMol: existing.visitor_mol,
                lastExp: existing.visitor_exp
              }
            };
          }
          if (resolved.isMcq) {
            return {
              status: 200,
              body: {
                id: existing.id,
                rev: existing.rev,
                phase: 'main',
                trials: existing.trials,
                isTeacherHost,
                apparatus: existing.apparatus || chosenApparatus,
                difficulty: existing.difficulty || chosenDifficulty,
                ...fastify.mcqBank.toClientPayload(resolved.rec)
              }
            };
          }
          // Auto-upgrade any unfinished legacy draft/sample assist to a verified ASTRA 6.3 HKDSE MCQ
          if (existing.phase === 'main' && fastify.mcqBank?.size > 0) {
            const seenRows = db
              .prepare("SELECT DISTINCT qid FROM answered_questions WHERE student_id = ? AND first_try = 1 AND qid LIKE 'mcq:%'")
              .all(auth.user.id);
            const excludeIds = new Set(seenRows.map((r) => r.qid));
            const rec = fastify.mcqBank.pickForAssist({ isTeacherHost, difficulty: isTeacherHost ? null : (existing.difficulty || chosenDifficulty), excludeIds });
            if (rec) {
              db.prepare('UPDATE experiment_assists SET qid = ?, version = 1, trials = 0, rev = 0 WHERE id = ?')
                .run(rec.qid, existing.id);
              return {
                status: 200,
                body: {
                  id: existing.id,
                  rev: 0,
                  phase: 'main',
                  trials: 0,
                  isTeacherHost,
                  ...fastify.mcqBank.toClientPayload(rec)
                }
              };
            }
          }
          const q = resolved.q;
          return {
            status: 200,
            body: {
              id: existing.id,
              rev: existing.rev,
              phase: 'main',
              trials: existing.trials,
              isTeacherHost,
              unit: q.unit,
              stem: q.stem,
              choices: q.choices
            }
          };
          }
        }

        // Daily Teacher quota & Classmate Assist Stamina enforcement
        const today = hkDay(now);
        db.prepare('INSERT OR IGNORE INTO daily_logs(student_id, day) VALUES(?, ?)').run(auth.user.id, today);
        const daily = db
          .prepare('SELECT classmate_visits, teacher_visited FROM daily_logs WHERE student_id = ? AND day = ?')
          .get(auth.user.id, today);

        if (isTeacherHost) {
          if (daily.teacher_visited >= ASSIST_RULES.maxTeacherVisitsPerDay) {
            throw new ApiError(409, 'DAILY_TEACHER_VISIT_LIMIT');
          }
        } else {
          const stamina = syncAssistEnergy(db, auth.user.id, now);
          if (stamina.energy < 1) {
            throw new ApiError(409, 'NO_ASSIST_ENERGY', { nextSec: stamina.nextSec, max: stamina.max });
          }
        }

        const consumeClassmateEnergy = () => {
          if (isTeacherHost) return;
          const curSt = syncAssistEnergy(db, auth.user.id, now);
          db.prepare(
            `UPDATE students
             SET assist_energy = assist_energy - 1,
                 assist_energy_updated_at = CASE WHEN assist_energy >= ? THEN ? ELSE assist_energy_updated_at END
             WHERE id = ? AND assist_energy >= 1`
          ).run(curSt.max, now, auth.user.id);
        };

        // Prefer verified ASTRA 6.3 Chemistry MCQ bank (keyed items, zero drafts)
        if (fastify.mcqBank?.size > 0) {
          const seenRows = db
            .prepare("SELECT DISTINCT qid FROM answered_questions WHERE student_id = ? AND first_try = 1 AND qid LIKE 'mcq:%'")
            .all(auth.user.id);
          const excludeIds = new Set(seenRows.map((r) => r.qid));
          const rec = fastify.mcqBank.pickForAssist({
            isTeacherHost,
            difficulty: isTeacherHost ? null : chosenDifficulty,
            excludeIds
          });
          if (rec) {
            consumeClassmateEnergy();
            const actualDiff = chosenDifficulty;
            const ins = db
              .prepare(
                `INSERT INTO experiment_assists(bench_exp_id, host_id, visitor_id, visit_id, qid, version, is_teacher_host, difficulty, apparatus, phase, trials, rev, started_at)
                 VALUES(?, ?, ?, ?, ?, 1, ?, ?, ?, 'main', 0, 0, ?)`
              )
              .run(benchExpId, visit.host_id, auth.user.id, visitId, rec.qid, isTeacherHost ? 1 : 0, actualDiff, chosenApparatus, now);

            return {
              status: 201,
              body: {
                id: Number(ins.lastInsertRowid),
                rev: 0,
                phase: 'main',
                trials: 0,
                isTeacherHost,
                ...fastify.mcqBank.toClientPayload(rec),
                apparatus: chosenApparatus,
                difficulty: actualDiff
              }
            };
          }
        }

        const pool = isTeacherHost ? 'teacher' : 'visit';
        const nextQ = db
          .prepare(
            `SELECT q.qid, q.version, q.payload
             FROM questions_sample q
             WHERE q.pool = ? AND json_extract(q.payload, '$.extension') IS NOT NULL
             ORDER BY random() LIMIT 1`
          )
          .get(pool) || db
          .prepare(
            `SELECT q.qid, q.version, q.payload
             FROM questions_sample q
             WHERE q.pool IN (?, 'visit')
             ORDER BY random() LIMIT 1`
          )
          .get(pool);

        if (!nextQ) throw new ApiError(404, 'NO_VISIT_QUESTIONS');

        const ins = db
          .prepare(
            `INSERT INTO experiment_assists(bench_exp_id, host_id, visitor_id, visit_id, qid, version, is_teacher_host, phase, trials, rev, started_at)
             VALUES(?, ?, ?, ?, ?, ?, ?, 'main', 0, 0, ?)`
          )
          .run(benchExpId, visit.host_id, auth.user.id, visitId, nextQ.qid, nextQ.version, isTeacherHost ? 1 : 0, now);

        const q = JSON.parse(nextQ.payload);
        return {
          status: 201,
          body: {
            id: Number(ins.lastInsertRowid),
            rev: 0,
            phase: 'main',
            trials: 0,
            isTeacherHost,
            unit: q.unit,
            stem: q.stem,
            choices: q.choices
          }
        };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });

  fastify.post('/visits/:visitId/assist/:assistId/answer', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    const visitId = Number(req.params.visitId);
    const assistId = Number(req.params.assistId);
    if (!Number.isInteger(visitId) || !Number.isInteger(assistId)) throw new ApiError(400, 'INVALID_ID');
    assertAllowedFields(req.body, ['rev', 'choice']);
    const { rev, choice } = req.body;
    if (!Number.isInteger(rev) || rev < 0 || typeof choice !== 'string') throw new ApiError(400, 'INVALID_INPUT');

    const key = req.headers['idempotency-key'];
    const now = fastify.now();

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body },
      (db) => {
        const visit = db.prepare('SELECT id, visitor_id, host_id FROM visit_logs WHERE id = ?').get(visitId);
        if (!visit) throw new ApiError(404, 'VISIT_NOT_FOUND');
        if (visit.visitor_id !== auth.user.id) throw new ApiError(403, 'FORBIDDEN');

        const assist = db
          .prepare('SELECT * FROM experiment_assists WHERE id = ? AND visitor_id = ? AND host_id = ?')
          .get(assistId, auth.user.id, visit.host_id);
        if (!assist) throw new ApiError(404, 'ASSIST_NOT_FOUND');
        if (assist.visit_id !== visitId) {
          db.prepare('UPDATE experiment_assists SET visit_id = ? WHERE id = ?').run(visitId, assistId);
        }
        if (assist.rev !== rev) throw new ApiError(409, 'STALE_REV', { rev: assist.rev, phase: assist.phase });
        if (assist.phase !== 'main') throw new ApiError(422, 'INVALID_STAGE');

        const resolved = resolveAssistQuestion(db, fastify.mcqBank, assist);
        if (!resolved) throw new ApiError(404, 'QUESTION_NOT_FOUND');
        const choicesObj = resolved.isMcq ? resolved.rec.choices : resolved.q.choices;
        if (!Object.prototype.hasOwnProperty.call(choicesObj, choice)) throw new ApiError(422, 'INVALID_CHOICE');

        const nextTrials = assist.trials + 1;
        const nextRev = assist.rev + 1;

        if (choice !== resolved.answer) {
          db.prepare('UPDATE experiment_assists SET trials = ?, rev = ? WHERE id = ?').run(nextTrials, nextRev, assistId);
          const allHints = resolved.hints.length > 0
            ? resolved.hints.slice(0, 2)
            : [
                'Think about the fundamental chemistry principle involved here.',
                'Eliminate choices that contradict conservation or state symbols and try again.'
              ];
          if (allHints.length === 1) {
            allHints.push('Re-check the key conditions, units, and stoichiometry in the question stem.');
          }
          const revealCount = Math.min(nextTrials, allHints.length);
          const revealed = allHints.slice(0, revealCount);
          const currentHint = revealed[revealed.length - 1];
          return {
            status: 200,
            body: {
              correct: false,
              phase: 'main',
              rev: nextRev,
              trials: nextTrials,
              hint: currentHint,
              hints: revealed,
              hintNumber: revealCount,
              totalHints: allHints.length
            }
          };
        }

        const isTeacher = assist.is_teacher_host === 1;
        const diff = assist.difficulty || resolved.rec?.difficulty || 'Basic';
        const appUsed = assist.apparatus || 'beaker';
        let { exp: expGain, tokens: molGain } = computeAssistReward({
          difficulty: diff,
          trial: nextTrials,
          isTeacherHost: isTeacher
        });
        const doubleRewardApplied = consumeDoubleRewardCharge(db, auth.user.id);
        if (doubleRewardApplied) {
          expGain *= 2;
          molGain *= 2;
        }
        const today = hkDay(now);
        db.prepare('INSERT OR IGNORE INTO daily_logs(student_id, day) VALUES(?, ?)').run(auth.user.id, today);

        if (isTeacher) {
          db.prepare('UPDATE daily_logs SET teacher_visited = 1 WHERE student_id = ? AND day = ?').run(auth.user.id, today);
        } else {
          const dayHostKey = `assist_day:${today}:${assist.host_id}`;
          const seen = db.prepare('SELECT 1 FROM ledger WHERE student_id = ? AND event = ?').get(auth.user.id, dayHostKey);
          if (!seen) {
            db.prepare('UPDATE daily_logs SET classmate_visits = classmate_visits + 1 WHERE student_id = ? AND day = ?')
              .run(auth.user.id, today);
          }
          // Record host bonus credit marker (first time assisting this host today)
          db.prepare('INSERT OR IGNORE INTO ledger(student_id, event, dt, dx, created_at) VALUES(?, ?, 0, 0, ?)')
            .run(auth.user.id, dayHostKey, now);
        }

        const balance = creditStudent(db, auth.user.id, `assist:${assistId}:${visitId}:${now}`, molGain, expGain, now);
        db.prepare('UPDATE bench_experiments SET assist_count = assist_count + 1 WHERE id = ?').run(assist.bench_exp_id);
        db.prepare('UPDATE visit_logs SET challenge_done = 1 WHERE id = ?').run(visitId);

        const qTopic = resolved.rec?.topic || resolved.q?.unit || 'General';
        db.prepare(
          `INSERT INTO answered_questions(student_id, qid, source_kind, topic, difficulty, apparatus, trials, first_try, xp_awarded, tokens_awarded, answered_at)
           VALUES(?, ?, 'assist', ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(auth.user.id, assist.qid, qTopic, diff, appUsed, nextTrials, nextTrials === 1 ? 1 : 0, expGain, molGain, now);

        const hasExtension = nextTrials === 1 && Boolean(resolved.extension);
        const nextPhase = hasExtension ? 'extension' : 'done';
        db.prepare(
          'UPDATE experiment_assists SET trials = ?, rev = ?, phase = ?, visitor_mol = ?, visitor_exp = ?, solved_at = ? WHERE id = ?'
        ).run(nextTrials, nextRev, nextPhase, molGain, expGain, now, assistId);

        return {
          status: 200,
          body: {
            correct: true,
            phase: nextPhase,
            rev: nextRev,
            trials: nextTrials,
            mol: molGain,
            exp: expGain,
            difficulty: diff,
            apparatus: appUsed,
            sourceLabel: resolved.sourceLabel || null,
            doubleRewardApplied,
            balance,
            ...(hasExtension ? publicExtension(resolved) : { explanation: resolved.extension?.reference })
          }
        };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });

  fastify.post('/visits/:visitId/assist/:assistId/extension', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    const visitId = Number(req.params.visitId);
    const assistId = Number(req.params.assistId);
    if (!Number.isInteger(visitId) || !Number.isInteger(assistId)) throw new ApiError(400, 'INVALID_ID');
    assertAllowedFields(req.body, ['rev', 'text']);
    const { rev, text } = req.body;
    if (!Number.isInteger(rev) || rev < 0 || typeof text !== 'string') throw new ApiError(400, 'INVALID_INPUT');

    const key = req.headers['idempotency-key'];
    const now = fastify.now();

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body },
      (db) => {
        const visit = db.prepare('SELECT id, visitor_id, host_id FROM visit_logs WHERE id = ?').get(visitId);
        if (!visit) throw new ApiError(404, 'VISIT_NOT_FOUND');
        if (visit.visitor_id !== auth.user.id) throw new ApiError(403, 'FORBIDDEN');

        const assist = db
          .prepare(
            'SELECT * FROM experiment_assists WHERE id = ? AND visitor_id = ? AND host_id = ?'
          )
          .get(assistId, auth.user.id, visit.host_id);
        if (!assist) throw new ApiError(404, 'ASSIST_NOT_FOUND');
        if (assist.visit_id !== visitId) {
          db.prepare('UPDATE experiment_assists SET visit_id = ? WHERE id = ?').run(visitId, assistId);
        }
        if (assist.rev !== rev) throw new ApiError(409, 'STALE_REV', { rev: assist.rev, phase: assist.phase });
        if (assist.phase !== 'extension') throw new ApiError(422, 'INVALID_STAGE');

        const resolved = resolveAssistQuestion(db, fastify.mcqBank, assist);
        if (!resolved?.extension) throw new ApiError(404, 'QUESTION_NOT_FOUND');
        const ext = resolved.extension;
        if (resolved.isMcq && !Object.hasOwn(ext.choices, text)) throw new ApiError(422, 'INVALID_CHOICE');
        const correct = text === ext.answer;
        const graded = resolved.isMcq
          ? { hits: Number(correct), total: 1, percent: correct ? 100 : 0 }
          : gradeExtension(text, ext.points);
        const isTeacher = assist.is_teacher_host === 1;
        const diff = assist.difficulty || resolved.rec?.difficulty || 'Basic';
        let { exp: extExp, tokens: extMol } = computeExtensionReward({
          difficulty: diff,
          isTeacherHost: isTeacher,
          hits: graded.hits,
          total: graded.total
        });
        const doubleRewardApplied = (extExp > 0 || extMol > 0) && consumeDoubleRewardCharge(db, auth.user.id);
        if (doubleRewardApplied) {
          extExp *= 2;
          extMol *= 2;
        }

        db.prepare("UPDATE experiment_assists SET phase = 'done', rev = ?, ext_mol = ? WHERE id = ?")
          .run(rev + 1, extMol, assistId);

        if (extMol > 0 || extExp > 0) {
          db.prepare(
            `UPDATE answered_questions
             SET ext_correct = ?, xp_awarded = xp_awarded + ?, tokens_awarded = tokens_awarded + ?
             WHERE id = (SELECT id FROM answered_questions WHERE student_id = ? AND qid = ? ORDER BY id DESC LIMIT 1)`
          ).run(correct ? 1 : 0, extExp, extMol, auth.user.id, assist.qid);
        }

        let balance;
        if (extMol > 0 || extExp > 0) {
          balance = creditStudent(db, auth.user.id, `assist_ext:${assistId}:${visitId}:${now}`, extMol, extExp, now);
        }
        const bonusGift = correct ? maybeGrantBonusGift(db, auth.user.id, assistId, now) : null;
        if (bonusGift) {
          const b = db.prepare('SELECT exp, tokens, level FROM students WHERE id = ?').get(auth.user.id);
          if (b) balance = { tokens: b.tokens, exp: b.exp, level: b.level };
        }

        return {
          status: 200,
          body: {
            phase: 'done',
            percent: graded.percent,
            mol: extMol,
            exp: extExp,
            doubleRewardApplied,
            bonusGift,
            reference: ext.reference,
            ...(resolved.isMcq ? { correct, answer: ext.answer } : {}),
            points: graded.points,
            ...(balance ? { balance } : {})
          }
        };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });

  // -------- Claim Pending 30% Bonus Green Gift --------
  fastify.post('/gifts/bonus/claim', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    assertAllowedFields(req.body, ['giftId']);
    const giftId = Number(req.body?.giftId);
    if (!Number.isInteger(giftId) || giftId < 1) {
      throw new ApiError(400, 'INVALID_GIFT_ID');
    }
    const key = req.headers['idempotency-key'];
    const now = fastify.now();

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body },
      (db) => {
        const gift = db
          .prepare('SELECT * FROM pending_bonus_gifts WHERE id = ? AND student_id = ?')
          .get(giftId, auth.user.id);
        if (!gift) throw new ApiError(404, 'GIFT_NOT_FOUND');
        if (gift.claimed_at) throw new ApiError(409, 'GIFT_ALREADY_CLAIMED');

        db.prepare('UPDATE pending_bonus_gifts SET claimed_at = ? WHERE id = ?').run(now, giftId);
        let balance = null;
        if (gift.reward_type === 'coins' && gift.reward_amount > 0) {
          balance = creditStudent(db, auth.user.id, `bonus_gift:${giftId}`, gift.reward_amount, 0, now);
        } else if (gift.reward_type === 'skill' && gift.reward_item_id) {
          db.prepare("INSERT INTO inventory(student_id, item_id, variant_id, source, acquired_at) VALUES(?, ?, ?, 'gift', ?)")
            .run(auth.user.id, gift.reward_item_id, `${gift.reward_item_id}_1`, now);
          const b = db.prepare('SELECT tokens, exp, level FROM students WHERE id = ?').get(auth.user.id);
          if (b) balance = { tokens: b.tokens, exp: b.exp, level: b.level };
        }
        const royalSkinUnlock = tryGrantRoyalAnimalSkin(db, auth.user.id, 0.06, now, fastify.royalRollFn);
        return {
          status: 200,
          body: {
            ok: true,
            id: gift.id,
            title: gift.title,
            rewardType: gift.reward_type,
            rewardAmount: gift.reward_amount,
            rewardItemId: gift.reward_item_id,
            rewardLabel: gift.reward_label,
            ...(royalSkinUnlock ? { royalSkinUnlock } : {}),
            balance
          }
        };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });

  // -------- Personal Answered Question History & Worked Solutions --------
  fastify.get('/me/question-history', async (req) => {
    const auth = authenticate(fastify.db, req);
    const topic = typeof req.query?.topic === 'string' && req.query.topic ? req.query.topic : 'all';
    const difficulty = typeof req.query?.difficulty === 'string' && req.query.difficulty ? req.query.difficulty : 'all';
    const page = Math.max(1, Number(req.query?.page) || 1);
    const pageSize = Math.max(1, Math.min(50, Number(req.query?.pageSize) || 20));

    const topicRows = fastify.db
      .prepare('SELECT topic, COUNT(*) AS count FROM answered_questions WHERE student_id = ? GROUP BY topic ORDER BY topic ASC')
      .all(auth.user.id);

    const where = ['student_id = ?'];
    const params = [auth.user.id];
    if (topic !== 'all') {
      where.push('topic = ?');
      params.push(topic);
    }
    if (difficulty !== 'all') {
      where.push('difficulty = ?');
      params.push(difficulty);
    }
    const whereSql = where.join(' AND ');
    const total = fastify.db.prepare(`SELECT COUNT(*) AS n FROM answered_questions WHERE ${whereSql}`).get(...params).n;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const offset = (safePage - 1) * pageSize;

    const rows = fastify.db
      .prepare(
        `SELECT * FROM answered_questions
         WHERE ${whereSql}
         ORDER BY answered_at DESC, id DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, pageSize, offset);

    const sampleStmt = fastify.db.prepare('SELECT payload, unit FROM questions_sample WHERE qid = ? ORDER BY version DESC LIMIT 1');
    const items = rows.map((r) => {
      let detail = null;
      if (r.qid.startsWith(MCQ_PREFIX)) {
        const rec = fastify.mcqBank?.getAnyById ? fastify.mcqBank.getAnyById(r.qid) : fastify.mcqBank?.getById(r.qid);
        if (rec) {
          detail = {
            sourceLabel: rec.sourceLabel,
            stem: rec.stem,
            choices: rec.choices,
            answer: rec.answer,
            hints: rec.hints,
            figures: rec.figureUrls,
            choiceImages: rec.choiceImages,
            extension: rec.extension || null,
            solution: rec.extension?.reference || 'Review the key chemical principle and balanced equations above.'
          };
        }
      } else {
        const sRow = sampleStmt.get(r.qid);
        if (sRow) {
          const p = JSON.parse(sRow.payload || '{}');
          detail = {
            sourceLabel: p.source || r.source_kind,
            stem: p.stem || '',
            choices: p.choices || {},
            answer: p.answer || '',
            hints: p.hint ? [p.hint] : [],
            figures: [],
            choiceImages: null,
            extension: p.extension || null,
            solution: p.concept?.explanation || p.extension?.reference || p.hint || ''
          };
        }
      }
      return {
        id: r.id,
        qid: r.qid,
        source_kind: r.source_kind,
        topic: r.topic,
        difficulty: r.difficulty,
        apparatus: r.apparatus,
        trials: r.trials,
        first_try: r.first_try === 1,
        ext_correct: r.ext_correct === null ? null : r.ext_correct === 1,
        xp_awarded: r.xp_awarded,
        tokens_awarded: r.tokens_awarded,
        answered_at: r.answered_at,
        detail
      };
    });

    return {
      total,
      page: safePage,
      pageSize,
      totalPages,
      topics: topicRows,
      items
    };
  });

  // -------- Optional Local Dev Fast-Forward (disabled unless DEMO_FAST_FORWARD=1) --------
  fastify.post('/dev/fast-forward', async (req) => {
    const auth = authenticate(fastify.db, req);
    if (process.env.DEMO_FAST_FORWARD !== '1') {
      throw new ApiError(403, 'FAST_FORWARD_DISABLED');
    }
    const now = fastify.now();
    const expRes = fastify.db
      .prepare("UPDATE bench_experiments SET ready_at = ? WHERE student_id = ? AND status = 'running'")
      .run(now - 1, auth.user.id);
    const washRes = fastify.db
      .prepare("UPDATE student_apparatus SET wash_ready_at = ? WHERE student_id = ? AND state = 'washing'")
      .run(now - 1, auth.user.id);
    completeDueWashes(fastify.db, auth.user.id, now);
    return {
      ok: true,
      experimentsReady: Number(expRes.changes),
      washesCompleted: Number(washRes.changes)
    };
  });
}
