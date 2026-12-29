import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ANIMAL_SKIN_BY_ID, getAnimalLimbType } from '../../config/animalSkins.js';

const animalGlbLoader = typeof window !== 'undefined' ? new GLTFLoader() : null;
const animalGlbCache = new Map();
const animalGlbPending = new Map();

function loadAnimalHeadGlb(skinId) {
  if (!animalGlbLoader || !skinId) return Promise.resolve(null);
  if (animalGlbCache.has(skinId)) return Promise.resolve(animalGlbCache.get(skinId));
  if (animalGlbPending.has(skinId)) return animalGlbPending.get(skinId);
  const p = new Promise((resolve) => {
    animalGlbLoader.load(
      `/assets/models/animals/${skinId}.glb?v=38`,
      (gltf) => {
        const scene = gltf?.scene || null;
        if (scene) animalGlbCache.set(skinId, scene);
        animalGlbPending.delete(skinId);
        resolve(scene);
      },
      undefined,
      () => {
        animalGlbPending.delete(skinId);
        resolve(null);
      }
    );
  });
  animalGlbPending.set(skinId, p);
  return p;
}

function cloneAndTintAnimalGlb(glbScene, tone) {
  const clone = glbScene.clone(true);
  clone.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const next = mats.map((m) => {
      if (!m) return m;
      const cm = m.clone();
      if (cm.name === 'mat_base' && tone?.base) cm.color.set(tone.base);
      else if (cm.name === 'mat_muzzle' && tone?.muzzle) cm.color.set(tone.muzzle);
      else if (cm.name === 'mat_accent' && tone?.accent) cm.color.set(tone.accent);
      else if (cm.name === 'mat_detail' && tone?.detail) cm.color.set(tone.detail);
      if (tone?.royal) {
        cm.metalness = Math.max(cm.metalness ?? 0, 0.34);
        cm.roughness = Math.min(cm.roughness ?? 1, 0.24);
        if (cm.emissive && (tone.auraColor || tone.base)) {
          cm.emissive.set(tone.auraColor || tone.base);
          cm.emissiveIntensity = 0.14;
        }
      }
      return cm;
    });
    o.material = Array.isArray(o.material) ? next : next[0];
  });
  return clone;
}

function getTone(skinId, toneIdx = '0') {
  const skin = ANIMAL_SKIN_BY_ID.get(skinId);
  if (!skin) return null;
  const idx = Math.max(0, Math.min(3, Number(toneIdx) || 0));
  return { skin, tone: skin.tones[idx] || skin.tones[0] };
}

const furTexCache = new Map();
function getAnimalSurfaceTexture(hex) {
  if (typeof document === 'undefined') return null;
  const key = String(hex).toLowerCase();
  if (furTexCache.has(key)) return furTexCache.get(key);
  try {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = hex;
    ctx.fillRect(0, 0, 128, 128);
    // Subtle organic fur/feather micro-grain
    let seed = 0;
    for (let i = 0; i < key.length; i++) seed = (seed * 31 + key.charCodeAt(i)) >>> 0;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 420; i++) {
      const x = rnd() * 128;
      const y = rnd() * 128;
      const len = 4 + rnd() * 7;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.07)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rnd() - 0.5) * 2.4, y + len);
      ctx.stroke();
    }
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = T.RepeatWrapping;
    tex.wrapT = T.RepeatWrapping;
    furTexCache.set(key, tex);
    return tex;
  } catch {
    return null;
  }
}

function mat(hex, roughness = 0.52, metalness = 0.04, textured = false) {
  if (textured) {
    const tex = getAnimalSurfaceTexture(hex);
    if (tex) {
      return new T.MeshStandardMaterial({
        map: tex,
        bumpMap: tex,
        bumpScale: 0.012,
        roughness,
        metalness
      });
    }
  }
  return new T.MeshStandardMaterial({ color: hex, roughness, metalness });
}

function addMesh(parent, geo, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new T.Mesh(geo, material);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  if (sx !== 1 || sy !== 1 || sz !== 1) m.scale.set(sx, sy, sz);
  parent.add(m);
  return m;
}

function addSmileMouth(grp, { y = -0.095, z = 0.34, w = 0.036, color = '#4A2528' } = {}) {
  const mouthMat = mat(color, 0.38, 0.05);
  // Upward-curving cheerful smile arc
  addMesh(grp, new T.TorusGeometry(w, 0.0075, 8, 16, Math.PI * 0.72), mouthMat, 0, y + w * 0.35, z, 0, 0, Math.PI * 1.14);
}

function addCuteEyes(grp, { x = 0.105, y = 0.046, z = 0.286, r = 0.037, angry = false } = {}) {
  const pupilMat = mat('#111827', 0.12, 0.1);
  const irisMat = mat('#2D3748', 0.22, 0.06);
  const scleraMat = mat('#FFFFFF', 0.25, 0.02);
  const shine = new T.MeshBasicMaterial({ color: '#FFFFFF' });
  const blushMat = mat('#F7A8B8', 0.75, 0.0);
  const lashMat = mat('#1F2937', 0.35, 0.04);
  for (const s of [-1, 1]) {
    const eg = new T.Group();
    eg.position.set(s * x, y, z);
    eg.rotation.y = s * 0.22;
    addMesh(eg, new T.SphereGeometry(r * 1.20, 14, 12), scleraMat, 0, 0, -0.004, 0, 0, 0, 1.02, 1.08, 0.45);
    addMesh(eg, new T.SphereGeometry(r * 1.04, 12, 10), irisMat, 0, 0, 0.0, 0, 0, 0, 1.0, 1.06, 0.50);
    addMesh(eg, new T.SphereGeometry(r * 0.84, 12, 10), pupilMat, 0, 0, 0.005, 0, 0, 0, 1.0, 1.05, 0.55);
    addMesh(eg, new T.SphereGeometry(r * 0.36, 8, 8), shine, -0.009, r * 0.30, r * 0.54);
    addMesh(eg, new T.SphereGeometry(r * 0.18, 6, 6), shine, 0.009, -r * 0.18, r * 0.52);
    if (angry) {
      addMesh(eg, new T.BoxGeometry(r * 2.1, 0.013, 0.016), lashMat, 0, r * 1.02, 0.012, 0, 0, -s * 0.22);
    } else {
      // Gentle cheerful arched upper lash line (uplifted expression)
      addMesh(eg, new T.TorusGeometry(r * 1.15, 0.0055, 6, 12, Math.PI * 0.65), lashMat, 0, r * 0.18, 0.010, 0, 0, Math.PI * 0.175);
    }
    grp.add(eg);
    // Natural soft cheek warmth
    addMesh(grp, new T.SphereGeometry(0.028, 10, 8), blushMat, s * (x + 0.056), y - 0.068, z - 0.018, 0, s * 0.35, 0, 1.15, 0.62, 0.3);
  }
}

function addRoundEars(grp, outerHex, innerHex, { x = 0.22, y = 0.24, z = -0.02, r = 0.11 } = {}) {
  const mOut = mat(outerHex, 0.56, 0.04, true);
  const mIn = mat(innerHex, 0.5);
  for (const s of [-1, 1]) {
    addMesh(grp, new T.SphereGeometry(r, 14, 12), mOut, s * x, y, z, 0, 0, 0, 1, 1, 0.55);
    addMesh(grp, new T.SphereGeometry(r * 0.62, 12, 10), mIn, s * x, y, z + r * 0.34, 0, 0, 0, 1, 1, 0.35);
  }
}

function addPointedEars(grp, outerHex, innerHex, { x = 0.19, y = 0.26, z = 0.0, r = 0.10, h = 0.20, tilt = 0.28 } = {}) {
  const mOut = mat(outerHex, 0.54, 0.04, true);
  const mIn = mat(innerHex, 0.5);
  for (const s of [-1, 1]) {
    addMesh(grp, new T.ConeGeometry(r, h, 12), mOut, s * x, y, z, 0.12, 0, -s * tilt, 1, 1, 0.6);
    addMesh(grp, new T.ConeGeometry(r * 0.58, h * 0.68, 10), mIn, s * x, y - 0.01, z + 0.032, 0.12, 0, -s * tilt, 1, 1, 0.45);
  }
}

function addSnout(grp, muzzleHex, noseHex, { y = -0.055, z = 0.268, rx = 0.125, ry = 0.088, rz = 0.095, noseR = 0.034 } = {}) {
  addMesh(grp, new T.SphereGeometry(1, 16, 12), mat(muzzleHex, 0.52, 0.04, true), 0, y, z, 0, 0, 0, rx, ry, rz);
  addMesh(grp, new T.SphereGeometry(noseR, 12, 10), mat(noseHex, 0.25, 0.08), 0, y + ry * 0.45, z + rz * 0.88, 0, 0, 0, 1.2, 0.85, 0.8);
  // Glossy nose catchlight + warm friendly smile
  addMesh(grp, new T.SphereGeometry(noseR * 0.26, 8, 8), new T.MeshBasicMaterial({ color: '#FFFFFF' }), -noseR * 0.35, y + ry * 0.58, z + rz * 1.15);
  addSmileMouth(grp, { y: y - ry * 0.38, z: z + rz * 0.92, w: Math.min(0.042, rx * 0.32) });
}

export function buildAnimalHeadGroup(skinId, toneIdx = '0') {
  const data = getTone(skinId, toneIdx);
  if (!data) return null;
  const { tone } = data;
  const grp = new T.Group();
  grp.name = 'CustomAnimalHead';

  // Synchronous path when Blender .glb is already cached
  if (animalGlbCache.has(skinId)) {
    grp.add(cloneAndTintAnimalGlb(animalGlbCache.get(skinId), tone));
    return grp;
  }

  // Fallback procedural head while Blender .glb loads asynchronously
  const fallback = buildProceduralAnimalHead(skinId, tone);
  grp.add(fallback);

  if (animalGlbLoader) {
    loadAnimalHeadGlb(skinId).then((glbScene) => {
      if (!glbScene) return;
      grp.clear();
      grp.add(cloneAndTintAnimalGlb(glbScene, tone));
    });
  }
  return grp;
}

function buildProceduralAnimalHead(skinId, tone) {
  const grp = new T.Group();
  grp.name = 'FallbackAnimalHead';

  const mBase = mat(tone.base, 0.54, 0.04, true);
  const mMuz = mat(tone.muzzle, 0.50, 0.04, true);
  const mAcc = mat(tone.accent, 0.48, 0.04, true);
  const mDet = mat(tone.detail, 0.44);
  const mBlack = mat('#18181B', 0.28);

  // Subtle head shell overlay so animal head reads seamlessly
  if (skinId === 'tiger' || skinId === 'orange_cat' || skinId === 'grey_cat') {
    addPointedEars(grp, tone.base, tone.detail, { x: 0.20, y: 0.25, r: 0.095, h: 0.19, tilt: 0.26 });
    addSnout(grp, tone.muzzle, skinId === 'tiger' ? '#1F1B18' : tone.detail, { y: -0.065, z: 0.265, rx: 0.115, ry: 0.082, rz: 0.085 });
    addCuteEyes(grp, { y: 0.032, z: 0.285, angry: skinId === 'tiger' });
    // Stripes on forehead & cheeks
    for (const i of [-1, 0, 1]) {
      addMesh(grp, new T.BoxGeometry(0.032, 0.085, 0.02), mAcc, i * 0.065, 0.18, 0.255, -0.25, 0, i * 0.15);
    }
    for (const s of [-1, 1]) {
      addMesh(grp, new T.BoxGeometry(0.095, 0.022, 0.02), mAcc, s * 0.22, -0.02, 0.20, 0, s * 0.5, s * 0.12);
      addMesh(grp, new T.BoxGeometry(0.085, 0.020, 0.02), mAcc, s * 0.22, -0.06, 0.20, 0, s * 0.5, -s * 0.08);
    }
  } else if (skinId === 'lion') {
    // Lush sculpted mane ring around HeadRoot
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      addMesh(grp, new T.SphereGeometry(0.135, 12, 10), mAcc, Math.cos(a) * 0.27, Math.sin(a) * 0.27 + 0.02, -0.06, 0, 0, 0, 1, 1, 0.85);
    }
    addRoundEars(grp, tone.base, tone.muzzle, { x: 0.21, y: 0.24, z: 0.04, r: 0.085 });
    addSnout(grp, tone.muzzle, '#3B1E10', { y: -0.065, z: 0.265, rx: 0.125, ry: 0.085, rz: 0.09 });
    addCuteEyes(grp, { y: 0.038, z: 0.285 });
  } else if (skinId === 'dinosaur') {
    // Raptor crest ridges, elongated snout & toothy grin
    addMesh(grp, new T.BoxGeometry(0.24, 0.17, 0.24), mBase, 0, -0.04, 0.30);
    addMesh(grp, new T.BoxGeometry(0.22, 0.055, 0.20), mMuz, 0, -0.105, 0.295);
    for (const s of [-1, 1]) {
      addMesh(grp, new T.ConeGeometry(0.018, 0.042, 6), mat('#FFFDF5', 0.3), s * 0.08, -0.085, 0.40, Math.PI, 0, 0);
      addMesh(grp, new T.ConeGeometry(0.018, 0.042, 6), mat('#FFFDF5', 0.3), s * 0.08, -0.085, 0.34, Math.PI, 0, 0);
    }
    for (let i = 0; i < 4; i++) {
      addMesh(grp, new T.ConeGeometry(0.055, 0.11, 6), mDet, 0, 0.32 - i * 0.05, 0.05 - i * 0.12, -0.45 - i * 0.25, 0, 0);
    }
    addCuteEyes(grp, { x: 0.115, y: 0.065, z: 0.29, r: 0.036, angry: true });
  } else if (skinId === 'crocodile') {
    addMesh(grp, new T.BoxGeometry(0.26, 0.13, 0.30), mBase, 0, -0.05, 0.30);
    addMesh(grp, new T.BoxGeometry(0.24, 0.05, 0.26), mMuz, 0, -0.11, 0.29);
    for (const s of [-1, 1]) {
      for (let t = 0; t < 3; t++) {
        addMesh(grp, new T.ConeGeometry(0.014, 0.035, 6), mat('#FFFDF5', 0.3), s * 0.095, -0.085, 0.41 - t * 0.055, Math.PI, 0, 0);
      }
      // Raised eye ridges
      addMesh(grp, new T.SphereGeometry(0.065, 12, 10), mAcc, s * 0.11, 0.13, 0.20);
    }
    addCuteEyes(grp, { x: 0.11, y: 0.13, z: 0.24, r: 0.034 });
  } else if (skinId === 'french_bulldog') {
    // Tall rounded bat ears + wide flat muzzle
    for (const s of [-1, 1]) {
      addMesh(grp, new T.CapsuleGeometry(0.065, 0.13, 6, 12), mBase, s * 0.20, 0.28, -0.01, 0, 0, -s * 0.18, 1, 1, 0.55);
      addMesh(grp, new T.CapsuleGeometry(0.04, 0.09, 6, 10), mDet, s * 0.20, 0.27, 0.018, 0, 0, -s * 0.18, 1, 1, 0.4);
    }
    addSnout(grp, tone.muzzle, '#1F2937', { y: -0.07, z: 0.26, rx: 0.15, ry: 0.095, rz: 0.075, noseR: 0.042 });
    addCuteEyes(grp, { y: 0.035, z: 0.285 });
  } else if (skinId === 'shiba_inu') {
    addPointedEars(grp, tone.base, tone.accent, { x: 0.19, y: 0.25, r: 0.095, h: 0.19, tilt: 0.24 });
    addSnout(grp, tone.muzzle, '#18181B', { y: -0.065, z: 0.265, rx: 0.125, ry: 0.088, rz: 0.10 });
    // Iconic Shiba tan eyebrow dots
    for (const s of [-1, 1]) {
      addMesh(grp, new T.SphereGeometry(0.026, 10, 8), mAcc, s * 0.095, 0.105, 0.278, 0, 0, 0, 1.1, 0.85, 0.45);
    }
    addCuteEyes(grp, { y: 0.035, z: 0.285 });
  } else if (skinId === 'elephant') {
    // Big floppy fan ears + curved trunk + ivory tusks
    for (const s of [-1, 1]) {
      addMesh(grp, new T.SphereGeometry(0.22, 14, 12), mBase, s * 0.34, 0.02, -0.04, 0, -s * 0.35, 0, 0.95, 1.25, 0.22);
      addMesh(grp, new T.SphereGeometry(0.16, 12, 10), mDet, s * 0.33, 0.01, -0.01, 0, -s * 0.35, 0, 0.88, 1.15, 0.16);
      addMesh(grp, new T.ConeGeometry(0.028, 0.16, 10), mAcc, s * 0.09, -0.10, 0.33, 1.2, 0, -s * 0.2);
    }
    addMesh(grp, new T.CylinderGeometry(0.055, 0.038, 0.26, 14), mBase, 0, -0.08, 0.33, 0.95, 0, 0);
    addMesh(grp, new T.SphereGeometry(0.042, 10, 10), mBase, 0, -0.16, 0.42);
    addCuteEyes(grp, { x: 0.115, y: 0.055, z: 0.285 });
  } else if (skinId === 'rhinoceros') {
    addPointedEars(grp, tone.base, tone.muzzle, { x: 0.20, y: 0.24, r: 0.075, h: 0.14, tilt: 0.3 });
    addMesh(grp, new T.BoxGeometry(0.22, 0.13, 0.18), mMuz, 0, -0.06, 0.29);
    // Big front horn + small rear horn
    addMesh(grp, new T.ConeGeometry(0.052, 0.20, 12), mAcc, 0, 0.07, 0.36, 0.42, 0, 0);
    addMesh(grp, new T.ConeGeometry(0.032, 0.10, 10), mAcc, 0, 0.12, 0.28, 0.25, 0, 0);
    addCuteEyes(grp, { x: 0.12, y: 0.055, z: 0.28 });
  } else if (skinId === 'hippopotamus') {
    addRoundEars(grp, tone.base, tone.detail, { x: 0.18, y: 0.26, z: 0.02, r: 0.065 });
    // Broad chunky hippo snout + nostrils
    addMesh(grp, new T.SphereGeometry(0.16, 16, 12), mMuz, 0, -0.06, 0.28, 0, 0, 0, 1.25, 0.78, 0.85);
    for (const s of [-1, 1]) {
      addMesh(grp, new T.SphereGeometry(0.024, 10, 8), mBlack, s * 0.075, -0.02, 0.39);
    }
    addCuteEyes(grp, { x: 0.115, y: 0.06, z: 0.275 });
  } else if (skinId === 'giraffe') {
    // Ossicones (horns), tall ears, spotted patches, long muzzle
    addPointedEars(grp, tone.base, tone.muzzle, { x: 0.22, y: 0.20, r: 0.075, h: 0.16, tilt: 0.75 });
    for (const s of [-1, 1]) {
      addMesh(grp, new T.CylinderGeometry(0.022, 0.026, 0.16, 10), mBase, s * 0.085, 0.33, 0.02, 0, 0, -s * 0.12);
      addMesh(grp, new T.SphereGeometry(0.036, 10, 10), mAcc, s * 0.095, 0.41, 0.02);
    }
    addSnout(grp, tone.muzzle, tone.detail, { y: -0.065, z: 0.27, rx: 0.115, ry: 0.082, rz: 0.115 });
    addCuteEyes(grp, { x: 0.11, y: 0.05, z: 0.285 });
    addMesh(grp, new T.SphereGeometry(0.045, 10, 8), mAcc, -0.14, 0.16, 0.22, 0, 0, 0, 1, 1, 0.4);
    addMesh(grp, new T.SphereGeometry(0.038, 10, 8), mAcc, 0.15, 0.14, 0.21, 0, 0, 0, 1, 1, 0.4);
  } else if (skinId === 'polar_bear' || skinId === 'giant_panda' || skinId === 'sea_otter' || skinId === 'red_panda' || skinId === 'brown_bear') {
    const earCol = skinId === 'giant_panda' ? tone.accent : skinId === 'red_panda' ? tone.muzzle : tone.base;
    addRoundEars(grp, earCol, tone.detail, { x: 0.22, y: 0.23, z: 0.0, r: 0.098 });
    addSnout(grp, tone.muzzle, '#18181B', { y: -0.06, z: 0.265, rx: 0.125, ry: 0.088, rz: 0.09 });
    if (skinId === 'giant_panda' || skinId === 'red_panda') {
      // Iconic eye patches
      for (const s of [-1, 1]) {
        addMesh(grp, new T.SphereGeometry(0.072, 12, 10), mAcc, s * 0.105, 0.032, 0.255, 0, s * 0.24, -s * 0.22, 1.0, 1.25, 0.42);
      }
    }
    addCuteEyes(grp, { y: 0.036, z: 0.292 });
  } else if (skinId === 'koala') {
    // Big fuzzy tufted koala ears + broad oval black nose
    for (const s of [-1, 1]) {
      addMesh(grp, new T.SphereGeometry(0.145, 14, 12), mBase, s * 0.27, 0.18, -0.02, 0, 0, 0, 1, 1.08, 0.48);
      addMesh(grp, new T.SphereGeometry(0.10, 12, 10), mDet, s * 0.27, 0.17, 0.02, 0, 0, 0, 0.95, 1.02, 0.35);
    }
    addMesh(grp, new T.SphereGeometry(0.068, 14, 12), mAcc, 0, -0.02, 0.295, 0, 0, 0, 0.85, 1.22, 0.72);
    addMesh(grp, new T.SphereGeometry(0.095, 12, 10), mMuz, 0, -0.095, 0.25, 0, 0, 0, 1.1, 0.75, 0.65);
    addCuteEyes(grp, { x: 0.11, y: 0.04, z: 0.288 });
  } else if (skinId === 'pig') {
    // Folded cute pig ears + broad pink oval snout with nostrils
    for (const s of [-1, 1]) {
      addMesh(grp, new T.ConeGeometry(0.088, 0.16, 10), mBase, s * 0.20, 0.24, 0.04, 0.55, 0, -s * 0.45, 1, 1, 0.5);
      addMesh(grp, new T.ConeGeometry(0.055, 0.11, 8), mAcc, s * 0.20, 0.23, 0.06, 0.55, 0, -s * 0.45, 1, 1, 0.35);
    }
    addMesh(grp, new T.CylinderGeometry(0.095, 0.105, 0.08, 18), mMuz, 0, -0.045, 0.30, Math.PI / 2, 0, 0, 1.22, 1.0, 0.82);
    for (const s of [-1, 1]) {
      addMesh(grp, new T.SphereGeometry(0.018, 8, 8), mDet, s * 0.042, -0.045, 0.345);
    }
    addCuteEyes(grp, { x: 0.115, y: 0.045, z: 0.285 });
  } else if (skinId === 'frog') {
    // Raised bulbous top eyes + wide happy grin
    for (const s of [-1, 1]) {
      addMesh(grp, new T.SphereGeometry(0.082, 14, 12), mBase, s * 0.135, 0.24, 0.12);
    }
    addMesh(grp, new T.SphereGeometry(0.20, 14, 10), mMuz, 0, -0.08, 0.18, 0, 0, 0, 1.25, 0.68, 0.85);
    addMesh(grp, new T.TorusGeometry(0.09, 0.012, 8, 16, Math.PI * 0.85), mAcc, 0, -0.03, 0.295, 0, 0, Math.PI + 0.22);
    addCuteEyes(grp, { x: 0.135, y: 0.24, z: 0.195, r: 0.042 });
    return grp;
  } else if (skinId === 'chicken') {
    // Red comb on top, yellow beak, cute red wattle
    for (let i = 0; i < 3; i++) {
      addMesh(grp, new T.SphereGeometry(0.056 - i * 0.008, 12, 10), mAcc, 0, 0.31 - i * 0.015, 0.06 - i * 0.075, 0, 0, 0, 0.65, 1.25, 1.0);
    }
    addMesh(grp, new T.ConeGeometry(0.062, 0.13, 10), mMuz, 0, -0.03, 0.33, 1.55, 0, 0);
    addMesh(grp, new T.SphereGeometry(0.036, 10, 8), mAcc, 0, -0.095, 0.31, 0, 0, 0, 0.9, 1.25, 0.7);
    addCuteEyes(grp, { x: 0.105, y: 0.045, z: 0.29 });
  } else if (skinId === 'cheetah') {
    addRoundEars(grp, tone.base, tone.accent, { x: 0.21, y: 0.23, z: 0.0, r: 0.082 });
    addSnout(grp, tone.muzzle, '#1C1917', { y: -0.06, z: 0.265, rx: 0.115, ry: 0.082, rz: 0.085 });
    // Cheetah tear marks + spots
    for (const s of [-1, 1]) {
      addMesh(grp, new T.BoxGeometry(0.018, 0.095, 0.02), mAcc, s * 0.078, -0.02, 0.285, 0, 0, s * 0.18);
      addMesh(grp, new T.SphereGeometry(0.024, 8, 8), mAcc, s * 0.16, 0.16, 0.22, 0, 0, 0, 1, 1, 0.4);
      addMesh(grp, new T.SphereGeometry(0.022, 8, 8), mAcc, s * 0.22, 0.04, 0.19, 0, 0, 0, 1, 1, 0.4);
    }
    addCuteEyes(grp, { y: 0.038, z: 0.288 });
  } else if (skinId === 'kangaroo') {
    // Tall upright kangaroo ears + long muzzle
    for (const s of [-1, 1]) {
      addMesh(grp, new T.CapsuleGeometry(0.048, 0.18, 6, 10), mBase, s * 0.16, 0.31, -0.02, 0.1, 0, -s * 0.18, 1, 1, 0.55);
      addMesh(grp, new T.CapsuleGeometry(0.028, 0.13, 6, 8), mDet, s * 0.16, 0.30, 0.005, 0.1, 0, -s * 0.18, 1, 1, 0.4);
    }
    addSnout(grp, tone.muzzle, '#5C3818', { y: -0.06, z: 0.265, rx: 0.115, ry: 0.085, rz: 0.11 });
    addCuteEyes(grp, { y: 0.04, z: 0.285 });
  } else if (skinId === 'rabbit') {
    // Long bunny ears + pink nose + fluffy cheeks
    for (const s of [-1, 1]) {
      addMesh(grp, new T.CapsuleGeometry(0.056, 0.28, 8, 12), mBase, s * 0.12, 0.38, -0.02, 0.08, 0, -s * 0.14, 1, 1, 0.52);
      addMesh(grp, new T.CapsuleGeometry(0.034, 0.21, 6, 10), mDet, s * 0.12, 0.37, 0.01, 0.08, 0, -s * 0.14, 1, 1, 0.35);
    }
    addSnout(grp, tone.muzzle, tone.detail, { y: -0.06, z: 0.268, rx: 0.115, ry: 0.075, rz: 0.075, noseR: 0.028 });
    addCuteEyes(grp, { y: 0.035, z: 0.288 });
  } else if (skinId === 'hamster') {
    addRoundEars(grp, tone.base, tone.detail, { x: 0.20, y: 0.22, z: 0.02, r: 0.072 });
    // Chubby rosy hamster cheeks
    for (const s of [-1, 1]) {
      addMesh(grp, new T.SphereGeometry(0.075, 12, 10), mDet, s * 0.155, -0.05, 0.24, 0, 0, 0, 1, 0.85, 0.6);
    }
    addSnout(grp, tone.muzzle, '#F472B6', { y: -0.055, z: 0.275, rx: 0.095, ry: 0.068, rz: 0.065, noseR: 0.024 });
    addCuteEyes(grp, { y: 0.04, z: 0.288 });
  } else if (skinId === 'golden_monkey' || skinId === 'white_gorilla') {
    addRoundEars(grp, tone.muzzle, tone.detail, { x: 0.29, y: 0.02, z: 0.0, r: 0.095 });
    // Face mask plate + brow ridge
    addMesh(grp, new T.SphereGeometry(0.22, 16, 12), mMuz, 0, -0.03, 0.14, 0, 0, 0, 1.0, 0.92, 0.85);
    if (skinId === 'golden_monkey') {
      addMesh(grp, new T.ConeGeometry(0.07, 0.12, 10), mBase, 0, 0.31, 0.02);
    }
    addCuteEyes(grp, { x: 0.092, y: 0.04, z: 0.305 });
  } else if (skinId === 'flamingo' || skinId === 'eagle' || skinId === 'penguin' || skinId === 'yellow_duck') {
    // Beak & crest / brow
    if (skinId === 'yellow_duck') {
      // Broad rounded cheerful duck bill + fluffy top tuft
      addMesh(grp, new T.SphereGeometry(0.115, 14, 10), mAcc, 0, -0.055, 0.30, 0.1, 0, 0, 1.35, 0.55, 1.05);
      addMesh(grp, new T.ConeGeometry(0.042, 0.11, 8), mMuz, 0, 0.31, 0.0, -0.25, 0, 0);
    } else if (skinId === 'flamingo') {
      // Curved black-tipped flamingo beak
      addMesh(grp, new T.ConeGeometry(0.052, 0.15, 12), mMuz, 0, -0.05, 0.33, 1.45, 0, 0);
      addMesh(grp, new T.ConeGeometry(0.036, 0.11, 10), mAcc, 0, -0.11, 0.37, 2.2, 0, 0);
      addMesh(grp, new T.SphereGeometry(0.07, 10, 8), mDet, 0, 0.28, -0.02);
    } else if (skinId === 'eagle') {
      // Sharp hooked yellow beak + white head crest
      addMesh(grp, new T.SphereGeometry(0.295, 16, 12), mMuz, 0, 0.04, 0.01);
      addMesh(grp, new T.ConeGeometry(0.058, 0.16, 10), mAcc, 0, -0.04, 0.34, 1.75, 0, 0);
      addCuteEyes(grp, { y: 0.048, z: 0.295, angry: true });
      return grp;
    } else {
      // Penguin white face cheeks + orange beak
      for (const s of [-1, 1]) {
        addMesh(grp, new T.SphereGeometry(0.145, 14, 12), mMuz, s * 0.075, -0.02, 0.19, 0, 0, 0, 0.95, 1.05, 0.72);
      }
      addMesh(grp, new T.ConeGeometry(0.055, 0.12, 10), mAcc, 0, -0.05, 0.33, 1.5, 0, 0);
    }
    addCuteEyes(grp, { y: 0.045, z: 0.295 });
  } else if (skinId === 'leopard_gecko') {
    // Sleek tapered gecko head, subtle brow ridges, pale jawline, clustered leopard spots & bright eyes
    addMesh(grp, new T.SphereGeometry(0.16, 16, 12), mMuz, 0, -0.075, 0.21, 0.04, 0, 0, 1.32, 0.65, 0.95);
    addMesh(grp, new T.SphereGeometry(0.24, 14, 10), mMuz, 0, -0.145, 0.03, 0, 0, 0, 1.15, 0.55, 0.98);
    for (const s of [-1, 1]) {
      // Subtle brow ridge + ear indentation
      addMesh(grp, new T.SphereGeometry(0.055, 10, 8), mBase, s * 0.12, 0.115, 0.24, 0, 0, -s * 0.2, 1.3, 0.55, 0.8);
      addMesh(grp, new T.SphereGeometry(0.022, 8, 8), mAcc, s * 0.285, -0.03, 0.02, 0, 0, 0, 0.45, 0.9, 0.9);
      // Clustered organic leopard spots across crown, forehead, temples & cheeks
      const spots = [
        [0.06, 0.24, 0.16, 0.022], [0.13, 0.20, 0.17, 0.026], [0.09, 0.14, 0.23, 0.019],
        [0.18, 0.12, 0.19, 0.025], [0.23, 0.04, 0.15, 0.024], [0.19, -0.03, 0.21, 0.018],
        [0.04, 0.27, 0.06, 0.024], [0.15, 0.22, 0.05, 0.022]
      ];
      for (const [sx, sy, sz, sr] of spots) {
        addMesh(grp, new T.SphereGeometry(sr, 8, 8), mAcc, s * sx, sy, sz, 0, 0, 0, 1.0, 0.6, 1.0);
      }
    }
    addCuteEyes(grp, { x: 0.12, y: 0.048, z: 0.278 });
  } else if (skinId === 'spotted_seal') {
    addSnout(grp, tone.muzzle, '#1F2937', { y: -0.06, z: 0.268, rx: 0.125, ry: 0.085, rz: 0.08 });
    for (const s of [-1, 1]) {
      addMesh(grp, new T.SphereGeometry(0.025, 8, 8), mAcc, s * 0.16, 0.14, 0.22, 0, 0, 0, 1, 1, 0.4);
      addMesh(grp, new T.SphereGeometry(0.022, 8, 8), mAcc, s * 0.22, 0.02, 0.19, 0, 0, 0, 1, 1, 0.4);
    }
    addCuteEyes(grp, { y: 0.04, z: 0.292 });
  } else if (skinId === 'shark' || skinId === 'red_snapper') {
    // Dorsal fin on head + wide cheerful grin + side cheek fins
    addMesh(grp, new T.ConeGeometry(0.075, 0.22, 10), skinId === 'shark' ? mBase : mAcc, 0, 0.34, -0.02, -0.32, 0, 0, 0.45, 1, 1.1);
    for (const s of [-1, 1]) {
      addMesh(grp, new T.ConeGeometry(0.055, 0.15, 8), mAcc, s * 0.30, -0.03, 0.02, 0, 0, -s * 1.15, 0.45, 1, 0.9);
    }
    addMesh(grp, new T.SphereGeometry(0.16, 14, 10), mMuz, 0, -0.10, 0.22, 0, 0, 0, 1.25, 0.65, 0.8);
    if (skinId === 'shark') {
      // Cute toothy smile line
      for (const s of [-2, -1, 0, 1, 2]) {
        addMesh(grp, new T.ConeGeometry(0.014, 0.03, 4), mat('#FFFFFF', 0.2), s * 0.035, -0.075, 0.34, Math.PI, 0, 0);
      }
    }
    addCuteEyes(grp, { x: 0.125, y: 0.045, z: 0.275 });
  }

  return grp;
}

export function buildAnimalTailGroup(skinId, toneIdx = '0') {
  const data = getTone(skinId, toneIdx);
  if (!data) return null;
  const { tone } = data;
  const grp = new T.Group();
  grp.name = 'CustomAnimalTail';

  const mBase = mat(tone.base, 0.58);
  const mMuz = mat(tone.muzzle, 0.55);
  const mAcc = mat(tone.accent, 0.55);

  if (skinId === 'turtle') {
    // Patterned 3D tortoise shell backpack mounted cleanly on the back
    addMesh(grp, new T.SphereGeometry(0.24, 16, 12), mAcc, 0, 0.62, -0.18, 0, 0, 0, 0.95, 1.15, 0.55);
    addMesh(grp, new T.TorusGeometry(0.22, 0.032, 8, 18), mMuz, 0, 0.62, -0.14, 0, 0, 0, 0.96, 1.16, 0.8);
    for (const [sx, sy] of [[0, 0.64], [-0.08, 0.72], [0.08, 0.72], [-0.08, 0.52], [0.08, 0.52]]) {
      addMesh(grp, new T.SphereGeometry(0.055, 8, 8), mat(tone.detail, 0.5), sx, sy, -0.28, 0, 0, 0, 1, 1, 0.35);
    }
  } else if (['rabbit', 'hamster', 'polar_bear', 'giant_panda', 'white_gorilla', 'brown_bear', 'koala', 'deer'].includes(skinId)) {
    // Cute round pom-pom tail
    addMesh(grp, new T.SphereGeometry(0.085, 12, 10), skinId === 'giant_panda' ? mAcc : mMuz, 0, 0.44, -0.22);
  } else if (['pig', 'pug'].includes(skinId)) {
    addMesh(grp, new T.TorusGeometry(0.048, 0.016, 8, 14, Math.PI * 1.6), mBase, 0, 0.45, -0.22, 0.4, 0.4, 0);
  } else if (['dinosaur', 'dragon', 'crocodile', 'shark', 'red_snapper', 'sea_otter', 'spotted_seal', 'leopard_gecko', 'lobster', 'squid'].includes(skinId)) {
    // Tapered aquatic/reptile tail + fin tip for fish/shark/dragon/lobster/squid
    addMesh(grp, new T.ConeGeometry(0.095, 0.38, 12), mBase, 0, 0.42, -0.32, -1.2, 0, 0);
    if (skinId === 'shark' || skinId === 'red_snapper' || skinId === 'dragon' || skinId === 'lobster' || skinId === 'squid') {
      addMesh(grp, new T.BoxGeometry(0.03, 0.18, 0.12), skinId === 'dragon' ? mat(tone.detail, 0.45) : mAcc, 0, 0.46, -0.50, 0.4, 0, 0);
    }
  } else if (skinId === 'unicorn') {
    // Flowing pastel unicorn tail
    addMesh(grp, new T.ConeGeometry(0.08, 0.28, 12), mAcc, 0, 0.44, -0.32, -0.85, 0, 0);
    addMesh(grp, new T.SphereGeometry(0.065, 10, 10), mat(tone.detail, 0.50), 0, 0.38, -0.38);
  } else if (['flamingo', 'eagle', 'penguin', 'chicken', 'parrot', 'yellow_duck'].includes(skinId)) {
    addMesh(grp, new T.ConeGeometry(0.075, 0.18, 8), skinId === 'chicken' ? mBase : mAcc, 0, 0.43, -0.25, -1.1, 0, 0);
  } else if (skinId === 'frog' || skinId === 'crab') {
    return null;
  } else {
    // Long expressive feline/canine/primate/safari tail
    addMesh(grp, new T.CapsuleGeometry(0.038, 0.28, 6, 10), mBase, 0, 0.46, -0.28, -0.95, 0, 0);
    addMesh(grp, new T.SphereGeometry(0.052, 10, 10), mAcc, 0, 0.55, -0.40);
  }
  return grp;
}

export function buildAnimalHandMesh(skinId, toneIdx = '0', side = 1) {
  const data = getTone(skinId, toneIdx);
  if (!data) return null;
  const { skin, tone } = data;
  const limb = getAnimalLimbType(skin);
  const grp = new T.Group();
  grp.name = `CustomAnimalHand_${side > 0 ? 'R' : 'L'}`;
  const mBase = mat(tone.base, 0.55);
  const mMuz = mat(tone.muzzle, 0.50);
  const mAcc = mat(tone.accent, 0.45);

  if (limb === 'hoof') {
    addMesh(grp, new T.CylinderGeometry(0.052, 0.058, 0.085, 14), mAcc, 0, -0.02, 0);
    addMesh(grp, new T.CylinderGeometry(0.048, 0.052, 0.035, 14), mBase, 0, 0.03, 0);
  } else if (limb === 'bird') {
    addMesh(grp, new T.SphereGeometry(0.068, 12, 10), mBase, 0, -0.01, 0, 0, 0, side * 0.25, 0.65, 1.35, 1.15);
    addMesh(grp, new T.SphereGeometry(0.048, 10, 8), mAcc, side * 0.01, -0.05, -0.02, 0, 0, side * 0.3, 0.55, 1.1, 0.9);
  } else if (limb === 'aquatic' || limb === 'fin') {
    addMesh(grp, new T.SphereGeometry(0.072, 12, 10), mBase, 0, -0.02, 0.01, 0.2, 0, side * 0.2, 0.55, 1.4, 1.15);
  } else if (limb === 'crab' || limb === 'claw') {
    // Unmistakable sculpted 3D crab claw pincers (palm + curved upper/lower pincer blades)
    addMesh(grp, new T.SphereGeometry(0.072, 12, 10), mBase, 0, -0.01, 0.01, 0, 0, 0, 1.05, 0.92, 1.32);
    addMesh(grp, new T.ConeGeometry(0.036, 0.095, 10), mAcc, -side * 0.024, -0.025, 0.095, 1.48, 0, side * 0.34);
    addMesh(grp, new T.ConeGeometry(0.028, 0.082, 10), mAcc, side * 0.028, -0.035, 0.090, 1.42, 0, -side * 0.32);
    addMesh(grp, new T.SphereGeometry(0.024, 8, 8), mMuz, 0, -0.01, 0.065);
  } else if (limb === 'frog') {
    addMesh(grp, new T.SphereGeometry(0.055, 10, 8), mBase, 0, 0, 0, 0, 0, 0, 1.1, 0.85, 1.1);
    for (const dx of [-0.035, 0, 0.035]) {
      addMesh(grp, new T.SphereGeometry(0.024, 8, 8), mMuz, dx, -0.045, 0.035);
    }
  } else {
    // 'paw' or 'reptile'
    addMesh(grp, new T.SphereGeometry(0.064, 12, 10), mBase, 0, -0.008, 0.005, 0, 0, 0, 1.05, 0.95, 1.15);
    addMesh(grp, new T.SphereGeometry(0.036, 10, 8), mMuz, 0, -0.032, 0.042, 0, 0, 0, 1.0, 0.75, 0.45);
    for (const dx of [-0.032, 0, 0.032]) {
      addMesh(grp, new T.ConeGeometry(0.014, 0.034, 6), limb === 'reptile' ? mAcc : mMuz, dx, -0.045, 0.048, 1.25, 0, 0);
    }
  }
  return grp;
}

export function buildAnimalFootMesh(skinId, toneIdx = '0', side = 1) {
  const data = getTone(skinId, toneIdx);
  if (!data) return null;
  const { skin, tone } = data;
  const limb = getAnimalLimbType(skin);
  const grp = new T.Group();
  grp.name = `CustomAnimalFoot_${side > 0 ? 'R' : 'L'}`;
  const mBase = mat(tone.base, 0.55);
  const mMuz = mat(tone.muzzle, 0.50);
  const mAcc = mat(tone.accent, 0.45);

  if (limb === 'hoof') {
    addMesh(grp, new T.CylinderGeometry(0.072, 0.082, 0.095, 14), mAcc, 0, 0.048, 0.015);
    addMesh(grp, new T.CylinderGeometry(0.068, 0.072, 0.035, 14), mBase, 0, 0.105, 0.015);
  } else if (limb === 'bird') {
    const footMat = skinId === 'chicken' || skinId === 'eagle' || skinId === 'penguin' ? mMuz : mAcc;
    addMesh(grp, new T.CylinderGeometry(0.035, 0.042, 0.06, 10), footMat, 0, 0.04, 0);
    for (const ry of [-0.42, 0, 0.42]) {
      addMesh(grp, new T.CapsuleGeometry(0.018, 0.085, 4, 8), footMat, Math.sin(ry) * 0.045, 0.018, 0.055, Math.PI / 2, ry, 0);
    }
  } else if (limb === 'aquatic' || limb === 'fin') {
    addMesh(grp, new T.SphereGeometry(0.088, 12, 10), mBase, 0, 0.032, 0.045, 0, 0, 0, 1.15, 0.42, 1.55);
  } else if (limb === 'crab' || limb === 'claw') {
    // Unmistakable sculpted 3D crab claw pincers (palm + curved upper/lower pincer blades)
    addMesh(grp, new T.SphereGeometry(0.072, 12, 10), mBase, 0, -0.01, 0.01, 0, 0, 0, 1.05, 0.92, 1.32);
    addMesh(grp, new T.ConeGeometry(0.036, 0.095, 10), mAcc, -side * 0.024, -0.025, 0.095, 1.48, 0, side * 0.34);
    addMesh(grp, new T.ConeGeometry(0.028, 0.082, 10), mAcc, side * 0.028, -0.035, 0.090, 1.42, 0, -side * 0.32);
    addMesh(grp, new T.SphereGeometry(0.024, 8, 8), mMuz, 0, -0.01, 0.065);
  } else if (limb === 'frog') {
    addMesh(grp, new T.SphereGeometry(0.082, 12, 10), mBase, 0, 0.03, 0.035, 0, 0, 0, 1.18, 0.42, 1.38);
    for (const dx of [-0.048, 0, 0.048]) {
      addMesh(grp, new T.SphereGeometry(0.026, 8, 8), mMuz, dx, 0.026, 0.125);
    }
  } else {
    // 'paw' or 'reptile'
    addMesh(grp, new T.SphereGeometry(0.085, 14, 10), mBase, 0, 0.048, 0.032, 0, 0, 0, 1.08, 0.65, 1.35);
    for (const dx of [-0.044, 0, 0.044]) {
      addMesh(grp, new T.SphereGeometry(0.026, 10, 8), mBase, dx, 0.034, 0.115);
      addMesh(grp, new T.ConeGeometry(0.013, 0.034, 6), limb === 'reptile' ? mAcc : mMuz, dx, 0.030, 0.145, Math.PI / 2, 0, 0);
    }
  }
  return grp;
}

const thumbCache = new Map();
let thumbRenderer = null;
let thumbScene = null;
let thumbCam = null;

const TOP_TIER_AURA_LEVEL = {
  white_gorilla: 1, // Lv.8
  tiger: 2,         // Lv.16
  lion: 3,          // Lv.24
  dinosaur: 4,      // Lv.32
  unicorn: 5,       // Lv.42
  dragon: 6         // Lv.50
};

function makeAuraMat(hex, opacity = 0.55) {
  return new T.MeshBasicMaterial({
    color: hex,
    transparent: true,
    opacity,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide
  });
}

/**
 * 5-Tier Refined Prestige Golden Aura for Top-Tier Animal Skins (Lv.5 -> Lv.20).
 * Sleek, confident, and non-bulky: slim golden ground rune rings, slender orbital rings,
 * floating crown-arc halo (Lv.20), and silky rising stardust motes.
 */
export function buildTopTierAuraGroup(skinId, isRoyal = false, royalColor = null) {
  const tier = TOP_TIER_AURA_LEVEL[skinId] || 0;
  if (!tier) return null;

  const grp = new T.Group();
  grp.name = 'CustomTopTierAura';
  grp.userData.tier = tier;
  grp.userData.clock = 0;

  const goldBright = '#FDE047';
  const goldWarm = '#F59E0B';
  const goldWhite = '#FEF9C3';

  // Tier 1+: Slim golden ground ring + soft inner shimmer disc
  const groundRing = new T.Mesh(
    new T.TorusGeometry(0.42 + tier * 0.018, 0.011 + tier * 0.0015, 8, 48),
    makeAuraMat(goldBright, 0.42 + tier * 0.05)
  );
  groundRing.rotation.x = Math.PI / 2;
  groundRing.position.y = 0.025;
  groundRing.userData.spinZ = 0.55 + tier * 0.12;
  grp.add(groundRing);

  const groundDisc = new T.Mesh(
    new T.RingGeometry(0.24, 0.42 + tier * 0.018, 40),
    makeAuraMat(goldWarm, 0.08 + tier * 0.02)
  );
  groundDisc.rotation.x = -Math.PI / 2;
  groundDisc.position.y = 0.016;
  groundDisc.userData.pulseBase = 0.08 + tier * 0.02;
  grp.add(groundDisc);

  // Tier 2+: Secondary counter-rotating slim ground ring
  if (tier >= 2) {
    const ring2 = new T.Mesh(
      new T.TorusGeometry(0.48 + tier * 0.016, 0.009, 8, 48),
      makeAuraMat(goldWarm, 0.36)
    );
    ring2.rotation.x = Math.PI / 2;
    ring2.position.y = 0.04;
    ring2.userData.spinZ = -0.85;
    grp.add(ring2);
  }

  // Tier 3+: Slender angled royal orbital ring
  if (tier >= 3) {
    const orb1 = new T.Mesh(
      new T.TorusGeometry(0.50, 0.009, 8, 48),
      makeAuraMat(goldBright, 0.34)
    );
    orb1.position.y = 0.66;
    orb1.rotation.set(0.48, 0.32, 0);
    orb1.userData.orbitSpeed = 0.72;
    grp.add(orb1);
  }

  // Tier 4+: Twin opposing slender orbital rings + subtle warm golden back-glow rim
  if (tier >= 4) {
    const orb2 = new T.Mesh(
      new T.TorusGeometry(0.54, 0.008, 8, 48),
      makeAuraMat(goldWhite, 0.30)
    );
    orb2.position.y = 0.70;
    orb2.rotation.set(-0.54, -0.38, 0);
    orb2.userData.orbitSpeed = -0.92;
    grp.add(orb2);

    const backRim = new T.Mesh(
      new T.RingGeometry(0.28, 0.34, 36),
      makeAuraMat(goldWarm, 0.16)
    );
    backRim.position.set(0, 0.78, -0.22);
    backRim.userData.pulseBase = 0.16;
    grp.add(backRim);
  }

  // Tier 5 (Dragon Lv.20): Imperial 3rd ground ring + sleek floating golden crown-arc halo behind head
  if (tier >= 5) {
    const ring3 = new T.Mesh(
      new T.TorusGeometry(0.60, 0.007, 8, 48),
      makeAuraMat(goldWhite, 0.34)
    );
    ring3.rotation.x = Math.PI / 2;
    ring3.position.y = 0.055;
    ring3.userData.spinZ = 1.15;
    grp.add(ring3);

    const halo = new T.Mesh(
      new T.TorusGeometry(0.28, 0.012, 8, 40),
      makeAuraMat(goldWhite, 0.52)
    );
    halo.position.set(0, 1.24, -0.18);
    halo.rotation.x = 0.14;
    halo.userData.spinZ = 1.1;
    halo.userData.bobY = 1.24;
    grp.add(halo);
  }

  // Tier 1+: Silky rising golden stardust motes (4 / 7 / 10 / 13 / 16)
  const moteCount = tier === 1 ? 4 : tier === 2 ? 7 : tier === 3 ? 10 : tier === 4 ? 13 : 16;
  const moteGeo = new T.OctahedronGeometry(0.018 + tier * 0.002, 0);
  for (let i = 0; i < moteCount; i++) {
    const m = new T.Mesh(moteGeo, makeAuraMat(i % 2 === 0 ? goldBright : goldWhite, 0.65));
    m.userData.moteAngle = (i / moteCount) * Math.PI * 2;
    m.userData.moteRadius = 0.38 + (i % 3) * 0.07;
    m.userData.moteSpeed = (0.7 + (i % 4) * 0.16) * (i % 2 === 0 ? 1 : -1);
    m.userData.motePhase = (i / moteCount);
    grp.add(m);
  }

  if (isRoyal) {
    const royalTint = royalColor || '#E0F2FE';
    const prismRing = new T.Mesh(
      new T.TorusGeometry(0.58 + tier * 0.014, 0.010, 8, 44),
      makeAuraMat(royalTint, 0.46)
    );
    prismRing.position.y = 0.82;
    prismRing.rotation.set(0.42, -0.45, 0);
    prismRing.userData.orbitSpeed = 1.15;
    grp.add(prismRing);

    const starGeo = new T.OctahedronGeometry(0.032, 0);
    for (const sx of [-0.26, 0.26]) {
      const sp = new T.Mesh(starGeo, makeAuraMat(royalTint, 0.78));
      sp.position.set(sx, 1.30, -0.10);
      sp.userData.bobY = 1.30;
      sp.userData.orbitSpeed = 1.6;
      grp.add(sp);
    }
  }

  return grp;
}

/**
 * Lightweight animated starlight aura for Gift-Box-exclusive Royal Edition animal skins.
 */
export function buildRoyalAuraGroup(auraColor = '#FDE047') {
  const grp = new T.Group();
  grp.name = 'CustomTopTierAura';
  grp.userData.royal = true;
  grp.userData.clock = 0;

  const groundRing = new T.Mesh(
    new T.TorusGeometry(0.44, 0.011, 8, 40),
    makeAuraMat(auraColor, 0.52)
  );
  groundRing.rotation.x = Math.PI / 2;
  groundRing.position.y = 0.025;
  groundRing.userData.spinZ = 0.72;
  grp.add(groundRing);

  const groundHalo = new T.Mesh(
    new T.RingGeometry(0.24, 0.44, 32),
    makeAuraMat(auraColor, 0.14)
  );
  groundHalo.rotation.x = -Math.PI / 2;
  groundHalo.position.y = 0.016;
  groundHalo.userData.pulseBase = 0.14;
  grp.add(groundHalo);

  const moteGeo = new T.OctahedronGeometry(0.022, 0);
  const moteCount = 6;
  for (let i = 0; i < moteCount; i++) {
    const m = new T.Mesh(moteGeo, makeAuraMat(i % 2 === 0 ? auraColor : '#FFFFFF', 0.72));
    m.userData.moteAngle = (i / moteCount) * Math.PI * 2;
    m.userData.moteRadius = 0.40 + (i % 2) * 0.07;
    m.userData.moteSpeed = (0.85 + (i % 3) * 0.18) * (i % 2 === 0 ? 1 : -1);
    m.userData.motePhase = i / moteCount;
    grp.add(m);
  }

  return grp;
}

export function updateTopTierAura(root, dt) {
  if (!root || !dt) return;
  const aura = root.getObjectByName('CustomTopTierAura');
  if (!aura) return;
  aura.userData.clock = (aura.userData.clock || 0) + dt;
  const t = aura.userData.clock;

  for (const child of aura.children) {
    if (child.userData.spinZ) {
      child.rotation.z += child.userData.spinZ * dt;
    }
    if (child.userData.orbitSpeed) {
      child.rotation.y += child.userData.orbitSpeed * dt;
    }
    if (child.userData.bobY !== undefined) {
      child.position.y = child.userData.bobY + Math.sin(t * 2.1) * 0.024;
    }
    if (child.userData.pulseBase !== undefined && child.material) {
      child.material.opacity = child.userData.pulseBase * (0.82 + 0.22 * Math.sin(t * 2.4));
    }
    if (child.userData.moteAngle !== undefined) {
      const cycle = (t * 0.32 + child.userData.motePhase) % 1;
      const ang = child.userData.moteAngle + t * child.userData.moteSpeed;
      const r = child.userData.moteRadius + Math.sin(cycle * Math.PI) * 0.04;
      child.position.set(
        Math.cos(ang) * r,
        0.10 + cycle * 1.25,
        Math.sin(ang) * r
      );
      if (child.material) {
        child.material.opacity = Math.sin(cycle * Math.PI) * 0.72;
      }
      child.rotation.y += dt * 2.2;
    }
  }
}

export function renderAnimal3DThumb(skinId, toneIdx = '0', { isTeacher = false } = {}) {
  if (!skinId || skinId === 'human') {
    return isTeacher ? '/assets/thumbnails/animals/human_male.png' : '/assets/thumbnails/animals/human_female.png';
  }
  const data = getTone(skinId, toneIdx);
  if (!data) return isTeacher ? '/assets/thumbnails/animals/human_male.png' : '/assets/thumbnails/animals/human_female.png';
  const idx = Math.max(0, Math.min(2, Number(toneIdx) || 0));
  return `/assets/thumbnails/animals/${skinId}_${idx}.png?v=38`;
}

export function makeAnimalPortraitSvg(skinId, toneIdx = '0') {
  if (!skinId || skinId === 'human') {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="#FEF3C7"/><circle cx="50" cy="52" r="26" fill="#F6C7B3"/><path d="M24 46 C24 22 76 22 76 46 L76 62 L66 56 L66 42 C56 36 44 36 34 42 L34 56 L24 62 Z" fill="#5D3A29"/><circle cx="40" cy="53" r="3.5" fill="#1E293B"/><circle cx="60" cy="53" r="3.5" fill="#1E293B"/><path d="M44 63 Q50 69 56 63" stroke="#C84B59" stroke-width="3" fill="none" stroke-linecap="round"/></svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }
  const data = getTone(skinId, toneIdx);
  if (!data) return '';
  const { tone } = data;
  const cat = data.skin.category;
  const ears = cat === 'bird'
    ? `<polygon points="44,62 50,76 56,62" fill="${tone.accent}"/>`
    : cat === 'aquatic'
      ? `<polygon points="42,24 50,8 58,24" fill="${tone.accent}"/>`
      : cat === 'reptile'
        ? `<polygon points="36,24 42,10 48,24" fill="${tone.detail}"/><polygon points="52,24 58,10 64,24" fill="${tone.detail}"/>`
        : ['rabbit', 'kangaroo', 'french_bulldog'].includes(skinId)
          ? `<ellipse cx="34" cy="22" rx="8" ry="18" fill="${tone.base}" stroke="${tone.accent}" stroke-width="2"/><ellipse cx="66" cy="22" rx="8" ry="18" fill="${tone.base}" stroke="${tone.accent}" stroke-width="2"/>`
          : `<circle cx="28" cy="28" r="11" fill="${tone.base}" stroke="${tone.accent}" stroke-width="2"/><circle cx="72" cy="28" r="11" fill="${tone.base}" stroke="${tone.accent}" stroke-width="2"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="#F8FAFC"/>${ears}<circle cx="50" cy="54" r="27" fill="${tone.base}" stroke="${tone.accent}" stroke-width="2.5"/><ellipse cx="50" cy="62" rx="15" ry="11" fill="${tone.muzzle}"/><circle cx="40" cy="48" r="4" fill="#141820"/><circle cx="60" cy="48" r="4" fill="#141820"/><circle cx="38.5" cy="46.5" r="1.4" fill="#FFFFFF"/><circle cx="58.5" cy="46.5" r="1.4" fill="#FFFFFF"/><ellipse cx="50" cy="58" rx="4.5" ry="3.2" fill="${tone.accent}"/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
