import { assertAllowedFields } from '../http.js';
import { ApiError } from './transactions.js';

const VALID_ROTATIONS = new Set([0, 90, 180, 270]);
const VALID_AVATAR_SLOTS = new Set(['Head', 'Face', 'Body', 'Back']);

/**
 * Count 4-connected unoccupied cells reachable from entrance (7,7) via BFS.
 */
export function countReachableFromEntrance(occupiedMask) {
  const entranceBit = 1n << 63n; // (7,7) -> 7*8 + 7 = 63
  if ((occupiedMask & entranceBit) !== 0n) return 0;

  let visited = entranceBit;
  const queue = [[7, 7]];
  let count = 0;

  while (queue.length > 0) {
    const [cx, cz] = queue.shift();
    count++;
    for (const [nx, nz] of [[cx + 1, cz], [cx - 1, cz], [cx, cz + 1], [cx, cz - 1]]) {
      if (nx < 0 || nx > 7 || nz < 0 || nz > 7) continue;
      const bit = 1n << BigInt(nz * 8 + nx);
      if ((occupiedMask & bit) !== 0n || (visited & bit) !== 0n) continue;
      visited |= bit;
      queue.push([nx, nz]);
    }
  }
  return count;
}

/**
 * Validate entire lab layout (theme ownership, furniture ownership, bitset collisions,
 * wall constraint for heightTier H, entrance freedom, and >=6 reachable walkable cells).
 */
export function validateLabPlacements(db, studentId, { theme_id, placements }) {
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
  let occupiedMask = 0n;
  const normalized = [];

  for (const p of placements) {
    assertAllowedFields(p, ['id', 'item_id', 'variant_id', 'x', 'z', 'rotation', 'w', 'd']);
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

    if (!Number.isInteger(p.x) || !Number.isInteger(p.z) || p.x < 0 || p.x > 7 || p.z < 0 || p.z > 7) {
      throw new ApiError(422, 'INVALID_COORDINATES');
    }
    if (!VALID_ROTATIONS.has(p.rotation)) {
      throw new ApiError(422, 'INVALID_ROTATION');
    }

    const rotated = p.rotation === 90 || p.rotation === 270;
    const w = rotated ? inv.d : inv.w;
    const d = rotated ? inv.w : inv.d;

    if ((p.w !== undefined && p.w !== w) || (p.d !== undefined && p.d !== d)) {
      throw new ApiError(422, 'INVALID_FOOTPRINT');
    }
    if (p.x + w > 8 || p.z + d > 8) {
      throw new ApiError(422, 'OUT_OF_BOUNDS');
    }
    if (inv.height_tier === 'H' && p.x !== 0 && p.z !== 0) {
      throw new ApiError(422, 'HIGH_ITEM_NOT_ON_WALL');
    }

    for (let dz = 0; dz < d; dz++) {
      for (let dx = 0; dx < w; dx++) {
        const bit = 1n << BigInt((p.z + dz) * 8 + (p.x + dx));
        if ((occupiedMask & bit) !== 0n) {
          throw new ApiError(422, 'TILE_COLLISION');
        }
        occupiedMask |= bit;
      }
    }

    normalized.push({
      id: inv.id,
      item_id: inv.item_id,
      variant_id: inv.variant_id,
      x: p.x,
      z: p.z,
      rotation: p.rotation,
      w,
      d
    });
  }

  if ((occupiedMask & (1n << 63n)) !== 0n) {
    throw new ApiError(422, 'ENTRANCE_BLOCKED');
  }
  const reachable = countReachableFromEntrance(occupiedMask);
  if (reachable < 6) {
    throw new ApiError(422, 'INSUFFICIENT_WALKABLE_SPACE', { reachable });
  }

  return normalized;
}

/**
 * Validate avatar equipment slot -> inventoryId mapping.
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
  for (const [slot, invId] of Object.entries(avatar)) {
    if (!VALID_AVATAR_SLOTS.has(slot)) {
      throw new ApiError(422, 'INVALID_AVATAR_SLOT', { slot });
    }
    if (invId === null) continue;
    if (!Number.isInteger(invId) || invId < 1) {
      throw new ApiError(422, 'INVALID_AVATAR_ITEM');
    }
    const row = invStmt.get(invId, studentId);
    if (!row || row.kind !== 'wear' || row.slot !== slot) {
      throw new ApiError(422, 'INVALID_AVATAR_ITEM', { slot });
    }
    cleaned[slot] = invId;
  }
  return cleaned;
}
