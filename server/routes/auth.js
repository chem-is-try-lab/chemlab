import {
  assertAllowedFields,
  assertSameOrigin,
  authenticate,
  clearSessionCookie,
  SESSION_TTL_SEC,
  setSessionCookie
} from '../http.js';
import { generateSessionTokens, hashPassword, verifyPassword } from '../services/auth.js';
import { ApiError } from '../services/transactions.js';

/**
 * Sliding-window per (username, ip) login limiter: max 5 attempts per 60 seconds.
 * Plus global per-IP cap of 240 attempts per 60 seconds for 30-40 students on shared school Wi-Fi.
 */
function createLoginLimiter(nowFn) {
  const userIpHits = new Map();
  const ipHits = new Map();
  const WINDOW_SEC = 60;

  function pruneAndCheck(map, key, limit, now) {
    const list = map.get(key) || [];
    const fresh = list.filter((t) => now - t < WINDOW_SEC);
    if (fresh.length >= limit) {
      const oldest = fresh[0];
      const retryAfter = Math.max(1, WINDOW_SEC - (now - oldest));
      map.set(key, fresh);
      return retryAfter;
    }
    fresh.push(now);
    map.set(key, fresh);
    return 0;
  }

  return {
    check(username, ip) {
      const now = nowFn();
      const ipRetry = pruneAndCheck(ipHits, ip, 240, now);
      if (ipRetry > 0) return ipRetry;
      const comboRetry = pruneAndCheck(userIpHits, `${username}\0${ip}`, 5, now);
      return comboRetry;
    }
  };
}

export default async function authRoutes(fastify) {
  const limiter = createLoginLimiter(() => fastify.now());

  fastify.post('/sessions', async (req, reply) => {
    assertSameOrigin(req, { requireHeader: process.env.NODE_ENV === 'production' });
    assertAllowedFields(req.body, ['username', 'password']);

    const { username, password } = req.body;
    if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
      throw new ApiError(400, 'INVALID_CREDENTIALS_FORMAT');
    }
    const cleanUser = username.trim();

    const retryAfter = limiter.check(cleanUser.toLowerCase(), req.ip || '127.0.0.1');
    if (retryAfter > 0) {
      throw new ApiError(429, 'RATE_LIMITED', { retryAfter });
    }

    const user = fastify.db
      .prepare('SELECT id, username, password_hash, must_change FROM students WHERE LOWER(username) = LOWER(?)')
      .get(cleanUser);

    if (!user) {
      // Burn comparable scrypt time or reject
      throw new ApiError(401, 'INVALID_CREDENTIALS');
    }

    const ok = await verifyPassword(password, user.password_hash);
    if (!ok) {
      throw new ApiError(401, 'INVALID_CREDENTIALS');
    }

    const { cookieSecret, digest, csrfToken, csrfHash } = generateSessionTokens();
    const expires = fastify.now() + SESSION_TTL_SEC;
    fastify.db
      .prepare('INSERT INTO sessions(digest, student_id, expires, csrf_hash) VALUES(?, ?, ?, ?)')
      .run(digest, user.id, expires, csrfHash);

    setSessionCookie(reply, req, cookieSecret, csrfToken);
    return reply.code(201).send({
      mustChange: user.must_change === 1,
      csrf: csrfToken
    });
  });

  fastify.put('/me/password', async (req, reply) => {
    const auth = authenticate(fastify.db, req, { allowMustChange: true });
    assertAllowedFields(req.body, ['old', 'new', 'staySignedIn']);

    const { old: oldPassword, new: newPassword } = req.body;
    const isFirstChange = auth.user.must_change === 1;
    const hasOld = typeof oldPassword === 'string' && oldPassword.length > 0;
    if ((!isFirstChange && typeof oldPassword !== 'string') || typeof newPassword !== 'string') {
      throw new ApiError(400, 'INVALID_PASSWORD_FORMAT');
    }
    if (newPassword.length < 6) {
      throw new ApiError(422, 'PASSWORD_TOO_SHORT');
    }
    if (newPassword.length > 12) {
      throw new ApiError(422, 'PASSWORD_TOO_LONG');
    }
    if (hasOld && newPassword === oldPassword) {
      throw new ApiError(422, 'PASSWORD_UNCHANGED');
    }

    const row = fastify.db
      .prepare('SELECT password_hash FROM students WHERE id = ?')
      .get(auth.user.id);
    if (!row) throw new ApiError(401, 'UNAUTHORIZED');

    if (!isFirstChange || hasOld) {
      const ok = await verifyPassword(oldPassword, row.password_hash);
      if (!ok) {
        throw new ApiError(401, 'INVALID_OLD_PASSWORD');
      }
    } else if (await verifyPassword(newPassword, row.password_hash)) {
      throw new ApiError(422, 'PASSWORD_UNCHANGED');
    }

    const nextHash = await hashPassword(newPassword);
    fastify.db.exec('BEGIN IMMEDIATE');
    try {
      fastify.db
        .prepare('UPDATE students SET password_hash = ?, must_change = 0 WHERE id = ?')
        .run(nextHash, auth.user.id);
      fastify.db.prepare('DELETE FROM sessions WHERE student_id = ?').run(auth.user.id);
      if (req.body?.staySignedIn) {
        const { cookieSecret, digest, csrfToken, csrfHash } = generateSessionTokens();
        const expires = fastify.now() + SESSION_TTL_SEC;
        fastify.db
          .prepare('INSERT INTO sessions(digest, student_id, expires, csrf_hash) VALUES(?, ?, ?, ?)')
          .run(digest, auth.user.id, expires, csrfHash);
        fastify.db.exec('COMMIT');
        setSessionCookie(reply, req, cookieSecret, csrfToken);
        return { ok: true, autoSignedIn: true, csrf: csrfToken };
      }
      fastify.db.exec('COMMIT');
    } catch (err) {
      fastify.db.exec('ROLLBACK');
      throw err;
    }

    clearSessionCookie(reply, req);
    return { loginAgain: true };
  });

  fastify.post('/password-reset-requests', async (req) => {
    assertAllowedFields(req.body, ['username']);
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    if (!username || username.length > 32) {
      throw new ApiError(400, 'BAD_REQUEST', 'Please enter your Student ID.');
    }
    const now = fastify.now();
    const user = fastify.db
      .prepare("SELECT id, username, class_id, role FROM students WHERE lower(username) = lower(?) AND role = 'student'")
      .get(username);
    if (user) {
      const existing = fastify.db
        .prepare("SELECT id FROM password_reset_requests WHERE student_id = ? AND status = 'pending'")
        .get(user.id);
      if (!existing) {
        fastify.db
          .prepare("INSERT INTO password_reset_requests(student_id, username, class_id, status, created_at) VALUES(?, ?, ?, 'pending', ?)")
          .run(user.id, user.username, user.class_id || 'default', now);
      }
    }
    return { ok: true, message: 'Password reset alert sent to your teacher. Once reset, sign in with password "student".' };
  });

  fastify.delete('/sessions/current', async (req, reply) => {
    const auth = authenticate(fastify.db, req, { allowMustChange: true });
    fastify.db.prepare('DELETE FROM sessions WHERE digest = ?').run(auth.digest);
    clearSessionCookie(reply, req);
    return reply.code(204).send();
  });
}
