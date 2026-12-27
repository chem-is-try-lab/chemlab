import { ApiError } from './services/transactions.js';
import { sha256Hex } from './services/auth.js';

export const PROD_COOKIE_NAME = '__Host-lab';
export const DEV_COOKIE_NAME = 'lab_session';
export const CSRF_COOKIE_NAME = 'lab_csrf';
export const SESSION_TTL_SEC = 8 * 3600;

export function isHttpsRequest(req) {
  return req.protocol === 'https' || req.headers['x-forwarded-proto'] === 'https';
}

export function getCookieName(req) {
  if (isHttpsRequest(req)) {
    return PROD_COOKIE_NAME;
  }
  return DEV_COOKIE_NAME;
}

export function getSessionCookieSecret(req) {
  return req.cookies?.[PROD_COOKIE_NAME] || req.cookies?.[DEV_COOKIE_NAME] || null;
}

export function setCsrfCookie(reply, req, csrfToken) {
  const secure = isHttpsRequest(req);
  reply.setCookie(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_SEC,
    secure
  });
}

export function setSessionCookie(reply, req, cookieSecret, csrfToken = null) {
  const secure = isHttpsRequest(req);
  const name = getCookieName(req);
  reply.setCookie(name, cookieSecret, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_SEC,
    secure
  });
  if (csrfToken) {
    setCsrfCookie(reply, req, csrfToken);
  }
}

export function clearSessionCookie(reply, req) {
  const secure = isHttpsRequest(req);
  for (const name of [PROD_COOKIE_NAME, DEV_COOKIE_NAME]) {
    reply.clearCookie(name, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: name === PROD_COOKIE_NAME ? true : secure
    });
  }
  reply.clearCookie(CSRF_COOKIE_NAME, {
    httpOnly: false,
    sameSite: 'lax',
    path: '/',
    secure
  });
}

/**
 * Enforce same-origin check on Origin header for mutating requests.
 */
export function assertSameOrigin(req, { requireHeader = false } = {}) {
  const origin = req.headers.origin;
  if (!origin) {
    if (requireHeader) {
      throw new ApiError(403, 'ORIGIN_REQUIRED');
    }
    return;
  }
  let parsed;
  try {
    parsed = new URL(origin);
  } catch {
    throw new ApiError(403, 'ORIGIN_INVALID');
  }
  const rawHost = req.headers['x-forwarded-host'] || req.headers.host;
  if (!rawHost) {
    throw new ApiError(403, 'ORIGIN_INVALID');
  }
  const expectedProto = isHttpsRequest(req) ? 'https:' : 'http:';
  const normalizedHost =
    (expectedProto === 'http:' && rawHost.endsWith(':80')) ? rawHost.slice(0, -3)
      : (expectedProto === 'https:' && rawHost.endsWith(':443')) ? rawHost.slice(0, -4)
        : rawHost;
  if (parsed.host !== normalizedHost) {
    throw new ApiError(403, 'ORIGIN_INVALID');
  }
  if (process.env.NODE_ENV === 'production' && parsed.protocol !== 'https:') {
    throw new ApiError(403, 'ORIGIN_INVALID');
  }
  if (parsed.protocol !== expectedProto && !(expectedProto === 'http:' && parsed.protocol === 'https:')) {
    throw new ApiError(403, 'ORIGIN_INVALID');
  }
}

/**
 * Strictly validate object keys against allowlist (rejects unknown fields per 04-api.md).
 */
export function assertAllowedFields(body, allowedKeys) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'INVALID_BODY');
  }
  for (const k of Object.keys(body)) {
    if (!allowedKeys.includes(k)) {
      throw new ApiError(400, 'UNEXPECTED_FIELD', { field: k });
    }
  }
}

/**
 * Authenticate session cookie, enforce Origin + X-CSRF-Token on mutating calls,
 * and enforce must_change restriction unless allowMustChange is true.
 */
export function authenticate(db, req, { allowMustChange = false } = {}) {
  const secret = getSessionCookieSecret(req);
  if (!secret) {
    throw new ApiError(401, 'UNAUTHORIZED');
  }
  const digest = sha256Hex(secret);
  const now = req.server.now();
  const row = db
    .prepare(
      `SELECT s.digest, s.student_id, s.expires, s.csrf_hash,
              u.id, u.username, u.must_change, u.onboarding_step, u.class_id, u.display_name, u.role,
              u.free_items_claimed, u.level, u.exp, u.tokens, u.avatar, u.avatar_rev,
              u.assist_energy, u.assist_energy_updated_at, u.teacher_challenge_at, u.double_reward_charges,
              u.notifications_seen_at
       FROM sessions s
       JOIN students u ON u.id = s.student_id
       WHERE s.digest = ?`
    )
    .get(digest);

  if (!row || row.expires <= now) {
    if (row) {
      db.prepare('DELETE FROM sessions WHERE digest = ?').run(digest);
    }
    throw new ApiError(401, 'SESSION_EXPIRED');
  }

  const isMutating = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
  if (isMutating) {
    assertSameOrigin(req, { requireHeader: process.env.NODE_ENV === 'production' });
    const csrf = req.headers['x-csrf-token'];
    if (typeof csrf !== 'string' || !csrf || sha256Hex(csrf) !== row.csrf_hash) {
      throw new ApiError(403, 'CSRF_INVALID');
    }
  }

  if (!allowMustChange && row.must_change === 1) {
    throw new ApiError(403, 'MUST_CHANGE_PASSWORD');
  }

  return {
    digest: row.digest,
    csrf_hash: row.csrf_hash,
    user: {
      id: row.id,
      username: row.username,
      must_change: row.must_change === 1,
      onboarding_step: row.onboarding_step ?? 0,
      class_id: row.class_id || 'default',
      display_name: row.display_name,
      role: row.role,
      free_items_claimed: row.free_items_claimed,
      level: row.level,
      exp: row.exp,
      tokens: row.tokens,
      avatar: JSON.parse(row.avatar),
      avatar_rev: row.avatar_rev,
      notifications_seen_at: Number(row.notifications_seen_at || 0)
    }
  };
}

/**
 * Resolve stored avatar slot -> inventoryId map into slot -> variant_id map for public APIs.
 */
const PUBLIC_AVATAR_STRING_KEYS = new Set([
  'gender', 'skinColor', 'hairStyle', 'hairColor', 'coatStyle', 'coatColor',
  'eyeStyle', 'browStyle', 'earStyle', 'mouthStyle', 'noseStyle',
  'animalSkin', 'animalTone', 'nameColor'
]);

export function resolvePublicAvatar(db, studentId, avatarObj) {
  if (!avatarObj || typeof avatarObj !== 'object') return {};
  const entries = Object.entries(avatarObj);
  if (entries.length === 0) return {};
  const stmt = db.prepare('SELECT variant_id FROM inventory WHERE id = ? AND student_id = ?');
  const out = {};
  for (const [slot, val] of entries) {
    if (PUBLIC_AVATAR_STRING_KEYS.has(slot)) {
      if (typeof val === 'string') out[slot] = slot === 'hairStyle' && val === 'spiky' ? 'ponytail' : val;
      continue;
    }
    const row = stmt.get(val, studentId);
    if (row) out[slot] = row.variant_id;
  }
  return out;
}

/**
 * Format display_name with seat suffix if duplicate display_name exists in class.
 */
export function publicDisplayName(username, displayName, duplicateNamesSet) {
  if (!duplicateNamesSet.has(displayName)) return displayName;
  const m = /^(?:s|student|class_)(\d+)$/.exec(username);
  return m ? `${displayName} (#${m[1]})` : displayName;
}

export function getDuplicateDisplayNames(db) {
  const rows = db
    .prepare('SELECT display_name FROM students GROUP BY display_name HAVING COUNT(*) > 1')
    .all();
  return new Set(rows.map((r) => r.display_name));
}
