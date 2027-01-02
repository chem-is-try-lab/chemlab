import { assertAllowedFields, authenticate } from '../http.js';
import { validateAvatarSlots, validateLabPlacements, validateShellStyle } from '../services/layout.js';
import { ApiError, creditStudent, runIdempotentTx } from '../services/transactions.js';
import { hkDay, hkShopDay } from '../services/clock.js';
import { ANIMAL_SKIN_BY_ID, getDailyShopAnimalIds } from '../../config/animalSkins.js';
import {
  APPARATUS_IDS,
  EXTRA_BENCH_TIERS,
  FREE_CLAIM_LIMIT,
  LIMITED_GIFT_ITEM_SET,
  ROOM_SIZE_BY_ID,
  ROOM_SHAPE_BY_ID,
  SHOP_COLOR_PACKS_BY_ID,
  SHOP_FLOOR_DESIGNS_BY_ID,
  SHOP_SPECIAL_FINISHES_BY_ID,
  SHOP_WALL_DESIGNS_BY_ID,
  STYLE_PACKAGE_SWITCH_PRICE,
  getRoomDimensions
} from '../../config/gameConfig.js';
import { STARTER_LABS_BY_ID } from '../../config/starterLabs.js';
import { ACTIVE_CATALOG_ID_SET, FLAGSHIP_ITEM_SET, VARIANT_THUMB_MAP } from '../catalog.js';
import { getPlacementObb, obbBounds, obbIntersects } from '../../client/src/pathing.js';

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
        thumbUrl: VARIANT_THUMB_MAP.get(v.variant_id) || null,
        variantMaterialOverrides: JSON.parse(v.overrides)
      });
    }

    return {
      items: items
        .filter((i) => ACTIVE_CATALOG_ID_SET.has(i.item_id))
        .map((i) => ({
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
          limitedOnly: LIMITED_GIFT_ITEM_SET.has(i.item_id),
          flagship: FLAGSHIP_ITEM_SET.has(i.item_id),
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
        if (stu.free_items_claimed >= FREE_CLAIM_LIMIT) {
          throw new ApiError(409, 'FREE_LIMIT', { claimed: stu.free_items_claimed });
        }

        const alreadyClaimedFree = db
          .prepare("SELECT 1 FROM inventory WHERE student_id = ? AND item_id = ? AND source = 'free'")
          .get(auth.user.id, item_id);
        if (alreadyClaimedFree) {
          throw new ApiError(409, 'ALREADY_CLAIMED_FREE');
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
            throw new ApiError(409, 'FREE_LIMIT', { claimed: FREE_CLAIM_LIMIT });
          }
          if (String(err.message).includes('UNIQUE')) {
            throw new ApiError(409, 'ALREADY_CLAIMED_FREE');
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

        if (!cat || cat.price <= 0 || cat.kind === 'starter') {
          throw new ApiError(422, 'INVALID_CATALOG_ITEM');
        }
        if (LIMITED_GIFT_ITEM_SET.has(cat.item_id)) {
          throw new ApiError(403, 'LIMITED_GIFT_ONLY');
        }

        const isTeacher = auth.user.role === 'teacher';
        const stu = db.prepare('SELECT level, tokens FROM students WHERE id = ?').get(auth.user.id);
        let requiredLevel = isTeacher ? 1 : cat.min_level;
        let actualPrice = isTeacher ? 0 : cat.price;

        if (cat.item_id === 'bench_extra') {
          const ownedExtra = db
            .prepare("SELECT COUNT(*) AS n FROM inventory WHERE student_id = ? AND item_id = 'bench_extra' AND used_at IS NULL")
            .get(auth.user.id).n;
          const tier = EXTRA_BENCH_TIERS.find((t) => t.slot === ownedExtra + 2);
          if (!tier) {
            throw new ApiError(409, 'BENCH_LIMIT_EXCEEDED', { maxBenches: 5 });
          }
          if (!isTeacher) {
            requiredLevel = tier.min_level;
            actualPrice = tier.price;
          }
        }

        if (!isTeacher && stu.level < requiredLevel) {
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

        if (actualPrice > 0) {
          const upd = db
            .prepare('UPDATE students SET tokens = tokens - ? WHERE id = ? AND level >= ? AND tokens >= ?')
            .run(actualPrice, auth.user.id, requiredLevel, actualPrice);
          if (Number(upd.changes) !== 1) {
            throw new ApiError(409, 'INSUFFICIENT_TOKENS');
          }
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

        const prevShell = JSON.parse(current.shell_style || '{}');
        const unlockedSizes = [...new Set(['standard', ...(prevShell.unlockedSizes || [])])];
        const unlockedShapes = [...new Set(['square', ...(prevShell.unlockedShapes || [])])];
        const unlockedWallDesigns = [...new Set(prevShell.unlockedWallDesigns || [])];
        const unlockedFloorDesigns = [...new Set(prevShell.unlockedFloorDesigns || [])];
        const unlockedColorPacks = [...new Set(prevShell.unlockedColorPacks || [])];
        const unlockedStyles = [...new Set(prevShell.unlockedStyles || [])];
        const unlockedFinishes = [...new Set(prevShell.unlockedFinishes || [])];

        let mergedShell = prevShell;
        if (shell_style !== undefined) {
          const cleanShell = validateShellStyle(shell_style);
          if (auth.user.role === 'teacher' && cleanShell.starterStyle !== undefined && cleanShell.starterStyle !== 'school_lab') {
            throw new ApiError(403, 'TEACHER_LAB_LOCKED');
          }
          if (
            prevShell.styleChosen === true &&
            cleanShell.starterStyle !== undefined &&
            cleanShell.starterStyle !== (prevShell.starterStyle || 'classic')
          ) {
            throw new ApiError(409, 'STYLE_SWITCH_REQUIRES_UPGRADE', { price: STYLE_PACKAGE_SWITCH_PRICE });
          }
          if (cleanShell.starterStyle === 'school_lab' && auth.user.role !== 'teacher') {
            throw new ApiError(403, 'TEACHER_ONLY');
          }
          const reqSize = cleanShell.roomSize ?? prevShell.roomSize ?? 'standard';
          const reqShape = cleanShell.roomShape ?? prevShell.roomShape ?? 'square';
          if (!unlockedSizes.includes(reqSize)) {
            throw new ApiError(409, 'UPGRADE_REQUIRED', { type: 'room_size', value: reqSize });
          }
          if (!unlockedShapes.includes(reqShape)) {
            throw new ApiError(409, 'UPGRADE_REQUIRED', { type: 'room_shape', value: reqShape });
          }
          mergedShell = {
            ...prevShell,
            ...cleanShell,
            roomSize: reqSize,
            roomShape: reqShape,
            unlockedSizes,
            unlockedShapes,
            unlockedWallDesigns,
            unlockedFloorDesigns,
            unlockedColorPacks,
            unlockedStyles,
            unlockedFinishes
          };
        }

        const normalized = validateLabPlacements(db, auth.user.id, {
          theme_id,
          placements,
          shell_style: mergedShell
        });
        const upd = db
          .prepare(
            'UPDATE lab_layouts SET revision = revision + 1, theme_id = ?, placements = ?, shell_style = ?, updated_at = ? WHERE student_id = ? AND revision = ?'
          )
          .run(theme_id, JSON.stringify(normalized), JSON.stringify(mergedShell), now, auth.user.id, revision);

        if (Number(upd.changes) !== 1) {
          throw new ApiError(409, 'REVISION_CONFLICT');
        }

        return { status: 200, body: { revision: revision + 1, shell_style: mergedShell } };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });

  fastify.post('/me/room-upgrade', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    assertAllowedFields(req.body, ['type', 'value', 'benchVariantId', 'cupboardVariantId', 'stoolVariantId']);
    const { type, value, benchVariantId, cupboardVariantId, stoolVariantId } = req.body;
    if (typeof type !== 'string' || typeof value !== 'string') {
      throw new ApiError(400, 'INVALID_UPGRADE');
    }

    const key = req.headers['idempotency-key'];
    const now = fastify.now();

    const clampPlacementsToRoom = (rawList, gridW, gridD) => {
      const list = rawList.map((p) => ({ ...p }));
      const entranceObb = getPlacementObb({ x: gridW - 1, z: gridD - 1, w: 1, d: 1, rotation: 0 });
      const placedObbs = [];
      const floorById = new Map();
      const round2 = (v) => Math.round(v * 100) / 100;

      for (const p of list) {
        if (p.layer === 'surface' || p.layer === 'wall') continue;
        const w = Number(p.w) || 1;
        const d = Number(p.d) || 1;
        let x = round2(Math.max(0.08, Math.min(gridW - w - 0.08, Number(p.x) || 0)));
        let z = round2(Math.max(0.08, Math.min(gridD - d - 0.08, Number(p.z) || 0)));
        let candidate = { ...p, x, z };
        let obb = getPlacementObb(candidate);
        let conflict = obbIntersects(obb, entranceObb) || placedObbs.some((o) => obbIntersects(obb, o));
        if (conflict) {
          outer: for (let gz = 0.2; gz <= gridD - d - 0.1; gz += 0.6) {
            for (let gx = 0.2; gx <= gridW - w - 0.1; gx += 0.6) {
              const rx = round2(gx);
              const rz = round2(gz);
              const testObb = getPlacementObb({ ...p, x: rx, z: rz });
              const b = obbBounds(testObb);
              if (b.minX < 0 || b.maxX > gridW || b.minZ < 0 || b.maxZ > gridD) continue;
              if (obbIntersects(testObb, entranceObb)) continue;
              if (placedObbs.some((o) => obbIntersects(testObb, o))) continue;
              x = rx;
              z = rz;
              obb = testObb;
              break outer;
            }
          }
        }
        p.x = x;
        p.z = z;
        placedObbs.push(obb);
        floorById.set(p.id, p);
      }
      for (const p of list) {
        if (p.layer === 'surface' && floorById.has(p.hostId)) {
          const host = floorById.get(p.hostId);
          p.x = host.x;
          p.z = host.z;
        }
      }
      return list;
    };

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body },
      (db) => {
        const stu = db.prepare('SELECT level, tokens FROM students WHERE id = ?').get(auth.user.id);
        const layout = db.prepare('SELECT revision, theme_id, placements, shell_style FROM lab_layouts WHERE student_id = ?').get(auth.user.id);
        if (!layout) throw new ApiError(404, 'LAB_NOT_FOUND');
        const prevShell = JSON.parse(layout.shell_style || '{}');
        let nextShell = {
          ...prevShell,
          unlockedSizes: [...new Set(['standard', ...(prevShell.unlockedSizes || [])])],
          unlockedShapes: [...new Set(['square', ...(prevShell.unlockedShapes || [])])],
          unlockedWallDesigns: [...new Set(prevShell.unlockedWallDesigns || [])],
          unlockedFloorDesigns: [...new Set(prevShell.unlockedFloorDesigns || [])],
          unlockedColorPacks: [...new Set(prevShell.unlockedColorPacks || [])],
          unlockedStyles: [...new Set(prevShell.unlockedStyles || [])],
          unlockedFinishes: [...new Set(prevShell.unlockedFinishes || [])]
        };
        let nextPlacements = JSON.parse(layout.placements || '[]');
        let nextThemeId = layout.theme_id;
        let price = 0;

        if (type === 'style_package') {
          if (auth.user.role === 'teacher' && value !== 'school_lab') {
            throw new ApiError(403, 'TEACHER_LAB_LOCKED');
          }
          let st = STARTER_LABS_BY_ID.get(value);
          if (value === 'school_lab') {
            if (auth.user.role !== 'teacher') throw new ApiError(403, 'TEACHER_ONLY');
            st = {
              id: 'school_lab',
              shell_style: {
                starterStyle: 'school_lab',
                wallStyle: 'school_tile',
                wallColor: 'sage',
                floorStyle: 'epoxy_lab',
                floorColor: 'slate',
                wallArt: 'periodic_classic',
                rugStyle: 'none'
              }
            };
          }
          if (!st) throw new ApiError(422, 'INVALID_SHELL_STYLE');
          const alreadyChosen = prevShell.styleChosen === true;
          const isSame = (prevShell.starterStyle || 'classic') === value;
          const needsUnlock = Boolean(st.shopOnly) && !nextShell.unlockedStyles.includes(value);

          if (needsUnlock) {
            if (stu.level < (st.min_level || 1)) {
              throw new ApiError(409, 'LEVEL_TOO_LOW', { min_level: st.min_level || 1 });
            }
            price = st.price || STYLE_PACKAGE_SWITCH_PRICE;
            const updTok = db.prepare('UPDATE students SET tokens = tokens - ? WHERE id = ? AND tokens >= ?').run(price, auth.user.id, price);
            if (Number(updTok.changes) !== 1) throw new ApiError(409, 'INSUFFICIENT_TOKENS');
            db.prepare('INSERT INTO ledger(student_id, event, dt, dx, created_at) VALUES(?, ?, ?, 0, ?)')
              .run(auth.user.id, `style_unlock:${value}:${now}:${key}`, -price, now);
            nextShell.unlockedStyles.push(value);
          } else if (alreadyChosen && !isSame) {
            price = STYLE_PACKAGE_SWITCH_PRICE;
            const updTok = db.prepare('UPDATE students SET tokens = tokens - ? WHERE id = ? AND tokens >= ?').run(price, auth.user.id, price);
            if (Number(updTok.changes) !== 1) throw new ApiError(409, 'INSUFFICIENT_TOKENS');
            db.prepare('INSERT INTO ledger(student_id, event, dt, dx, created_at) VALUES(?, ?, ?, 0, ?)')
              .run(auth.user.id, `style_pkg:${value}:${now}:${key}`, -price, now);
          }

          // Allow picking starter Bench & Cupboard variant styles at game start (or when switching packages)
          const applyStarterVariant = (itemId, reqVarId) => {
            if (!reqVarId || typeof reqVarId !== 'string') return;
            const okVar = db.prepare('SELECT variant_id FROM item_variants WHERE item_id = ? AND variant_id = ?').get(itemId, reqVarId);
            if (!okVar) return;
            const seedInv = db.prepare("SELECT id FROM inventory WHERE student_id = ? AND item_id = ? ORDER BY id ASC LIMIT 1").get(auth.user.id, itemId);
            if (seedInv) {
              db.prepare('UPDATE inventory SET variant_id = ? WHERE id = ?').run(reqVarId, seedInv.id);
              for (const p of nextPlacements) {
                if (p.id === seedInv.id || (p.item_id === itemId && (!p.layer || p.layer === 'floor'))) {
                  p.variant_id = reqVarId;
                  break;
                }
              }
            }
          };
          const chosenBenchVar = benchVariantId || st.defaultBenchVariant;
          const benchToStool = {
            bench_1: 'stool_1',
            bench_2: 'stool_2',
            bench_3: 'stool_3',
            bench_4: 'stool_4',
            bench_5: 'stool_4'
          };
          applyStarterVariant('bench', chosenBenchVar);
          applyStarterVariant('stool', stoolVariantId || benchToStool[chosenBenchVar] || 'stool_1');
          applyStarterVariant('cupboard', cupboardVariantId || st.defaultCupboardVariant);
          if (st.defaultTapVariant) applyStarterVariant('tap', st.defaultTapVariant);

          const applyStarterPose = (itemId, pose) => {
            if (!pose || !Number.isFinite(pose.x) || !Number.isFinite(pose.z)) return;
            const target = nextPlacements.find((p) => p.item_id === itemId && (!p.layer || p.layer === 'floor'));
            if (!target) return;
            const nextRot = Number.isInteger(pose.rotation) ? pose.rotation : target.rotation;
            const swapped = (target.rotation === 90 || target.rotation === 270) !== (nextRot === 90 || nextRot === 270);
            const nextW = swapped ? target.d : target.w;
            const nextD = swapped ? target.w : target.d;
            const cand = { ...target, x: pose.x, z: pose.z, rotation: nextRot, w: nextW, d: nextD };
            const candObb = getPlacementObb(cand);
            const others = nextPlacements.filter((p) => p.id !== target.id && (!p.layer || p.layer === 'floor'));
            if (others.some((o) => obbIntersects(candObb, getPlacementObb(o)))) return;
            target.x = cand.x;
            target.z = cand.z;
            target.rotation = cand.rotation;
            target.w = cand.w;
            target.d = cand.d;
          };
          if (auth.user.role !== 'teacher') {
            applyStarterPose('bench', st.benchPose);
            applyStarterPose('stool', st.stoolPose);
            applyStarterPose('tap', st.tapPose);
            applyStarterPose('cupboard', st.cupboardPose);
          }

          nextShell = {
            ...nextShell,
            ...st.shell_style,
            wallColor: st.shell_style.wallColor ?? (value === 'school_lab' ? 'sage' : null),
            floorColor: st.shell_style.floorColor ?? (value === 'school_lab' ? 'slate' : null),
            rugColor: st.shell_style.rugColor ?? null,
            backdropPose: null,
            rugPose: null,
            propPoses: null,
            starterStyle: value,
            styleChosen: true
          };
          nextThemeId = null;
        } else if (type === 'special_finish') {
          const def = SHOP_SPECIAL_FINISHES_BY_ID.get(value);
          if (!def) throw new ApiError(422, 'INVALID_SHELL_STYLE');
          const isTeacher = auth.user.role === 'teacher';
          if (!nextShell.unlockedFinishes.includes(value)) {
            if (!isTeacher && stu.level < def.min_level) throw new ApiError(409, 'LEVEL_TOO_LOW', { min_level: def.min_level });
            price = isTeacher ? 0 : def.price;
            if (price > 0) {
              const updTok = db.prepare('UPDATE students SET tokens = tokens - ? WHERE id = ? AND tokens >= ?').run(price, auth.user.id, price);
              if (Number(updTok.changes) !== 1) throw new ApiError(409, 'INSUFFICIENT_TOKENS');
              db.prepare('INSERT INTO ledger(student_id, event, dt, dx, created_at) VALUES(?, ?, ?, 0, ?)')
                .run(auth.user.id, `special_finish:${value}`, -price, now);
            }
            nextShell.unlockedFinishes.push(value);
          }
        } else if (type === 'wall_design') {
          const def = SHOP_WALL_DESIGNS_BY_ID.get(value);
          if (!def) throw new ApiError(422, 'INVALID_SHELL_STYLE');
          const isTeacher = auth.user.role === 'teacher';
          if (!nextShell.unlockedWallDesigns.includes(value)) {
            if (!isTeacher && stu.level < def.min_level) throw new ApiError(409, 'LEVEL_TOO_LOW', { min_level: def.min_level });
            price = isTeacher ? 0 : def.price;
            if (price > 0) {
              const updTok = db.prepare('UPDATE students SET tokens = tokens - ? WHERE id = ? AND tokens >= ?').run(price, auth.user.id, price);
              if (Number(updTok.changes) !== 1) throw new ApiError(409, 'INSUFFICIENT_TOKENS');
              db.prepare('INSERT INTO ledger(student_id, event, dt, dx, created_at) VALUES(?, ?, ?, 0, ?)')
                .run(auth.user.id, `wall_design:${value}`, -price, now);
            }
            nextShell.unlockedWallDesigns.push(value);
          }
          nextShell.wallStyle = value;
          nextThemeId = null;
        } else if (type === 'floor_design') {
          const def = SHOP_FLOOR_DESIGNS_BY_ID.get(value);
          if (!def) throw new ApiError(422, 'INVALID_SHELL_STYLE');
          const isTeacher = auth.user.role === 'teacher';
          if (!nextShell.unlockedFloorDesigns.includes(value)) {
            if (!isTeacher && stu.level < def.min_level) throw new ApiError(409, 'LEVEL_TOO_LOW', { min_level: def.min_level });
            price = isTeacher ? 0 : def.price;
            if (price > 0) {
              const updTok = db.prepare('UPDATE students SET tokens = tokens - ? WHERE id = ? AND tokens >= ?').run(price, auth.user.id, price);
              if (Number(updTok.changes) !== 1) throw new ApiError(409, 'INSUFFICIENT_TOKENS');
              db.prepare('INSERT INTO ledger(student_id, event, dt, dx, created_at) VALUES(?, ?, ?, 0, ?)')
                .run(auth.user.id, `floor_design:${value}`, -price, now);
            }
            nextShell.unlockedFloorDesigns.push(value);
          }
          nextShell.floorStyle = value;
          nextThemeId = null;
        } else if (type === 'color_pack') {
          const def = SHOP_COLOR_PACKS_BY_ID.get(value);
          if (!def) throw new ApiError(422, 'INVALID_SHELL_STYLE');
          const isTeacher = auth.user.role === 'teacher';
          if (!nextShell.unlockedColorPacks.includes(value)) {
            if (!isTeacher && stu.level < def.min_level) throw new ApiError(409, 'LEVEL_TOO_LOW', { min_level: def.min_level });
            price = isTeacher ? 0 : def.price;
            if (price > 0) {
              const updTok = db.prepare('UPDATE students SET tokens = tokens - ? WHERE id = ? AND tokens >= ?').run(price, auth.user.id, price);
              if (Number(updTok.changes) !== 1) throw new ApiError(409, 'INSUFFICIENT_TOKENS');
              db.prepare('INSERT INTO ledger(student_id, event, dt, dx, created_at) VALUES(?, ?, ?, 0, ?)')
                .run(auth.user.id, `color_pack:${value}`, -price, now);
            }
            nextShell.unlockedColorPacks.push(value);
          }
          nextShell.wallColor = def.wallColor;
          nextShell.floorColor = def.floorColor;
          nextShell.rugColor = def.rugColor;
          nextThemeId = null;
        } else if (type === 'room_size') {
          const tier = ROOM_SIZE_BY_ID.get(value);
          if (!tier) throw new ApiError(422, 'INVALID_SHELL_STYLE');
          const isTeacher = auth.user.role === 'teacher';
          if (!nextShell.unlockedSizes.includes(value)) {
            if (!isTeacher && stu.level < tier.min_level) throw new ApiError(409, 'LEVEL_TOO_LOW', { min_level: tier.min_level });
            price = isTeacher ? 0 : tier.price;
            if (price > 0) {
              const updTok = db.prepare('UPDATE students SET tokens = tokens - ? WHERE id = ? AND tokens >= ?').run(price, auth.user.id, price);
              if (Number(updTok.changes) !== 1) throw new ApiError(409, 'INSUFFICIENT_TOKENS');
              db.prepare('INSERT INTO ledger(student_id, event, dt, dx, created_at) VALUES(?, ?, ?, 0, ?)')
                .run(auth.user.id, `room_size:${value}`, -price, now);
            }
            nextShell.unlockedSizes.push(value);
          }
          nextShell.roomSize = value;
          const { gridW, gridD } = getRoomDimensions(nextShell);
          nextPlacements = clampPlacementsToRoom(nextPlacements, gridW, gridD);
          if (nextShell.backdropPose) {
            nextShell.backdropPose = {
              ...nextShell.backdropPose,
              x: Math.round(Math.max(0.5, Math.min(gridW - 0.5, nextShell.backdropPose.x)) * 100) / 100,
              z: Math.round(Math.max(0.5, Math.min(gridD - 0.5, nextShell.backdropPose.z)) * 100) / 100
            };
          }
          if (nextShell.rugPose) {
            nextShell.rugPose = {
              ...nextShell.rugPose,
              x: Math.round(Math.max(0.5, Math.min(gridW - 0.5, nextShell.rugPose.x)) * 100) / 100,
              z: Math.round(Math.max(0.5, Math.min(gridD - 0.5, nextShell.rugPose.z)) * 100) / 100
            };
          }
          if (nextShell.propPoses && typeof nextShell.propPoses === 'object') {
            const clamped = {};
            for (const [pid, pp] of Object.entries(nextShell.propPoses)) {
              clamped[pid] = pp ? {
                ...pp,
                x: Math.round(Math.max(0.5, Math.min(gridW - 0.5, pp.x)) * 100) / 100,
                z: Math.round(Math.max(0.5, Math.min(gridD - 0.5, pp.z)) * 100) / 100
              } : null;
            }
            nextShell.propPoses = clamped;
          }
        } else if (type === 'room_shape') {
          const opt = ROOM_SHAPE_BY_ID.get(value);
          if (!opt) throw new ApiError(422, 'INVALID_SHELL_STYLE');
          const isTeacher = auth.user.role === 'teacher';
          if (!nextShell.unlockedShapes.includes(value)) {
            if (!isTeacher && stu.level < opt.min_level) throw new ApiError(409, 'LEVEL_TOO_LOW', { min_level: opt.min_level });
            price = isTeacher ? 0 : opt.price;
            if (price > 0) {
              const updTok = db.prepare('UPDATE students SET tokens = tokens - ? WHERE id = ? AND tokens >= ?').run(price, auth.user.id, price);
              if (Number(updTok.changes) !== 1) throw new ApiError(409, 'INSUFFICIENT_TOKENS');
              db.prepare('INSERT INTO ledger(student_id, event, dt, dx, created_at) VALUES(?, ?, ?, 0, ?)')
                .run(auth.user.id, `room_shape:${value}`, -price, now);
            }
            nextShell.unlockedShapes.push(value);
          }
          nextShell.roomShape = value;
          const { gridW, gridD } = getRoomDimensions(nextShell);
          nextPlacements = clampPlacementsToRoom(nextPlacements, gridW, gridD);
          if (nextShell.backdropPose) {
            nextShell.backdropPose = {
              ...nextShell.backdropPose,
              x: Math.round(Math.max(0.5, Math.min(gridW - 0.5, nextShell.backdropPose.x)) * 100) / 100,
              z: Math.round(Math.max(0.5, Math.min(gridD - 0.5, nextShell.backdropPose.z)) * 100) / 100
            };
          }
          if (nextShell.rugPose) {
            nextShell.rugPose = {
              ...nextShell.rugPose,
              x: Math.round(Math.max(0.5, Math.min(gridW - 0.5, nextShell.rugPose.x)) * 100) / 100,
              z: Math.round(Math.max(0.5, Math.min(gridD - 0.5, nextShell.rugPose.z)) * 100) / 100
            };
          }
          if (nextShell.propPoses && typeof nextShell.propPoses === 'object') {
            const clamped = {};
            for (const [pid, pp] of Object.entries(nextShell.propPoses)) {
              clamped[pid] = pp ? {
                ...pp,
                x: Math.round(Math.max(0.5, Math.min(gridW - 0.5, pp.x)) * 100) / 100,
                z: Math.round(Math.max(0.5, Math.min(gridD - 0.5, pp.z)) * 100) / 100
              } : null;
            }
            nextShell.propPoses = clamped;
          }
        } else {
          throw new ApiError(400, 'INVALID_UPGRADE_TYPE');
        }

        const nextRev = layout.revision + 1;
        db.prepare(
          'UPDATE lab_layouts SET revision = ?, theme_id = ?, placements = ?, shell_style = ?, updated_at = ? WHERE student_id = ?'
        ).run(nextRev, nextThemeId, JSON.stringify(nextPlacements), JSON.stringify(nextShell), now, auth.user.id);

        const after = db.prepare('SELECT tokens FROM students WHERE id = ?').get(auth.user.id);
        return {
          status: 200,
          body: {
            revision: nextRev,
            shell_style: nextShell,
            placements: nextPlacements,
            theme_id: nextThemeId,
            price,
            tokens: after.tokens
          }
        };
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

  fastify.post('/me/animal-skins/buy', async (req, reply) => {
    const auth = authenticate(fastify.db, req);
    if (auth.user.role === 'teacher') {
      throw new ApiError(409, 'ALREADY_OWNED');
    }
    assertAllowedFields(req.body, ['skinId']);
    const skinId = typeof req.body?.skinId === 'string' ? req.body.skinId.trim() : '';
    const skin = ANIMAL_SKIN_BY_ID.get(skinId);
    if (!skin) {
      throw new ApiError(422, 'INVALID_ANIMAL_SKIN');
    }

    const key = req.headers['idempotency-key'];
    const now = fastify.now();

    const outcome = runIdempotentTx(
      fastify.db,
      { studentId: auth.user.id, key, method: req.method, path: req.url, body: req.body },
      (db) => {
        const stu = db.prepare('SELECT level, tokens FROM students WHERE id = ?').get(auth.user.id);
        const ownedRows = db
          .prepare('SELECT skin_id, source, acquired_at FROM student_animal_skins WHERE student_id = ?')
          .all(auth.user.id);
        const ownedSet = new Set(ownedRows.map((r) => r.skin_id));

        if (ownedSet.has(skinId)) {
          throw new ApiError(409, 'ALREADY_OWNED');
        }
        if (skin.tier === 'top') {
          if (stu.level < skin.min_level) {
            throw new ApiError(403, 'LEVEL_TOO_LOW', { min_level: skin.min_level });
          }
        } else {
          const todayShopDay = hkShopDay(now);
          const boughtTodayRow = ownedRows.find(
            (r) =>
              r.source === 'shop' &&
              hkShopDay(r.acquired_at) === todayShopDay &&
              ANIMAL_SKIN_BY_ID.get(r.skin_id)?.tier !== 'top'
          );
          if (boughtTodayRow) {
            throw new ApiError(409, 'DAILY_SPECIAL_LIMIT_REACHED');
          }
          const dailyPicks = getDailyShopAnimalIds(auth.user.id, todayShopDay, ownedSet);
          if (!dailyPicks.includes(skinId)) {
            throw new ApiError(403, 'NOT_IN_SHOP');
          }
        }

        const balance = creditStudent(db, auth.user.id, `buy_animal_skin:${skinId}:${now}`, -skin.price, 0, now);
        db.prepare(
          "INSERT INTO student_animal_skins(student_id, skin_id, acquired_at, source) VALUES(?, ?, ?, 'shop')"
        ).run(auth.user.id, skinId, now);

        const nextOwned = db
          .prepare('SELECT skin_id FROM student_animal_skins WHERE student_id = ? ORDER BY acquired_at ASC, skin_id ASC')
          .all(auth.user.id)
          .map((r) => r.skin_id);

        return {
          status: 200,
          body: {
            ok: true,
            skinId,
            ownedAnimalSkins: nextOwned,
            balance
          }
        };
      }
    );

    return reply.code(outcome.status).send(outcome.body);
  });
}
