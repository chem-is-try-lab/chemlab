import * as T from 'three';
import { model } from '../models.js';
import { bfsAllReachable, buildWalkableGrid, shortestPath } from './pathing.js';

function disposeObjectMaterials(root) {
  root?.traverse((o) => {
    if (!o.isMesh) return;
    for (const mat of [o.material].flat()) {
      mat?.dispose?.();
    }
  });
}

function resolveCircleVsBoxes(x, z, r, boxes) {
  let rx = Math.max(-4 + r, Math.min(4 - r, x));
  let rz = Math.max(-4 + r, Math.min(4 - r, z));
  for (const b of boxes) {
    const cx = Math.max(b.minX, Math.min(b.maxX, rx));
    const cz = Math.max(b.minZ, Math.min(b.maxZ, rz));
    const dx = rx - cx;
    const dz = rz - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 < r * r) {
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        const push = r - d;
        rx += (dx / d) * push;
        rz += (dz / d) * push;
      } else {
        // Inside AABB center fallback: push out along shallowest axis
        const left = Math.abs(rx - b.minX);
        const right = Math.abs(b.maxX - rx);
        const top = Math.abs(rz - b.minZ);
        const bot = Math.abs(b.maxZ - rz);
        const m = Math.min(left, right, top, bot);
        if (m === left) rx = b.minX - r;
        else if (m === right) rx = b.maxX + r;
        else if (m === top) rz = b.minZ - r;
        else rz = b.maxZ + r;
      }
    }
  }
  return [Math.max(-4 + r, Math.min(4 - r, rx)), Math.max(-4 + r, Math.min(4 - r, rz))];
}

export class LabAvatar {
  constructor(room, { mode = 'player', isHost = false } = {}) {
    this.room = room;
    this.mode = mode;
    this.isHost = isHost;
    this.radius = 0.28;

    this.group = new T.Group();
    this.group.position.set(3.2, 0, 3.2);
    this.room.scene.add(this.group);

    this.root = null;
    this.mixer = null;
    this.clips = {};
    this.activeClip = null;

    this.moveInput = { x: 0, y: 0 };
    this.boxes = [];
    this.blocked = buildWalkableGrid([]);
    this.reachable = [[7, 7]];
    this.currentCell = [7, 7];
    this.path = [];
    this.pauseTimer = 1.5;
    this.waveTimer = 0;
    this.nearbyPlayerPos = null;
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;

    this.nameEl = document.createElement('div');
    this.nameEl.className = isHost ? 'nameplate host' : 'nameplate';
    document.getElementById('nameplate-layer')?.appendChild(this.nameEl);
  }

  async load(displayName, avatarVariantMap = {}, catalogById) {
    this.nameEl.textContent = displayName || '';
    if (this.root) {
      this.group.remove(this.root);
      disposeObjectMaterials(this.root);
    }
    this.root = await model({ actor: true, glbUrl: '/assets/models/host.glb' });
    this.group.add(this.root);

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
    if (this.activeClip) this.activeClip.fadeOut(0.16);
    next.reset().fadeIn(0.16).play();
    this.activeClip = next;
  }

  triggerWave() {
    this.waveTimer = 1.4;
    this.playClip('Wave');
  }

  setMoveInput(x, y) {
    this.moveInput.x = x;
    this.moveInput.y = y;
  }

  setNearbyPlayer(posOrNull) {
    this.nearbyPlayerPos = posOrNull;
  }

  spawnSafe(placements, preferred = [3.15, 3.15]) {
    this.updatePlacements(placements);
    if (this.mode === 'npc') {
      // Place NPC host on a walkable tile closer to the center of their lab
      const centerPick =
        this.reachable.find(([cx, cz]) => cx <= 5 && cz <= 5) ||
        this.reachable[Math.floor(this.reachable.length / 2)] ||
        [7, 7];
      this.currentCell = centerPick;
      this.group.position.set(centerPick[0] - 3.5, 0, centerPick[1] - 3.5);
      this.path = [];
      return;
    }

    const [sx, sz] = resolveCircleVsBoxes(preferred[0], preferred[1], this.radius, this.boxes);
    this.group.position.set(sx, 0, sz);
  }

  updatePlacements(placements) {
    this.boxes = placements.map((p) => ({
      minX: p.x - 4 + 0.04,
      maxX: p.x + p.w - 4 - 0.04,
      minZ: p.z - 4 + 0.04,
      maxZ: p.z + p.d - 4 - 0.04
    }));
    this.blocked = buildWalkableGrid(placements);
    const { cells } = bfsAllReachable(this.blocked, [7, 7]);
    this.reachable = cells.length > 0 ? cells : [[7, 7]];

    if (this.mode === 'npc') {
      if (this.blocked[this.currentCell[1]]?.[this.currentCell[0]]) {
        this.currentCell = [7, 7];
        this.group.position.set(3.5, 0, 3.5);
        this.path = [];
      } else if (this.path.some(([px, pz]) => this.blocked[pz]?.[px])) {
        this.path = [];
      }
    } else {
      const [nx, nz] = resolveCircleVsBoxes(
        this.group.position.x,
        this.group.position.z,
        this.radius,
        this.boxes
      );
      this.group.position.x = nx;
      this.group.position.z = nz;
    }
  }

  update(dt) {
    if (this.mixer) this.mixer.update(dt);

    if (this.mode === 'player') {
      this._updatePlayer(dt);
    } else {
      this._updateNpc(dt);
    }

    this._updateNameplate();
  }

  _updatePlayer(dt) {
    const ix = this.moveInput.x;
    const iy = this.moveInput.y;
    const mag = Math.hypot(ix, iy);

    if (this.waveTimer > 0) {
      this.waveTimer -= dt;
      if (this.waveTimer <= 0) {
        this.playClip(mag > 0.05 ? 'Walk' : 'Idle');
      }
    }

    if (mag > 0.05) {
      // Map screen-space input (x right, y up) to 45 deg isometric ground axes:
      // screen right -> (+1, -1), screen up -> (-1, -1)
      const wx = (ix - iy) * 0.70710678;
      const wz = (-ix - iy) * 0.70710678;
      const speed = 2.45;
      const nextX = this.group.position.x + wx * speed * dt;
      const nextZ = this.group.position.z + wz * speed * dt;

      const [rx, rz] = resolveCircleVsBoxes(nextX, nextZ, this.radius, this.boxes);
      this.group.position.x = rx;
      this.group.position.z = rz;

      const targetYaw = Math.atan2(wx, wz);
      const targetQuat = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), targetYaw);
      this.group.quaternion.slerp(targetQuat, Math.min(1, dt / 0.14));

      if (this.waveTimer <= 0) this.playClip('Walk');
    } else if (this.waveTimer <= 0) {
      this.playClip('Idle');
    }
  }

  _updateNpc(dt) {
    if (this.waveTimer > 0) {
      this.waveTimer -= dt;
      if (this.waveTimer <= 0) {
        this.playClip(this.path.length > 0 ? 'Walk' : 'Idle');
      }
    } else if (this.nearbyPlayerPos) {
      // Pause and politely turn toward visiting player
      const delta = this.nearbyPlayerPos.clone().sub(this.group.position);
      if (delta.lengthSq() > 0.01) {
        const targetYaw = Math.atan2(delta.x, delta.z);
        const targetQuat = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), targetYaw);
        this.group.quaternion.slerp(targetQuat, Math.min(1, dt / 0.18));
      }
      this.playClip('Idle');
    } else if (!this.reducedMotion && this.reachable.length > 1) {
      if (this.path.length > 0) {
        this.playClip('Walk');
        const [tx, tz] = this.path[0];
        const targetPos = new T.Vector3(tx - 3.5, 0, tz - 3.5);
        const delta = targetPos.clone().sub(this.group.position);
        const dist = delta.length();
        const step = 0.85 * dt;

        if (dist > 0.001) {
          const targetYaw = Math.atan2(delta.x, delta.z);
          const targetQuat = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), targetYaw);
          this.group.quaternion.slerp(targetQuat, Math.min(1, dt / 0.18));
        }

        if (dist <= step) {
          this.group.position.copy(targetPos);
          this.currentCell = [tx, tz];
          this.path.shift();
          if (this.path.length === 0) {
            this.pauseTimer = 2 + Math.random() * 3;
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
      this.playClip('Idle');
    }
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
    this.room.scene.remove(this.group);
    disposeObjectMaterials(this.root);
    this.nameEl?.remove();
  }
}
