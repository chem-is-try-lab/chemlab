import { createHash } from 'node:crypto';
import { levels, MAX_LEVEL } from '../../config/gameConfig.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class ApiError extends Error {
  constructor(status, code, extra = {}) {
    super(code);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export function isValidUuid(str) {
  return typeof str === 'string' && UUID_RE.test(str);
}

/**
 * Deterministic JSON canonicalization for idempotency request hashing.
 */
export function canonicalize(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map(canonicalize).join(',') + ']';
  }
  const keys = Object.keys(value).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalize(value[k])).join(',') + '}';
}

export function hashRequest(method, path, body) {
  return createHash('sha256')
    .update(method + '\n' + path + '\n' + canonicalize(body ?? null))
    .digest('hex');
}

export function computeLevel(exp) {
  let lv = 1;
  for (let i = 0; i < levels.length; i++) {
    if (exp >= levels[i]) lv = i + 1;
  }
  return Math.min(MAX_LEVEL || 20, lv);
}

/**
 * Execute a synchronous SQLite write transaction with BEGIN IMMEDIATE and idempotency receipts.
 * No async/await or hashing may happen inside fn().
 */
export function runIdempotentTx(db, { studentId, key, method, path, body }, fn) {
  if (!isValidUuid(key)) {
    throw new ApiError(400, 'INVALID_IDEMPOTENCY_KEY');
  }
  const reqHash = hashRequest(method, path, body);

  try {
    db.exec('BEGIN IMMEDIATE');
  } catch (err) {
    if (String(err.message).includes('database is locked') || err.code === 'SQLITE_BUSY') {
      throw new ApiError(503, 'DB_BUSY');
    }
    throw err;
  }

  try {
    const existing = db
      .prepare('SELECT request_hash, result FROM receipts WHERE student_id = ? AND key = ?')
      .get(studentId, key);

    if (existing) {
      if (existing.request_hash !== reqHash) {
        db.exec('ROLLBACK');
        throw new ApiError(409, 'IDEMPOTENCY_CONFLICT');
      }
      db.exec('ROLLBACK');
      return JSON.parse(existing.result);
    }

    const outcome = fn(db);
    db.prepare('INSERT INTO receipts(student_id, key, request_hash, result) VALUES(?, ?, ?, ?)')
      .run(studentId, key, reqHash, JSON.stringify(outcome));

    db.exec('COMMIT');
    return outcome;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // already rolled back
    }
    if (err instanceof ApiError) throw err;
    if (String(err.message).includes('database is locked') || err.code === 'SQLITE_BUSY') {
      throw new ApiError(503, 'DB_BUSY');
    }
    throw err;
  }
}

/**
 * Record a unique ledger event and update student tokens, exp, and derived level.
 */
export function creditStudent(db, studentId, event, dt, dx, now) {
  db.prepare('INSERT INTO ledger(student_id, event, dt, dx, created_at) VALUES(?, ?, ?, ?, ?)')
    .run(studentId, event, dt, dx, now);

  const cur = db.prepare('SELECT exp, tokens FROM students WHERE id = ?').get(studentId);
  if (!cur) throw new ApiError(404, 'STUDENT_NOT_FOUND');
  const nextExp = cur.exp + dx;
  const nextTokens = cur.tokens + dt;
  if (nextTokens < 0 || nextExp < 0) {
    throw new ApiError(409, 'INSUFFICIENT_TOKENS');
  }
  const nextLevel = computeLevel(nextExp);
  db.prepare('UPDATE students SET tokens = ?, exp = ?, level = ? WHERE id = ?')
    .run(nextTokens, nextExp, nextLevel, studentId);

  return { tokens: nextTokens, exp: nextExp, level: nextLevel };
}
