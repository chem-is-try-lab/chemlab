export const GRID_SIZE = 10;
export const ENTRANCE_CELL = [9, 9];

/**
 * Compute oriented bounding box in 10x10 lab coordinates (0..10m).
 * Supports both 90-degree snapped footprints and arbitrary continuous rotation angles.
 */
export function getPlacementObb(p) {
  const w = Number(p.w) || 1;
  const d = Number(p.d) || 1;
  const rot = ((Number(p.rotation) || 0) % 360 + 360) % 360;
  const cx = Number(p.x) + w / 2;
  const cz = Number(p.z) + d / 2;
  const isOrthoSwapped = rot === 90 || rot === 270;
  const angle = rot === 0 || rot === 180 || isOrthoSwapped ? 0 : (rot * Math.PI) / 180;
  const hx = w * 0.46;
  const hz = d * 0.46;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    cx,
    cz,
    hx,
    hz,
    axX: cos,
    axZ: sin,
    bxX: -sin,
    bxZ: cos
  };
}

export function getObbCorners(obb) {
  const corners = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      corners.push([
        obb.cx + sx * obb.hx * obb.axX + sz * obb.hz * obb.bxX,
        obb.cz + sx * obb.hx * obb.axZ + sz * obb.hz * obb.bxZ
      ]);
    }
  }
  return corners;
}

export function obbBounds(obb) {
  const extX = Math.abs(obb.axX * obb.hx) + Math.abs(obb.bxX * obb.hz);
  const extZ = Math.abs(obb.axZ * obb.hx) + Math.abs(obb.bxZ * obb.hz);
  return {
    minX: obb.cx - extX,
    maxX: obb.cx + extX,
    minZ: obb.cz - extZ,
    maxZ: obb.cz + extZ
  };
}

export function obbIntersects(a, b) {
  const dx = b.cx - a.cx;
  const dz = b.cz - a.cz;
  const axes = [
    [a.axX, a.axZ],
    [a.bxX, a.bxZ],
    [b.axX, b.axZ],
    [b.bxX, b.bxZ]
  ];
  for (const [ux, uz] of axes) {
    const dist = Math.abs(dx * ux + dz * uz);
    const ra =
      a.hx * Math.abs(a.axX * ux + a.axZ * uz) +
      a.hz * Math.abs(a.bxX * ux + a.bxZ * uz);
    const rb =
      b.hx * Math.abs(b.axX * ux + b.axZ * uz) +
      b.hz * Math.abs(b.bxX * ux + b.bxZ * uz);
    if (dist >= ra + rb) return false;
  }
  return true;
}

export function pointInsideObb(px, pz, obb, margin = 0) {
  const dx = px - obb.cx;
  const dz = pz - obb.cz;
  const lx = dx * obb.axX + dz * obb.axZ;
  const lz = dx * obb.bxX + dz * obb.bxZ;
  return Math.abs(lx) <= obb.hx + margin && Math.abs(lz) <= obb.hz + margin;
}

/**
 * Push a circular avatar (world coords in [-gridW/2, gridW/2] x [-gridD/2, gridD/2])
 * smoothly outside any floor furniture OBBs.
 */
export function resolveContinuousCollision(worldX, worldZ, placements, radius = 0.28, gridW = GRID_SIZE, gridD = GRID_SIZE) {
  const halfW = gridW / 2;
  const halfD = gridD / 2;
  let gx = worldX + halfW;
  let gz = worldZ + halfD;
  for (const p of placements || []) {
    if (p.layer === 'surface' || p.layer === 'wall') continue;
    const obb = getPlacementObb(p);
    const dx = gx - obb.cx;
    const dz = gz - obb.cz;
    const lx = dx * obb.axX + dz * obb.axZ;
    const lz = dx * obb.bxX + dz * obb.bxZ;
    const cx = Math.max(-obb.hx, Math.min(obb.hx, lx));
    const cz = Math.max(-obb.hz, Math.min(obb.hz, lz));
    const rx = lx - cx;
    const rz = lz - cz;
    const distSq = rx * rx + rz * rz;
    if (distSq < radius * radius) {
      let pushLx = 0;
      let pushLz = 0;
      if (distSq > 1e-6) {
        const d = Math.sqrt(distSq);
        const push = radius - d;
        pushLx = (rx / d) * push;
        pushLz = (rz / d) * push;
      } else {
        const ox = obb.hx - Math.abs(lx);
        const oz = obb.hz - Math.abs(lz);
        if (ox < oz) {
          pushLx = (lx >= 0 ? 1 : -1) * (ox + radius);
        } else {
          pushLz = (lz >= 0 ? 1 : -1) * (oz + radius);
        }
      }
      gx += pushLx * obb.axX + pushLz * obb.bxX;
      gz += pushLx * obb.axZ + pushLz * obb.bxZ;
    }
  }
  const padX = Math.max(0.42, halfW - 0.65 > 0 ? 0.65 : 0.42);
  const padZ = Math.max(0.42, halfD - 0.65 > 0 ? 0.65 : 0.42);
  return [
    Math.max(-(halfW - padX), Math.min(halfW - padX, gx - halfW)),
    Math.max(-(halfD - padZ), Math.min(halfD - padZ, gz - halfD))
  ];
}

export function buildWalkableGrid(placements, gridW = GRID_SIZE, gridD = gridW) {
  const blocked = Array.from({ length: gridD }, () => Array(gridW).fill(false));
  const obbs = [];
  for (const p of placements) {
    if (p.layer === 'surface' || p.layer === 'wall') continue;
    obbs.push(getPlacementObb(p));
  }
  for (let gz = 0; gz < gridD; gz++) {
    for (let gx = 0; gx < gridW; gx++) {
      const cx = gx + 0.5;
      const cz = gz + 0.5;
      for (const obb of obbs) {
        if (pointInsideObb(cx, cz, obb, 0.02)) {
          blocked[gz][gx] = true;
          break;
        }
      }
    }
  }
  return blocked;
}

export function bfsAllReachable(blocked, start = [(blocked[0]?.length || 1) - 1, blocked.length - 1]) {
  const h = blocked.length;
  const w = blocked[0]?.length || h;
  const visited = Array.from({ length: h }, () => Array(w).fill(false));
  const parent = new Map();
  const key = (x, z) => `${x},${z}`;
  if (!blocked[start[1]] || blocked[start[1]][start[0]]) return { cells: [start], parent };

  const queue = [start];
  visited[start[1]][start[0]] = true;
  const cells = [];

  while (queue.length > 0) {
    const [cx, cz] = queue.shift();
    cells.push([cx, cz]);
    for (const [nx, nz] of [[cx + 1, cz], [cx - 1, cz], [cx, cz + 1], [cx, cz - 1]]) {
      if (nx < 0 || nx >= w || nz < 0 || nz >= h) continue;
      if (blocked[nz][nx] || visited[nz][nx]) continue;
      visited[nz][nx] = true;
      parent.set(key(nx, nz), [cx, cz]);
      queue.push([nx, nz]);
    }
  }
  return { cells, parent };
}

export function shortestPath(blocked, fromCell, toCell) {
  const h = blocked.length;
  const w = blocked[0]?.length || h;
  if (
    fromCell[0] < 0 || fromCell[0] >= w || fromCell[1] < 0 || fromCell[1] >= h ||
    toCell[0] < 0 || toCell[0] >= w || toCell[1] < 0 || toCell[1] >= h
  ) return [];
  const visited = Array.from({ length: h }, () => Array(w).fill(false));
  const parent = new Map();
  const key = (x, z) => `${x},${z}`;
  const queue = [fromCell];
  visited[fromCell[1]][fromCell[0]] = true;

  while (queue.length > 0) {
    const [cx, cz] = queue.shift();
    if (cx === toCell[0] && cz === toCell[1]) {
      const path = [];
      let cur = toCell;
      while (cur && !(cur[0] === fromCell[0] && cur[1] === fromCell[1])) {
        path.unshift(cur);
        cur = parent.get(key(cur[0], cur[1]));
      }
      return path;
    }
    for (const [nx, nz] of [[cx + 1, cz], [cx - 1, cz], [cx, cz + 1], [cx, cz - 1]]) {
      if (nx < 0 || nx >= w || nz < 0 || nz >= h) continue;
      if (blocked[nz][nx] || visited[nz][nx]) continue;
      visited[nz][nx] = true;
      parent.set(key(nx, nz), [cx, cz]);
      queue.push([nx, nz]);
    }
  }
  return [];
}
