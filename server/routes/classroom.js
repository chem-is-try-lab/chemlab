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
import { normalizeDisplayName, sha256Hex } from '../services/auth.js';
import { examCountdown, hkDay } from '../services/clock.js';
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
import { getVisitorSummary, hkDayStartSec } from './experiments.js';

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
    assertAllowedFields(req.body, ['display_name', 'onboarding_step']);
    const updates = [];
    const params = [];
    let cleanName = auth.user.display_name;
    let nextStep = auth.user.onboarding_step ?? 0;

    if (req.body.display_name !== undefined) {
      cleanName = normalizeDisplayName(req.body.display_name, {
        allowTeacher: auth.user.role === 'teacher'
      });
      updates.push('display_name = ?');
      params.push(cleanName);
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

    const activeExpStmt = fastify.db.prepare(
      "SELECT COUNT(*) AS n FROM bench_experiments WHERE student_id = ? AND status = 'running'"
    );
    const assistedExpStmt = fastify.db.prepare(
      `SELECT COUNT(*) AS n
       FROM bench_experiments be
       WHERE be.student_id = ? AND be.status = 'running'
         AND EXISTS (SELECT 1 FROM experiment_assists ea WHERE ea.bench_exp_id = be.id AND ea.visitor_id = ?)`
    );
    const dupes = getDuplicateDisplayNames(fastify.db);
    const allMembers = fastify.db
      .prepare('SELECT id, username, display_name, role, avatar FROM students ORDER BY id ASC')
      .all()
      .map((r) => {
        const activeExpCount = activeExpStmt.get(r.id).n;
        const assistedCount = r.id === auth.user.id ? 0 : assistedExpStmt.get(r.id, auth.user.id).n;
        const unassistedCount = Math.max(0, activeExpCount - assistedCount);
        return {
          id: r.id,
          display_name: publicDisplayName(r.username, r.display_name, dupes),
          role: r.role,
          avatar: resolvePublicAvatar(fastify.db, r.id, JSON.parse(r.avatar)),
          activeExpCount,
          assistedCount,
          unassistedCount
        };
      });

    const peers = samplePeers(fastify.db, auth.user.id);
    const visitorSummary = getVisitorSummary(fastify.db, auth.user.id, hkDayStartSec(now));
    const unreadNotesRow = fastify.db
      .prepare('SELECT COUNT(*) AS n FROM lab_notes WHERE host_id = ? AND deleted_at IS NULL AND is_read = 0')
      .get(auth.user.id);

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
        simCountToday: dailyRow?.sim_count ?? 0,
        lastSimAt: dailyRow?.last_sim ?? null,
        visitCountToday: dailyRow?.visit_count ?? 0,
        basicCountToday: dailyRow?.basic_count ?? 0,
        basicDailyCap: BASIC_PRACTICE_RULES.dailyCap,
        classmateVisitsToday: dailyRow?.classmate_visits ?? 0,
        teacherVisitedToday: Boolean(dailyRow?.teacher_visited),
        unreadNotesCount: unreadNotesRow?.n ?? 0,
        visitorSummary
      },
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
    const challenges = concepts.filter((c) => c.pool === 'visit' || c.pool === 'teacher' || c.pool === 'basic');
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
        challengeTotal: challenges.length
      },
      pagination: {
        total: paged.total,
        page: paged.page,
        pageSize: paged.pageSize,
        totalPages: paged.totalPages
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
