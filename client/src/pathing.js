export function buildWalkableGrid(placements) {
  const blocked = Array.from({ length: 8 }, () => Array(8).fill(false));
  for (const p of placements) {
    for (let dz = 0; dz < p.d; dz++) {
      for (let dx = 0; dx < p.w; dx++) {
        const x = p.x + dx;
        const z = p.z + dz;
        if (x >= 0 && x < 8 && z >= 0 && z < 8) blocked[z][x] = true;
      }
    }
  }
  return blocked;
}

export function bfsAllReachable(blocked, start = [7, 7]) {
  const visited = Array.from({ length: 8 }, () => Array(8).fill(false));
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
      if (nx < 0 || nx > 7 || nz < 0 || nz > 7) continue;
      if (blocked[nz][nx] || visited[nz][nx]) continue;
      visited[nz][nx] = true;
      parent.set(key(nx, nz), [cx, cz]);
      queue.push([nx, nz]);
    }
  }
  return { cells, parent };
}

export function shortestPath(blocked, fromCell, toCell) {
  const visited = Array.from({ length: 8 }, () => Array(8).fill(false));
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
      if (nx < 0 || nx > 7 || nz < 0 || nz > 7) continue;
      if (blocked[nz][nx] || visited[nz][nx]) continue;
      visited[nz][nx] = true;
      parent.set(key(nx, nz), [cx, cz]);
      queue.push([nx, nz]);
    }
  }
  return [];
}
