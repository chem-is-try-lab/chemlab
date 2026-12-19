import { assertAllowedFields, authenticate } from '../http.js';
import { validateAvatarSlots, validateLabPlacements, validateShellStyle } from '../services/layout.js';
import { ApiError, runIdempotentTx } from '../services/transactions.js';
import { APPARATUS_IDS, EXTRA_BENCH_TIERS } from '../../config/gameConfig.js';

const APPARATUS_SET = new Set(APPARATUS_IDS);

export default async function labRoutes(fastify) {
  fastify.get('/catalog', async (req) => {
    authenticate(fastify.db, req);
    const items = fastify.db
      .prepare('SELECT * FROM catalog_items ORDER BY rowid ASC')
      .all();
    const variants = fastify.db
      .prepare('SELECT * FROM item_variants ORDER BY rowid ASC')
      .all();

    const byItem = new Map();
    for (const v of variants) {
      if (!byItem.has(v.item_id)) byItem.set(v.item_id, []);
      byItem.get(v.item_id).push({
        variant_id: v.variant_id,
        name: v.name,
        variantMaterialOverrides: JSON.parse(v.overrides)
      });
    }

    return {
      items: items.map((i) => ({
        item_id: i.item_id,
        name: i.name,
        kind: i.kind,
        min_level: i.min_level,
        price: i.price,
        is_free: i.is_free === 1,
        footprint: [i.w, i.d],
        heightTier: i.height_tier,
        slot: i.slot,
        glbUrl: i.glb_url,
        variants: byItem.get(i.item_id) || []
      }))
    };
  });

  fastify.get('/me/inventory', async (req) => {
    const auth = authenticate(fastify.db, req);
    const rows = fastify.db
      .prepare(
        `SELECT id, item_id, variant_id, source, acquired_at
         FROM inventory
         WHERE student_id = ? AND used_at IS NULL
         ORDER BY id ASC`
      )
      .all(auth.user.id);
    return { items: rows };
  });

  fastify.post('/me/free', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    assertAllowedFields(req.body, ['item_id', 'variant_id']);
    const { item_id, variant_id } = req.body;
    if (typeof item_id !== 'string' || typeof variant_id !== 'string') {
      throw new ApiError(400, 'INVALID_ITEM_FORMAT');
    }

    const key = req.headers['idempotency-key'];
    const now = fastify.now();

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body },
      (db) => {
        const stu = db.prepare('SELECT level, free_items_claimed FROM students WHERE id = ?').get(auth.user.id);
        if (stu.free_items_claimed >= 4) {
          throw new ApiError(409, 'FREE_LIMIT', { claimed: stu.free_items_claimed });
        }

        const cat = db
          .prepare(
            `SELECT c.item_id, c.kind, c.min_level, c.is_free, v.variant_id
             FROM catalog_items c
             JOIN item_variants v ON v.item_id = c.item_id
             WHERE c.item_id = ? AND v.variant_id = ?`
          )
          .get(item_id, variant_id);

        if (!cat || cat.is_free !== 1 || cat.kind !== 'furniture') {
          throw new ApiError(422, 'ITEM_NOT_FREE');
        }
        if (stu.level < cat.min_level) {
          throw new ApiError(409, 'LEVEL_TOO_LOW', { min_level: cat.min_level });
        }

        let res;
        try {
          res = db
            .prepare("INSERT INTO inventory(student_id, item_id, variant_id, source, acquired_at) VALUES(?, ?, ?, 'free', ?)")
            .run(auth.user.id, item_id, variant_id, now);
        } catch (err) {
          if (String(err.message).includes('FREE_LIMIT')) {
            throw new ApiError(409, 'FREE_LIMIT', { claimed: 4 });
          }
          throw err;
        }

        const updated = db.prepare('SELECT free_items_claimed FROM students WHERE id = ?').get(auth.user.id);
        if (APPARATUS_SET.has(item_id)) {
          db.prepare("INSERT INTO student_apparatus(student_id, item_id, state, inv_id) VALUES(?, ?, 'clean', ?)")
            .run(auth.user.id, item_id, Number(res.lastInsertRowid));
        }
        return {
          status: 201,
          body: {
            id: Number(res.lastInsertRowid),
            free_items_claimed: updated.free_items_claimed
          }
        };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });

  fastify.post('/me/purchases', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    assertAllowedFields(req.body, ['item_id', 'variant_id']);
    const { item_id, variant_id } = req.body;
    if (typeof item_id !== 'string' || typeof variant_id !== 'string') {
      throw new ApiError(400, 'INVALID_ITEM_FORMAT');
    }

    const key = req.headers['idempotency-key'];
    const now = fastify.now();

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body },
      (db) => {
        const cat = db
          .prepare(
            `SELECT c.item_id, c.kind, c.min_level, c.price, c.is_free, v.variant_id
             FROM catalog_items c
             JOIN item_variants v ON v.item_id = c.item_id
             WHERE c.item_id = ? AND v.variant_id = ?`
          )
          .get(item_id, variant_id);

        if (!cat || cat.price <= 0 || cat.is_free !== 0 || cat.kind === 'starter') {
          throw new ApiError(422, 'INVALID_CATALOG_ITEM');
        }

        const stu = db.prepare('SELECT level, tokens FROM students WHERE id = ?').get(auth.user.id);
        let requiredLevel = cat.min_level;
        let actualPrice = cat.price;

        if (cat.item_id === 'bench_extra') {
          const ownedExtra = db
            .prepare("SELECT COUNT(*) AS n FROM inventory WHERE student_id = ? AND item_id = 'bench_extra' AND used_at IS NULL")
            .get(auth.user.id).n;
          const tier = EXTRA_BENCH_TIERS.find((t) => t.slot === ownedExtra + 2);
          if (!tier) {
            throw new ApiError(409, 'BENCH_LIMIT_EXCEEDED', { maxBenches: 5 });
          }
          requiredLevel = tier.min_level;
          actualPrice = tier.price;
        }

        if (stu.level < requiredLevel) {
          throw new ApiError(409, 'LEVEL_TOO_LOW', { min_level: requiredLevel });
        }

        if (cat.kind === 'wear') {
          const owned = db
            .prepare('SELECT 1 FROM inventory WHERE student_id = ? AND item_id = ? AND variant_id = ?')
            .get(auth.user.id, item_id, variant_id);
          if (owned) throw new ApiError(409, 'ALREADY_OWNED');
        } else if (cat.kind === 'theme') {
          const owned = db
            .prepare('SELECT 1 FROM inventory WHERE student_id = ? AND item_id = ?')
            .get(auth.user.id, item_id);
          if (owned) throw new ApiError(409, 'ALREADY_OWNED');
        }

        const upd = db
          .prepare('UPDATE students SET tokens = tokens - ? WHERE id = ? AND level >= ? AND tokens >= ?')
          .run(actualPrice, auth.user.id, requiredLevel, actualPrice);
        if (Number(upd.changes) !== 1) {
          throw new ApiError(409, 'INSUFFICIENT_TOKENS');
        }

        const ins = db
          .prepare("INSERT INTO inventory(student_id, item_id, variant_id, source, acquired_at) VALUES(?, ?, ?, 'buy', ?)")
          .run(auth.user.id, item_id, variant_id, now);
        const invId = Number(ins.lastInsertRowid);

        if (APPARATUS_SET.has(item_id)) {
          db.prepare("INSERT INTO student_apparatus(student_id, item_id, state, inv_id) VALUES(?, ?, 'clean', ?)")
            .run(auth.user.id, item_id, invId);
        }

        db.prepare('INSERT INTO ledger(student_id, event, dt, dx, created_at) VALUES(?, ?, ?, 0, ?)')
          .run(auth.user.id, `buy:${invId}`, -actualPrice, now);

        const after = db.prepare('SELECT tokens FROM students WHERE id = ?').get(auth.user.id);
        return {
          status: 201,
          body: {
            id: invId,
            price: actualPrice,
            tokens: after.tokens
          }
        };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });

  fastify.get('/me/lab', async (req) => {
    const auth = authenticate(fastify.db, req);
    const layout = fastify.db
      .prepare('SELECT revision, theme_id, placements, shell_style FROM lab_layouts WHERE student_id = ?')
      .get(auth.user.id);

    return {
      revision: layout?.revision ?? 0,
      theme_id: layout?.theme_id ?? null,
      placements: layout ? JSON.parse(layout.placements) : [],
      shell_style: layout?.shell_style ? JSON.parse(layout.shell_style) : {},
      avatar: auth.user.avatar,
      avatar_rev: auth.user.avatar_rev
    };
  });

  fastify.put('/me/lab', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    assertAllowedFields(req.body, ['revision', 'theme_id', 'placements', 'shell_style']);
    const { revision, theme_id, placements, shell_style } = req.body;
    if (!Number.isInteger(revision) || revision < 0) {
      throw new ApiError(400, 'INVALID_REVISION');
    }

    const key = req.headers['idempotency-key'];
    const now = fastify.now();

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body },
      (db) => {
        const current = db
          .prepare('SELECT revision, shell_style FROM lab_layouts WHERE student_id = ?')
          .get(auth.user.id);
        if (!current) throw new ApiError(404, 'LAB_NOT_FOUND');
        if (current.revision !== revision) {
          throw new ApiError(409, 'REVISION_CONFLICT', { revision: current.revision });
        }

        const normalized = validateLabPlacements(db, auth.user.id, { theme_id, placements });
        const nextShellStyle =
          shell_style !== undefined ? JSON.stringify(validateShellStyle(shell_style)) : current.shell_style || '{}';
        const upd = db
          .prepare(
            'UPDATE lab_layouts SET revision = revision + 1, theme_id = ?, placements = ?, shell_style = ?, updated_at = ? WHERE student_id = ? AND revision = ?'
          )
          .run(theme_id, JSON.stringify(normalized), nextShellStyle, now, auth.user.id, revision);

        if (Number(upd.changes) !== 1) {
          throw new ApiError(409, 'REVISION_CONFLICT');
        }

        return { status: 200, body: { revision: revision + 1 } };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });

  fastify.put('/me/avatar', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    assertAllowedFields(req.body, ['avatar_rev', 'avatar']);
    const { avatar_rev, avatar } = req.body;
    if (!Number.isInteger(avatar_rev) || avatar_rev < 0) {
      throw new ApiError(400, 'INVALID_AVATAR_REV');
    }

    const key = req.headers['idempotency-key'];

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body },
      (db) => {
        const stu = db.prepare('SELECT avatar_rev FROM students WHERE id = ?').get(auth.user.id);
        if (stu.avatar_rev !== avatar_rev) {
          throw new ApiError(409, 'REVISION_CONFLICT', { avatar_rev: stu.avatar_rev });
        }
        const cleaned = validateAvatarSlots(db, auth.user.id, avatar);
        const upd = db
          .prepare('UPDATE students SET avatar = ?, avatar_rev = avatar_rev + 1 WHERE id = ? AND avatar_rev = ?')
          .run(JSON.stringify(cleaned), auth.user.id, avatar_rev);

        if (Number(upd.changes) !== 1) {
          throw new ApiError(409, 'REVISION_CONFLICT');
        }
        return { status: 200, body: { avatar_rev: avatar_rev + 1 } };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });
}
