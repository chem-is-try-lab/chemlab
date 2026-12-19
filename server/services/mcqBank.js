import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJECT_ROOT = fileURLToPath(new URL('../..', import.meta.url));
const SAFE_IMG_RE = /^[A-Za-z0-9._()~-]+\.(png|jpg|jpeg|webp)$/i;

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
    figuresDir: null,
    size: 0,
    allIds: [],
    getById: () => null,
    toClientPayload: () => null,
    pickForAssist: () => null
  };
}

/**
 * Load ONLY verified keyed questions from ChemLab/data/native_mcq_bank.json,
 * cross-checked against Chemistry MCQ/game/questions.json and private/answers.json.
 * Answers and progressive hints are loaded STRICTLY server-side from private/ files.
 *
 * Guarantees:
 * - Zero draft/review/unkeyed/withdrawn records.
 * - Zero full-page PDF exam scans (serves ONLY tightly cropped diagrams from /assets/mcq-figures/).
 * - Every record presents native game stem + structured A/B/C/D options (or 4 cropped choice figures).
 */
export function loadMcqBank({ mcqBankDir, nativeBankFile, figuresDir } = {}) {
  const dir = mcqBankDir ?? process.env.MCQ_BANK_DIR ?? join(PROJECT_ROOT, '..', 'Chemistry MCQ');
  const gameFile = join(dir, 'game', 'questions.json');
  const ansFile = join(dir, 'private', 'answers.json');
  const hintsFile = join(dir, 'private', 'hints.json');
  const nativeFile = nativeBankFile ?? process.env.NATIVE_MCQ_BANK_FILE ?? join(PROJECT_ROOT, 'data', 'native_mcq_bank.json');
  const figsDir = figuresDir ?? process.env.MCQ_FIGURES_DIR ?? join(PROJECT_ROOT, 'assets', 'mcq_figures');

  if (!existsSync(gameFile) || !existsSync(ansFile) || !existsSync(hintsFile) || !existsSync(nativeFile)) {
    return createEmptyBank(dir);
  }

  const rawGameList = JSON.parse(readFileSync(gameFile, 'utf8'));
  const verifiedIds = new Set(
    rawGameList.filter((q) => q && typeof q.id === 'string' && q.id.trim()).map((q) => q.id)
  );
  const rawAnswers = JSON.parse(readFileSync(ansFile, 'utf8'));
  const rawHints = JSON.parse(readFileSync(hintsFile, 'utf8'));
  const nativeList = JSON.parse(readFileSync(nativeFile, 'utf8'));

  const byId = new Map();
  const teacherPool = [];
  const classmatePool = [];
  const allPool = [];

  for (const item of nativeList) {
    if (!item || typeof item.id !== 'string' || !verifiedIds.has(item.id)) continue;
    const answer = rawAnswers[item.id];
    if (typeof answer !== 'string' || !item.choices || !Object.prototype.hasOwnProperty.call(item.choices, answer)) {
      continue;
    }

    const figureUrls = [];
    for (const fig of Array.isArray(item.figures) ? item.figures : []) {
      const bn = basename(String(fig || ''));
      if (SAFE_IMG_RE.test(bn) && existsSync(join(figsDir, bn))) {
        figureUrls.push(`/assets/mcq-figures/${encodeURIComponent(bn)}`);
      }
    }

    let choiceFigureUrls = null;
    if (item.choiceFigures && typeof item.choiceFigures === 'object') {
      const keys = ['A', 'B', 'C', 'D'];
      const resolved = {};
      let allOk = true;
      for (const k of keys) {
        const bn = basename(String(item.choiceFigures[k] || ''));
        if (SAFE_IMG_RE.test(bn) && existsSync(join(figsDir, bn))) {
          resolved[k] = `/assets/mcq-figures/${encodeURIComponent(bn)}`;
        } else {
          allOk = false;
          break;
        }
      }
      if (allOk) choiceFigureUrls = resolved;
    }

    // Never allow a placeholder "Choose the best answer to Question N in the image." item
    if (!item.stem || /Choose the best answer to Question\s+\d+\s+in the image/i.test(item.stem)) {
      continue;
    }
    // Require either 4 non-empty text choices OR 4 valid cropped choiceFigures
    const hasTextChoices = ['A', 'B', 'C', 'D'].every(
      (k) => typeof item.choices[k] === 'string' && item.choices[k].trim().length > 0 && item.choices[k].trim() !== k
    );
    if (!hasTextChoices && !choiceFigureUrls) continue;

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
      stem: String(item.stem).trim(),
      context: item.context || null,
      table: item.table || null,
      statements: Array.isArray(item.statements) ? item.statements : [],
      assertionReason: item.assertionReason || null,
      choices: item.choices,
      figureUrls,
      choiceFigureUrls,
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
    assetsDir: null,
    figuresDir: existsSync(figsDir) ? figsDir : null,
    size: byId.size,
    allIds: [...byId.keys()],
    listAllForTeacher() {
      return allPool.map((rec) => ({
        qid: rec.qid,
        id: rec.id,
        kind: rec.kind,
        verified: true,
        paperLabel: rec.paperLabel,
        sourceLabel: rec.sourceLabel,
        source: rec.source,
        stem: rec.stem,
        context: rec.context,
        table: rec.table,
        statements: rec.statements,
        assertionReason: rec.assertionReason,
        choices: rec.choices,
        figures: rec.figureUrls,
        choiceFigures: rec.choiceFigureUrls,
        answer: rec.answer,
        hints: rec.hints
      }));
    },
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
        stem: rec.stem,
        context: rec.context,
        table: rec.table,
        statements: rec.statements,
        assertionReason: rec.assertionReason,
        choices: rec.choices,
        figures: rec.figureUrls,
        choiceFigures: rec.choiceFigureUrls,
        images: rec.figureUrls,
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
