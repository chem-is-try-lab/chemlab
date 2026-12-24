import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJECT_ROOT = fileURLToPath(new URL('../..', import.meta.url));
const SAFE_SUBPATH_RE = /^(buttons|clips)\/[A-Za-z0-9._()~-]+\.(png|jpg|jpeg|webp)$/i;

export const MCQ_PREFIX = 'mcq:';

function formatSourceLabel(src = {}) {
  if (src.credit && typeof src.credit === 'string') return src.credit;
  const seriesRaw = String(src.series || src.year || '').trim();
  const seriesLabel =
    seriesRaw === 'PP' ? 'HKDSE Practice Paper'
      : seriesRaw === 'SP' ? 'HKDSE Sample Paper'
        : seriesRaw ? `HKDSE ${seriesRaw}` : 'HKDSE';
  const paperLabel = src.paper ? `Paper ${src.paper}` : '';
  const qNum = src.question !== undefined && src.question !== null ? `Q${src.question}${src.subpart || ''}` : '';
  const pages = Array.isArray(src.pages) && src.pages.length > 0
    ? src.pages.length === 1
      ? `p. ${src.pages[0]}`
      : `p. ${src.pages[0]}–${src.pages[src.pages.length - 1]}`
    : '';
  const core = [seriesLabel, paperLabel, qNum].filter(Boolean).join(' · ');
  return pages ? `${core} (${pages})` : core;
}

function createEmptyBank(dir = null) {
  return {
    dir,
    assetsDir: null,
    figuresDir: null,
    size: 0,
    totalSize: 0,
    allIds: [],
    listAllForTeacher: () => [],
    queryForTeacher: () => ({ total: 0, page: 1, pageSize: 25, totalPages: 1, items: [], facets: { topics: [], difficulties: ['Basic', 'Moderate', 'Advanced'], counts: {} } }),
    getById: () => null,
    getAnyById: () => null,
    toClientPayload: () => null,
    pickForAssist: () => null
  };
}

/**
 * Load directly from ASTRA 6.3's `Chemistry MCQ Cropped` release:
 * - `game/questions.json` + `private/answers.json` + `private/hints.json` -> 2206 playable keyed MCQs
 * - `questions.json` + `private/all-hints.json` -> all 2207 records for Teacher Q&A Bank
 * - Serves ONLY tightly cropped `assets/buttons/` and `assets/clips/` images via `/assets/mcq-figures/`.
 * - Raw full-page scans and `private/` files are NEVER exposed.
 */
export function loadMcqBank({ mcqBankDir } = {}) {
  const localBundled = join(PROJECT_ROOT, 'mcq_bank');
  const dir = mcqBankDir
    ?? process.env.MCQ_BANK_DIR
    ?? (existsSync(localBundled) ? localBundled : join(PROJECT_ROOT, '..', 'Chemistry MCQ Cropped'));
  const gameFile = join(dir, 'game', 'questions.json');
  const ansFile = join(dir, 'private', 'answers.json');
  const hintsFile = join(dir, 'private', 'hints.json');
  const allQuestionsFile = join(dir, 'questions.json');
  const allHintsFile = join(dir, 'private', 'all-hints.json');
  const figsDir = join(dir, 'assets');

  if (!existsSync(gameFile) || !existsSync(ansFile) || !existsSync(hintsFile) || !existsSync(figsDir)) {
    return createEmptyBank(dir);
  }

  const rawGameList = JSON.parse(readFileSync(gameFile, 'utf8'));
  const extensionsFile = join(dir, 'private', 'extensions.json');
  const extensions = existsSync(extensionsFile) ? JSON.parse(readFileSync(extensionsFile, 'utf8')) : null;
  const solutions = extensions ? JSON.parse(readFileSync(join(dir, 'private', 'solutions.json'), 'utf8')) : {};
  const rawAnswers = JSON.parse(readFileSync(ansFile, 'utf8'));
  const rawHints = JSON.parse(readFileSync(hintsFile, 'utf8'));
  const rawAllList = existsSync(allQuestionsFile) ? JSON.parse(readFileSync(allQuestionsFile, 'utf8')) : rawGameList;
  const rawAllHints = existsSync(allHintsFile) ? JSON.parse(readFileSync(allHintsFile, 'utf8')) : rawHints;

  const resolveAssetUrl = (src) => {
    if (!src || typeof src !== 'string') return null;
    const rel = src.replace(/^\/+/, '').replace(/^assets\//, '');
    if (!SAFE_SUBPATH_RE.test(rel)) return null;
    if (!existsSync(join(figsDir, rel))) return null;
    return `/assets/mcq-figures/${rel.split('/').map(encodeURIComponent).join('/')}`;
  };

  const normalizeRecord = (item, { answer, hintsList, status }) => {
    const pages = [];
    for (const pg of Array.isArray(item.visuals?.pages) ? item.visuals.pages : []) {
      const url = resolveAssetUrl(pg?.src);
      if (url) {
        pages.push({
          url,
          label: pg.label || '',
          width: pg.width || null,
          height: pg.height || null
        });
      }
    }
    // Fallback if visuals.pages wasn't populated but item.images has entries
    if (pages.length === 0 && Array.isArray(item.images)) {
      for (const im of item.images) {
        const url = resolveAssetUrl(im);
        if (url) pages.push({ url, label: '', width: null, height: null });
      }
    }
    const figureUrls = pages.map((p) => p.url);

    const rawChoiceImgs = item.choiceImages || item.visuals?.choiceImages || null;
    let choiceImages = null;
    let choiceFigureUrls = null;
    if (rawChoiceImgs && typeof rawChoiceImgs === 'object') {
      const keys = ['A', 'B', 'C', 'D'];
      const resolvedImgs = {};
      const resolvedUrls = {};
      let allOk = true;
      for (const k of keys) {
        const entry = rawChoiceImgs[k];
        const url = resolveAssetUrl(typeof entry === 'string' ? entry : entry?.src);
        if (url) {
          resolvedImgs[k] = {
            url,
            printedLetter: Boolean(entry?.printedLetter),
            width: entry?.width || null,
            height: entry?.height || null
          };
          resolvedUrls[k] = url;
        } else {
          allOk = false;
          break;
        }
      }
      if (allOk) {
        choiceImages = resolvedImgs;
        choiceFigureUrls = resolvedUrls;
      }
    }

    const headingSrc = (item.choiceHeading || item.visuals?.choiceHeading)?.src;
    const headingUrl = resolveAssetUrl(headingSrc);
    const choiceHeading = headingUrl ? { url: headingUrl } : null;

    const refObj = item.visuals?.reference || null;
    const refUrl = resolveAssetUrl(refObj?.src);
    const reference = refUrl
      ? {
          url: refUrl,
          label: refObj?.label || 'Periodic table',
          rotateClockwise: refObj?.rotateClockwise || 0
        }
      : null;

    const src = item.source || {};
    const paperLabel = src.paper ? `Paper ${src.paper}` : 'HKDSE Paper';
    const stem = String(item.prompt || item.stem || '').trim();

    return {
      id: item.id,
      qid: `${MCQ_PREFIX}${item.id}`,
      kind: item.kind === 'adapted' ? 'adapted' : 'original',
      status,
      source: {
        year: src.year ?? null,
        series: src.series ?? null,
        paper: src.paper ?? null,
        question: src.question ?? null,
        subpart: src.subpart ?? null,
        pages: Array.isArray(src.pages) ? src.pages : [],
        credit: src.credit || item.visuals?.credit || null
      },
      paperLabel,
      topic: item.topic || null,
      difficulty: item.difficulty || null,
      sourceLabel: formatSourceLabel({ ...src, credit: src.credit || item.visuals?.credit }),
      stem,
      context: item.context || null,
      table: item.table || null,
      statements: Array.isArray(item.statements) ? item.statements : [],
      assertionReason: item.assertionReason || null,
      choices: item.choices || {},
      pages,
      figureUrls,
      choiceImages,
      choiceFigureUrls,
      choiceHeading,
      reference,
      answer: answer ?? null,
      hints: hintsList
    };
  };

  const byId = new Map();
  const anyById = new Map();
  const teacherPool = [];
  const classmatePool = [];
  const allPool = [];

  for (const item of rawGameList) {
    if (!item || typeof item.id !== 'string') continue;
    const answer = rawAnswers[item.id];
    if (typeof answer !== 'string' || !item.choices || !Object.prototype.hasOwnProperty.call(item.choices, answer)) {
      continue;
    }
    const hintsList = Array.isArray(rawHints[item.id])
      ? rawHints[item.id].filter((h) => typeof h === 'string' && h.trim())
      : [];
    const rec = normalizeRecord(item, { answer, hintsList, status: 'keyed' });
    if (extensions) {
      const ext = extensions[rec.id];
      const solution = solutions[rec.id];
      if (!ext?.stem || !ext.choices?.[ext.answer] || !solution?.reason || solution.answer !== answer) {
        throw new Error('Missing or mismatched follow-up for ' + rec.id);
      }
      rec.extension = { ...ext, reference: solution.reason };
    }
    byId.set(rec.id, rec);
    anyById.set(rec.id, rec);
    allPool.push(rec);
    if (rec.source.paper === '2' || rec.source.paper === '1B') {
      teacherPool.push(rec);
    } else {
      classmatePool.push(rec);
    }
  }

  const teacherAllPool = [];
  for (const item of rawAllList) {
    if (!item || typeof item.id !== 'string') continue;
    if (byId.has(item.id)) {
      teacherAllPool.push(byId.get(item.id));
      continue;
    }
    const ans = typeof rawAnswers[item.id] === 'string' ? rawAnswers[item.id] : (typeof item.answer === 'string' ? item.answer : null);
    const rawH = Array.isArray(rawAllHints[item.id])
      ? rawAllHints[item.id]
      : (Array.isArray(item.hiddenHints) ? item.hiddenHints : []);
    const hintsList = rawH.filter((h) => typeof h === 'string' && h.trim());
    const status = item.status === 'withdrawn' ? 'withdrawn' : (ans ? 'keyed' : 'unkeyed');
    const norm = normalizeRecord(item, { answer: ans, hintsList, status });
    anyById.set(norm.id, norm);
    teacherAllPool.push(norm);
  }

  const diffToApparatus = (d) => (d === 'Advanced' ? 'volumetric_flask' : d === 'Moderate' ? 'conical_flask' : 'beaker');
  const mapTeacherRec = (rec) => ({
    qid: rec.qid,
    id: rec.id,
    kind: rec.kind,
    status: rec.status,
    verified: rec.status === 'keyed',
    paperLabel: rec.paperLabel,
    topic: rec.topic || 'General',
    difficulty: rec.difficulty || 'Basic',
    apparatus: diffToApparatus(rec.difficulty || 'Basic'),
    sourceLabel: rec.sourceLabel,
    source: rec.source,
    stem: rec.stem,
    context: rec.context,
    table: rec.table,
    statements: rec.statements,
    assertionReason: rec.assertionReason,
    choices: rec.choices,
    pages: rec.pages,
    figures: rec.figureUrls,
    choiceImages: rec.choiceImages,
    choiceFigures: rec.choiceFigureUrls,
    choiceHeading: rec.choiceHeading,
    reference: rec.reference,
    answer: rec.answer,
    hints: rec.hints,
    extension: rec.extension,
    solution: rec.extension?.reference || null
  });

  const topicSet = new Set();
  for (const r of teacherAllPool) {
    if (r.topic) topicSet.add(r.topic);
  }
  const allTopics = [...topicSet].sort();

  return {
    dir,
    assetsDir: null,
    figuresDir: figsDir,
    size: byId.size,
    totalSize: teacherAllPool.length,
    allIds: [...byId.keys()],
    listAllForTeacher() {
      return teacherAllPool.map(mapTeacherRec);
    },
    queryForTeacher({
      topic = 'all',
      difficulty = 'all',
      apparatus = 'all',
      search = '',
      hintStatus = 'all',
      extensionStatus = 'all',
      status = 'all',
      page = 1,
      pageSize = 25
    } = {}) {
      const qLower = String(search || '').trim().toLowerCase();
      let targetDiff = difficulty;
      if (targetDiff === 'all' && apparatus !== 'all') {
        if (apparatus === 'beaker') targetDiff = 'Basic';
        else if (apparatus === 'conical_flask') targetDiff = 'Moderate';
        else if (apparatus === 'volumetric_flask') targetDiff = 'Advanced';
      }
      const filtered = teacherAllPool.filter((r) => {
        const rTopic = r.topic || 'General';
        const rDiff = r.difficulty || 'Basic';
        if (topic !== 'all' && rTopic !== topic) return false;
        if (targetDiff !== 'all' && rDiff !== targetDiff) return false;
        if (status !== 'all' && r.status !== status) return false;
        if (hintStatus === 'has_2' && (r.hints?.length || 0) < 2) return false;
        if (hintStatus === 'missing' && (r.hints?.length || 0) >= 2) return false;
        if (extensionStatus === 'has' && !r.extension) return false;
        if (extensionStatus === 'missing' && r.extension) return false;
        if (qLower) {
          const hay = `${r.id} ${r.sourceLabel} ${rTopic} ${rDiff} ${r.stem || ''} ${r.extension?.stem || ''} ${r.extension?.reference || ''}`.toLowerCase();
          if (!hay.includes(qLower)) return false;
        }
        return true;
      });
      const safePageSize = Math.max(1, Math.min(100, Number(pageSize) || 25));
      const total = filtered.length;
      const totalPages = Math.max(1, Math.ceil(total / safePageSize));
      const safePage = Math.max(1, Math.min(totalPages, Number(page) || 1));
      const start = (safePage - 1) * safePageSize;
      const items = filtered.slice(start, start + safePageSize).map(mapTeacherRec);
      return {
        total,
        page: safePage,
        pageSize: safePageSize,
        totalPages,
        items,
        facets: {
          topics: allTopics,
          difficulties: ['Basic', 'Moderate', 'Advanced'],
          counts: {
            Basic: teacherAllPool.filter((r) => (r.difficulty || 'Basic') === 'Basic').length,
            Moderate: teacherAllPool.filter((r) => r.difficulty === 'Moderate').length,
            Advanced: teacherAllPool.filter((r) => r.difficulty === 'Advanced').length
          }
        }
      };
    },
    getById(id) {
      const cleanId = String(id || '').startsWith(MCQ_PREFIX)
        ? String(id).slice(MCQ_PREFIX.length)
        : String(id || '');
      return byId.get(cleanId) || null;
    },
    getAnyById(id) {
      const cleanId = String(id || '').startsWith(MCQ_PREFIX)
        ? String(id).slice(MCQ_PREFIX.length)
        : String(id || '');
      return anyById.get(cleanId) || null;
    },
    toClientPayload(rec, { revealedHints = [] } = {}) {
      if (!rec) return null;
      return {
        qid: rec.qid,
        kind: rec.kind,
        verified: true,
        unit: rec.paperLabel,
        topic: rec.topic,
        difficulty: rec.difficulty,
        sourceLabel: rec.sourceLabel,
        source: rec.source,
        stem: rec.stem,
        context: rec.context,
        table: rec.table,
        statements: rec.statements,
        assertionReason: rec.assertionReason,
        choices: rec.choices,
        pages: rec.pages,
        figures: rec.figureUrls,
        images: rec.figureUrls,
        choiceImages: rec.choiceImages,
        choiceFigures: rec.choiceFigureUrls,
        choiceHeading: rec.choiceHeading,
        reference: rec.reference,
        hints: revealedHints,
        totalHints: rec.hints.length
      };
    },
    pickForAssist({ isTeacherHost = false, difficulty = null, excludeIds = new Set() } = {}) {
      if (allPool.length === 0) return null;
      let primary = isTeacherHost && teacherPool.length > 0 ? teacherPool : allPool;
      if (difficulty && ['Basic', 'Moderate', 'Advanced'].includes(difficulty)) {
        const diffFiltered = primary.filter((r) => (r.difficulty || 'Basic') === difficulty);
        if (diffFiltered.length > 0) {
          primary = diffFiltered;
        } else {
          const globalDiffFiltered = allPool.filter((r) => (r.difficulty || 'Basic') === difficulty);
          if (globalDiffFiltered.length > 0) primary = globalDiffFiltered;
        }
      }
      let candidates = primary.filter((r) => !excludeIds.has(r.id) && !excludeIds.has(r.qid));
      if (candidates.length === 0) {
        candidates = primary;
      }
      const idx = Math.floor(Math.random() * candidates.length);
      return candidates[idx] || primary[0];
    }
  };
}
