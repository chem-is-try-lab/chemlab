import { randomInt } from 'node:crypto';
import { assertAllowedFields, authenticate } from '../http.js';
import { dayToUtcMs, hkDay, hkPrevDay } from '../services/clock.js';
import { ApiError, creditStudent, runIdempotentTx } from '../services/transactions.js';
import { tryGrantRoyalAnimalSkin } from '../services/royalSkins.js';
import { APPARATUS_IDS, caps, DAILY_GIFT_BOX_POOL, DAILY_GIFT_MATERIALS, streak as STREAK_TABLE } from '../../config/gameConfig.js';
const APPARATUS_SET = new Set(APPARATUS_IDS);

const FLAME_IONS = [
  { ion: 'Na⁺', answer: 'Golden Yellow' },
  { ion: 'K⁺', answer: 'Lilac' },
  { ion: 'Ca²⁺', answer: 'Brick Red' }
];
const FLAME_LABELS = ['Golden Yellow', 'Brick Red', 'Lilac'];

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function evaluateQuestProgress(db, studentId, quest, now) {
  let value = 0;
  let denominator = 0;
  let eligible = false;

  if (quest.kind === 'solve') {
    const row = quest.unit
      ? db
          .prepare(
            `SELECT COUNT(DISTINCT r.qid) AS n
             FROM runs r
             JOIN questions_sample q ON q.qid = r.qid AND q.version = r.version
             WHERE r.student_id = ? AND r.visit_id IS NULL AND r.phase = 'done'
               AND r.solved_at >= ? AND r.solved_at < ? AND q.unit = ?`
          )
          .get(studentId, quest.starts, quest.ends, quest.unit)
      : db
          .prepare(
            `SELECT COUNT(DISTINCT qid) AS n
             FROM runs
             WHERE student_id = ? AND visit_id IS NULL AND phase = 'done'
               AND solved_at >= ? AND solved_at < ?`
          )
          .get(studentId, quest.starts, quest.ends);
    value = row.n;
    eligible = value >= quest.target;
  } else if (quest.kind === 'streak') {
    const days = db
      .prepare(
        `SELECT day FROM daily_logs
         WHERE student_id = ? AND checked_at IS NOT NULL AND checked_at >= ? AND checked_at < ?
         ORDER BY day ASC`
      )
      .all(studentId, quest.starts, quest.ends)
      .map((r) => r.day);

    let best = 0;
    let cur = 0;
    let prevMs = null;
    for (const d of days) {
      const ms = dayToUtcMs(d);
      if (prevMs !== null && ms - prevMs === 86_400_000) {
        cur++;
      } else {
        cur = 1;
      }
      if (cur > best) best = cur;
      prevMs = ms;
    }
    value = best;
    eligible = value >= quest.target;
  } else if (quest.kind === 'visit') {
    // Distinct hosts visited with successful & rewarded challenge inside [starts, ends)
    const rows = db
      .prepare(
        `SELECT DISTINCT v.host_id, r.solved_at
         FROM visit_logs v
         JOIN runs r ON r.visit_id = v.id
         WHERE v.visitor_id = ? AND v.challenge_done = 1
           AND r.solved_at >= ? AND r.solved_at < ?`
      )
      .all(studentId, quest.starts, quest.ends);

    const rewardedHosts = new Set();
    const ledgerCheck = db.prepare('SELECT 1 FROM ledger WHERE student_id = ? AND event = ?');
    for (const r of rows) {
      const day = hkDay(r.solved_at);
      if (ledgerCheck.get(studentId, `visit_day:${day}:${r.host_id}`)) {
        rewardedHosts.add(r.host_id);
      }
    }
    value = rewardedHosts.size;
    eligible = value >= quest.target;
  } else if (quest.kind === 'accuracy') {
    const row = db
      .prepare(
        `SELECT COALESCE(SUM(qa.correct), 0) AS hits, COUNT(*) AS total
         FROM question_attempts qa
         JOIN runs r ON r.id = qa.run_id
         JOIN questions_sample q ON q.qid = r.qid AND q.version = r.version
         WHERE r.student_id = ? AND r.visit_id IS NULL AND qa.stage = 'main' AND qa.trial = 1
           AND qa.created_at >= ? AND qa.created_at < ? AND q.unit = ?`
      )
      .get(studentId, quest.starts, quest.ends, quest.unit);
    value = Number(row.hits);
    denominator = Number(row.total);
    eligible =
      now >= quest.ends &&
      denominator >= quest.min_n &&
      value * 100 >= quest.target * denominator;
  }

  return { value, denominator, eligible };
}

export default async function questRoutes(fastify) {
  fastify.post('/me/checkins', async (req, reply) => {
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
        const cur = db
          .prepare('SELECT checked_at FROM daily_logs WHERE student_id = ? AND day = ?')
          .get(auth.user.id, today);
        if (cur.checked_at !== null) {
          throw new ApiError(409, 'ALREADY_CHECKED_IN');
        }

        const yesterday = hkPrevDay(today);
        const prev = db
          .prepare('SELECT checked_at, streak FROM daily_logs WHERE student_id = ? AND day = ?')
          .get(auth.user.id, yesterday);
        const streakCount = prev && prev.checked_at !== null ? prev.streak + 1 : 1;
        const cycleDay = ((streakCount - 1) % 5) + 1;
        const isGoldenDay = streakCount % 5 === 0;
        const entry = STREAK_TABLE[(streakCount - 1) % STREAK_TABLE.length];
        const [token, exp, gift] = entry;

        const upd = db
          .prepare('UPDATE daily_logs SET checked_at = ?, streak = ? WHERE student_id = ? AND day = ? AND checked_at IS NULL')
          .run(now, streakCount, auth.user.id, today);
        if (Number(upd.changes) !== 1) {
          throw new ApiError(409, 'ALREADY_CHECKED_IN');
        }

        let balance = creditStudent(db, auth.user.id, `day:${today}`, token, exp, now);
        if (gift) {
          db.prepare("INSERT INTO inventory(student_id, item_id, variant_id, source, acquired_at) VALUES(?, ?, ?, 'gift', ?)")
            .run(auth.user.id, gift, `${gift}_1`, now);
        }
        const materialsGranted = { ...(DAILY_GIFT_MATERIALS[(streakCount - 1) % DAILY_GIFT_MATERIALS.length] || {}) };
        if (isGoldenDay) {
          for (const k of Object.keys(materialsGranted)) {
            materialsGranted[k] *= 2;
          }
        }
        const upMat = db.prepare(
          `INSERT INTO student_materials(student_id, material_id, qty) VALUES(?, ?, ?)
           ON CONFLICT(student_id, material_id) DO UPDATE SET qty = qty + excluded.qty`
        );
        for (const [matId, qty] of Object.entries(materialsGranted)) {
          upMat.run(auth.user.id, matId, qty);
        }

        // Daily Gift Box roll: Day 5 consecutive login ALWAYS awards a Golden Gift Box!
        const roll = typeof fastify.giftRollFn === 'function' ? fastify.giftRollFn() : randomInt(0, 100);
        const isLimited = isGoldenDay || roll < (DAILY_GIFT_BOX_POOL.limitedChancePct ?? 10);
        let giftBox;
        if (isLimited) {
          const ownedSet = new Set(
            db.prepare("SELECT item_id FROM inventory WHERE student_id = ? AND source = 'gift'")
              .all(auth.user.id)
              .map((r) => r.item_id)
          );
          const unowned = DAILY_GIFT_BOX_POOL.limited.filter((p) => !ownedSet.has(p.itemId));
          if (isGoldenDay && unowned.length === 0) {
            balance = creditStudent(db, auth.user.id, `giftbox_gold:${today}`, 40, 35, now);
            giftBox = {
              rarity: 'golden',
              isGolden: true,
              kind: 'coins',
              amount: 40,
              bonusExp: 35,
              title: 'Day 5 Golden Star Gift Box',
              subtitle: '+40 CHEM Coins & +35 EXP Streak Bonus'
            };
          } else {
            const pool = unowned.length > 0 ? unowned : DAILY_GIFT_BOX_POOL.limited;
            const pick = pool[randomInt(0, pool.length)];
            const ins = db.prepare(
              "INSERT INTO inventory(student_id, item_id, variant_id, source, acquired_at) VALUES(?, ?, ?, 'gift', ?)"
            ).run(auth.user.id, pick.itemId, pick.variantId, now);
            giftBox = {
              rarity: isGoldenDay ? 'golden' : 'limited',
              isGolden: isGoldenDay,
              kind: 'item',
              itemId: pick.itemId,
              variantId: pick.variantId,
              inventoryId: Number(ins.lastInsertRowid),
              title: isGoldenDay ? `Day 5 Golden Gift: ${pick.title}` : pick.title,
              subtitle: pick.subtitle
            };
          }
        } else {
          const pick = DAILY_GIFT_BOX_POOL.basic[randomInt(0, DAILY_GIFT_BOX_POOL.basic.length)];
          if (pick.kind === 'item') {
            const ins = db.prepare(
              "INSERT INTO inventory(student_id, item_id, variant_id, source, acquired_at) VALUES(?, ?, ?, 'gift', ?)"
            ).run(auth.user.id, pick.itemId, pick.variantId, now);
            const invId = Number(ins.lastInsertRowid);
            if (APPARATUS_SET.has(pick.itemId)) {
              db.prepare("INSERT INTO student_apparatus(student_id, item_id, state, inv_id) VALUES(?, ?, 'clean', ?)")
                .run(auth.user.id, pick.itemId, invId);
            }
            giftBox = {
              rarity: 'basic',
              kind: 'item',
              itemId: pick.itemId,
              variantId: pick.variantId,
              inventoryId: invId,
              title: pick.title,
              subtitle: pick.subtitle
            };
          } else if (pick.kind === 'exp') {
            balance = creditStudent(db, auth.user.id, `giftbox:${today}`, 0, pick.amount, now);
            giftBox = {
              rarity: 'basic',
              kind: 'exp',
              amount: pick.amount,
              title: pick.title,
              subtitle: pick.subtitle
            };
          } else if (pick.kind === 'coins') {
            balance = creditStudent(db, auth.user.id, `giftbox:${today}`, pick.amount, 0, now);
            giftBox = {
              rarity: 'basic',
              kind: 'coins',
              amount: pick.amount,
              title: pick.title,
              subtitle: pick.subtitle
            };
          } else {
            for (const [matId, qty] of Object.entries(pick.materials || {})) {
              upMat.run(auth.user.id, matId, qty);
              materialsGranted[matId] = (materialsGranted[matId] || 0) + qty;
            }
            giftBox = {
              rarity: 'basic',
              kind: 'materials',
              materials: pick.materials,
              title: pick.title,
              subtitle: pick.subtitle
            };
          }
        }

        const royalSkinUnlock = tryGrantRoyalAnimalSkin(db, auth.user.id, isGoldenDay ? 0.20 : 0.04, now, fastify.royalRollFn);
        if (royalSkinUnlock) {
          giftBox.royalSkinUnlock = royalSkinUnlock;
        }

        return {
          status: 201,
          body: {
            streak: streakCount,
            cycleDay,
            isGoldenDay,
            token,
            exp,
            ...(gift ? { gift } : {}),
            materialsGranted,
            giftBox,
            ...(royalSkinUnlock ? { royalSkinUnlock } : {}),
            balance
          }
        };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });

  fastify.post('/simulations', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    assertAllowedFields(req.body, ['inventoryId']);
    const { inventoryId } = req.body;
    if (!Number.isInteger(inventoryId) || inventoryId < 1) {
      throw new ApiError(400, 'INVALID_INVENTORY_ID');
    }

    const key = req.headers['idempotency-key'];
    const now = fastify.now();

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body },
      (db) => {
        const inv = db
          .prepare('SELECT id, item_id FROM inventory WHERE id = ? AND student_id = ? AND used_at IS NULL')
          .get(inventoryId, auth.user.id);
        if (!inv || (inv.item_id !== 'bench' && inv.item_id !== 'titrate')) {
          throw new ApiError(422, 'INVALID_SIM_EQUIPMENT');
        }

        const layout = db
          .prepare('SELECT placements FROM lab_layouts WHERE student_id = ?')
          .get(auth.user.id);
        const placements = layout ? JSON.parse(layout.placements) : [];
        if (!placements.some((p) => p.id === inventoryId)) {
          throw new ApiError(422, 'FURNITURE_NOT_PLACED');
        }

        const [maxDaily, cooldownSec] = caps.simulation;
        const today = hkDay(now);
        const daily = db
          .prepare('SELECT sim_count FROM daily_logs WHERE student_id = ? AND day = ?')
          .get(auth.user.id, today);
        if (daily && daily.sim_count >= maxDaily) {
          throw new ApiError(409, 'SIM_DAILY_LIMIT');
        }

        const lastRow = db
          .prepare('SELECT MAX(last_sim) AS last_sim FROM daily_logs WHERE student_id = ? AND last_sim IS NOT NULL')
          .get(auth.user.id);
        if (lastRow?.last_sim !== null && lastRow?.last_sim !== undefined) {
          const elapsed = now - lastRow.last_sim;
          if (elapsed < cooldownSec) {
            throw new ApiError(429, 'SIM_COOLDOWN', { retryAfter: cooldownSec - elapsed });
          }
        }

        const pick = FLAME_IONS[randomInt(0, FLAME_IONS.length)];
        const options = shuffle(FLAME_LABELS);
        const ttl = 120;
        const task = { kind: 'flame', ion: pick.ion, options, answer: pick.answer };

        const ins = db
          .prepare('INSERT INTO simulations(student_id, inv_id, task, expires) VALUES(?, ?, ?, ?)')
          .run(auth.user.id, inventoryId, JSON.stringify(task), now + ttl);

        return {
          status: 201,
          body: {
            id: Number(ins.lastInsertRowid),
            kind: 'flame',
            ion: pick.ion,
            options,
            ttl
          }
        };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });

  fastify.post('/simulations/:id/submit', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    const simId = Number(req.params.id);
    if (!Number.isInteger(simId) || simId < 1) throw new ApiError(400, 'INVALID_SIM_ID');
    assertAllowedFields(req.body, ['choice']);
    if (typeof req.body.choice !== 'string') throw new ApiError(400, 'INVALID_CHOICE');

    const key = req.headers['idempotency-key'];
    const now = fastify.now();

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body },
      (db) => {
        const sim = db
          .prepare('SELECT * FROM simulations WHERE id = ? AND student_id = ?')
          .get(simId, auth.user.id);
        if (!sim) throw new ApiError(404, 'SIM_NOT_FOUND');
        if (sim.consumed_at !== null) throw new ApiError(409, 'SIM_ALREADY_CONSUMED');
        if (now > sim.expires) throw new ApiError(409, 'SIM_EXPIRED');

        const task = JSON.parse(sim.task);
        if (!task.options.includes(req.body.choice)) {
          throw new ApiError(422, 'INVALID_CHOICE');
        }

        const passed = req.body.choice === task.answer ? 1 : 0;
        const upd = db
          .prepare('UPDATE simulations SET consumed_at = ?, passed = ? WHERE id = ? AND consumed_at IS NULL')
          .run(now, passed, simId);
        if (Number(upd.changes) !== 1) throw new ApiError(409, 'SIM_ALREADY_CONSUMED');

        const [maxDaily, cooldownSec, tokGain, expGain] = caps.simulation;
        const today = hkDay(now);
        db.prepare('INSERT OR IGNORE INTO daily_logs(student_id, day) VALUES(?, ?)').run(auth.user.id, today);
        const daily = db
          .prepare('SELECT sim_count FROM daily_logs WHERE student_id = ? AND day = ?')
          .get(auth.user.id, today);

        if (!passed) {
          return {
            status: 200,
            body: {
              passed: false,
              token: 0,
              exp: 0,
              remaining: Math.max(0, maxDaily - daily.sim_count)
            }
          };
        }

        if (daily.sim_count >= maxDaily) {
          throw new ApiError(409, 'SIM_DAILY_LIMIT');
        }
        const lastRow = db
          .prepare('SELECT MAX(last_sim) AS last_sim FROM daily_logs WHERE student_id = ? AND last_sim IS NOT NULL')
          .get(auth.user.id);
        if (lastRow?.last_sim !== null && lastRow?.last_sim !== undefined) {
          const elapsed = now - lastRow.last_sim;
          if (elapsed < cooldownSec) {
            throw new ApiError(429, 'SIM_COOLDOWN', { retryAfter: cooldownSec - elapsed });
          }
        }

        db.prepare('UPDATE daily_logs SET sim_count = sim_count + 1, last_sim = ? WHERE student_id = ? AND day = ?')
          .run(now, auth.user.id, today);
        const balance = creditStudent(db, auth.user.id, `sim:${simId}`, tokGain, expGain, now);

        return {
          status: 200,
          body: {
            passed: true,
            token: tokGain,
            exp: expGain,
            remaining: Math.max(0, maxDaily - (daily.sim_count + 1)),
            balance
          }
        };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });

  fastify.post('/teacher/quests', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    if (auth.user.role !== 'teacher') {
      throw new ApiError(403, 'TEACHER_ONLY');
    }
    assertAllowedFields(req.body, ['title', 'kind', 'unit', 'target', 'min_n', 'starts', 'ends', 'claim_until', 'reward']);

    const { title, kind, unit = null, target, min_n = 1, starts, ends, claim_until, reward } = req.body;
    if (typeof title !== 'string' || !title.trim() || title.trim().length > 40) {
      throw new ApiError(422, 'INVALID_QUEST_TITLE');
    }
    if (!['solve', 'streak', 'visit', 'accuracy'].includes(kind)) {
      throw new ApiError(422, 'INVALID_QUEST_KIND');
    }
    if (kind === 'accuracy' && (typeof unit !== 'string' || !unit.trim())) {
      throw new ApiError(422, 'QUEST_UNIT_REQUIRED');
    }
    if (!Number.isInteger(target) || target <= 0 || (kind === 'accuracy' && target > 100)) {
      throw new ApiError(422, 'INVALID_QUEST_TARGET');
    }
    if (!Number.isInteger(min_n) || min_n < 1) {
      throw new ApiError(422, 'INVALID_QUEST_MIN_N');
    }
    if (!Number.isInteger(starts) || !Number.isInteger(ends) || !Number.isInteger(claim_until) || !(starts < ends && ends <= claim_until)) {
      throw new ApiError(422, 'INVALID_QUEST_WINDOW');
    }
    if (!Number.isInteger(reward) || reward < 1 || reward > 100) {
      throw new ApiError(422, 'INVALID_QUEST_REWARD');
    }

    const key = req.headers['idempotency-key'];
    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body },
      (db) => {
        const ins = db
          .prepare(
            `INSERT INTO special_quests(teacher_id, title, kind, unit, target, min_n, starts, ends, claim_until, reward)
             VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(auth.user.id, title.trim(), kind, unit ? unit.trim() : null, target, min_n, starts, ends, claim_until, reward);
        return { status: 201, body: { id: Number(ins.lastInsertRowid) } };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });

  fastify.get('/quests', async (req) => {
    const auth = authenticate(fastify.db, req);
    const now = fastify.now();
    const quests = fastify.db.prepare('SELECT * FROM special_quests ORDER BY id DESC').all();
    const claimedStmt = fastify.db.prepare('SELECT claimed_at FROM quest_progress WHERE quest_id = ? AND student_id = ?');

    return {
      rows: quests.map((q) => {
        const prog = evaluateQuestProgress(fastify.db, auth.user.id, q, now);
        const qp = claimedStmt.get(q.id, auth.user.id);
        const claimed = Boolean(qp?.claimed_at);
        return {
          id: q.id,
          title: q.title,
          kind: q.kind,
          unit: q.unit,
          target: q.target,
          min_n: q.min_n,
          starts: q.starts,
          ends: q.ends,
          claim_until: q.claim_until,
          reward: q.reward,
          value: prog.value,
          denominator: prog.denominator,
          eligible: prog.eligible && !claimed && now < q.claim_until,
          claimed
        };
      })
    };
  });

  fastify.post('/quests/:id/claim', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    const questId = Number(req.params.id);
    if (!Number.isInteger(questId) || questId < 1) throw new ApiError(400, 'INVALID_QUEST_ID');
    assertAllowedFields(req.body ?? {}, []);

    const key = req.headers['idempotency-key'];
    const now = fastify.now();

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body ?? {} },
      (db) => {
        const quest = db.prepare('SELECT * FROM special_quests WHERE id = ?').get(questId);
        if (!quest) throw new ApiError(404, 'QUEST_NOT_FOUND');
        if (now >= quest.claim_until) throw new ApiError(409, 'QUEST_CLAIM_EXPIRED');

        const prog = evaluateQuestProgress(db, auth.user.id, quest, now);
        if (!prog.eligible) {
          throw new ApiError(409, 'QUEST_NOT_ELIGIBLE');
        }

        db.prepare(
          'INSERT OR IGNORE INTO quest_progress(quest_id, student_id, value, denominator, claimed_at) VALUES(?, ?, ?, ?, NULL)'
        ).run(quest.id, auth.user.id, prog.value, prog.denominator);

        const upd = db
          .prepare(
            'UPDATE quest_progress SET claimed_at = ?, value = ?, denominator = ? WHERE quest_id = ? AND student_id = ? AND claimed_at IS NULL'
          )
          .run(now, prog.value, prog.denominator, quest.id, auth.user.id);

        if (Number(upd.changes) !== 1) {
          throw new ApiError(409, 'QUEST_ALREADY_CLAIMED');
        }

        const balance = creditStudent(db, auth.user.id, `quest:${quest.id}`, quest.reward, 0, now);
        return {
          status: 200,
          body: {
            claimed: true,
            token: quest.reward,
            balance
          }
        };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });
}
