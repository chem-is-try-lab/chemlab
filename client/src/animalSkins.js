import * as T from 'three';
import { ANIMAL_SKIN_BY_ID } from '../../config/animalSkins.js';

function getTone(skinId, toneIdx = '0') {
  const skin = ANIMAL_SKIN_BY_ID.get(skinId);
  if (!skin) return null;
  const idx = Math.max(0, Math.min(2, Number(toneIdx) || 0));
  return { skin, tone: skin.tones[idx] || skin.tones[0] };
}

function mat(hex, roughness = 0.55, metalness = 0.04) {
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

function addCuteEyes(grp, { x = 0.105, y = 0.035, z = 0.285, r = 0.034, angry = false } = {}) {
  const black = mat('#141820', 0.18, 0.08);
  const shine = new T.MeshBasicMaterial({ color: '#FFFFFF' });
  for (const s of [-1, 1]) {
    const eg = new T.Group();
    eg.position.set(s * x, y, z);
    eg.rotation.y = s * 0.24;
    addMesh(eg, new T.SphereGeometry(r, 12, 10), black, 0, 0, 0, 0, 0, 0, 1.0, 1.08, 0.55);
    addMesh(eg, new T.SphereGeometry(r * 0.34, 8, 8), shine, -0.007, r * 0.26, r * 0.45);
    if (angry) {
      addMesh(eg, new T.BoxGeometry(r * 2.1, 0.014, 0.018), black, 0, r * 0.95, 0.01, 0, 0, -s * 0.26);
    }
    grp.add(eg);
  }
}

function addRoundEars(grp, outerHex, innerHex, { x = 0.22, y = 0.24, z = -0.02, r = 0.11 } = {}) {
  const mOut = mat(outerHex, 0.6);
  const mIn = mat(innerHex, 0.5);
  for (const s of [-1, 1]) {
    addMesh(grp, new T.SphereGeometry(r, 14, 12), mOut, s * x, y, z, 0, 0, 0, 1, 1, 0.55);
    addMesh(grp, new T.SphereGeometry(r * 0.62, 12, 10), mIn, s * x, y, z + r * 0.34, 0, 0, 0, 1, 1, 0.35);
  }
}

function addPointedEars(grp, outerHex, innerHex, { x = 0.19, y = 0.26, z = 0.0, r = 0.10, h = 0.20, tilt = 0.28 } = {}) {
  const mOut = mat(outerHex, 0.58);
  const mIn = mat(innerHex, 0.5);
  for (const s of [-1, 1]) {
    addMesh(grp, new T.ConeGeometry(r, h, 12), mOut, s * x, y, z, 0.12, 0, -s * tilt, 1, 1, 0.6);
    addMesh(grp, new T.ConeGeometry(r * 0.58, h * 0.68, 10), mIn, s * x, y - 0.01, z + 0.032, 0.12, 0, -s * tilt, 1, 1, 0.45);
  }
}

function addSnout(grp, muzzleHex, noseHex, { y = -0.06, z = 0.265, rx = 0.125, ry = 0.088, rz = 0.095, noseR = 0.034 } = {}) {
  addMesh(grp, new T.SphereGeometry(1, 16, 12), mat(muzzleHex, 0.55), 0, y, z, 0, 0, 0, rx, ry, rz);
  addMesh(grp, new T.SphereGeometry(noseR, 12, 10), mat(noseHex, 0.35), 0, y + ry * 0.45, z + rz * 0.88, 0, 0, 0, 1.2, 0.85, 0.8);
}

export function buildAnimalHeadGroup(skinId, toneIdx = '0') {
  const data = getTone(skinId, toneIdx);
  if (!data) return null;
  const { tone } = data;
  const grp = new T.Group();
  grp.name = 'CustomAnimalHead';

  const mBase = mat(tone.base, 0.58);
  const mMuz = mat(tone.muzzle, 0.52);
  const mAcc = mat(tone.accent, 0.50);
  const mDet = mat(tone.detail, 0.45);
  const mBlack = mat('#18181B', 0.3);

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
  } else if (skinId === 'polar_bear' || skinId === 'giant_panda' || skinId === 'sea_otter' || skinId === 'red_panda') {
    const earCol = skinId === 'giant_panda' ? tone.accent : skinId === 'red_panda' ? tone.muzzle : tone.base;
    addRoundEars(grp, earCol, tone.detail, { x: 0.22, y: 0.23, z: 0.0, r: 0.095 });
    addSnout(grp, tone.muzzle, '#18181B', { y: -0.06, z: 0.265, rx: 0.12, ry: 0.085, rz: 0.085 });
    if (skinId === 'giant_panda' || skinId === 'red_panda') {
      // Iconic eye patches
      for (const s of [-1, 1]) {
        addMesh(grp, new T.SphereGeometry(0.072, 12, 10), mAcc, s * 0.105, 0.032, 0.255, 0, s * 0.24, -s * 0.22, 1.0, 1.25, 0.42);
      }
    }
    addCuteEyes(grp, { y: 0.036, z: 0.292 });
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
  } else if (skinId === 'flamingo' || skinId === 'eagle' || skinId === 'penguin') {
    // Beak & crest / brow
    if (skinId === 'flamingo') {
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

  if (['rabbit', 'hamster', 'polar_bear', 'giant_panda', 'white_gorilla'].includes(skinId)) {
    // Cute round pom-pom tail
    addMesh(grp, new T.SphereGeometry(0.085, 12, 10), skinId === 'giant_panda' ? mAcc : mMuz, 0, 0.44, -0.22);
  } else if (['dinosaur', 'crocodile', 'shark', 'red_snapper', 'sea_otter', 'spotted_seal'].includes(skinId)) {
    // Tapered aquatic/reptile tail + fin tip for fish/shark
    addMesh(grp, new T.ConeGeometry(0.095, 0.38, 12), mBase, 0, 0.42, -0.32, -1.2, 0, 0);
    if (skinId === 'shark' || skinId === 'red_snapper') {
      addMesh(grp, new T.BoxGeometry(0.03, 0.18, 0.12), mAcc, 0, 0.46, -0.50, 0.4, 0, 0);
    }
  } else if (['flamingo', 'eagle', 'penguin'].includes(skinId)) {
    addMesh(grp, new T.ConeGeometry(0.07, 0.18, 8), mAcc, 0, 0.43, -0.25, -1.1, 0, 0);
  } else {
    // Long expressive feline/canine/primate/safari tail
    addMesh(grp, new T.CapsuleGeometry(0.038, 0.28, 6, 10), mBase, 0, 0.46, -0.28, -0.95, 0, 0);
    addMesh(grp, new T.SphereGeometry(0.052, 10, 10), mAcc, 0, 0.55, -0.40);
  }
  return grp;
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
