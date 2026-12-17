import * as T from 'three';
import { model } from '../models.js';

function buildWalkableGrid(placements) {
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

function bfsAllReachable(blocked, start = [7, 7]) {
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

function shortestPath(blocked, fromCell, toCell) {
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

export class LabAvatar {
  constructor(room) {
    this.room = room;
    this.group = new T.Group();
    this.group.position.set(3.5, 0, 3.5); // entrance (7,7)
    this.room.scene.add(this.group);

    this.root = null;
    this.mixer = null;
    this.clips = {};
    this.activeClip = null;

    this.currentCell = [7, 7];
    this.path = [];
    this.pauseTimer = 1.5;
    this.waveTimer = 0;
    this.blocked = buildWalkableGrid([]);
    this.reachable = [[7, 7]];
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;

    this.nameEl = document.createElement('div');
    this.nameEl.className = 'nameplate';
    document.getElementById('nameplate-layer')?.appendChild(this.nameEl);
  }

  async load(displayName, avatarVariantMap = {}, catalogById) {
    this.nameEl.textContent = displayName || '';
    if (this.root) {
      this.group.remove(this.root);
    }
    this.root = await model({ actor: true, glbUrl: '/assets/models/host.glb' });
    this.group.add(this.root);

    // Attach wearables to Socket_Head / Face / Body / Back
    for (const [slot, variantId] of Object.entries(avatarVariantMap || {})) {
      if (!variantId) continue;
      const itemId = variantId.split('_')[0];
      const item = catalogById?.get(itemId);
      if (!item) continue;
      const variant = item.variants.find((v) => v.variant_id === variantId) || item.variants[0];
      const socket = this.root.getObjectByName(`Socket_${slot}`);
      if (socket) {
        const wearObj = await model(item, variant?.variantMaterialOverrides || {});
        socket.add(wearObj);
      }
    }

    this.mixer = new T.AnimationMixer(this.root);
    this.clips = {};
    for (const clip of this.root.animations || []) {
      this.clips[clip.name] = this.mixer.clipAction(clip);
    }
    this.playClip('Idle');
  }

  playClip(name) {
    const next = this.clips[name];
    if (!next || this.activeClip === next) return;
    if (this.activeClip) this.activeClip.fadeOut(0.18);
    next.reset().fadeIn(0.18).play();
    this.activeClip = next;
  }

  triggerWave() {
    this.waveTimer = 1.4;
    this.playClip('Wave');
  }

  updatePlacements(placements) {
    this.blocked = buildWalkableGrid(placements);
    const { cells } = bfsAllReachable(this.blocked, [7, 7]);
    this.reachable = cells.length > 0 ? cells : [[7, 7]];
    // Reset to entrance if current cell became blocked
    if (this.blocked[this.currentCell[1]]?.[this.currentCell[0]]) {
      this.currentCell = [7, 7];
      this.group.position.set(3.5, 0, 3.5);
      this.path = [];
    } else if (this.path.some(([px, pz]) => this.blocked[pz]?.[px])) {
      this.path = [];
    }
  }

  update(dt) {
    if (this.mixer) this.mixer.update(dt);

    if (this.waveTimer > 0) {
      this.waveTimer -= dt;
      if (this.waveTimer <= 0) {
        this.playClip(this.path.length > 0 ? 'Walk' : 'Idle');
      }
    } else if (!this.reducedMotion && this.reachable.length > 1) {
      if (this.path.length > 0) {
        this.playClip('Walk');
        const [tx, tz] = this.path[0];
        const targetPos = new T.Vector3(tx - 3.5, 0, tz - 3.5);
        const delta = targetPos.clone().sub(this.group.position);
        const dist = delta.length();
        const step = 0.85 * dt; // 0.85 cells/sec per 02-art.md

        if (dist > 0.001) {
          const targetYaw = Math.atan2(delta.x, delta.z);
          const targetQuat = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), targetYaw);
          this.group.quaternion.slerp(targetQuat, Math.min(1, dt / 0.18)); // 180ms slerp
        }

        if (dist <= step) {
          this.group.position.copy(targetPos);
          this.currentCell = [tx, tz];
          this.path.shift();
          if (this.path.length === 0) {
            this.pauseTimer = 2 + Math.random() * 3; // pause 2-5 sec
            this.playClip('Idle');
          }
        } else {
          this.group.position.addScaledVector(delta.normalize(), step);
        }
      } else {
        this.playClip('Idle');
        this.pauseTimer -= dt;
        if (this.pauseTimer <= 0) {
          const pick = this.reachable[Math.floor(Math.random() * this.reachable.length)];
          if (pick[0] !== this.currentCell[0] || pick[1] !== this.currentCell[1]) {
            this.path = shortestPath(this.blocked, this.currentCell, pick);
          }
          if (this.path.length === 0) this.pauseTimer = 2;
        }
      }
    } else {
      // Reduced motion: stand cleanly at entrance (7,7)
      this.group.position.set(3.5, 0, 3.5);
      this.playClip('Idle');
    }

    this._updateNameplate();
  }

  _updateNameplate() {
    if (!this.nameEl) return;
    const headWorld = this.group.position.clone().add(new T.Vector3(0, 1.65, 0));
    headWorld.project(this.room.camera);
    const w = this.room.canvas.clientWidth;
    const h = this.room.canvas.clientHeight;
    const sx = (headWorld.x * 0.5 + 0.5) * w;
    const sy = (-headWorld.y * 0.5 + 0.5) * h;
    this.nameEl.style.left = `${sx}px`;
    this.nameEl.style.top = `${sy}px`;
  }

  destroy() {
    this.nameEl?.remove();
  }
}
