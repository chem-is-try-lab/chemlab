import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { ApiError } from './transactions.js';

const SCRYPT_N = 32768;
const SCRYPT_R = 8;
const SCRYPT_P = 3;
const SCRYPT_MAXMEM = 64 * 1024 * 1024;
const SCRYPT_KEYLEN = 64;
const MAX_HASH_JOBS = 4;

let activeHashJobs = 0;
const waitQueue = [];

function withHashSlot(task) {
  return new Promise((resolve, reject) => {
    const run = async () => {
      activeHashJobs++;
      try {
        resolve(await task());
      } catch (err) {
        reject(err);
      } finally {
        activeHashJobs--;
        const next = waitQueue.shift();
        if (next) next();
      }
    };
    if (activeHashJobs < MAX_HASH_JOBS) {
      run();
    } else {
      waitQueue.push(run);
    }
  });
}

function scryptAsync(password, saltBuf, N, r, p, maxmem, keylen) {
  return new Promise((resolve, reject) => {
    scrypt(password, saltBuf, keylen, { N, r, p, maxmem }, (err, derived) => {
      if (err) reject(err);
      else resolve(derived);
    });
  });
}

export async function hashPassword(password) {
  return withHashSlot(async () => {
    const salt = randomBytes(16);
    const derived = await scryptAsync(password, salt, SCRYPT_N, SCRYPT_R, SCRYPT_P, SCRYPT_MAXMEM, SCRYPT_KEYLEN);
    return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('base64url')}$${derived.toString('base64url')}`;
  });
}

export async function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  if (!Number.isInteger(N) || !Number.isInteger(r) || !Number.isInteger(p)) return false;
  const salt = Buffer.from(parts[4], 'base64url');
  const expected = Buffer.from(parts[5], 'base64url');
  return withHashSlot(async () => {
    const derived = await scryptAsync(password, salt, N, r, p, SCRYPT_MAXMEM, expected.length);
    return derived.length === expected.length && timingSafeEqual(derived, expected);
  });
}

export function generateInitialPassword() {
  return randomBytes(12).toString('base64url');
}

export function sha256Hex(value) {
  return createHash('sha256').update(value).digest('hex');
}

export function generateSessionTokens() {
  const cookieSecret = randomBytes(32).toString('base64url');
  const csrfToken = randomBytes(24).toString('base64url');
  return {
    cookieSecret,
    digest: sha256Hex(cookieSecret),
    csrfToken,
    csrfHash: sha256Hex(csrfToken)
  };
}

const SEGMENTER = new Intl.Segmenter('zh-Hant', { granularity: 'grapheme' });
const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/;
const ALLOWED_NICK_RE = /^[\p{L}\p{N}_ ]+$/u;
const FORBIDDEN_TERMS = [
  'teacher', 'admin', 'administrator', 'root', 'system', 'moderator',
  '老師', '教師', '管理員', '系統', '官方',
  'fuck', 'shit', 'bitch', 'asshole', 'cunt', 'dick',
  '屌', '撚', '鳩', '柒', '屄', '操你', '幹你'
];

/**
 * Validate and normalize display_name per 04-api.md.
 */
export function normalizeDisplayName(raw, { allowTeacher = false } = {}) {
  if (typeof raw !== 'string') {
    throw new ApiError(422, 'INVALID_DISPLAY_NAME');
  }
  const normalized = raw.normalize('NFKC').trim().replace(/ {2,}/g, ' ');
  if (!normalized || CONTROL_CHAR_RE.test(normalized)) {
    throw new ApiError(422, 'INVALID_DISPLAY_NAME');
  }
  const graphemes = Array.from(SEGMENTER.segment(normalized));
  if (graphemes.length < 1 || graphemes.length > 12) {
    throw new ApiError(422, 'INVALID_DISPLAY_NAME');
  }
  if (Buffer.byteLength(normalized, 'utf8') > 24 && normalized.length > 24) {
    throw new ApiError(422, 'INVALID_DISPLAY_NAME');
  }
  if (normalized.length > 24) {
    throw new ApiError(422, 'INVALID_DISPLAY_NAME');
  }
  if (!ALLOWED_NICK_RE.test(normalized)) {
    throw new ApiError(422, 'INVALID_DISPLAY_NAME');
  }
  const lower = normalized.toLowerCase().replace(/\s+/g, '');
  for (const term of FORBIDDEN_TERMS) {
    if (allowTeacher && (term === 'teacher' || term === '老師' || term === '教師')) continue;
    if (lower.includes(term)) {
      throw new ApiError(422, 'FORBIDDEN_DISPLAY_NAME');
    }
  }
  return normalized;
}
