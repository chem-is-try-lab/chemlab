import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJECT_ROOT = fileURLToPath(new URL('../..', import.meta.url));
export const DC_PREFIX = 'DC-';

function createEmptyDailyBank() {
  return {
    size: 0,
    topics: [],
    allIds: [],
    getById: () => null,
    listAllForTeacher: () => [],
    toClientPayload: () => null,
    pickForDailyPractice: () => null,
    pickForChallenge: () => null,
    queryForTeacher: () => ({ total: 0, page: 1, pageSize: 25, totalPages: 1, items: [], topics: [] })
  };
}

/**
 * Load the 1,000-question Daily Challenge Database (500 core + 500 V1 variants).
 * Answer & explanation remain server-only; toClientPayload strips sensitive fields.
 */
export function loadDailyChallengeBank({ filePath } = {}) {
  const bundled = join(PROJECT_ROOT, 'data', 'daily_challenge_questions.json');
  const sibling = join(PROJECT_ROOT, '..', 'Daily Challenge Database', 'private', 'questions.json');
  const target = filePath ?? process.env.DAILY_CHALLENGE_PATH ?? (existsSync(bundled) ? bundled : sibling);

  if (!existsSync(target)) {
    return createEmptyDailyBank();
  }

  let raw = [];
  try {
    raw = JSON.parse(readFileSync(target, 'utf8'));
  } catch {
    return createEmptyDailyBank();
  }
  if (!Array.isArray(raw) || raw.length === 0) {
    return createEmptyDailyBank();
  }

  const byId = new Map();
  const topicCounts = new Map();
  const records = [];

  for (const item of raw) {
    if (!item || typeof item.id !== 'string' || !item.prompt || !item.choices || !item.answer) continue;
    const rec = {
      id: item.id,
      qid: item.id,
      coreId: item.coreId || item.id,
      variant: Number(item.variant || 0),
      kind: item.kind || 'core',
      topic: item.topic || 'General',
      difficulty: item.difficulty || 'Basic',
      stem: item.prompt,
      choices: item.choices,
      answer: String(item.answer).trim().toUpperCase(),
      explanation: item.explanation || ''
    };
    byId.set(rec.id, rec);
    records.push(rec);
    topicCounts.set(rec.topic, (topicCounts.get(rec.topic) || 0) + 1);
  }

  const topics = [...topicCounts.entries()]
    .map(([topic, count]) => ({ topic, count }))
    .sort((a, b) => a.topic.localeCompare(b.topic));

  const pickRandom = ({ excludeIds = new Set(), excludeCoreIds = new Set(), preferVariant = null } = {}) => {
    let pool = records.filter((r) => !excludeIds.has(r.id) && !excludeCoreIds.has(r.coreId));
    if (pool.length === 0) {
      pool = records.filter((r) => !excludeIds.has(r.id));
    }
    if (pool.length === 0) {
      pool = records;
    }
    if (preferVariant !== null) {
      const sub = pool.filter((r) => r.variant === preferVariant);
      if (sub.length > 0) pool = sub;
    }
    if (pool.length === 0) return null;
    return pool[Math.floor(Math.random() * pool.length)];
  };

  return {
    size: records.length,
    topics,
    allIds: records.map((r) => r.id),
    listAllForTeacher: () => records,
    getById: (id) => byId.get(id) || null,
    toClientPayload: (rec) => {
      if (!rec) return null;
      return {
        qid: rec.id,
        unit: rec.topic,
        difficulty: rec.difficulty,
        stem: rec.stem,
        choices: rec.choices
      };
    },
    pickForDailyPractice: ({ excludeIds = new Set(), excludeCoreIds = new Set() } = {}) =>
      pickRandom({ excludeIds, excludeCoreIds }),
    pickForChallenge: ({ excludeIds = new Set(), excludeCoreIds = new Set() } = {}) =>
      pickRandom({ excludeIds, excludeCoreIds }),
    queryForTeacher: ({ topic = 'all', search = '', page = 1, pageSize = 25 } = {}) => {
      const q = String(search || '').trim().toLowerCase();
      let filtered = records;
      if (topic && topic !== 'all') {
        filtered = filtered.filter((r) => r.topic === topic);
      }
      if (q) {
        filtered = filtered.filter(
          (r) =>
            r.id.toLowerCase().includes(q) ||
            r.topic.toLowerCase().includes(q) ||
            r.stem.toLowerCase().includes(q) ||
            r.explanation.toLowerCase().includes(q)
        );
      }
      const total = filtered.length;
      const safeSize = Math.max(1, Math.min(200, Number(pageSize) || 25));
      const totalPages = Math.max(1, Math.ceil(total / safeSize));
      const safePage = Math.max(1, Math.min(totalPages, Number(page) || 1));
      const start = (safePage - 1) * safeSize;
      return {
        total,
        page: safePage,
        pageSize: safeSize,
        totalPages,
        topics,
        items: filtered.slice(start, start + safeSize)
      };
    }
  };
}
