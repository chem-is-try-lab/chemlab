import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJECT_ROOT = fileURLToPath(new URL('../..', import.meta.url));
const SAFE_IMG_RE = /^[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp)$/i;

export const MCQ_PREFIX = 'mcq:';

function formatSourceLabel(src = {}) {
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
    size: 0,
    allIds: [],
    getById: () => null,
    toClientPayload: () => null,
    pickForAssist: () => null
  };
}

/**
 * Load ONLY verified keyed questions from Chemistry MCQ/game/questions.json,
 * pairing server-side keys from private/answers.json and progressive hints from private/hints.json.
 * Never loads draft/review/unkeyed/withdrawn records from questions.json.
 */
export function loadMcqBank({ mcqBankDir } = {}) {
  const dir = mcqBankDir ?? process.env.MCQ_BANK_DIR ?? join(PROJECT_ROOT, '..', 'Chemistry MCQ');
  const gameFile = join(dir, 'game', 'questions.json');
  const ansFile = join(dir, 'private', 'answers.json');
  const hintsFile = join(dir, 'private', 'hints.json');
  const assetsDir = join(dir, 'assets');

  if (!existsSync(gameFile) || !existsSync(ansFile) || !existsSync(hintsFile)) {
    return createEmptyBank(dir);
  }

  const rawQuestions = JSON.parse(readFileSync(gameFile, 'utf8'));
  const rawAnswers = JSON.parse(readFileSync(ansFile, 'utf8'));
  const rawHints = JSON.parse(readFileSync(hintsFile, 'utf8'));

  const byId = new Map();
  const teacherPool = [];
  const classmatePool = [];
  const allPool = [];

  for (const item of rawQuestions) {
    if (!item || typeof item.id !== 'string' || !item.id.trim()) continue;
    const answer = rawAnswers[item.id];
    if (typeof answer !== 'string' || !item.choices || !Object.prototype.hasOwnProperty.call(item.choices, answer)) {
      continue;
    }

    const imageUrls = [];
    for (const im of Array.isArray(item.images) ? item.images : []) {
      const bn = basename(String(im || ''));
      if (SAFE_IMG_RE.test(bn) && existsSync(join(assetsDir, bn))) {
        imageUrls.push(`/assets/mcq/${encodeURIComponent(bn)}`);
      }
    }

    const src = item.source || {};
    const hintsList = Array.isArray(rawHints[item.id])
      ? rawHints[item.id].filter((h) => typeof h === 'string' && h.trim())
      : [];
    const paperLabel = src.paper ? `Paper ${src.paper}` : 'HKDSE Paper';
    const rec = {
      id: item.id,
      qid: `${MCQ_PREFIX}${item.id}`,
      kind: item.kind === 'adapted' ? 'adapted' : 'original',
      source: {
        year: src.year ?? null,
        series: src.series ?? null,
        paper: src.paper ?? null,
        question: src.question ?? null,
        subpart: src.subpart ?? null,
        pages: Array.isArray(src.pages) ? src.pages : []
      },
      paperLabel,
      sourceLabel: formatSourceLabel(src),
      prompt: item.prompt || `Choose the best answer to Question ${src.question ?? ''} in the image.`,
      choices: item.choices,
      imageUrls,
      answer,
      hints: hintsList
    };

    byId.set(rec.id, rec);
    allPool.push(rec);
    if (src.paper === '2' || src.paper === '1B') {
      teacherPool.push(rec);
    } else {
      classmatePool.push(rec);
    }
  }

  return {
    dir,
    assetsDir: existsSync(assetsDir) ? assetsDir : null,
    size: byId.size,
    allIds: [...byId.keys()],
    getById(id) {
      const cleanId = String(id || '').startsWith(MCQ_PREFIX)
        ? String(id).slice(MCQ_PREFIX.length)
        : String(id || '');
      return byId.get(cleanId) || null;
    },
    toClientPayload(rec, { revealedHints = [] } = {}) {
      if (!rec) return null;
      return {
        qid: rec.qid,
        kind: rec.kind,
        verified: true,
        unit: rec.paperLabel,
        sourceLabel: rec.sourceLabel,
        source: rec.source,
        stem: rec.prompt,
        choices: rec.choices,
        images: rec.imageUrls,
        hints: revealedHints,
        totalHints: rec.hints.length
      };
    },
    pickForAssist({ isTeacherHost = false, excludeIds = new Set() } = {}) {
      if (allPool.length === 0) return null;
      const primary = isTeacherHost && teacherPool.length > 0 ? teacherPool : allPool;
      let candidates = primary.filter((r) => !excludeIds.has(r.id) && !excludeIds.has(r.qid));
      if (candidates.length === 0) {
        candidates = primary;
      }
      const idx = Math.floor(Math.random() * candidates.length);
      return candidates[idx] || primary[0];
    }
  };
}
