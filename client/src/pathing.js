export const GRID_SIZE = 10;
export const ENTRANCE_CELL = [9, 9];

export function buildWalkableGrid(placements, gridSize = GRID_SIZE) {
  const blocked = Array.from({ length: gridSize }, () => Array(gridSize).fill(false));
  for (const p of placements) {
    if (p.layer === 'surface' || p.layer === 'wall') continue;
    for (let dz = 0; dz < p.d; dz++) {
      for (let dx = 0; dx < p.w; dx++) {
        const x = p.x + dx;
        const z = p.z + dz;
        if (x >= 0 && x < gridSize && z >= 0 && z < gridSize) blocked[z][x] = true;
      }
    }
  }
  return blocked;
}

export function bfsAllReachable(blocked, start = [blocked.length - 1, blocked.length - 1]) {
  const size = blocked.length;
  const visited = Array.from({ length: size }, () => Array(size).fill(false));
  const parent = new Map();
  const key = (x, z) => `${x},${z}`;
  if (blocked[start[1]][start[0]]) return { cells: [start], parent };

  const queue = [start];
  visited[start[1]][start[0]] = true;
  const cells = [];

  while (queue.length > 0) {
    const [cx, cz] = queue.shift();
    cells.push([cx, cz]);
    for (const [nx, nz] of [[cx + 1, cz], [cx - 1, cz], [cx, cz + 1], [cx, cz - 1]]) {
      if (nx < 0 || nx >= size || nz < 0 || nz >= size) continue;
      if (blocked[nz][nx] || visited[nz][nx]) continue;
      visited[nz][nx] = true;
      parent.set(key(nx, nz), [cx, cz]);
      queue.push([nx, nz]);
    }
  }
  return { cells, parent };
}

export function shortestPath(blocked, fromCell, toCell) {
  const size = blocked.length;
  const visited = Array.from({ length: size }, () => Array(size).fill(false));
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
      if (nx < 0 || nx >= size || nz < 0 || nz >= size) continue;
      if (blocked[nz][nx] || visited[nz][nx]) continue;
      visited[nz][nx] = true;
      parent.set(key(nx, nz), [cx, cz]);
      queue.push([nx, nz]);
    }
  }
  return [];
}
