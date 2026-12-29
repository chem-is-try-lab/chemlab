import { assertAllowedFields } from '../http.js';
import { ApiError } from './transactions.js';
import { ANIMAL_SKIN_BY_ID } from '../../config/animalSkins.js';
import { getPlacementObb, obbBounds, obbIntersects, pointInsideObb } from '../../client/src/pathing.js';
import { WALL_DECOR_ITEM_IDS, isBenchItem, isStoolItem, isTapItem, normalizeWearSlot } from '../../config/gameRules.js';
import {
  BROW_STYLE_CHOICES,
  COAT_COLOR_CHOICES,
  COAT_STYLE_CHOICES,
  EAR_STYLE_CHOICES,
  EYE_STYLE_CHOICES,
  FLOOR_COLOR_CHOICES,
  FLOOR_DESIGN_CHOICES,
  FLOOR_STYLE_CHOICES,
  GENDER_CHOICES,
  HAIR_COLOR_CHOICES,
  HAIR_STYLE_CHOICES,
  MALE_HAIR_STYLE_IDS,
  MOUTH_STYLE_CHOICES,
  NOSE_STYLE_CHOICES,
  ROOM_SHAPE_BY_ID,
  ROOM_SIZE_BY_ID,
  RUG_COLOR_CHOICES,
  RUG_DESIGN_CHOICES,
  RUG_STYLE_CHOICES,
  SHOP_SPECIAL_FINISHES_BY_ID,
  SKIN_COLOR_CHOICES,
  WALL_COLOR_CHOICES,
  WALL_DESIGN_CHOICES,
  WALL_STYLE_CHOICES,
  getMaxBenchesForLevel,
  getRoomDimensions
} from '../../config/gameConfig.js';

export const GRID_SIZE = 10;
export const ENTRANCE_CELL = [9, 9];

const VALID_AVATAR_SLOTS = new Set(['Head', 'Face', 'Body', 'Back']);
const VALID_GENDERS = new Set(GENDER_CHOICES.map(([id]) => id));
const VALID_HAIR_STYLES = new Set(HAIR_STYLE_CHOICES.map(([id]) => id));
const VALID_HAIR_COLORS = new Set(HAIR_COLOR_CHOICES.map(([id]) => id));
const VALID_COAT_STYLES = new Set(COAT_STYLE_CHOICES.map(([id]) => id));
const VALID_COAT_COLORS = new Set(COAT_COLOR_CHOICES.map((c) => c.id));
const VALID_EYE_STYLES = new Set(EYE_STYLE_CHOICES.map(([id]) => id));
const VALID_BROW_STYLES = new Set(BROW_STYLE_CHOICES.map(([id]) => id));
const VALID_EAR_STYLES = new Set(EAR_STYLE_CHOICES.map(([id]) => id));
const VALID_MOUTH_STYLES = new Set(MOUTH_STYLE_CHOICES.map(([id]) => id));
const VALID_NOSE_STYLES = new Set(NOSE_STYLE_CHOICES.map(([id]) => id));
const VALID_SKIN_COLORS = new Set(SKIN_COLOR_CHOICES.map(([id]) => id));
const MALE_ONLY_HAIRSTYLES = new Set(MALE_HAIR_STYLE_IDS);

export const VALID_STARTER_STYLES = new Set([
  'classic', 'greenhouse', 'cleanroom', 'apothecary', 'observatory', 'marine', 'gold_vault', 'copper_earth', 'school_lab',
  'nordic_glass', 'kyoto_zen', 'cyber_quantum', 'art_deco', 'steampunk_brass', 'crystal_cavern', 'paris_atelier', 'aurora_ice'
]);
export const VALID_WALL_STYLES = new Set([...WALL_STYLE_CHOICES.map(([id]) => id), ...WALL_DESIGN_CHOICES.map(([id]) => id)]);
export const VALID_WALL_COLORS = new Set(WALL_COLOR_CHOICES.map(([id]) => id));
export const VALID_FLOOR_STYLES = new Set([...FLOOR_STYLE_CHOICES.map(([id]) => id), ...FLOOR_DESIGN_CHOICES.map(([id]) => id)]);
export const VALID_FLOOR_COLORS = new Set(FLOOR_COLOR_CHOICES.map(([id]) => id));
export const VALID_WALL_ARTS = new Set(['periodic_classic', 'neon_molecules', 'botanical_lab', 'dse_formulas']);
export const VALID_RUG_STYLES = new Set([...RUG_STYLE_CHOICES.map(([id]) => id), ...RUG_DESIGN_CHOICES.map(([id]) => id)]);
export const VALID_RUG_COLORS = new Set(RUG_COLOR_CHOICES.map(([id]) => id));
export const VALID_MOVABLE_PROP_IDS = new Set([
  'rug', 'periodic_poster', 'cork_board',
  'apoth_shelf_left', 'apoth_shelf_right', 'apoth_cabinet',
  'clean_monitor',
  'herb_shelf', 'botan_shelf',
  'marine_tank', 'marine_shelf',
  'obs_chart'
]);

function validatePose(pose) {
  if (pose === null) return null;
  if (!pose || typeof pose !== 'object' || Array.isArray(pose)) {
    throw new ApiError(422, 'INVALID_SHELL_STYLE');
  }
  assertAllowedFields(pose, ['x', 'z', 'rotation']);
  if (typeof pose.x !== 'number' || typeof pose.z !== 'number' || !Number.isFinite(pose.x) || !Number.isFinite(pose.z)) {
    throw new ApiError(422, 'INVALID_SHELL_STYLE');
  }
  if (pose.x < 0 || pose.x > 18 || pose.z < 0 || pose.z > 18) {
    throw new ApiError(422, 'INVALID_SHELL_STYLE');
  }
  const rot = pose.rotation === undefined ? 0 : pose.rotation;
  if (!Number.isInteger(rot) || rot < 0 || rot >= 360) {
    throw new ApiError(422, 'INVALID_SHELL_STYLE');
  }
  return { x: round2(pose.x), z: round2(pose.z), rotation: rot };
}

const SURFACE_HOST_ITEMS = new Set([
  'bench', 'bench_extra', 'bench_compact_island', 'bench_modern_glass', 'bench_pro_executive',
  'bench_oak_double', 'bench_steel_island', 'bench_quantum_holo', 'bench_royal_marble',
  'titrate', 'f09', 'shelf', 'cabinet', 'cupboard', 'hood', 'f08', 'display_cabinet',
  'side_table', 'coffee_table', 'wall_bookcase', 'corner_console',
  'furniture_computer_desk', 'furniture_display_stage',
  'furn_steel_trolley', 'furn_corner_vitrine', 'furn_reading_table', 'furn_storage_locker',
  'furn_notebook_shelf', 'furn_vinyl_console', 'furn_crystal_stage'
]);
const SURFACE_ONLY_ITEMS = new Set([
  'f03', 'glass_crystal_set', 'glass_gold_burette', 'digital_balance', 'magnetic_stirrer',
  'smart_spectrometer', 'gift_test_tube', 'gift_stationery', 'lim_crystal_flask', 'lim_brass_scope',
  'lamp_desk_brass', 'lamp_crystal_orb', 'furniture_desktop_set',
  'inst_bino_microscope', 'inst_water_bath', 'inst_mini_centrifuge', 'inst_ph_meter',
  'inst_spiral_condenser', 'inst_diamond_flasks', 'inst_brass_balance',
  'inst_raman_laser', 'inst_gold_alchemist_tower', 'inst_cryo_plasma_core',
  'furn_banker_lamp', 'furn_orrery_lamp', 'furn_terrarium_jar', 'furn_sakura_bonsai',
  'furn_mushroom_nightlight', 'furn_maglev_globe'
]);
const WALL_ONLY_ITEMS = new Set(WALL_DECOR_ITEM_IDS);
const isWallOnlyItem = (id) => WALL_ONLY_ITEMS.has(id) || (typeof id === 'string' && id.startsWith('wall_') && id !== 'wall_bookcase');
const isFloorOnlyItem = (id) => (
  FLOOR_ONLY_ITEMS.has(id) ||
  isBenchItem(id) ||
  isTapItem(id) ||
  isStoolItem(id) ||
  (typeof id === 'string' && (
    id.startsWith('furn_cabinet_') ||
    id.startsWith('furn_shelf_') ||
    id.startsWith('furn_vitrine_') ||
    id.startsWith('furn_table_') ||
    id.startsWith('furn_chair_') ||
    id.startsWith('furn_pedestal_') ||
    id === 'furn_diamond_geode_pedestal' ||
    id === 'furn_ruby_chandelier_lamp' ||
    id === 'furn_emerald_gem_vitrine' ||
    id === 'furn_lamp_brass_arc' ||
    id === 'furn_lamp_paper_lantern'
  ))
);
const FLOOR_ONLY_ITEMS = new Set([
  'stool', 'stool_swivel_modern', 'stool_hex_lounge', 'f01', 'sofa', 'decor_plush_chair',
  'bench', 'bench_extra', 'bench_compact_island', 'bench_modern_glass', 'bench_pro_executive', 'titrate',
  'cupboard', 'shelf', 'cabinet', 'f08', 'f09', 'tap', 'sink', 'hood', 'display_cabinet',
  'side_table', 'coffee_table', 'wall_bookcase', 'corner_console', 'lamp_pendant_stand',
  'furniture_floor_lamp', 'furniture_computer_desk', 'furniture_display_stage'
]);
const VALID_WALL_SLOTS = new Set(['back_left', 'back_right', 'left_front']);
const VALID_WALL_FACES = new Set(['back', 'left', 'right', 'front']);
const LEGACY_WALL_SLOT_POS = {
  back_left: { wallFace: 'back', wallU: 2.6, wallY: 1.95 },
  back_right: { wallFace: 'back', wallU: 7.4, wallY: 1.95 },
  left_front: { wallFace: 'left', wallU: 7.4, wallY: 1.95 }
};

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
    'starterStyle', 'styleChosen',
    'wallStyle', 'wallColor',
    'floorStyle', 'floorColor',
    'wallArt',
    'rugStyle', 'rugColor',
    'backdropPose', 'rugPose', 'propPoses',
    'roomSize', 'roomShape', 'unlockedSizes', 'unlockedShapes',
    'unlockedWallDesigns', 'unlockedFloorDesigns', 'unlockedColorPacks',
    'unlockedStyles', 'unlockedFinishes'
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
  if (style.wallColor !== undefined) {
    if (style.wallColor !== null && !VALID_WALL_COLORS.has(style.wallColor)) throw new ApiError(422, 'INVALID_SHELL_STYLE');
    out.wallColor = style.wallColor;
  }
  if (style.floorStyle !== undefined) {
    if (!VALID_FLOOR_STYLES.has(style.floorStyle)) throw new ApiError(422, 'INVALID_SHELL_STYLE');
    out.floorStyle = style.floorStyle;
  }
  if (style.floorColor !== undefined) {
    if (style.floorColor !== null && !VALID_FLOOR_COLORS.has(style.floorColor)) throw new ApiError(422, 'INVALID_SHELL_STYLE');
    out.floorColor = style.floorColor;
  }
  if (style.wallArt !== undefined) {
    if (!VALID_WALL_ARTS.has(style.wallArt)) throw new ApiError(422, 'INVALID_SHELL_STYLE');
    out.wallArt = style.wallArt;
  }
  if (style.rugStyle !== undefined) {
    if (!VALID_RUG_STYLES.has(style.rugStyle)) throw new ApiError(422, 'INVALID_SHELL_STYLE');
    out.rugStyle = style.rugStyle;
  }
  if (style.rugColor !== undefined) {
    if (style.rugColor !== null && !VALID_RUG_COLORS.has(style.rugColor)) throw new ApiError(422, 'INVALID_SHELL_STYLE');
    out.rugColor = style.rugColor;
  }
  if (style.backdropPose !== undefined) {
    out.backdropPose = validatePose(style.backdropPose);
  }
  if (style.rugPose !== undefined) {
    out.rugPose = validatePose(style.rugPose);
  }
  if (style.propPoses !== undefined) {
    if (style.propPoses === null) {
      out.propPoses = null;
    } else if (typeof style.propPoses !== 'object' || Array.isArray(style.propPoses)) {
      throw new ApiError(422, 'INVALID_SHELL_STYLE');
    } else {
      const cleanPoses = {};
      for (const [propId, poseVal] of Object.entries(style.propPoses)) {
        if (!VALID_MOVABLE_PROP_IDS.has(propId)) {
          throw new ApiError(422, 'INVALID_SHELL_STYLE');
        }
        cleanPoses[propId] = validatePose(poseVal);
      }
      out.propPoses = cleanPoses;
    }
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
  if (style.unlockedWallDesigns !== undefined) {
    if (!Array.isArray(style.unlockedWallDesigns) || !style.unlockedWallDesigns.every((id) => VALID_WALL_STYLES.has(id))) {
      throw new ApiError(422, 'INVALID_SHELL_STYLE');
    }
    out.unlockedWallDesigns = [...new Set(style.unlockedWallDesigns)];
  }
  if (style.unlockedFloorDesigns !== undefined) {
    if (!Array.isArray(style.unlockedFloorDesigns) || !style.unlockedFloorDesigns.every((id) => VALID_FLOOR_STYLES.has(id))) {
      throw new ApiError(422, 'INVALID_SHELL_STYLE');
    }
    out.unlockedFloorDesigns = [...new Set(style.unlockedFloorDesigns)];
  }
  if (style.unlockedColorPacks !== undefined) {
    if (!Array.isArray(style.unlockedColorPacks) || !style.unlockedColorPacks.every((id) => typeof id === 'string' && id.startsWith('pack_'))) {
      throw new ApiError(422, 'INVALID_SHELL_STYLE');
    }
    out.unlockedColorPacks = [...new Set(style.unlockedColorPacks)];
  }
  if (style.unlockedStyles !== undefined) {
    if (!Array.isArray(style.unlockedStyles) || !style.unlockedStyles.every((id) => VALID_STARTER_STYLES.has(id))) {
      throw new ApiError(422, 'INVALID_SHELL_STYLE');
    }
    out.unlockedStyles = [...new Set(style.unlockedStyles)];
  }
  if (style.unlockedFinishes !== undefined) {
    if (!Array.isArray(style.unlockedFinishes) || !style.unlockedFinishes.every((id) => SHOP_SPECIAL_FINISHES_BY_ID.has(id))) {
      throw new ApiError(422, 'INVALID_SHELL_STYLE');
    }
    out.unlockedFinishes = [...new Set(style.unlockedFinishes)];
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

  const unlockedFinishes = new Set(shell_style?.unlockedFinishes || []);
  for (const p of placements) {
    assertAllowedFields(p, [
      'id', 'item_id', 'variant_id', 'x', 'z', 'rotation', 'w', 'd',
      'layer', 'hostId', 'surfaceSlot', 'wallSlot', 'wallFace', 'wallU', 'wallY', 'customFinish', 'powerOn'
    ]);
    if (p.powerOn !== undefined && typeof p.powerOn !== 'boolean') {
      throw new ApiError(422, 'INVALID_POWER_STATE');
    }
    if (!Number.isInteger(p.id) || p.id < 1) throw new ApiError(422, 'INVALID_PLACEMENT_ID');
    if (seenIds.has(p.id)) throw new ApiError(422, 'DUPLICATE_PLACEMENT_ID');
    seenIds.add(p.id);
    if (p.customFinish !== undefined && p.customFinish !== null) {
      if (typeof p.customFinish !== 'string' || !SHOP_SPECIAL_FINISHES_BY_ID.has(p.customFinish) || !unlockedFinishes.has(p.customFinish)) {
        throw new ApiError(409, 'FINISH_NOT_UNLOCKED', { finish: p.customFinish });
      }
    }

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
  const usedWallBoxes = [];
  const normalized = [];

  // Pass 1: Validate all continuous freeform floor placements with exact 2D OBB non-overlap
  for (const { p, inv, layer } of parsedItems) {
    if (layer !== 'floor') continue;
    if (SURFACE_ONLY_ITEMS.has(inv.item_id) || isWallOnlyItem(inv.item_id)) {
      throw new ApiError(422, 'INVALID_PLACEMENT_LAYER');
    }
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
      d,
      ...(p.customFinish ? { customFinish: p.customFinish } : {}),
      ...(p.powerOn === false ? { powerOn: false } : {})
    };
    floorById.set(inv.id, entry);
    normalized.push(entry);
  }

  // Pass 2: Validate surface & wall layer placements
  for (const { p, inv, layer } of parsedItems) {
    if (layer === 'floor') continue;
    if (layer === 'surface') {
      if (isWallOnlyItem(inv.item_id) || inv.w !== 1 || inv.d !== 1 || inv.height_tier === 'H' || isFloorOnlyItem(inv.item_id)) {
        throw new ApiError(422, 'ITEM_NOT_SURFACE_ELIGIBLE');
      }
      if (p.hostId === 'windowsill') {
        const count = surfaceCounts.get('windowsill') || 0;
        if (count >= 3) {
          throw new ApiError(422, 'SURFACE_FULL');
        }
        surfaceCounts.set('windowsill', count + 1);
        normalized.push({
          id: inv.id,
          item_id: inv.item_id,
          variant_id: inv.variant_id,
          x: 0.35,
          z: round2(1.5 + count * 2.0),
          rotation: 90,
          w: 1,
          d: 1,
          layer: 'surface',
          hostId: 'windowsill',
          ...(p.customFinish ? { customFinish: p.customFinish } : {}),
          ...(p.powerOn === false ? { powerOn: false } : {})
        });
        continue;
      }
      const host = floorById.get(p.hostId);
      const isSurfaceHost = host && (
        SURFACE_HOST_ITEMS.has(host.item_id) ||
        isBenchItem(host.item_id) ||
        host.item_id.startsWith('furn_table_') ||
        host.item_id.startsWith('furn_cabinet_') ||
        host.item_id.startsWith('furn_shelf_') ||
        host.item_id.startsWith('furn_vitrine_') ||
        host.item_id.startsWith('furn_pedestal_')
      );
      if (!isSurfaceHost) {
        throw new ApiError(422, 'INVALID_SURFACE_HOST');
      }
      const isMultiCab = [
        'cupboard', 'display_cabinet', 'wall_bookcase', 'shelf', 'cabinet',
        'furn_corner_vitrine', 'furn_notebook_shelf'
      ].includes(host.item_id) ||
        host.item_id.startsWith('furn_cabinet_') ||
        host.item_id.startsWith('furn_shelf_') ||
        host.item_id.startsWith('furn_vitrine_');
      const maxSurf = isMultiCab ? (Math.max(host.w || 1, host.d || 1) >= 2 ? 8 : 4) : 3;
      const count = surfaceCounts.get(host.id) || 0;
      if (count >= maxSurf) {
        throw new ApiError(422, 'SURFACE_FULL');
      }
      if (isBenchItem(host.item_id) && Math.max(host.w || 1, host.d || 1) < 2) {
        const busyExp = db
          .prepare("SELECT 1 FROM bench_experiments WHERE student_id = ? AND bench_inv_id = ? AND status = 'running' LIMIT 1")
          .get(studentId, host.id);
        if (busyExp) {
          throw new ApiError(409, 'BENCH_BUSY_NO_PROPS');
        }
      }
      surfaceCounts.set(host.id, count + 1);
      const validSurfaceSlot = Number.isInteger(p.surfaceSlot) && p.surfaceSlot >= 0 && p.surfaceSlot < maxSurf
        ? p.surfaceSlot
        : undefined;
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
        hostId: host.id,
        ...(validSurfaceSlot !== undefined ? { surfaceSlot: validSurfaceSlot } : {}),
        ...(p.customFinish ? { customFinish: p.customFinish } : {}),
        ...(p.powerOn === false ? { powerOn: false } : {})
      });
    } else if (layer === 'wall') {
      if (!isWallOnlyItem(inv.item_id)) {
        throw new ApiError(422, 'ITEM_NOT_WALL_ELIGIBLE');
      }
      let wallFace = p.wallFace;
      let wallU = p.wallU;
      let wallY = p.wallY;
      if (!wallFace && p.wallSlot && VALID_WALL_SLOTS.has(p.wallSlot)) {
        const mapped = LEGACY_WALL_SLOT_POS[p.wallSlot];
        wallFace = mapped.wallFace;
        wallU = mapped.wallU * (wallFace === 'back' ? gridW / 10 : gridD / 10);
        wallY = mapped.wallY;
      }
      if (!VALID_WALL_FACES.has(wallFace)) {
        throw new ApiError(422, 'INVALID_WALL_FACE');
      }
      if (typeof wallU !== 'number' || !Number.isFinite(wallU) || typeof wallY !== 'number' || !Number.isFinite(wallY)) {
        throw new ApiError(422, 'INVALID_WALL_COORDS');
      }
      const wallSpan = Math.max(0.7, inv.w * 0.85);
      const wallH = 0.82;
      const wallLen = (wallFace === 'back' || wallFace === 'front') ? gridW : gridD;
      const u = round2(wallU);
      const y = round2(wallY);
      if (u < wallSpan * 0.5 || u > wallLen - wallSpan * 0.5 || y < 0.70 || y > 3.55) {
        throw new ApiError(422, 'WALL_OUT_OF_BOUNDS');
      }
      const halfU = wallSpan * 0.5;
      const halfY = wallH * 0.5;
      for (const wb of usedWallBoxes) {
        if (wb.wallFace !== wallFace) continue;
        if (Math.abs(u - wb.u) < halfU + wb.halfU - 0.04 && Math.abs(y - wb.y) < halfY + wb.halfY - 0.04) {
          throw new ApiError(422, 'WALL_COLLISION');
        }
      }
      usedWallBoxes.push({ wallFace, u, y, halfU, halfY });
      const rot = wallFace === 'left' ? 90 : wallFace === 'right' ? 270 : wallFace === 'front' ? 180 : 0;
      normalized.push({
        id: inv.id,
        item_id: inv.item_id,
        variant_id: inv.variant_id,
        x: 0,
        z: 0,
        rotation: rot,
        w: inv.w,
        d: inv.d,
        layer: 'wall',
        wallFace,
        wallU: u,
        wallY: y,
        ...(p.wallSlot ? { wallSlot: p.wallSlot } : {}),
        ...(p.customFinish ? { customFinish: p.customFinish } : {}),
        ...(p.powerOn === false ? { powerOn: false } : {})
      });
    }
  }

  const stuRow = db.prepare('SELECT level, role FROM students WHERE id = ?').get(studentId);
  const maxBenches = getMaxBenchesForLevel(stuRow?.level ?? 1);
  const placedBenchCount = parsedItems.filter(
    ({ inv, layer }) => layer === 'floor' && (inv.item_id === 'bench' || inv.item_id === 'bench_extra')
  ).length;
  if (stuRow?.role !== 'teacher' && placedBenchCount > maxBenches) {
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
const VALID_NAME_COLORS = new Set([
  '#1F2937', '#0F766E', '#1D4ED8', '#7C3AED', '#BE123C',
  '#C2410C', '#B45309', '#15803D', '#0E7490', '#DB2777'
]);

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

  const stuRole = db.prepare('SELECT role FROM students WHERE id = ?').get(studentId)?.role || 'student';
  const cleaned = {};
  for (const [slot, val] of Object.entries(avatar)) {
    if (slot === 'nameColor') {
      if (val === null || val === '') continue;
      if (!VALID_NAME_COLORS.has(val)) throw new ApiError(422, 'INVALID_AVATAR');
      cleaned.nameColor = val;
      continue;
    }
    if (slot === 'gender') {
      if (val === null) continue;
      if (!VALID_GENDERS.has(val)) throw new ApiError(422, 'INVALID_AVATAR');
      if (stuRole !== 'teacher' && val === 'male') throw new ApiError(403, 'STUDENT_FEMALE_ONLY');
      if (stuRole === 'teacher' && val === 'female') throw new ApiError(403, 'TEACHER_MALE_ONLY');
      cleaned.gender = val;
      continue;
    }
    if (slot === 'skinColor') {
      if (val === null) continue;
      if (!VALID_SKIN_COLORS.has(val)) throw new ApiError(422, 'INVALID_AVATAR');
      cleaned.skinColor = val;
      continue;
    }
    if (slot === 'eyeStyle') {
      if (val === null) continue;
      if (!VALID_EYE_STYLES.has(val)) throw new ApiError(422, 'INVALID_AVATAR');
      cleaned.eyeStyle = val;
      continue;
    }
    if (slot === 'browStyle') {
      if (val === null) continue;
      if (!VALID_BROW_STYLES.has(val)) throw new ApiError(422, 'INVALID_AVATAR');
      cleaned.browStyle = val;
      continue;
    }
    if (slot === 'earStyle') {
      if (val === null) continue;
      if (!VALID_EAR_STYLES.has(val)) throw new ApiError(422, 'INVALID_AVATAR');
      cleaned.earStyle = val;
      continue;
    }
    if (slot === 'mouthStyle') {
      if (val === null) continue;
      if (!VALID_MOUTH_STYLES.has(val)) throw new ApiError(422, 'INVALID_AVATAR');
      cleaned.mouthStyle = val;
      continue;
    }
    if (slot === 'noseStyle') {
      if (val === null) continue;
      if (!VALID_NOSE_STYLES.has(val)) throw new ApiError(422, 'INVALID_AVATAR');
      cleaned.noseStyle = val;
      continue;
    }
    if (slot === 'hairStyle') {
      if (val === null) continue;
      const normalized = val === 'spiky' ? 'ponytail' : val;
      if (!VALID_HAIR_STYLES.has(normalized)) throw new ApiError(422, 'INVALID_HAIR_STYLE');
      if (stuRole !== 'teacher' && MALE_ONLY_HAIRSTYLES.has(normalized)) {
        throw new ApiError(403, 'STUDENT_FEMALE_ONLY');
      }
      if (stuRole === 'teacher' && !MALE_ONLY_HAIRSTYLES.has(normalized)) {
        throw new ApiError(403, 'TEACHER_MALE_ONLY');
      }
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
    if (slot === 'animalSkin') {
      if (val === null) continue;
      if (val !== 'human') {
        if (!ANIMAL_SKIN_BY_ID.has(val)) throw new ApiError(422, 'INVALID_AVATAR');
        if (stuRole !== 'teacher') {
          const owned = db
            .prepare('SELECT 1 FROM student_animal_skins WHERE student_id = ? AND skin_id = ?')
            .get(studentId, val);
          if (!owned) throw new ApiError(403, 'ANIMAL_SKIN_NOT_OWNED');
        }
      }
      cleaned.animalSkin = val;
      continue;
    }
    if (slot === 'animalTone') {
      if (val === null) continue;
      if (!['0', '1', '2', '3'].includes(String(val))) throw new ApiError(422, 'INVALID_AVATAR');
      if (String(val) === '3' && stuRole !== 'teacher') {
        let targetSkin = cleaned.animalSkin;
        if (!targetSkin) {
          const row = db.prepare('SELECT avatar FROM students WHERE id = ?').get(studentId);
          try {
            targetSkin = row?.avatar ? JSON.parse(row.avatar).animalSkin : null;
          } catch {
            targetSkin = null;
          }
        }
        if (!targetSkin || targetSkin === 'human') {
          throw new ApiError(403, 'ROYAL_TONE_NOT_UNLOCKED');
        }
        const royalRow = db
          .prepare('SELECT royal_unlocked FROM student_animal_skins WHERE student_id = ? AND skin_id = ?')
          .get(studentId, targetSkin);
        if (!royalRow || royalRow.royal_unlocked !== 1) {
          throw new ApiError(403, 'ROYAL_TONE_NOT_UNLOCKED');
        }
      }
      cleaned.animalTone = String(val);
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
    if (!row || row.kind !== 'wear' || normalizeWearSlot(row.slot) !== slot) {
      throw new ApiError(422, 'INVALID_AVATAR_ITEM', { slot });
    }
    cleaned[slot] = val;
  }
  return cleaned;
}
