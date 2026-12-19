import * as T from 'three';
import { model } from '../models.js';
import {
  bfsAllReachable,
  buildWalkableGrid,
  getPlacementObb,
  pointInsideObb,
  resolveContinuousCollision,
  shortestPath
} from './pathing.js';
import { sound } from './sound.js';
import { COAT_COLOR_BY_ID, HAIR_COLOR_HEX } from '../../config/gameRules.js';

const INNER_BOUND = 4.58; // 5.0 half-floor minus 0.42m capsule + baseboard clearance

export function applyAvatarAppearance(root, avatarVariantMap = {}) {
  const rawHair = avatarVariantMap?.hairStyle || 'bob';
  const chosenHair = rawHair === 'spiky' ? 'ponytail' : rawHair;
  const chosenCoat = avatarVariantMap?.coatStyle || 'classic';
  const chosenHairHex = HAIR_COLOR_HEX[avatarVariantMap?.hairColor] || HAIR_COLOR_HEX.chestnut;
  const coatPal = COAT_COLOR_BY_ID.get(avatarVariantMap?.coatColor) || COAT_COLOR_BY_ID.get('ivory_mint');

  root.traverse((o) => {
    if (o.name?.startsWith('HairStyle_')) {
      o.visible = o.name === `HairStyle_${chosenHair}`;
    }
    if (o.name?.startsWith('CoatStyle_')) {
      o.visible = o.name === `CoatStyle_${chosenCoat}`;
    }
    if (o.isMesh) {
      for (const mat of [o.material].flat()) {
        if (!mat?.color) continue;
        if (mat.name === 'mat_hair') mat.color.set(chosenHairHex);
        else if (coatPal) {
          if (mat.name === 'mat_primary') mat.color.set(coatPal.coat);
          else if (mat.name === 'mat_sweater') mat.color.set(coatPal.sweater);
          else if (mat.name === 'mat_tie') mat.color.set(coatPal.tie);
          else if (mat.name === 'mat_accent') mat.color.set(coatPal.accent);
          else if (mat.name === 'mat_pants') mat.color.set(coatPal.skirt);
        }
      }
    }
  });
}

export function clampInterior(x, z, bound = INNER_BOUND) {
  return [
    Math.max(-bound, Math.min(bound, x)),
    Math.max(-bound, Math.min(bound, z))
  ];
}

function disposeObjectMaterials(root) {
  root?.traverse((o) => {
    if (!o.isMesh) return;
    for (const mat of [o.material].flat()) {
      mat?.dispose?.();
    }
  });
}

function resolveCircleVsBoxes(x, z, r, boxes) {
  let [rx, rz] = clampInterior(x, z);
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
  return clampInterior(rx, rz);
}

function isInsideBoxes(x, z, r, boxes) {
  return boxes.some(
    (b) => x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r
  );
}

export class LabAvatar {
  constructor(room, { mode = 'player', isHost = false } = {}) {
    this.room = room;
    this.mode = mode;
    this.isHost = isHost;
    this.radius = 0.30;

    this.group = new T.Group();
    this.group.position.set(0.0, 0, 1.55);
    this.room.scene.add(this.group);

    if (room?.contactShadowGeo && room?.contactShadowMat) {
      this.contactShadow = new T.Mesh(room.contactShadowGeo, room.contactShadowMat);
      this.contactShadow.rotation.x = -Math.PI / 2;
      this.contactShadow.scale.set(0.92, 0.92, 1);
      this.contactShadow.position.set(0, 0.008, 0);
      this.contactShadow.renderOrder = 2;
      this.contactShadow.userData.isContactShadow = true;
      this.group.add(this.contactShadow);
    }

    this.root = null;
    this.mixer = null;
    this.clips = {};
    this.activeClip = null;

    this.moveInput = { x: 0, y: 0 };
    this.boxes = [];
    this.blocked = buildWalkableGrid([]);
    this.reachable = [[9, 9]];
    this.currentCell = [9, 9];
    this.path = [];
    this.pauseTimer = 1.5;
    this.waveTimer = 0;
    this.jumpTimer = 0;
    this.jumpDuration = 0.75;
    this.curiousTimer = 0;
    this.curiousDuration = 0.90;
    this.nearbyPlayerPos = null;
    this.breathClock = Math.random() * Math.PI * 2;
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
    this.isSitting = false;
    this.seatHeight = 0.24;
    this.speechText = '';
    this.speechTimer = 0;

    const layer = document.getElementById('nameplate-layer');
    this.nameEl = document.createElement('div');
    this.nameEl.className = isHost ? 'nameplate host' : 'nameplate';
    layer?.appendChild(this.nameEl);

    this.speechEl = document.createElement('div');
    this.speechEl.className = 'speech-bubble';
    this.speechEl.hidden = true;
    layer?.appendChild(this.speechEl);
  }

  async load(displayName, avatarVariantMap = {}, catalogById) {
    this.nameEl.textContent = displayName || '';
    if (this.root) {
      this.group.remove(this.root);
      disposeObjectMaterials(this.root);
    }
    this.root = await model({ actor: true, glbUrl: '/assets/models/host.glb' });
    this.group.add(this.root);

    applyAvatarAppearance(this.root, avatarVariantMap);

    for (const [slot, variantId] of Object.entries(avatarVariantMap || {})) {
      if (!variantId || slot === 'hairStyle' || slot === 'hairColor' || slot === 'coatStyle' || slot === 'coatColor') continue;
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

  triggerCelebrate() {
    this.triggerWave();
    if (!this.reducedMotion) {
      this.jumpTimer = this.jumpDuration;
    }
  }

  triggerCurious() {
    this.playClip('Idle');
    if (!this.reducedMotion) {
      this.curiousTimer = this.curiousDuration;
    }
  }

  say(text, durationMs = 3200) {
    this.speechText = text || '';
    this.speechTimer = text ? durationMs / 1000 : 0;
    if (this.speechEl) {
      this.speechEl.textContent = this.speechText;
      this.speechEl.hidden = !this.speechText;
    }
  }

  setSitting(sitting, seatPos = null, seatYaw = 0, seatHeight = 0.24) {
    this.isSitting = Boolean(sitting);
    this.seatHeight = seatHeight;
    if (this.isSitting && seatPos) {
      this.group.position.set(seatPos[0], 0, seatPos[1]);
      this.group.rotation.y = seatYaw;
      this.playClip('Idle');
    } else if (this.root) {
      this.root.position.y = 0;
      this.root.rotation.x = 0;
    }
  }

  triggerEmote(type = 'wave') {
    if (type === 'wave') {
      this.triggerWave();
      this.say('Hello, fellow chemist!');
      sound.playWave();
    } else if (type === 'cheer') {
      this.triggerCelebrate();
      this.say('DSE Chem mastery!');
      sound.playCorrect(2);
      this.room?.spawnCelebrationBurst(this.group.position, '#FFD166');
    } else if (type === 'eureka') {
      this.triggerCurious();
      this.say('Aha! Reaction balanced!');
      sound.playPop();
      this.room?.spawnCelebrationBurst(this.group.position, '#41EECE');
    } else if (type === 'heart') {
      this.triggerWave();
      this.say('Cozy lab vibes!');
      sound.playHeart();
      this.room?.spawnCelebrationBurst(this.group.position, '#F472B6');
    }
  }

  setMoveInput(x, y) {
    this.moveInput.x = x;
    this.moveInput.y = y;
  }

  setNearbyPlayer(posOrNull) {
    this.nearbyPlayerPos = posOrNull;
  }

  spawnSafe(placements, preferred = [0.0, 1.55]) {
    this.updatePlacements(placements);
    if (this.mode === 'npc') {
      // Place NPC host on a walkable interior tile well away from bottom edge
      const interior = this.reachable.filter(([cx, cz]) => cx >= 1 && cx <= 7 && cz >= 1 && cz <= 7);
      const pool = interior.length > 0 ? interior : this.reachable;
      let best = pool[0] || [4, 5];
      let bestScore = Infinity;
      for (const [cx, cz] of pool) {
        const wx = cx - 4.5;
        const wz = cz - 4.5;
        const score = Math.hypot(wx - (-1.4), wz - 0.7);
        if (score < bestScore) {
          bestScore = score;
          best = [cx, cz];
        }
      }
      this.currentCell = best;
      const [hx, hz] = clampInterior(best[0] - 4.5, best[1] - 4.5);
      this.group.position.set(hx, 0, hz);
      this.path = [];
      return;
    }

    let target = clampInterior(preferred[0], preferred[1]);
    const floorObbs = (this.placements || [])
      .filter((p) => p.layer !== 'surface' && p.layer !== 'wall')
      .map(getPlacementObb);
    const hitsAnyObb = floorObbs.some((o) => pointInsideObb(target[0] + 5, target[1] + 5, o, this.radius));
    if (hitsAnyObb || isInsideBoxes(target[0], target[1], this.radius, this.boxes)) {
      const interior = this.reachable.filter(([cx, cz]) => cx >= 1 && cx <= 8 && cz >= 1 && cz <= 8);
      const pool = interior.length > 0 ? interior : this.reachable;
      let best = pool[0] || [5, 6];
      let bestDist = Infinity;
      for (const [cx, cz] of pool) {
        const wx = cx - 4.5;
        const wz = cz - 4.5;
        const d = Math.hypot(wx - target[0], wz - target[1]);
        if (d < bestDist) {
          bestDist = d;
          best = [cx, cz];
        }
      }
      target = [best[0] - 4.5, best[1] - 4.5];
    }
    const [sx, sz] = resolveContinuousCollision(target[0], target[1], this.placements, this.radius);
    this.group.position.set(sx, 0, sz);
  }

  updatePlacements(placements) {
    this.placements = placements || [];
    this.boxes = this.placements
      .filter((p) => p.layer !== 'surface' && p.layer !== 'wall')
      .map((p) => ({
        minX: p.x - 5 + 0.04,
        maxX: p.x + p.w - 5 - 0.04,
        minZ: p.z - 5 + 0.04,
        maxZ: p.z + p.d - 5 - 0.04
      }));
    this.blocked = buildWalkableGrid(this.placements, 10);
    const { cells } = bfsAllReachable(this.blocked, [9, 9]);
    this.reachable = cells.length > 0 ? cells : [[9, 9]];

    if (this.mode === 'npc') {
      if (this.blocked[this.currentCell[1]]?.[this.currentCell[0]]) {
        const fallback = this.reachable.find(([cx, cz]) => cx >= 1 && cx <= 8 && cz >= 1 && cz <= 8) || this.reachable[0] || [8, 8];
        this.currentCell = fallback;
        const [hx, hz] = clampInterior(fallback[0] - 4.5, fallback[1] - 4.5);
        this.group.position.set(hx, 0, hz);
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

    if (this.jumpTimer > 0) {
      this.jumpTimer = Math.max(0, this.jumpTimer - dt);
      const p = 1 - this.jumpTimer / this.jumpDuration;
      this.group.position.y = Math.sin(p * Math.PI) * 0.34;
    } else if (this.group.position.y !== 0) {
      this.group.position.y = 0;
    }
    if (this.contactShadow) {
      this.contactShadow.position.y = 0.008 - this.group.position.y;
      const airScale = Math.max(0.65, 0.92 - this.group.position.y * 0.45);
      this.contactShadow.scale.set(airScale, airScale, 1);
    }

    if (this.speechTimer > 0) {
      this.speechTimer = Math.max(0, this.speechTimer - dt);
      if (this.speechTimer <= 0 && this.speechEl) {
        this.speechEl.hidden = true;
      }
    }

    if (this.root) {
      if (this.isSitting) {
        this.root.position.y = this.seatHeight;
        this.root.rotation.x = -0.14;
      } else {
        if (this.root.position.y !== 0) this.root.position.y = 0;
        if (this.root.rotation.x !== 0) this.root.rotation.x = 0;
      }
      if (this.curiousTimer > 0) {
        this.curiousTimer = Math.max(0, this.curiousTimer - dt);
        const p = 1 - this.curiousTimer / this.curiousDuration;
        this.root.rotation.z = Math.sin(p * Math.PI * 2) * 0.16;
      } else if (Math.abs(this.root.rotation.z) > 0.001) {
        this.root.rotation.z = 0;
      }

      if (!this.reducedMotion) {
        this.breathClock += dt;
        const isIdle = !this.activeClip || this.activeClip === this.clips.Idle;
        const targetScaleY = isIdle ? 1 + 0.014 * Math.sin(this.breathClock * 2.4) : 1.0;
        this.root.scale.y += (targetScaleY - this.root.scale.y) * Math.min(1, dt * 8);
      }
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
      if (this.isSitting) this.setSitting(false);
      // Derive screen-space walking direction dynamically from current camera orientation
      const camForwardXZ = new T.Vector3();
      this.room.camera.getWorldDirection(camForwardXZ);
      camForwardXZ.y = 0;
      if (camForwardXZ.lengthSq() < 1e-6) camForwardXZ.set(-1, 0, -1);
      camForwardXZ.normalize();
      const camRightXZ = new T.Vector3().crossVectors(camForwardXZ, new T.Vector3(0, 1, 0)).normalize();

      const moveDir = new T.Vector3()
        .addScaledVector(camRightXZ, ix)
        .addScaledVector(camForwardXZ, iy);
      if (moveDir.lengthSq() > 1e-6) moveDir.normalize();

      const wx = moveDir.x;
      const wz = moveDir.z;
      const speed = 2.45;
      const nextX = this.group.position.x + wx * speed * dt;
      const nextZ = this.group.position.z + wz * speed * dt;

      const [rx, rz] = resolveContinuousCollision(nextX, nextZ, this.placements, this.radius);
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
        const [ctx, ctz] = clampInterior(tx - 4.5, tz - 4.5);
        const targetPos = new T.Vector3(ctx, 0, ctz);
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
          const [nx, nz] = clampInterior(this.group.position.x, this.group.position.z);
          this.group.position.x = nx;
          this.group.position.z = nz;
        }
      } else {
        this.playClip('Idle');
        this.pauseTimer -= dt;
        if (this.pauseTimer <= 0) {
          const pool = this.reachable.filter(([cx, cz]) => cx >= 1 && cx <= 8 && cz >= 1 && cz <= 8);
          const choices = pool.length > 1 ? pool : this.reachable;
          const pick = choices[Math.floor(Math.random() * choices.length)];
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
    if (this.speechEl && !this.speechEl.hidden) {
      this.speechEl.style.left = `${sx}px`;
      this.speechEl.style.top = `${sy - 30}px`;
    }
  }

  destroy() {
    this.room.scene.remove(this.group);
    disposeObjectMaterials(this.root);
    this.nameEl?.remove();
    this.speechEl?.remove();
  }
}
