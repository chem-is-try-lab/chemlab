import { randomBytes } from 'node:crypto';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CSRF_COOKIE_NAME,
  assertAllowedFields,
  authenticate,
  getDuplicateDisplayNames,
  publicDisplayName,
  resolvePublicAvatar,
  setCsrfCookie
} from '../http.js';
import { hashPassword, normalizeDisplayName, sha256Hex } from '../services/auth.js';
import { provisionClassroom } from '../scripts/provision.js';
import { examCountdown, hkDay, hkPrevDay, hkShopDay } from '../services/clock.js';
import { ANIMAL_SKINS, ANIMAL_SKIN_BY_ID, TOP_TIER_ANIMAL_SKINS, getDailyShopAnimalIds, pickStarterAnimalIds } from '../../config/animalSkins.js';
import { ApiError } from '../services/transactions.js';
import {
  BASIC_PRACTICE_RULES,
  EXPERIMENTS,
  EXTRA_BENCH_TIERS,
  RAW_MATERIALS,
  TAP_WASH_SPECS,
  caps,
  levels,
  lighting,
  streak
} from '../../config/gameConfig.js';
import { ensureDailyAssistAward } from './visits.js';
import {
  ASSIST_REGEN_SEC,
  TEACHER_CHALLENGE_COOLDOWN_SEC,
  getVisitorSummary,
  hkDayStartSec,
  syncAssistEnergy
} from './experiments.js';

const BUILTIN_VIDEOS = [
  {
    id: 'flame_test',
    title: 'Flame Test for Metal Ions',
    unit: 'Analytical & Metal Ions',
    equation: 'Na⁺ → Golden Yellow | K⁺ → Lilac | Ca²⁺ → Brick Red | Cu²⁺ → Bluish-Green',
    observation: 'Clean the nichrome wire with concentrated HCl(aq) before dipping into each sample to avoid Na⁺ yellow contamination.',
    url: '/assets/videos/flame_test.mp4'
  },
  {
    id: 'titration',
    title: 'Acid-Base Titration (Phenolphthalein)',
    unit: 'Acids & Bases',
    equation: 'HCl(aq) + NaOH(aq) → NaCl(aq) + H₂O(l)',
    observation: 'Adding acid/alkali near the end-point produces a sharp colour shift from colourless to persistent pale pink (pH 8.3–10.0).',
    url: '/assets/videos/titration.mp4'
  },
  {
    id: 'effervescence',
    title: 'Metal + Dilute Acid Gas Evolution',
    unit: 'Acids & Reactions of Metals',
    equation: 'Mg(s) + 2HCl(aq) → MgCl₂(aq) + H₂(g)',
    observation: 'Vigorous effervescence of colourless H₂(g) bubbles; test with a burning splint for a characteristic "pop" sound.',
    url: '/assets/videos/effervescence.mp4'
  },
  {
    id: 'precipitation',
    title: 'Halide Precipitation Reaction',
    unit: 'Analytical & Qualitative Tests',
    equation: 'Ag⁺(aq) + I⁻(aq) → AgI(s)↓  (or Br⁻ cream / Cl⁻ white)',
    observation: 'Adding acidified AgNO₃(aq) forms an insoluble precipitate cloud that swirls and settles at the bottom of the beaker.',
    url: '/assets/videos/precipitation.mp4'
  }
];
const CUSTOM_VIDEOS_DIR = fileURLToPath(new URL('../../assets/videos/custom', import.meta.url));

export function samplePeers(db, studentId) {
  const rows = db
    .prepare(
      `SELECT id FROM students
       WHERE role = 'student' AND id <> ?
       ORDER BY EXISTS(
         SELECT 1 FROM bench_experiments be WHERE be.student_id = students.id AND be.status = 'running'
       ) DESC, random()
       LIMIT 10`
    )
    .all(studentId);
  return rows.map((r) => r.id);
}

export default async function classroomRoutes(fastify) {
  fastify.patch('/me', async (req) => {
    const auth = authenticate(fastify.db, req);
    assertAllowedFields(req.body, ['display_name', 'onboarding_step', 'nameColor']);
    const updates = [];
    const params = [];
    let cleanName = auth.user.display_name;
    let nextStep = auth.user.onboarding_step ?? 0;
    const VALID_NAME_COLORS = new Set([
      '#1F2937', '#0F766E', '#1D4ED8', '#7C3AED', '#BE123C',
      '#C2410C', '#B45309', '#15803D', '#0E7490', '#DB2777'
    ]);

    if (req.body.display_name !== undefined) {
      cleanName = normalizeDisplayName(req.body.display_name, {
        allowTeacher: auth.user.role === 'teacher'
      });
      updates.push('display_name = ?');
      params.push(cleanName);
    }
    if (req.body.nameColor !== undefined) {
      const col = req.body.nameColor;
      if (col !== null && col !== '' && !VALID_NAME_COLORS.has(col)) {
        throw new ApiError(422, 'INVALID_AVATAR');
      }
      const nextAv = { ...(auth.user.avatar || {}) };
      if (col) nextAv.nameColor = col;
      else delete nextAv.nameColor;
      updates.push('avatar = ?');
      params.push(JSON.stringify(nextAv));
    }
    if (req.body.onboarding_step !== undefined) {
      const step = req.body.onboarding_step;
      if (!Number.isInteger(step) || step < 0 || step > 3) {
        throw new ApiError(400, 'INVALID_ONBOARDING_STEP');
      }
      nextStep = step;
      updates.push('onboarding_step = ?');
      params.push(nextStep);
    }
    if (updates.length === 0) {
      throw new ApiError(400, 'NO_UPDATES');
    }
    params.push(auth.user.id);
    fastify.db.prepare(`UPDATE students SET ${updates.join(', ')} WHERE id = ?`).run(...params);
    return { id: auth.user.id, display_name: cleanName, onboarding_step: nextStep };
  });

  fastify.get('/class', async (req) => {
    authenticate(fastify.db, req);
    const dupes = getDuplicateDisplayNames(fastify.db);
    const rows = fastify.db
      .prepare('SELECT id, username, display_name, role, avatar FROM students ORDER BY id ASC')
      .all();
    return {
      members: rows.map((r) => ({
        id: r.id,
        display_name: publicDisplayName(r.username, r.display_name, dupes),
        role: r.role,
        avatar: resolvePublicAvatar(fastify.db, r.id, JSON.parse(r.avatar))
      }))
    };
  });

  fastify.get('/bootstrap', async (req, reply) => {
    const auth = authenticate(fastify.db, req, { allowMustChange: true });
    let csrf = req.cookies?.[CSRF_COOKIE_NAME];
    if (typeof csrf !== 'string' || !csrf || sha256Hex(csrf) !== auth.csrf_hash) {
      csrf = randomBytes(24).toString('base64url');
      fastify.db
        .prepare('UPDATE sessions SET csrf_hash = ? WHERE digest = ?')
        .run(sha256Hex(csrf), auth.digest);
      setCsrfCookie(reply, req, csrf);
    }
    const now = fastify.now();
    const today = hkDay(now);
    const cal = examCountdown(today, fastify.examDate);

    if (auth.user.must_change) {
      return {
        csrf,
        me: {
          id: auth.user.id,
          username: auth.user.username,
          display_name: auth.user.display_name,
          role: auth.user.role,
          must_change: true
        },
        ...cal
      };
    }

    const teacherRow = fastify.db
      .prepare("SELECT id FROM students WHERE role = 'teacher'")
      .get();
    const dailyRow = fastify.db
      .prepare('SELECT checked_at, streak, sim_count, last_sim, visit_count, basic_count, classmate_visits, teacher_visited FROM daily_logs WHERE student_id = ? AND day = ?')
      .get(auth.user.id, today);
    const yesterdayRow = !dailyRow?.checked_at
      ? fastify.db
          .prepare('SELECT checked_at, streak FROM daily_logs WHERE student_id = ? AND day = ?')
          .get(auth.user.id, hkPrevDay(today))
      : null;
    const effectiveStreak = dailyRow?.checked_at
      ? (dailyRow.streak || 1)
      : (yesterdayRow?.checked_at ? (yesterdayRow.streak || 0) : 0);
    const checkinCycleDay = dailyRow?.checked_at
      ? (((effectiveStreak - 1) % 5) + 1)
      : ((effectiveStreak % 5) + 1);

    ensureDailyAssistAward(fastify.db, now);
    const activeExpStmt = fastify.db.prepare(
      "SELECT COUNT(*) AS n FROM bench_experiments WHERE student_id = ? AND status = 'running'"
    );
    const todayStart = hkDayStartSec(now);
    const studentCutoff = now - ASSIST_REGEN_SEC;
    const assistedExpStmt = fastify.db.prepare(
      `SELECT COUNT(*) AS n
       FROM bench_experiments be
       WHERE be.student_id = ?1 AND be.status = 'running'
         AND EXISTS (
           SELECT 1 FROM experiment_assists ea
           WHERE ea.bench_exp_id = be.id AND ea.visitor_id = ?2
             AND ea.phase = 'done' AND ea.solved_at >= ?3
         )`
    );
    const dupes = getDuplicateDisplayNames(fastify.db);
    const allMembers = fastify.db
      .prepare('SELECT id, username, display_name, role, level, avatar FROM students ORDER BY id ASC')
      .all()
      .map((r) => {
        const activeExpCount = activeExpStmt.get(r.id).n;
        const cutoff = r.role === 'teacher' ? todayStart : studentCutoff;
        const assistedCount = r.id === auth.user.id ? 0 : assistedExpStmt.get(r.id, auth.user.id, cutoff).n;
        const unassistedCount = Math.max(0, activeExpCount - assistedCount);
        return {
          id: r.id,
          display_name: publicDisplayName(r.username, r.display_name, dupes),
          role: r.role,
          level: r.role === 'teacher' ? Math.max(50, Number(r.level) || 50) : Math.max(1, Number(r.level) || 1),
          avatar: resolvePublicAvatar(fastify.db, r.id, JSON.parse(r.avatar)),
          activeExpCount,
          assistedCount,
          unassistedCount
        };
      });

    const pendingGoldenRow = fastify.db
      .prepare('SELECT id, day, assist_count FROM daily_assist_awards WHERE student_id = ? AND claimed_at IS NULL ORDER BY id DESC LIMIT 1')
      .get(auth.user.id);
    const pendingBonusGifts = fastify.db
      .prepare(
        `SELECT id, title, reward_type, reward_item_id, reward_amount, reward_label, message, created_at
         FROM pending_bonus_gifts
         WHERE student_id = ? AND claimed_at IS NULL
         ORDER BY id DESC LIMIT 10`
      )
      .all(auth.user.id)
      .map((g) => ({
        id: g.id,
        title: g.title,
        rewardType: g.reward_type,
        rewardItemId: g.reward_item_id,
        rewardAmount: g.reward_amount,
        rewardLabel: g.reward_label,
        message: g.message,
        createdAt: g.created_at
      }));

    const peers = samplePeers(fastify.db, auth.user.id);
    const visitorSummary = getVisitorSummary(fastify.db, auth.user.id, hkDayStartSec(now));
    const unreadNotesRow = fastify.db
      .prepare('SELECT COUNT(*) AS n FROM lab_notes WHERE host_id = ? AND deleted_at IS NULL AND is_read = 0')
      .get(auth.user.id);
    const seenNotifAt = Number(auth.user.notifications_seen_at || 0);
    const unreadNotificationsCount = Number(
      fastify.db
        .prepare(
          `SELECT (
            (SELECT COUNT(*) FROM visit_logs WHERE host_id = ?1 AND visitor_id != ?1 AND visited_at > ?2) +
            (SELECT COUNT(*) FROM experiment_assists WHERE host_id = ?1 AND visitor_id != ?1 AND solved_at IS NOT NULL AND solved_at > ?2) +
            (SELECT COUNT(*) FROM lab_challenges WHERE recipient_id = ?1 AND sender_id != ?1 AND created_at > ?2) +
            (SELECT COUNT(*) FROM lab_notes WHERE host_id = ?1 AND author_id != ?1 AND deleted_at IS NULL AND created_at > ?2)
          ) AS n`
        )
        .get(auth.user.id, seenNotifAt)?.n ?? 0
    );
    const pendingResetRow = auth.user.role === 'teacher'
      ? fastify.db.prepare("SELECT COUNT(*) AS n FROM password_reset_requests WHERE status = 'pending'").get()
      : { n: 0 };
    const stamina = syncAssistEnergy(fastify.db, auth.user.id, now);
    const teacherChalNextSec = Math.max(
      0,
      Number(auth.user.teacher_challenge_at || 0) + TEACHER_CHALLENGE_COOLDOWN_SEC - now
    );
    let ownedAnimalSkins = [];
    let royalAnimalSkins = [];
    let dailyShopAnimals = [];
    let topTierShopAnimals = [];
    let dailyBoughtToday = false;
    let dailyBoughtSkinId = null;
    if (auth.user.role === 'teacher') {
      ownedAnimalSkins = ANIMAL_SKINS.map((s) => s.id);
      royalAnimalSkins = ANIMAL_SKINS.map((s) => s.id);
    } else {
      let ownedSkinsRows = fastify.db
        .prepare('SELECT skin_id, source, acquired_at, royal_unlocked FROM student_animal_skins WHERE student_id = ? ORDER BY acquired_at ASC, skin_id ASC')
        .all(auth.user.id);
      if (ownedSkinsRows.length === 0) {
        const insSkin = fastify.db.prepare(
          "INSERT OR IGNORE INTO student_animal_skins(student_id, skin_id, acquired_at, source) VALUES(?, ?, ?, 'starter')"
        );
        for (const sid of pickStarterAnimalIds(2)) {
          insSkin.run(auth.user.id, sid, now);
        }
        ownedSkinsRows = fastify.db
          .prepare('SELECT skin_id, source, acquired_at, royal_unlocked FROM student_animal_skins WHERE student_id = ? ORDER BY acquired_at ASC, skin_id ASC')
          .all(auth.user.id);
      }
      ownedAnimalSkins = ownedSkinsRows.map((r) => r.skin_id);
      royalAnimalSkins = ownedSkinsRows.filter((r) => r.royal_unlocked === 1).map((r) => r.skin_id);
      const todayShopDay = hkShopDay(now);
      const boughtTodayRow = ownedSkinsRows.find(
        (r) =>
          r.source === 'shop' &&
          hkShopDay(r.acquired_at) === todayShopDay &&
          ANIMAL_SKIN_BY_ID.get(r.skin_id)?.tier !== 'top'
      );
      dailyBoughtToday = Boolean(boughtTodayRow);
      dailyBoughtSkinId = boughtTodayRow?.skin_id || null;
      const ownedBeforeTodaySet = new Set(
        ownedSkinsRows
          .filter(
            (r) =>
              !(
                r.source === 'shop' &&
                hkShopDay(r.acquired_at) === todayShopDay &&
                ANIMAL_SKIN_BY_ID.get(r.skin_id)?.tier !== 'top'
              )
          )
          .map((r) => r.skin_id)
      );
      dailyShopAnimals = getDailyShopAnimalIds(auth.user.id, todayShopDay, ownedBeforeTodaySet);
      topTierShopAnimals = TOP_TIER_ANIMAL_SKINS.map((s) => s.id);
    }

    return {
      csrf,
      me: {
        id: auth.user.id,
        username: auth.user.username,
        display_name: auth.user.display_name,
        role: auth.user.role,
        class_id: auth.user.class_id || 'default',
        onboarding_step: auth.user.onboarding_step ?? 0,
        must_change: false,
        level: auth.user.level,
        exp: auth.user.exp,
        tokens: auth.user.tokens,
        free_items_claimed: auth.user.free_items_claimed,
        avatar: auth.user.avatar,
        avatar_rev: auth.user.avatar_rev,
        checkedInToday: Boolean(dailyRow?.checked_at),
        streakCount: dailyRow?.streak ?? 0,
        checkinStreak: effectiveStreak,
        checkinCycleDay,
        simCountToday: dailyRow?.sim_count ?? 0,
        lastSimAt: dailyRow?.last_sim ?? null,
        visitCountToday: dailyRow?.visit_count ?? 0,
        basicCountToday: dailyRow?.basic_count ?? 0,
        basicDailyCap: BASIC_PRACTICE_RULES.dailyCap,
        classmateVisitsToday: dailyRow?.classmate_visits ?? 0,
        teacherVisitedToday: Boolean(dailyRow?.teacher_visited),
        unreadNotesCount: unreadNotesRow?.n ?? 0,
        unreadNotificationsCount,
        pendingGoldenGift: pendingGoldenRow
          ? { id: pendingGoldenRow.id, day: pendingGoldenRow.day, assistCount: pendingGoldenRow.assist_count }
          : null,
        pendingBonusGifts,
        pendingResetCount: pendingResetRow?.n ?? 0,
        assistEnergy: stamina.energy,
        assistEnergyMax: stamina.max,
        assistEnergyNextSec: stamina.nextSec,
        teacherChallengeNextSec: teacherChalNextSec,
        doubleRewardCharges: Number(auth.user.double_reward_charges ?? 0),
        ownedAnimalSkins,
        shopAnimalSkins: {
          daily: dailyShopAnimals,
          topTier: topTierShopAnimals,
          dailyBoughtToday,
          dailyBoughtSkinId
        },
        royalAnimalSkins,
        visitorSummary
      },
      royalAnimalSkins,
      ...cal,
      teacherId: teacherRow?.id ?? null,
      peers,
      members: allMembers,
      lighting,
      levels,
      streak,
      caps,
      experiments: EXPERIMENTS,
      rawMaterials: RAW_MATERIALS,
      tapWashSpecs: TAP_WASH_SPECS,
      extraBenchTiers: EXTRA_BENCH_TIERS,
      fastForwardEnabled: process.env.DEMO_FAST_FORWARD === '1'
    };
  });

  fastify.get('/teacher/overview', async (req) => {
    const auth = authenticate(fastify.db, req);
    if (auth.user.role !== 'teacher') {
      throw new ApiError(403, 'TEACHER_ONLY');
    }
    const today = hkDay(fastify.now());
    const rows = fastify.db
      .prepare(
        `SELECT s.id, s.username, s.display_name, s.level, s.exp, s.tokens,
                CASE WHEN d.checked_at IS NOT NULL THEN 1 ELSE 0 END AS checked_in_today,
                COALESCE(d.streak, 0) AS streak,
                (SELECT COUNT(DISTINCT r.qid) FROM runs r
                 WHERE r.student_id = s.id AND r.visit_id IS NULL AND r.phase = 'done') AS solved_count,
                (SELECT COALESCE(SUM(qa.correct), 0) FROM question_attempts qa
                 JOIN runs r ON r.id = qa.run_id
                 WHERE r.student_id = s.id AND r.visit_id IS NULL AND qa.stage = 'main' AND qa.trial = 1) AS first_hits,
                (SELECT COUNT(*) FROM question_attempts qa
                 JOIN runs r ON r.id = qa.run_id
                 WHERE r.student_id = s.id AND r.visit_id IS NULL AND qa.stage = 'main' AND qa.trial = 1) AS first_total
         FROM students s
         LEFT JOIN daily_logs d ON d.student_id = s.id AND d.day = ?
         WHERE s.role = 'student'
         ORDER BY s.id ASC`
      )
      .all(today);

    let checkedInToday = 0;
    let totalSolvedRuns = 0;
    let sumHits = 0;
    let sumTotal = 0;

    const students = rows.map((r) => {
      if (r.checked_in_today) checkedInToday++;
      totalSolvedRuns += r.solved_count;
      sumHits += Number(r.first_hits);
      sumTotal += Number(r.first_total);
      return {
        id: r.id,
        username: r.username,
        display_name: r.display_name,
        level: r.level,
        exp: r.exp,
        tokens: r.tokens,
        checkedInToday: r.checked_in_today === 1,
        streak: r.streak,
        solvedCount: r.solved_count,
        firstTryHits: Number(r.first_hits),
        firstTryTotal: Number(r.first_total)
      };
    });

    return {
      today,
      summary: {
        totalStudents: students.length,
        checkedInToday,
        totalSolvedRuns,
        avgFirstTryAccuracyPct: sumTotal > 0 ? Math.round((sumHits * 100) / sumTotal) : null
      },
      students
    };
  });

  fastify.get('/teacher/stats', async (req) => {
    const auth = authenticate(fastify.db, req);
    if (auth.user.role !== 'teacher') {
      throw new ApiError(403, 'TEACHER_ONLY');
    }
    const today = hkDay(fastify.now());
    const studentRows = fastify.db
      .prepare(
        `SELECT s.id, s.username, s.display_name, s.level, s.exp, s.tokens,
                CASE WHEN d.checked_at IS NOT NULL THEN 1 ELSE 0 END AS checked_in_today,
                COALESCE(d.streak, 0) AS streak,
                (SELECT COUNT(*) FROM answered_questions aq WHERE aq.student_id = s.id) AS total_answered,
                (SELECT COALESCE(SUM(aq.first_try), 0) FROM answered_questions aq WHERE aq.student_id = s.id) AS first_try_hits,
                (SELECT COUNT(*) FROM experiment_assists ea WHERE ea.visitor_id = s.id AND ea.solved_at IS NOT NULL) AS assists_given,
                (SELECT COUNT(*) FROM visit_logs vl WHERE vl.visitor_id = s.id) AS visits_made,
                (SELECT COUNT(*) FROM bench_experiments be WHERE be.student_id = s.id AND be.status = 'running') AS active_experiments,
                (SELECT COUNT(*) FROM basic_practice_runs bp WHERE bp.student_id = s.id AND bp.solved = 1) AS basic_practice_count,
                (SELECT COUNT(*) FROM lab_challenges lc WHERE lc.recipient_id = s.id AND lc.status = 'completed') AS challenges_completed,
                (SELECT MAX(aq.answered_at) FROM answered_questions aq WHERE aq.student_id = s.id) AS last_answered_at
         FROM students s
         LEFT JOIN daily_logs d ON d.student_id = s.id AND d.day = ?
         WHERE s.role = 'student'
         ORDER BY s.id ASC`
      )
      .all(today);

    let checkedInToday = 0;
    let totalAnswered = 0;
    let sumFirstHits = 0;
    let totalAssistsGiven = 0;
    let totalActiveExperiments = 0;

    const students = studentRows.map((r) => {
      if (r.checked_in_today) checkedInToday++;
      const ans = Number(r.total_answered || 0);
      const hits = Number(r.first_try_hits || 0);
      const assists = Number(r.assists_given || 0);
      const activeExp = Number(r.active_experiments || 0);
      totalAnswered += ans;
      sumFirstHits += hits;
      totalAssistsGiven += assists;
      totalActiveExperiments += activeExp;
      return {
        id: r.id,
        username: r.username,
        display_name: r.display_name,
        level: r.level,
        exp: r.exp,
        tokens: r.tokens,
        checkedInToday: r.checked_in_today === 1,
        streak: r.streak,
        totalAnswered: ans,
        firstTryHits: hits,
        accuracyPct: ans > 0 ? Math.round((hits * 100) / ans) : null,
        assistsGiven: assists,
        visitsMade: Number(r.visits_made || 0),
        activeExperiments: activeExp,
        basicPracticeCount: Number(r.basic_practice_count || 0),
        challengesCompleted: Number(r.challenges_completed || 0),
        lastActiveAt: r.last_answered_at || null
      };
    });

    const topicRows = fastify.db
      .prepare(
        `SELECT aq.topic,
                COUNT(*) AS attempts,
                COALESCE(SUM(aq.first_try), 0) AS first_try_correct,
                AVG(aq.trials) AS avg_trials,
                COUNT(DISTINCT aq.student_id) AS unique_students
         FROM answered_questions aq
         JOIN students s ON s.id = aq.student_id AND s.role = 'student'
         GROUP BY aq.topic
         ORDER BY (CAST(COALESCE(SUM(aq.first_try), 0) AS REAL) / COUNT(*)) ASC, attempts DESC`
      )
      .all();

    const topicStats = topicRows.map((t) => {
      const attempts = Number(t.attempts || 0);
      const firstTryCorrect = Number(t.first_try_correct || 0);
      return {
        topic: t.topic || 'General',
        attempts,
        firstTryCorrect,
        accuracyPct: attempts > 0 ? Math.round((firstTryCorrect * 100) / attempts) : 0,
        avgTrials: Number((t.avg_trials || 1).toFixed(2)),
        uniqueStudents: Number(t.unique_students || 0)
      };
    });

    const qRows = fastify.db
      .prepare(
        `SELECT aq.qid,
                aq.source_kind,
                aq.topic,
                aq.difficulty,
                COUNT(*) AS attempts,
                COUNT(DISTINCT aq.student_id) AS unique_students,
                COALESCE(SUM(aq.first_try), 0) AS first_try_correct,
                AVG(aq.trials) AS avg_trials
         FROM answered_questions aq
         JOIN students s ON s.id = aq.student_id AND s.role = 'student'
         GROUP BY aq.qid
         ORDER BY (CAST(COALESCE(SUM(aq.first_try), 0) AS REAL) / COUNT(*)) ASC, attempts DESC
         LIMIT 250`
      )
      .all();

    const sampleStmt = fastify.db.prepare(
      'SELECT payload FROM questions_sample WHERE qid = ? ORDER BY version DESC LIMIT 1'
    );
    const questionStats = qRows.map((q) => {
      const attempts = Number(q.attempts || 0);
      const firstTryCorrect = Number(q.first_try_correct || 0);
      let stem = '';
      let answer = '';
      let sourceLabel = q.source_kind;
      const mcq = fastify.mcqBank?.getById?.(q.qid) || fastify.mcqBank?.getAnyById?.(q.qid);
      if (mcq) {
        stem = mcq.stem || '';
        answer = mcq.answer || '';
        sourceLabel = mcq.sourceLabel || 'HKDSE';
      } else {
        const dc = fastify.dailyChallengeBank?.getById?.(q.qid);
        if (dc) {
          stem = dc.stem || '';
          answer = dc.answer || '';
          sourceLabel = `Daily Challenge (${dc.id})`;
        } else {
          const sRow = sampleStmt.get(q.qid);
          if (sRow) {
            const p = JSON.parse(sRow.payload || '{}');
            stem = p.stem || '';
            answer = p.answer || '';
          }
        }
      }
      return {
        qid: q.qid,
        source_kind: q.source_kind,
        sourceLabel,
        topic: q.topic || 'General',
        difficulty: q.difficulty || 'Basic',
        attempts,
        uniqueStudents: Number(q.unique_students || 0),
        firstTryCorrect,
        accuracyPct: attempts > 0 ? Math.round((firstTryCorrect * 100) / attempts) : 0,
        avgTrials: Number((q.avg_trials || 1).toFixed(2)),
        stem,
        answer
      };
    });

    return {
      today,
      summary: {
        totalStudents: students.length,
        checkedInToday,
        totalAnswered,
        avgFirstTryAccuracyPct: totalAnswered > 0 ? Math.round((sumFirstHits * 100) / totalAnswered) : null,
        totalAssistsGiven,
        totalActiveExperiments
      },
      students,
      topicStats,
      questionStats
    };
  });

  fastify.post('/teacher/reset-all-data', async (req) => {
    const auth = authenticate(fastify.db, req);
    if (auth.user.role !== 'teacher') {
      throw new ApiError(403, 'TEACHER_ONLY');
    }
    assertAllowedFields(req.body, ['confirmText', 'mode']);
    if (req.body.confirmText !== 'RESET') {
      throw new ApiError(400, 'CONFIRM_RESET_REQUIRED');
    }
    const mode = req.body.mode === 'clear_all' ? 'clear_all' : 'reseed_clean';
    const now = fastify.now();

    let deletedStudents = 0;
    fastify.db.exec('BEGIN IMMEDIATE');
    try {
      const stuCount = fastify.db.prepare("SELECT COUNT(*) AS n FROM students WHERE role = 'student'").get().n;
      deletedStudents = Number(stuCount || 0);

      const wipeAllTables = [
        'answered_questions',
        'lab_notes',
        'lab_challenges',
        'basic_practice_runs',
        'experiment_assists',
        'bench_experiments',
        'student_apparatus',
        'student_materials',
        'receipts',
        'ledger',
        'quest_progress',
        'special_quests',
        'simulations',
        'daily_logs',
        'question_attempts',
        'runs',
        'visit_logs'
      ];
      for (const tbl of wipeAllTables) {
        fastify.db.exec(`DELETE FROM ${tbl}`);
      }
      fastify.db.exec("DELETE FROM lab_layouts WHERE student_id IN (SELECT id FROM students WHERE role = 'student')");
      fastify.db.exec("DELETE FROM inventory WHERE student_id IN (SELECT id FROM students WHERE role = 'student')");
      fastify.db.exec("DELETE FROM sessions WHERE student_id IN (SELECT id FROM students WHERE role = 'student')");
      fastify.db.exec("DELETE FROM students WHERE role = 'student'");
      fastify.db.exec('COMMIT');
    } catch (err) {
      fastify.db.exec('ROLLBACK');
      throw err;
    }

    let seededStudents = 0;
    if (mode === 'reseed_clean') {
      await provisionClassroom(fastify.db, { now, studentCount: 30 });
      seededStudents = Number(
        fastify.db.prepare("SELECT COUNT(*) AS n FROM students WHERE role = 'student'").get().n || 0
      );
    }

    return {
      ok: true,
      mode,
      deletedStudents,
      seededStudents
    };
  });

  fastify.get('/teacher/reset-requests', async (req) => {
    const auth = authenticate(fastify.db, req);
    if (auth.user.role !== 'teacher') {
      throw new ApiError(403, 'TEACHER_ONLY');
    }
    const rows = fastify.db
      .prepare(
        `SELECT r.id, r.student_id, r.username, r.status, r.created_at, s.display_name
         FROM password_reset_requests r
         JOIN students s ON s.id = r.student_id
         WHERE r.status = 'pending'
         ORDER BY r.created_at DESC`
      )
      .all();
    return { requests: rows };
  });

  fastify.post('/teacher/reset-student-password', async (req) => {
    const auth = authenticate(fastify.db, req);
    if (auth.user.role !== 'teacher') {
      throw new ApiError(403, 'TEACHER_ONLY');
    }
    assertAllowedFields(req.body, ['studentId']);
    const studentId = Number(req.body?.studentId);
    if (!Number.isInteger(studentId) || studentId <= 0) {
      throw new ApiError(400, 'BAD_REQUEST', 'Invalid studentId');
    }
    const student = fastify.db
      .prepare("SELECT id, username, role FROM students WHERE id = ? AND role = 'student'")
      .get(studentId);
    if (!student) {
      throw new ApiError(404, 'NOT_FOUND', 'Student not found');
    }
    const defaultHash = await hashPassword('student');
    const now = fastify.now();
    fastify.db.exec('BEGIN IMMEDIATE');
    try {
      fastify.db
        .prepare('UPDATE students SET password_hash = ?, must_change = 1 WHERE id = ?')
        .run(defaultHash, student.id);
      fastify.db.prepare('DELETE FROM sessions WHERE student_id = ?').run(student.id);
      fastify.db
        .prepare("UPDATE password_reset_requests SET status = 'resolved', resolved_at = ?, resolved_by = ? WHERE student_id = ? AND status = 'pending'")
        .run(now, auth.user.id, student.id);
      fastify.db.exec('COMMIT');
    } catch (err) {
      fastify.db.exec('ROLLBACK');
      throw err;
    }
    return { ok: true, username: student.username, temporaryPassword: 'student' };
  });

  fastify.get('/teacher/question-bank', async (req) => {
    const auth = authenticate(fastify.db, req);
    if (auth.user.role !== 'teacher') {
      throw new ApiError(403, 'TEACHER_ONLY');
    }
    const hasFilterParams =
      req.query?.page !== undefined ||
      req.query?.topic !== undefined ||
      req.query?.difficulty !== undefined ||
      req.query?.apparatus !== undefined ||
      req.query?.search !== undefined ||
      req.query?.hintStatus !== undefined ||
      req.query?.extensionStatus !== undefined ||
      req.query?.status !== undefined;

    const hkdseAll = fastify.mcqBank?.listAllForTeacher ? fastify.mcqBank.listAllForTeacher() : [];
    const paged = fastify.mcqBank?.queryForTeacher
      ? fastify.mcqBank.queryForTeacher({
          topic: req.query?.topic || 'all',
          difficulty: req.query?.difficulty || 'all',
          apparatus: req.query?.apparatus || 'all',
          search: req.query?.search || '',
          hintStatus: req.query?.hintStatus || 'all',
          extensionStatus: req.query?.extensionStatus || 'all',
          status: req.query?.status || 'all',
          page: Number(req.query?.page) || 1,
          pageSize: Number(req.query?.pageSize) || 25
        })
      : { total: hkdseAll.length, page: 1, pageSize: 25, totalPages: 1, items: hkdseAll, facets: { topics: [], difficulties: ['Basic', 'Moderate', 'Advanced'], counts: {} } };

    const conceptRows = fastify.db
      .prepare(
        `SELECT q.qid, q.version, q.unit, q.pool, q.payload
         FROM questions_sample q
         INNER JOIN (
           SELECT qid, MAX(version) AS max_ver FROM questions_sample GROUP BY qid
         ) latest ON latest.qid = q.qid AND latest.max_ver = q.version
         ORDER BY q.pool ASC, q.unit ASC, q.qid ASC`
      )
      .all();
    const concepts = conceptRows.map((r) => {
      const p = JSON.parse(r.payload || '{}');
      return {
        qid: r.qid,
        version: r.version,
        unit: r.unit,
        pool: r.pool,
        stem: p.stem || '',
        choices: p.choices || {},
        answer: p.answer || '',
        hint: p.hint || null,
        concept: p.concept || null,
        extension: p.extension || null
      };
    });
    const sampleChallenges = concepts.filter((c) => c.pool === 'visit' || c.pool === 'teacher' || c.pool === 'basic');
    const dcBank = fastify.dailyChallengeBank;
    const hasChallengeFilterParams =
      req.query?.challengeTopic !== undefined ||
      req.query?.challengeSearch !== undefined ||
      req.query?.challengePage !== undefined ||
      req.query?.challengePageSize !== undefined;
    const dcPaged = dcBank?.size > 0
      ? dcBank.queryForTeacher({
          topic: req.query?.challengeTopic || 'all',
          search: req.query?.challengeSearch || '',
          page: Number(req.query?.challengePage) || 1,
          pageSize: Number(req.query?.challengePageSize) || 50
        })
      : { total: sampleChallenges.length, page: 1, pageSize: 50, totalPages: 1, topics: [], items: sampleChallenges };
    const challenges = dcBank?.size > 0
      ? (hasChallengeFilterParams ? dcPaged.items : dcBank.listAllForTeacher())
      : sampleChallenges;
    const paper1A = hkdseAll.filter((q) => q.source?.paper === '1A').length;
    const paper1B = hkdseAll.filter((q) => q.source?.paper === '1B').length;
    const paper2 = hkdseAll.filter((q) => q.source?.paper === '2').length;
    const playableTotal = hkdseAll.filter((q) => q.status === 'keyed' || Boolean(q.answer)).length;
    const unkeyedTotal = hkdseAll.filter((q) => q.status === 'unkeyed').length;
    const withdrawnTotal = hkdseAll.filter((q) => q.status === 'withdrawn').length;
    return {
      summary: {
        hkdseTotal: hkdseAll.length,
        playableTotal,
        unkeyedTotal,
        withdrawnTotal,
        paper1A,
        paper1B,
        paper2,
        conceptTotal: concepts.length,
        challengeTotal: dcBank?.size > 0 ? dcBank.size : sampleChallenges.length
      },
      pagination: {
        total: paged.total,
        page: paged.page,
        pageSize: paged.pageSize,
        totalPages: paged.totalPages
      },
      challengePagination: {
        total: dcPaged.total,
        page: dcPaged.page,
        pageSize: dcPaged.pageSize,
        totalPages: dcPaged.totalPages,
        topics: dcPaged.topics
      },
      facets: paged.facets,
      hkdse: hasFilterParams ? paged.items : hkdseAll,
      concepts,
      challenges
    };
  });

  fastify.get('/videos', async (req) => {
    authenticate(fastify.db, req);
    const videos = [...BUILTIN_VIDEOS];
    if (existsSync(CUSTOM_VIDEOS_DIR)) {
      const files = readdirSync(CUSTOM_VIDEOS_DIR)
        .filter((f) => /\.(mp4|webm)$/i.test(f) && !f.startsWith('.'))
        .sort();
      for (const file of files) {
        const stem = file.replace(/\.(mp4|webm)$/i, '');
        const cleanTitle = stem.replace(/[_-]+/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase());
        videos.push({
          id: `custom:${stem}`,
          title: cleanTitle,
          unit: 'Custom Teacher Video',
          equation: '',
          observation: `Custom classroom clip (${file})`,
          url: `/assets/videos/custom/${encodeURIComponent(file)}`,
          custom: true
        });
      }
    }
    return { videos };
  });
}
