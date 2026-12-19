import { assertAllowedFields } from '../http.js';
import { ApiError } from './transactions.js';
import { getPlacementObb, obbBounds, obbIntersects, pointInsideObb } from '../../client/src/pathing.js';
import { getMaxBenchesForLevel, getRoomDimensions, ROOM_SIZE_BY_ID, ROOM_SHAPE_BY_ID } from '../../config/gameConfig.js';

export const GRID_SIZE = 10;
export const ENTRANCE_CELL = [9, 9];

const VALID_AVATAR_SLOTS = new Set(['Head', 'Face', 'Body', 'Back']);
const VALID_HAIR_STYLES = new Set(['bob', 'ponytail', 'bun', 'wavy', 'pigtails', 'braid']);
const VALID_HAIR_COLORS = new Set(['chestnut', 'espresso', 'honey', 'matcha', 'berry', 'slate', 'sakura', 'lavender']);
const VALID_COAT_STYLES = new Set(['classic', 'ribbon', 'cardigan', 'blazer']);
const VALID_COAT_COLORS = new Set(['ivory_mint', 'blush_sakura', 'lavender_mist', 'sky_sailor', 'butter_honey', 'sage_botanic', 'berry_velvet', 'navy_academy']);

export const VALID_STARTER_STYLES = new Set(['classic', 'greenhouse', 'cleanroom', 'apothecary', 'observatory', 'marine']);
export const VALID_WALL_STYLES = new Set(['cream_plaster', 'mint_tile', 'vintage_brick', 'starry_navy']);
export const VALID_FLOOR_STYLES = new Set(['warm_oak', 'checkered_tile', 'beige_stone', 'terrazzo']);
export const VALID_WALL_ARTS = new Set(['periodic_classic', 'neon_molecules', 'botanical_lab', 'dse_formulas']);
export const VALID_RUG_STYLES = new Set(['sage_oval', 'peach_woven', 'sky_cloud', 'none']);

const SURFACE_HOST_ITEMS = new Set(['bench', 'bench_extra', 'titrate', 'f09', 'shelf', 'cabinet', 'sink']);
const VALID_WALL_SLOTS = new Set(['back_left', 'back_right', 'left_front']);

const ENTRANCE_OBB = getPlacementObb({ x: 9, z: 9, w: 1, d: 1, rotation: 0 });
const round2 = (v) => Math.round(v * 100) / 100;

/**
 * Validate custom room shell style selections (starter style, walls, floor, wall art, rug, room size & shape).
 */
export function validateShellStyle(style) {
  if (!style || typeof style !== 'object' || Array.isArray(style)) {
    throw new ApiError(422, 'INVALID_SHELL_STYLE');
  }
  assertAllowedFields(style, [
    'starterStyle', 'styleChosen', 'wallStyle', 'floorStyle', 'wallArt', 'rugStyle',
    'roomSize', 'roomShape', 'unlockedSizes', 'unlockedShapes'
  ]);
  const out = {};
  if (style.starterStyle !== undefined) {
    if (!VALID_STARTER_STYLES.has(style.starterStyle)) throw new ApiError(422, 'INVALID_SHELL_STYLE');
    out.starterStyle = style.starterStyle;
  }
  if (style.styleChosen !== undefined) {
    if (typeof style.styleChosen !== 'boolean') throw new ApiError(422, 'INVALID_SHELL_STYLE');
    out.styleChosen = style.styleChosen;
  }
  if (style.wallStyle !== undefined) {
    if (!VALID_WALL_STYLES.has(style.wallStyle)) throw new ApiError(422, 'INVALID_SHELL_STYLE');
    out.wallStyle = style.wallStyle;
  }
  if (style.floorStyle !== undefined) {
    if (!VALID_FLOOR_STYLES.has(style.floorStyle)) throw new ApiError(422, 'INVALID_SHELL_STYLE');
    out.floorStyle = style.floorStyle;
  }
  if (style.wallArt !== undefined) {
    if (!VALID_WALL_ARTS.has(style.wallArt)) throw new ApiError(422, 'INVALID_SHELL_STYLE');
    out.wallArt = style.wallArt;
  }
  if (style.rugStyle !== undefined) {
    if (!VALID_RUG_STYLES.has(style.rugStyle)) throw new ApiError(422, 'INVALID_SHELL_STYLE');
    out.rugStyle = style.rugStyle;
  }
  if (style.roomSize !== undefined) {
    if (!ROOM_SIZE_BY_ID.has(style.roomSize)) throw new ApiError(422, 'INVALID_SHELL_STYLE');
    out.roomSize = style.roomSize;
  }
  if (style.roomShape !== undefined) {
    if (!ROOM_SHAPE_BY_ID.has(style.roomShape)) throw new ApiError(422, 'INVALID_SHELL_STYLE');
    out.roomShape = style.roomShape;
  }
  if (style.unlockedSizes !== undefined) {
    if (!Array.isArray(style.unlockedSizes) || !style.unlockedSizes.every((id) => ROOM_SIZE_BY_ID.has(id))) {
      throw new ApiError(422, 'INVALID_SHELL_STYLE');
    }
    out.unlockedSizes = [...new Set(style.unlockedSizes)];
  }
  if (style.unlockedShapes !== undefined) {
    if (!Array.isArray(style.unlockedShapes) || !style.unlockedShapes.every((id) => ROOM_SHAPE_BY_ID.has(id))) {
      throw new ApiError(422, 'INVALID_SHELL_STYLE');
    }
    out.unlockedShapes = [...new Set(style.unlockedShapes)];
  }
  return out;
}

/**
 * Count 4-connected unoccupied cells reachable from entrance (gridW-1, gridD-1) via BFS.
 */
export function countReachableFromEntrance(occupiedMask, gridW = GRID_SIZE, gridD = gridW) {
  const entranceIdx = gridW * gridD - 1;
  const entranceBit = 1n << BigInt(entranceIdx);
  if ((occupiedMask & entranceBit) !== 0n) return 0;

  let visited = entranceBit;
  const queue = [[gridW - 1, gridD - 1]];
  let count = 0;

  while (queue.length > 0) {
    const [cx, cz] = queue.shift();
    count++;
    for (const [nx, nz] of [[cx + 1, cz], [cx - 1, cz], [cx, cz + 1], [cx, cz - 1]]) {
      if (nx < 0 || nx >= gridW || nz < 0 || nz >= gridD) continue;
      const bit = 1n << BigInt(nz * gridW + nx);
      if ((occupiedMask & bit) !== 0n || (visited & bit) !== 0n) continue;
      visited |= bit;
      queue.push([nx, nz]);
    }
  }
  return count;
}

/**
 * Validate entire lab layout (theme ownership, furniture ownership, rectangular gridW×gridD collisions,
 * wall constraint for heightTier H, surface/wall layers, entrance freedom, and >=6 reachable cells).
 */
export function validateLabPlacements(db, studentId, { theme_id, placements, shell_style = null }) {
  const { gridW, gridD } = getRoomDimensions(shell_style || {});
  const entranceObb = getPlacementObb({ x: gridW - 1, z: gridD - 1, w: 1, d: 1, rotation: 0 });
  if (theme_id !== null) {
    if (!Number.isInteger(theme_id) || theme_id < 1) {
      throw new ApiError(422, 'INVALID_THEME');
    }
    const themeInv = db
      .prepare(
        `SELECT i.id FROM inventory i
         JOIN catalog_items c ON c.item_id = i.item_id
         WHERE i.id = ? AND i.student_id = ? AND i.used_at IS NULL AND c.kind = 'theme'`
      )
      .get(theme_id, studentId);
    if (!themeInv) throw new ApiError(422, 'INVALID_THEME');
  }

  if (!Array.isArray(placements)) {
    throw new ApiError(400, 'INVALID_PLACEMENTS');
  }

  const invStmt = db.prepare(
    `SELECT i.id, i.item_id, i.variant_id, c.kind, c.w, c.d, c.height_tier
     FROM inventory i
     JOIN catalog_items c ON c.item_id = i.item_id
     WHERE i.id = ? AND i.student_id = ? AND i.used_at IS NULL`
  );

  const seenIds = new Set();
  const parsedItems = [];

  for (const p of placements) {
    assertAllowedFields(p, ['id', 'item_id', 'variant_id', 'x', 'z', 'rotation', 'w', 'd', 'layer', 'hostId', 'wallSlot']);
    if (!Number.isInteger(p.id) || p.id < 1) throw new ApiError(422, 'INVALID_PLACEMENT_ID');
    if (seenIds.has(p.id)) throw new ApiError(422, 'DUPLICATE_PLACEMENT_ID');
    seenIds.add(p.id);

    const inv = invStmt.get(p.id, studentId);
    if (!inv || (inv.kind !== 'starter' && inv.kind !== 'furniture')) {
      throw new ApiError(422, 'INVALID_PLACEMENT_ITEM');
    }
    if (p.item_id !== inv.item_id || p.variant_id !== inv.variant_id) {
      throw new ApiError(422, 'ITEM_VARIANT_MISMATCH');
    }

    const layer = p.layer ?? 'floor';
    if (!['floor', 'surface', 'wall'].includes(layer)) {
      throw new ApiError(422, 'INVALID_LAYER');
    }
    parsedItems.push({ p, inv, layer });
  }

  const placedObbs = [];
  const floorById = new Map();
  const surfaceCounts = new Map();
  const usedWallSlots = new Set();
  const normalized = [];

  // Pass 1: Validate all continuous freeform floor placements with exact 2D OBB non-overlap
  for (const { p, inv, layer } of parsedItems) {
    if (layer !== 'floor') continue;
    if (typeof p.x !== 'number' || typeof p.z !== 'number' || !Number.isFinite(p.x) || !Number.isFinite(p.z)) {
      throw new ApiError(422, 'INVALID_COORDINATES');
    }
    if (!Number.isInteger(p.rotation) || p.rotation < 0 || p.rotation >= 360) {
      throw new ApiError(422, 'INVALID_ROTATION');
    }

    const rotated90 = p.rotation === 90 || p.rotation === 270;
    const w = rotated90 ? inv.d : inv.w;
    const d = rotated90 ? inv.w : inv.d;

    if ((p.w !== undefined && p.w !== w) || (p.d !== undefined && p.d !== d)) {
      throw new ApiError(422, 'INVALID_FOOTPRINT');
    }

    const px = round2(p.x);
    const pz = round2(p.z);
    if (px < -0.5 || px > gridW + 0.5 || pz < -0.5 || pz > gridD + 0.5) {
      throw new ApiError(422, 'OUT_OF_BOUNDS');
    }

    const obb = getPlacementObb({ x: px, z: pz, w, d, rotation: p.rotation });
    const bounds = obbBounds(obb);
    if (bounds.minX < 0 || bounds.maxX > gridW || bounds.minZ < 0 || bounds.maxZ > gridD) {
      throw new ApiError(422, 'OUT_OF_BOUNDS');
    }
    if (inv.height_tier === 'H' && bounds.minX > 0.45 && bounds.minZ > 0.45 && bounds.maxX < gridW - 0.45) {
      throw new ApiError(422, 'HIGH_ITEM_NOT_ON_WALL');
    }
    if (obbIntersects(obb, entranceObb)) {
      throw new ApiError(422, 'ENTRANCE_BLOCKED');
    }
    for (const existing of placedObbs) {
      if (obbIntersects(obb, existing)) {
        throw new ApiError(422, 'TILE_COLLISION');
      }
    }
    placedObbs.push(obb);

    const entry = {
      id: inv.id,
      item_id: inv.item_id,
      variant_id: inv.variant_id,
      x: px,
      z: pz,
      rotation: p.rotation,
      w,
      d
    };
    floorById.set(inv.id, entry);
    normalized.push(entry);
  }

  // Pass 2: Validate surface & wall layer placements
  for (const { p, inv, layer } of parsedItems) {
    if (layer === 'floor') continue;
    if (layer === 'surface') {
      if (inv.w !== 1 || inv.d !== 1 || inv.height_tier === 'H') {
        throw new ApiError(422, 'ITEM_NOT_SURFACE_ELIGIBLE');
      }
      const host = floorById.get(p.hostId);
      if (!host || !SURFACE_HOST_ITEMS.has(host.item_id)) {
        throw new ApiError(422, 'INVALID_SURFACE_HOST');
      }
      const count = surfaceCounts.get(host.id) || 0;
      if (count >= 3) {
        throw new ApiError(422, 'SURFACE_FULL');
      }
      surfaceCounts.set(host.id, count + 1);
      normalized.push({
        id: inv.id,
        item_id: inv.item_id,
        variant_id: inv.variant_id,
        x: host.x,
        z: host.z,
        rotation: Number.isInteger(p.rotation) && p.rotation >= 0 && p.rotation < 360 ? p.rotation : 0,
        w: 1,
        d: 1,
        layer: 'surface',
        hostId: host.id
      });
    } else if (layer === 'wall') {
      if (!VALID_WALL_SLOTS.has(p.wallSlot) || usedWallSlots.has(p.wallSlot)) {
        throw new ApiError(422, 'WALL_SLOT_OCCUPIED');
      }
      usedWallSlots.add(p.wallSlot);
      normalized.push({
        id: inv.id,
        item_id: inv.item_id,
        variant_id: inv.variant_id,
        x: 0,
        z: 0,
        rotation: p.wallSlot === 'left_front' ? 90 : 0,
        w: inv.w,
        d: inv.d,
        layer: 'wall',
        wallSlot: p.wallSlot
      });
    }
  }

  const stuRow = db.prepare('SELECT level FROM students WHERE id = ?').get(studentId);
  const maxBenches = getMaxBenchesForLevel(stuRow?.level ?? 1);
  const placedBenchCount = parsedItems.filter(
    ({ inv, layer }) => layer === 'floor' && (inv.item_id === 'bench' || inv.item_id === 'bench_extra')
  ).length;
  if (placedBenchCount > maxBenches) {
    throw new ApiError(409, 'BENCH_LIMIT_EXCEEDED', { maxBenches, level: stuRow?.level ?? 1 });
  }

  let occupiedMask = 0n;
  for (let gz = 0; gz < gridD; gz++) {
    for (let gx = 0; gx < gridW; gx++) {
      const cx = gx + 0.5;
      const cz = gz + 0.5;
      for (const obb of placedObbs) {
        if (pointInsideObb(cx, cz, obb, 0.02)) {
          occupiedMask |= 1n << BigInt(gz * gridW + gx);
          break;
        }
      }
    }
  }
  const entranceBit = 1n << BigInt(gridW * gridD - 1);
  if ((occupiedMask & entranceBit) !== 0n) {
    throw new ApiError(422, 'ENTRANCE_BLOCKED');
  }
  const reachable = countReachableFromEntrance(occupiedMask, gridW, gridD);
  if (reachable < 6) {
    throw new ApiError(422, 'INSUFFICIENT_WALKABLE_SPACE', { reachable });
  }

  return normalized;
}

/**
 * Validate avatar equipment slot -> inventoryId mapping plus Day-1 hair style/color options.
 */
export function validateAvatarSlots(db, studentId, avatar) {
  if (!avatar || typeof avatar !== 'object' || Array.isArray(avatar)) {
    throw new ApiError(400, 'INVALID_AVATAR');
  }
  const invStmt = db.prepare(
    `SELECT i.id, c.kind, c.slot
     FROM inventory i
     JOIN catalog_items c ON c.item_id = i.item_id
     WHERE i.id = ? AND i.student_id = ? AND i.used_at IS NULL`
  );

  const cleaned = {};
  for (const [slot, val] of Object.entries(avatar)) {
    if (slot === 'hairStyle') {
      if (val === null) continue;
      const normalized = val === 'spiky' ? 'ponytail' : val;
      if (!VALID_HAIR_STYLES.has(normalized)) throw new ApiError(422, 'INVALID_HAIR_STYLE');
      cleaned.hairStyle = normalized;
      continue;
    }
    if (slot === 'hairColor') {
      if (val === null) continue;
      if (!VALID_HAIR_COLORS.has(val)) throw new ApiError(422, 'INVALID_HAIR_COLOR');
      cleaned.hairColor = val;
      continue;
    }
    if (slot === 'coatStyle') {
      if (val === null) continue;
      if (!VALID_COAT_STYLES.has(val)) throw new ApiError(422, 'INVALID_COAT_STYLE');
      cleaned.coatStyle = val;
      continue;
    }
    if (slot === 'coatColor') {
      if (val === null) continue;
      if (!VALID_COAT_COLORS.has(val)) throw new ApiError(422, 'INVALID_COAT_COLOR');
      cleaned.coatColor = val;
      continue;
    }
    if (!VALID_AVATAR_SLOTS.has(slot)) {
      throw new ApiError(422, 'INVALID_AVATAR_SLOT', { slot });
    }
    if (val === null) continue;
    if (!Number.isInteger(val) || val < 1) {
      throw new ApiError(422, 'INVALID_AVATAR_ITEM');
    }
    const row = invStmt.get(val, studentId);
    if (!row || row.kind !== 'wear' || row.slot !== slot) {
      throw new ApiError(422, 'INVALID_AVATAR_ITEM', { slot });
    }
    cleaned[slot] = val;
  }
  return cleaned;
}
