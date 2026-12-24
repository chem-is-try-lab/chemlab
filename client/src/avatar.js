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
import { COAT_COLOR_BY_ID, EYE_STYLE_CHOICES, HAIR_COLOR_HEX, SKIN_COLOR_HEX } from '../../config/gameRules.js';

const INNER_BOUND = 4.58; // 5.0 half-floor minus 0.42m capsule + baseboard clearance
const APPEARANCE_KEYS = new Set([
  'gender', 'skinColor', 'hairStyle', 'hairColor', 'coatStyle', 'coatColor',
  'eyeStyle', 'browStyle', 'earStyle', 'mouthStyle', 'noseStyle'
]);
const EYE_COLOR_MAP = Object.fromEntries(EYE_STYLE_CHOICES.map(([id, , hex]) => [id, hex]));

let cachedFabricTex = null;
function getFabricWeaveTexture(highRes = false) {
  if (!highRes) return null;
  if (cachedFabricTex) return cachedFabricTex;
  if (typeof document === 'undefined') return null;
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#F7F7F7';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(0,0,0,0.035)';
  ctx.lineWidth = 1;
  for (let i = 0; i < size; i += 4) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(size, i); ctx.stroke();
  }
  const tex = new T.CanvasTexture(c);
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = T.SRGBColorSpace;
  cachedFabricTex = tex;
  return tex;
}

function buildMaleHairGroup(styleId, hairHex) {
  const grp = new T.Group();
  grp.name = `CustomMaleHair_${styleId}`;
  const mat = new T.MeshStandardMaterial({ color: hairHex, roughness: 0.62, metalness: 0.04 });
  const cap = new T.Mesh(new T.SphereGeometry(0.305, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.56), mat);
  cap.position.set(0, 0.04, -0.015);
  grp.add(cap);
  if (styleId === 'side_part') {
    const swoop = new T.Mesh(new T.BoxGeometry(0.32, 0.10, 0.16), mat);
    swoop.position.set(0.06, 0.21, 0.19);
    swoop.rotation.z = -0.22;
    grp.add(swoop);
  } else if (styleId === 'slick_back') {
    const crest = new T.Mesh(new T.CylinderGeometry(0.14, 0.18, 0.28, 14), mat);
    crest.rotation.x = Math.PI * 0.42;
    crest.position.set(0, 0.24, 0.02);
    grp.add(crest);
  } else {
    // short_classic
    const fringe = new T.Mesh(new T.BoxGeometry(0.38, 0.085, 0.14), mat);
    fringe.position.set(0, 0.16, 0.21);
    fringe.rotation.x = 0.25;
    grp.add(fringe);
  }
  return grp;
}

function buildMouthMesh(mouthStyle = 'smile') {
  const grp = new T.Group();
  grp.name = 'CustomFaceMouth';
  const lipMat = new T.MeshStandardMaterial({ color: '#C84B59', roughness: 0.42 });
  if (mouthStyle === 'grin') {
    const smile = new T.Mesh(new T.TorusGeometry(0.044, 0.011, 10, 18, Math.PI), lipMat);
    smile.rotation.z = Math.PI;
    smile.position.set(0, 0.015, 0);
    const toothMat = new T.MeshStandardMaterial({ color: '#FFFDF9', roughness: 0.3 });
    const teeth = new T.Mesh(new T.BoxGeometry(0.062, 0.018, 0.012), toothMat);
    teeth.position.set(0, 0.008, -0.002);
    grp.add(smile, teeth);
  } else if (mouthStyle === 'cat') {
    for (const sx of [-0.02, 0.02]) {
      const arc = new T.Mesh(new T.TorusGeometry(0.02, 0.0085, 8, 14, Math.PI), lipMat);
      arc.rotation.z = Math.PI;
      arc.position.set(sx, 0.014, 0);
      grp.add(arc);
    }
  } else if (mouthStyle === 'serene') {
    const line = new T.Mesh(new T.CapsuleGeometry(0.007, 0.044, 4, 8), lipMat);
    line.rotation.z = Math.PI / 2;
    grp.add(line);
  } else {
    const smile = new T.Mesh(new T.TorusGeometry(0.032, 0.0085, 8, 16, Math.PI * 0.88), lipMat);
    smile.rotation.z = Math.PI + 0.19;
    smile.position.set(0, 0.012, 0);
    grp.add(smile);
  }
  return grp;
}

export function applyAvatarAppearance(root, avatarVariantMap = {}, { highRes = null } = {}) {
  const isHighRes = highRes ?? (typeof navigator !== 'undefined' ? (navigator.deviceMemory ?? 8) >= 4 : false);
  const fabricTex = getFabricWeaveTexture(isHighRes);
  const rawHair = avatarVariantMap?.hairStyle || 'bob';
  const chosenHair = rawHair === 'spiky' ? 'ponytail' : rawHair;
  const isMaleHair = chosenHair === 'short_classic' || chosenHair === 'side_part' || chosenHair === 'slick_back';
  const chosenCoat = avatarVariantMap?.coatStyle || 'classic';
  const chosenHairHex = HAIR_COLOR_HEX[avatarVariantMap?.hairColor] || HAIR_COLOR_HEX.chestnut;
  const coatPal = COAT_COLOR_BY_ID.get(avatarVariantMap?.coatColor) || COAT_COLOR_BY_ID.get('ivory_mint');
  const eyeStyle = avatarVariantMap?.eyeStyle || 'bright';
  const browStyle = avatarVariantMap?.browStyle || 'soft';
  const earStyle = avatarVariantMap?.earStyle || 'classic';
  const mouthStyle = avatarVariantMap?.mouthStyle || 'smile';
  const noseStyle = avatarVariantMap?.noseStyle || 'classic';
  const eyeHex = EYE_COLOR_MAP[eyeStyle] || '#2A211C';
  const skinHex = SKIN_COLOR_HEX[avatarVariantMap?.skinColor] || null;

  let headAnchor = null;
  let noseNode = null;

  root.traverse((o) => {
    if (o.name === 'HeadRoot') headAnchor = o;
    if (o.name === 'ButtonNose') noseNode = o;
    if (o.name === 'Smile') o.visible = false;
    if (o.name?.startsWith('HairStyle_')) {
      o.visible = !isMaleHair && o.name === `HairStyle_${chosenHair}`;
    }
    if (o.name?.startsWith('CoatStyle_')) {
      o.visible = o.name === `CoatStyle_${chosenCoat}`;
    }
    if (o.name?.startsWith('Brow_')) {
      const side = o.name.endsWith('_-1') ? -1 : 1;
      if (o.userData.baseY == null) o.userData.baseY = o.position.y;
      if (browStyle === 'bold') {
        o.scale.set(1.38, 1.6, 1.15);
        o.rotation.z = 0;
        o.position.y = o.userData.baseY + 0.004;
      } else if (browStyle === 'classic') {
        o.scale.set(1.22, 1.0, 1.0);
        o.rotation.z = 0;
        o.position.y = o.userData.baseY - 0.004;
      } else if (browStyle === 'gentle') {
        o.scale.set(1.0, 0.9, 1.0);
        o.rotation.z = side * 0.22;
        o.position.y = o.userData.baseY;
      } else {
        // soft
        o.scale.set(1.0, 0.85, 1.0);
        o.rotation.z = -side * 0.14;
        o.position.y = o.userData.baseY + 0.006;
      }
    }
    if (o.name?.startsWith('Ear_')) {
      o.scale.setScalar(earStyle === 'classic' ? 1.0 : 1.12);
    }
    if (o.name?.startsWith('Iris_')) {
      const s = eyeStyle === 'curious' ? 1.2 : eyeStyle === 'cheerful' ? 1.14 : eyeStyle === 'calm' ? 0.92 : 1.05;
      o.scale.set(s, eyeStyle === 'calm' ? 0.72 : eyeStyle === 'scholar' ? 0.88 : s, 1.0);
    }
    if (o.name?.startsWith('Sclera_')) {
      o.scale.set(1.0, eyeStyle === 'calm' ? 0.78 : eyeStyle === 'curious' ? 1.14 : 1.0, 1.0);
    }
    if (o.name?.startsWith('Lash_')) {
      o.scale.set(eyeStyle === 'cheerful' || eyeStyle === 'curious' ? 1.26 : 1.0, eyeStyle === 'calm' ? 0.75 : 1.0, 1.0);
    }
    if (o.name?.startsWith('CatchHi_') || o.name?.startsWith('CatchLo_')) {
      o.visible = eyeStyle !== 'calm';
      const cs = eyeStyle === 'cheerful' ? 1.55 : eyeStyle === 'curious' ? 1.35 : eyeStyle === 'scholar' ? 0.85 : 1.0;
      o.scale.setScalar(cs);
    }
    if (o.isMesh) {
      const mats = [o.material].flat();
      let cloned = false;
      const nextMats = mats.map((mat) => {
        if (!mat?.color) return mat;
        if (mat.name === 'skin' || mat.name === 'eye') {
          if (!mat.userData?.clonedPerAvatar) {
            const c = mat.clone();
            c.userData = { ...c.userData, clonedPerAvatar: true };
            cloned = true;
            if (c.name === 'skin' && skinHex) c.color.set(skinHex);
            if (c.name === 'eye') c.color.set(eyeHex);
            return c;
          }
        }
        if (mat.name === 'mat_hair') mat.color.set(chosenHairHex);
        else if (mat.name === 'eye') mat.color.set(eyeHex);
        else if (mat.name === 'skin' && skinHex) mat.color.set(skinHex);
        else if (coatPal) {
          if (mat.name === 'mat_primary') {
            mat.color.set(coatPal.coat);
            if (fabricTex && !mat.map) { mat.map = fabricTex; mat.needsUpdate = true; }
          } else if (mat.name === 'mat_sweater') {
            mat.color.set(coatPal.sweater);
            if (fabricTex && !mat.map) { mat.map = fabricTex; mat.needsUpdate = true; }
          } else if (mat.name === 'mat_tie') mat.color.set(coatPal.tie);
          else if (mat.name === 'mat_accent') mat.color.set(coatPal.accent);
          else if (mat.name === 'mat_pants') mat.color.set(coatPal.skirt);
        }
        return mat;
      });
      if (cloned) {
        o.material = Array.isArray(o.material) ? nextMats : nextMats[0];
      }
    }
  });

  if (noseNode) {
    if (noseStyle === 'petite') noseNode.scale.set(0.55, 0.55, 0.55);
    else if (noseStyle === 'bridge') noseNode.scale.set(0.85, 1.85, 1.55);
    else if (noseStyle === 'cute_dot') noseNode.scale.set(1.45, 1.25, 1.45);
    else noseNode.scale.set(1.15, 1.15, 1.15);
  }

  // Attach procedural male hair, mouth, and ear studs anchored directly to HeadRoot (flush with head)
  const anchor = headAnchor || noseNode?.parent || root;
  root.traverse((o) => {
    if (o.name?.startsWith('CustomMaleHair_') || o.name === 'CustomFaceMouth' || o.name?.startsWith('CustomEarStud_')) {
      o.parent?.remove(o);
    }
  });

  if (isMaleHair) {
    const hairGrp = buildMaleHairGroup(chosenHair, chosenHairHex);
    anchor.add(hairGrp);
  }
  const mouth = buildMouthMesh(mouthStyle);
  mouth.position.set(0, -0.092, 0.296);
  anchor.add(mouth);

  if (earStyle === 'pearl_stud') {
    const studMat = new T.MeshStandardMaterial({
      color: '#FFFDF9',
      metalness: 0.12,
      roughness: 0.14
    });
    for (const sx of [-0.308, 0.308]) {
      const stud = new T.Mesh(new T.SphereGeometry(0.044, 12, 12), studMat);
      stud.name = `CustomEarStud_${sx}`;
      stud.position.set(sx, -0.068, 0.055);
      anchor.add(stud);
    }
  } else if (earStyle === 'gold_hoop') {
    const hoopMat = new T.MeshStandardMaterial({
      color: '#F59E0B',
      metalness: 0.88,
      roughness: 0.2
    });
    for (const sx of [-0.308, 0.308]) {
      const hoop = new T.Mesh(new T.TorusGeometry(0.044, 0.011, 10, 18), hoopMat);
      hoop.name = `CustomEarStud_${sx}`;
      hoop.rotation.y = Math.PI / 2;
      hoop.position.set(sx, -0.095, 0.045);
      anchor.add(hoop);
    }
  }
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
    this.gridW = 10;
    this.gridD = 10;
    this.boxes = [];
    this.blocked = buildWalkableGrid([], 10, 10);
    this.reachable = [[9, 9]];
    this.currentCell = [9, 9];
    this.path = [];
    this.scriptedWaypoints = null;
    this.scriptedResolve = null;
    this.scriptedSpeed = 2.65;
    this.scriptedStopDist = 0.72;
    this.carryGroup = this._buildCarryTray();
    this.carryGroup.visible = false;
    this.group.add(this.carryGroup);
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
      if (!variantId || APPEARANCE_KEYS.has(slot)) continue;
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

  _buildCarryTray() {
    const grp = new T.Group();
    grp.position.set(0, 0.56, 0.38);
    const wood = new T.MeshStandardMaterial({ color: '#9E683B', roughness: 0.65 });
    const glass = new T.MeshPhysicalMaterial({ color: '#d8c3a5', roughness: 0.25, transparent: true, opacity: 0.68 });
    const liq = new T.MeshStandardMaterial({ color: '#a8845a', roughness: 0.35 });
    const tray = new T.Mesh(new T.BoxGeometry(0.46, 0.028, 0.28), wood);
    const f1 = new T.Mesh(new T.CylinderGeometry(0.055, 0.058, 0.14, 12), glass);
    f1.position.set(-0.1, 0.085, 0);
    const l1 = new T.Mesh(new T.CylinderGeometry(0.046, 0.048, 0.04, 12), liq);
    l1.position.set(-0.1, 0.04, 0);
    const f2 = new T.Mesh(new T.ConeGeometry(0.068, 0.15, 12), glass);
    f2.position.set(0.09, 0.09, 0);
    const l2 = new T.Mesh(new T.CylinderGeometry(0.04, 0.058, 0.036, 12), liq);
    l2.position.set(0.09, 0.038, 0);
    grp.add(tray, f1, l1, f2, l2);
    return grp;
  }

  setCarryingApparatus(active, label = '') {
    if (this.carryGroup) this.carryGroup.visible = Boolean(active);
    if (label) this.say(label);
  }

  walkToWorldPoint(targetX, targetZ, { speed = 2.65, stopDist = 0.72 } = {}) {
    if (this.scriptedResolve) {
      const prev = this.scriptedResolve;
      this.scriptedResolve = null;
      this.scriptedWaypoints = null;
      prev(false);
    }
    if (this.reducedMotion) {
      const [rx, rz] = resolveContinuousCollision(targetX, targetZ, this.placements, this.radius, this.gridW, this.gridD);
      this.group.position.x = rx;
      this.group.position.z = rz;
      return Promise.resolve(true);
    }
    const halfW = this.gridW / 2;
    const halfD = this.gridD / 2;
    const curCell = [
      Math.max(0, Math.min(this.gridW - 1, Math.floor(this.group.position.x + halfW))),
      Math.max(0, Math.min(this.gridD - 1, Math.floor(this.group.position.z + halfD)))
    ];
    let goalCell = [
      Math.max(0, Math.min(this.gridW - 1, Math.floor(targetX + halfW))),
      Math.max(0, Math.min(this.gridD - 1, Math.floor(targetZ + halfD)))
    ];
    if (this.blocked[goalCell[1]]?.[goalCell[0]]) {
      let best = goalCell;
      let bestD = Infinity;
      for (const [cx, cz] of this.reachable) {
        const d = Math.hypot(cx + 0.5 - halfW - targetX, cz + 0.5 - halfD - targetZ);
        if (d < bestD) { bestD = d; best = [cx, cz]; }
      }
      goalCell = best;
    }
    const cellPath = shortestPath(this.blocked, curCell, goalCell);
    const waypoints = cellPath.map(([cx, cz]) => [cx + 0.5 - halfW, cz + 0.5 - halfD]);
    if (waypoints.length === 0) waypoints.push([targetX, targetZ]);
    else waypoints[waypoints.length - 1] = [goalCell[0] + 0.5 - halfW, goalCell[1] + 0.5 - halfD];

    this.scriptedWaypoints = waypoints;
    this.scriptedSpeed = speed;
    this.scriptedStopDist = stopDist;
    return new Promise((resolve) => {
      this.scriptedResolve = resolve;
    });
  }

  updatePlacements(placements, gridW = this.gridW || 10, gridD = this.gridD || 10) {
    this.gridW = gridW;
    this.gridD = gridD;
    const halfW = gridW / 2;
    const halfD = gridD / 2;
    this.placements = placements || [];
    this.boxes = this.placements
      .filter((p) => p.layer !== 'surface' && p.layer !== 'wall')
      .map((p) => ({
        minX: p.x - halfW + 0.04,
        maxX: p.x + p.w - halfW - 0.04,
        minZ: p.z - halfD + 0.04,
        maxZ: p.z + p.d - halfD - 0.04
      }));
    this.blocked = buildWalkableGrid(this.placements, gridW, gridD);
    const { cells } = bfsAllReachable(this.blocked, [gridW - 1, gridD - 1]);
    this.reachable = cells.length > 0 ? cells : [[gridW - 1, gridD - 1]];

    if (this.mode === 'npc') {
      if (this.blocked[this.currentCell[1]]?.[this.currentCell[0]]) {
        const fallback = this.reachable.find(([cx, cz]) => cx >= 1 && cx <= gridW - 2 && cz >= 1 && cz <= gridD - 2) || this.reachable[0] || [gridW - 2, gridD - 2];
        this.currentCell = fallback;
        const hx = Math.max(-(halfW - 0.55), Math.min(halfW - 0.55, fallback[0] + 0.5 - halfW));
        const hz = Math.max(-(halfD - 0.55), Math.min(halfD - 0.55, fallback[1] + 0.5 - halfD));
        this.group.position.set(hx, 0, hz);
        this.path = [];
      } else if (this.path.some(([px, pz]) => this.blocked[pz]?.[px])) {
        this.path = [];
      }
    } else {
      const [nx, nz] = resolveContinuousCollision(
        this.group.position.x,
        this.group.position.z,
        this.placements,
        this.radius,
        gridW,
        gridD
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
      if (this.scriptedResolve) {
        const done = this.scriptedResolve;
        this.scriptedResolve = null;
        this.scriptedWaypoints = null;
        done(false);
      }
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

      const [rx, rz] = resolveContinuousCollision(nextX, nextZ, this.placements, this.radius, this.gridW, this.gridD);
      this.group.position.x = rx;
      this.group.position.z = rz;

      const targetYaw = Math.atan2(wx, wz);
      const targetQuat = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), targetYaw);
      this.group.quaternion.slerp(targetQuat, Math.min(1, dt / 0.14));

      if (this.waveTimer <= 0) this.playClip('Walk');
    } else if (this.scriptedWaypoints && this.scriptedWaypoints.length > 0) {
      if (this.isSitting) this.setSitting(false);
      const [wx, wz] = this.scriptedWaypoints[0];
      const dx = wx - this.group.position.x;
      const dz = wz - this.group.position.z;
      const dist = Math.hypot(dx, dz);
      const isLast = this.scriptedWaypoints.length === 1;
      const arriveDist = isLast ? this.scriptedStopDist : 0.22;
      if (dist <= arriveDist) {
        this.scriptedWaypoints.shift();
        if (this.scriptedWaypoints.length === 0) {
          this.scriptedWaypoints = null;
          const done = this.scriptedResolve;
          this.scriptedResolve = null;
          if (this.waveTimer <= 0) this.playClip('Idle');
          done?.(true);
        }
      } else {
        const step = Math.min(dist, this.scriptedSpeed * dt);
        const nx = this.group.position.x + (dx / dist) * step;
        const nz = this.group.position.z + (dz / dist) * step;
        const [rx, rz] = resolveContinuousCollision(nx, nz, this.placements, this.radius, this.gridW, this.gridD);
        this.group.position.x = rx;
        this.group.position.z = rz;
        const targetYaw = Math.atan2(dx, dz);
        const targetQuat = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), targetYaw);
        this.group.quaternion.slerp(targetQuat, Math.min(1, dt / 0.12));
        if (this.carryGroup?.visible) {
          this.carryGroup.position.y = 0.56 + Math.sin(this.breathClock * 9.5) * 0.018;
        }
        if (this.waveTimer <= 0) this.playClip('Walk');
      }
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
