import { readFileSync, realpathSync, existsSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJECT_ROOT = realpathSync(fileURLToPath(new URL('../..', import.meta.url)));
const SAMPLE_PATH = realpathSync(fileURLToPath(new URL('../../data/questions_sample.json', import.meta.url)));
const PUBLIC_FORBIDDEN_DIRS = [
  PROJECT_ROOT
];

function isInsideDir(targetPath, dirPath) {
  return targetPath === dirPath || targetPath.startsWith(dirPath + '/');
}

/**
 * Resolve and validate private paths in production mode.
 */
export function assertProductionPaths(dbPath, questionDbPath) {
  if (!dbPath || !questionDbPath) {
    throw new Error('Production requires explicit absolute DB_PATH and QUESTION_DB_PATH');
  }
  if (!isAbsolute(dbPath) || !isAbsolute(questionDbPath)) {
    throw new Error('Production DB_PATH and QUESTION_DB_PATH must be absolute paths');
  }
  if (!existsSync(questionDbPath)) {
    throw new Error(`QUESTION_DB_PATH does not exist: ${questionDbPath}`);
  }
  const realQuestionPath = realpathSync(questionDbPath);
  if (realQuestionPath === SAMPLE_PATH) {
    throw new Error('Production QUESTION_DB_PATH cannot point to sample questions file');
  }
  for (const dir of PUBLIC_FORBIDDEN_DIRS) {
    if (isInsideDir(realQuestionPath, dir)) {
      throw new Error('Production QUESTION_DB_PATH cannot reside inside project directory');
    }
  }
  const resolvedDb = existsSync(dbPath) ? realpathSync(dbPath) : resolve(dbPath);
  for (const dir of PUBLIC_FORBIDDEN_DIRS) {
    if (isInsideDir(resolvedDb, dir)) {
      throw new Error('Production DB_PATH cannot reside inside project directory');
    }
  }
  return { dbPath: resolvedDb, questionDbPath: realQuestionPath };
}

function validateChoicesAndAnswer(obj, label) {
  if (!obj || typeof obj.stem !== 'string' || !obj.stem.trim()) {
    throw new Error(`${label}: missing stem`);
  }
  if (!obj.choices || typeof obj.choices !== 'object' || Array.isArray(obj.choices)) {
    throw new Error(`${label}: missing choices object`);
  }
  const keys = Object.keys(obj.choices);
  if (keys.length < 2) {
    throw new Error(`${label}: choices must have at least 2 options`);
  }
  for (const k of keys) {
    if (typeof obj.choices[k] !== 'string' || !obj.choices[k].trim()) {
      throw new Error(`${label}: choice ${k} must be a non-empty string`);
    }
  }
  if (typeof obj.answer !== 'string' || !keys.includes(obj.answer)) {
    throw new Error(`${label}: answer "${obj.answer}" is not one of choices (${keys.join(',')})`);
  }
}

/**
 * Validate entire question bank JSON before touching SQLite.
 */
export function validateQuestionsArray(questions) {
  if (!Array.isArray(questions) || questions.length === 0) {
    throw new Error('Question bank must be a non-empty JSON array');
  }
  const seen = new Set();
  for (let idx = 0; idx < questions.length; idx++) {
    const q = questions[idx];
    const tag = `Question[${idx}] (${q?.id ?? 'unknown'} v${q?.version ?? '?'})`;
    if (!q || typeof q !== 'object' || Array.isArray(q)) {
      throw new Error(`${tag}: entry must be an object`);
    }
    if (typeof q.id !== 'string' || !q.id.trim()) {
      throw new Error(`${tag}: missing id`);
    }
    if (!Number.isInteger(q.version) || q.version < 1) {
      throw new Error(`${tag}: version must be a positive integer`);
    }
    const key = `${q.id}\0${q.version}`;
    if (seen.has(key)) {
      throw new Error(`${tag}: duplicate id/version pair`);
    }
    seen.add(key);

    if (typeof q.unit !== 'string' || !q.unit.trim()) {
      throw new Error(`${tag}: missing unit`);
    }
    if (!['main', 'visit', 'basic', 'teacher'].includes(q.pool)) {
      throw new Error(`${tag}: pool must be "main", "visit", "basic", or "teacher"`);
    }
    validateChoicesAndAnswer(q, tag);

    if (q.pool === 'main' || q.concept) {
      if (!q.concept || typeof q.concept !== 'object') {
        throw new Error(`${tag}: main question requires concept`);
      }
      validateChoicesAndAnswer(q.concept, `${tag}.concept`);
    }
    if (q.pool === 'main' || q.extension) {
      if (!q.extension || typeof q.extension !== 'object') {
        throw new Error(`${tag}: main question requires extension`);
      }
      if (typeof q.extension.stem !== 'string' || !q.extension.stem.trim()) {
        throw new Error(`${tag}.extension: missing stem`);
      }
      if (typeof q.extension.reference !== 'string' || !q.extension.reference.trim()) {
        throw new Error(`${tag}.extension: missing reference`);
      }
      if (!Array.isArray(q.extension.points) || q.extension.points.length === 0) {
        throw new Error(`${tag}.extension: rubric points cannot be empty`);
      }
      for (let pIdx = 0; pIdx < q.extension.points.length; pIdx++) {
        const group = q.extension.points[pIdx];
        if (!Array.isArray(group) || group.length === 0 || group.some((s) => typeof s !== 'string' || !s.trim())) {
          throw new Error(`${tag}.extension: rubric point[${pIdx}] must be a non-empty array of non-empty strings`);
        }
      }
    }
  }
  return questions;
}

/**
 * Load, validate, and transactionally import questions into SQLite.
 * Existing (qid, version) rows are preserved untouched; only new versions are added.
 */
export function importQuestionsFromFile(db, questionFilePath) {
  const raw = readFileSync(questionFilePath, 'utf8');
  const parsed = JSON.parse(raw);
  validateQuestionsArray(parsed);

  const insert = db.prepare(
    'INSERT OR IGNORE INTO questions_sample(qid, version, unit, pool, payload) VALUES(?, ?, ?, ?, ?)'
  );
  let inserted = 0;
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const q of parsed) {
      const res = insert.run(q.id, q.version, q.unit, q.pool, JSON.stringify(q));
      inserted += Number(res.changes);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return { total: parsed.length, inserted };
}
