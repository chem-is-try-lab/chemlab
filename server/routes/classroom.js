import {
  assertAllowedFields,
  authenticate,
  getDuplicateDisplayNames,
  publicDisplayName,
  resolvePublicAvatar
} from '../http.js';
import { normalizeDisplayName } from '../services/auth.js';
import { examCountdown, hkDay } from '../services/clock.js';
import { caps, levels, lighting, streak } from '../../config/gameConfig.js';

export function samplePeers(db, studentId) {
  const rows = db
    .prepare("SELECT id FROM students WHERE role = 'student' AND id <> ? ORDER BY random() LIMIT 10")
    .all(studentId);
  return rows.map((r) => r.id);
}

export default async function classroomRoutes(fastify) {
  fastify.patch('/me', async (req) => {
    const auth = authenticate(fastify.db, req);
    assertAllowedFields(req.body, ['display_name']);
    const cleanName = normalizeDisplayName(req.body.display_name, {
      allowTeacher: auth.user.role === 'teacher'
    });
    fastify.db
      .prepare('UPDATE students SET display_name = ? WHERE id = ?')
      .run(cleanName, auth.user.id);
    return { id: auth.user.id, display_name: cleanName };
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

  fastify.get('/bootstrap', async (req) => {
    const auth = authenticate(fastify.db, req, { allowMustChange: true });
    const now = fastify.now();
    const today = hkDay(now);
    const cal = examCountdown(today, fastify.examDate);

    if (auth.user.must_change) {
      return {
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
      .prepare('SELECT checked_at, streak, sim_count, last_sim, visit_count FROM daily_logs WHERE student_id = ? AND day = ?')
      .get(auth.user.id, today);

    const dupes = getDuplicateDisplayNames(fastify.db);
    const allMembers = fastify.db
      .prepare('SELECT id, username, display_name, role, avatar FROM students ORDER BY id ASC')
      .all()
      .map((r) => ({
        id: r.id,
        display_name: publicDisplayName(r.username, r.display_name, dupes),
        role: r.role,
        avatar: resolvePublicAvatar(fastify.db, r.id, JSON.parse(r.avatar))
      }));

    const peers = samplePeers(fastify.db, auth.user.id);

    return {
      me: {
        id: auth.user.id,
        username: auth.user.username,
        display_name: auth.user.display_name,
        role: auth.user.role,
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
        visitCountToday: dailyRow?.visit_count ?? 0
      },
      ...cal,
      teacherId: teacherRow?.id ?? null,
      peers,
      members: allMembers,
      lighting,
      levels,
      streak,
      caps
    };
  });
}
