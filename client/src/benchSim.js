import * as T from 'three';
import { getBenchSlotCount, isBenchItem } from '../../config/gameRules.js';

function makeGlassMat(color = '#e0f4ff', opacity = 0.42) {
  return new T.MeshPhysicalMaterial({
    color,
    roughness: 0.08,
    metalness: 0.0,
    transmission: 0.62,
    ior: 1.45,
    thickness: 0.12,
    transparent: true,
    opacity,
    depthWrite: false
  });
}

function makeLiqMat(color = '#38bdf8', emissiveInt = 0.55) {
  return new T.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: emissiveInt,
    roughness: 0.18,
    metalness: 0.0,
    transparent: true,
    opacity: 0.9
  });
}

function makeBrassMat() {
  return new T.MeshStandardMaterial({
    color: '#d4a652',
    metalness: 0.85,
    roughness: 0.28
  });
}

function makeDarkMat(color = '#3b4252') {
  return new T.MeshStandardMaterial({
    color,
    roughness: 0.68,
    metalness: 0.12
  });
}

function makeCeramicMat(color = '#f8f4ec') {
  return new T.MeshStandardMaterial({
    color,
    roughness: 0.55,
    metalness: 0.02
  });
}

function makeWoodMat(color = '#9e683b') {
  return new T.MeshStandardMaterial({
    color,
    roughness: 0.62,
    metalness: 0.02
  });
}

function makeMesh(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new T.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function addBurnerAndTripod(g, x, z, flameHex = '#ffcc22') {
  const dark = makeDarkMat('#3c434d');
  const brass = makeBrassMat();
  g.add(makeMesh(new T.BoxGeometry(0.32, 0.018, 0.32), makeCeramicMat('#e5e7eb'), x, 0.009, z));
  g.add(makeMesh(new T.CylinderGeometry(0.085, 0.095, 0.028, 16), dark, x, 0.032, z));
  g.add(makeMesh(new T.CylinderGeometry(0.024, 0.028, 0.15, 14), brass, x, 0.115, z));
  g.add(makeMesh(new T.TorusGeometry(0.095, 0.009, 8, 22), dark, x, 0.28, z, Math.PI / 2, 0, 0));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.3;
    const lx = x + Math.cos(a) * 0.095;
    const lz = z + Math.sin(a) * 0.095;
    g.add(makeMesh(new T.CylinderGeometry(0.008, 0.008, 0.27, 8), dark, lx, 0.145, lz));
  }
  const flameMat = new T.MeshBasicMaterial({ color: flameHex, transparent: true, opacity: 0.94 });
  const flame = makeMesh(new T.ConeGeometry(0.042, 0.145, 14), flameMat, x, 0.255, z);
  flame.castShadow = false;
  g.add(flame);
  const glow = new T.PointLight(flameHex, 0.95, 1.9);
  glow.position.set(x, 0.34, z);
  g.add(glow);
  return { flame, flameMat, glow };
}

function addRetortStand(g, x, z, h = 0.62) {
  const brass = makeBrassMat();
  const base = makeDarkMat('#374151');
  g.add(makeMesh(new T.BoxGeometry(0.24, 0.026, 0.20), base, x, 0.013, z));
  g.add(makeMesh(new T.CylinderGeometry(0.012, 0.012, h, 10), brass, x - 0.07, h / 2 + 0.026, z - 0.04));
  return { rodX: x - 0.07, rodZ: z - 0.04 };
}

function addBeaker(g, x, z, r = 0.09, h = 0.19, liqHex = '#67e8f9', fill = 0.52) {
  const glass = makeGlassMat();
  const liq = makeLiqMat(liqHex, 0.45);
  const b = makeMesh(new T.CylinderGeometry(r, r, h, 20, 1, true), glass, x, h / 2, z);
  b.castShadow = false;
  g.add(b);
  g.add(makeMesh(new T.TorusGeometry(r, 0.006, 6, 20), glass, x, h, z, Math.PI / 2, 0, 0));
  const lh = Math.max(0.03, h * fill);
  const liqMesh = makeMesh(new T.CylinderGeometry(r * 0.88, r * 0.88, lh, 18), liq, x, 0.012 + lh / 2, z);
  g.add(liqMesh);
  return { liqMesh, liqMat: liq, topY: 0.012 + lh };
}

function addConicalFlask(g, x, z, liqHex = '#f472b6') {
  const glass = makeGlassMat();
  const liq = makeLiqMat(liqHex, 0.52);
  g.add(makeMesh(new T.CylinderGeometry(0.032, 0.105, 0.18, 20, 1, true), glass, x, 0.09, z));
  g.add(makeMesh(new T.CylinderGeometry(0.030, 0.032, 0.09, 16, 1, true), glass, x, 0.225, z));
  g.add(makeMesh(new T.TorusGeometry(0.034, 0.006, 6, 16), glass, x, 0.27, z, Math.PI / 2, 0, 0));
  const liqMesh = makeMesh(new T.CylinderGeometry(0.068, 0.092, 0.075, 18), liq, x, 0.048, z);
  g.add(liqMesh);
  return { liqMesh, liqMat: liq, topY: 0.088 };
}

function addTubeRack(g, x, z, colors = ['#ef4444', '#fb923c', '#facc15', '#22c55e', '#38bdf8', '#a855f7']) {
  const wood = makeWoodMat('#a16d43');
  const glass = makeGlassMat();
  g.add(makeMesh(new T.BoxGeometry(0.50, 0.026, 0.15), wood, x, 0.013, z));
  g.add(makeMesh(new T.BoxGeometry(0.48, 0.022, 0.10), wood, x, 0.16, z));
  for (const dx of [-0.22, 0.22]) {
    g.add(makeMesh(new T.CylinderGeometry(0.012, 0.012, 0.15, 8), makeBrassMat(), x + dx, 0.09, z));
  }
  const liqMats = [];
  for (let i = 0; i < 6; i++) {
    const tx = x - 0.175 + i * 0.07;
    const t = makeMesh(new T.CylinderGeometry(0.020, 0.020, 0.24, 14, 1, true), glass, tx, 0.14, z);
    t.castShadow = false;
    g.add(t);
    const lm = makeLiqMat(colors[i % colors.length], 0.56);
    liqMats.push(lm);
    g.add(makeMesh(new T.CylinderGeometry(0.015, 0.015, 0.11 + (i % 2) * 0.03, 12), lm, tx, 0.085, z));
  }
  return liqMats;
}

function addParticleSpheres(g, count, radius, colorHex, opacity = 0.88) {
  const geo = new T.SphereGeometry(radius, 8, 6);
  const mat = new T.MeshBasicMaterial({ color: colorHex, transparent: true, opacity, depthWrite: false });
  const arr = [];
  for (let i = 0; i < count; i++) {
    const s = new T.Mesh(geo, mat);
    s.visible = true;
    g.add(s);
    arr.push(s);
  }
  return { arr, mat };
}

export function buildExperimentRig(expId) {
  const g = new T.Group();
  const anims = [];

  if (expId === 'flame_test') {
    const { flame, flameMat, glow } = addBurnerAndTripod(g, 0.0, 0.02, '#ffcc22');
    // Wire loop angled into flame + 3 mini salt dishes
    g.add(makeMesh(new T.CylinderGeometry(0.006, 0.006, 0.34, 8), makeBrassMat(), 0.18, 0.25, 0.02, 0, 0, 1.3));
    const loopCols = [0xffcc22, 0x22d3aa, 0xc084fc, 0xff4d3b];
    const dishes = ['#facc15', '#34d399', '#c084fc'];
    dishes.forEach((c, i) => {
      g.add(makeMesh(new T.CylinderGeometry(0.055, 0.042, 0.028, 16), makeCeramicMat(), -0.42 + i * 0.14, 0.014, 0.14));
      g.add(makeMesh(new T.CylinderGeometry(0.036, 0.036, 0.012, 12), makeLiqMat(c, 0.4), -0.42 + i * 0.14, 0.028, 0.14));
    });
    const colA = new T.Color();
    const colB = new T.Color();
    anims.push((t) => {
      const idx = Math.floor(t * 0.45) % loopCols.length;
      const next = (idx + 1) % loopCols.length;
      const f = (t * 0.45) % 1;
      colA.setHex(loopCols[idx]);
      colB.setHex(loopCols[next]);
      colA.lerp(colB, Math.min(1, Math.max(0, (f - 0.65) / 0.35)));
      flameMat.color.copy(colA);
      glow.color.copy(colA);
      const flick = 0.92 + Math.sin(t * 17) * 0.1 + Math.sin(t * 29) * 0.06;
      flame.scale.set(0.95 + Math.sin(t * 21) * 0.07, flick * 1.15, 0.95);
    });
  } else if (expId === 'filtration') {
    const { rodX, rodZ } = addRetortStand(g, -0.05, 0.0);
    g.add(makeMesh(new T.BoxGeometry(0.18, 0.018, 0.018), makeBrassMat(), rodX + 0.09, 0.36, rodZ));
    g.add(makeMesh(new T.TorusGeometry(0.075, 0.008, 8, 18), makeBrassMat(), 0.06, 0.36, 0.0, Math.PI / 2, 0, 0));
    g.add(makeMesh(new T.ConeGeometry(0.095, 0.13, 20, 1, true), makeGlassMat(), 0.06, 0.36, 0.0, Math.PI, 0, 0));
    g.add(makeMesh(new T.ConeGeometry(0.082, 0.11, 16), makeCeramicMat('#fffdf7'), 0.06, 0.375, 0.0, Math.PI, 0, 0));
    g.add(makeMesh(new T.CylinderGeometry(0.010, 0.010, 0.11, 10), makeGlassMat(), 0.06, 0.25, 0.0));
    addBeaker(g, 0.06, 0.0, 0.088, 0.18, '#67e8f9', 0.45);
    addBeaker(g, -0.34, 0.05, 0.075, 0.16, '#fbbf24', 0.6);
    const drops = addParticleSpheres(g, 3, 0.014, '#7dd3fc', 0.95);
    anims.push((t) => {
      drops.arr.forEach((d, i) => {
        const p = (t * 0.95 + i / 3) % 1;
        d.position.set(0.06, 0.21 - p * 0.13, 0.0);
        d.scale.setScalar(0.85 + p * 0.25);
      });
    });
  } else if (expId === 'ph_indicator') {
    const mats = addTubeRack(g, -0.05, 0.0);
    g.add(makeMesh(new T.CylinderGeometry(0.032, 0.032, 0.09, 14), makeLiqMat('#a78bfa', 0.5), 0.36, 0.045, 0.06));
    g.add(makeMesh(new T.CylinderGeometry(0.011, 0.011, 0.12, 10), makeGlassMat(), 0.36, 0.12, 0.06));
    const drops = addParticleSpheres(g, 2, 0.012, '#a78bfa', 0.9);
    anims.push((t) => {
      mats.forEach((m, i) => {
        m.emissiveIntensity = 0.45 + 0.22 * Math.sin(t * 2.2 + i * 0.8);
      });
      drops.arr.forEach((d, i) => {
        const p = (t * 0.7 + i * 0.5) % 1;
        const tubeIdx = Math.floor(t * 0.35) % 6;
        d.position.set(-0.225 + tubeIdx * 0.07, 0.32 - p * 0.18, 0.0);
      });
    });
  } else if (expId === 'crystallization') {
    const { flame, flameMat } = addBurnerAndTripod(g, 0.0, 0.02, '#38bdf8');
    // Evaporating dish + growing CuSO4 blue crystals
    g.add(makeMesh(new T.SphereGeometry(0.115, 18, 10, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45), makeCeramicMat('#fffdf5'), 0.0, 0.35, 0.02));
    g.add(makeMesh(new T.CylinderGeometry(0.095, 0.065, 0.03, 18), makeLiqMat('#2563eb', 0.6), 0.0, 0.305, 0.02));
    const crystals = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const cm = makeMesh(new T.OctahedronGeometry(0.024, 0), makeLiqMat('#38bdf8', 0.72), Math.cos(a) * 0.045, 0.33, 0.02 + Math.sin(a) * 0.045);
      g.add(cm);
      crystals.push(cm);
    }
    const steam = addParticleSpheres(g, 5, 0.028, '#f8fafc', 0.34);
    anims.push((t) => {
      flameMat.color.set('#38bdf8');
      flame.scale.set(0.85, 0.78 + Math.sin(t * 14) * 0.08, 0.85);
      crystals.forEach((c, i) => {
        c.scale.setScalar(0.82 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.1 + i)));
        c.rotation.y = t * 0.5 + i;
      });
      steam.arr.forEach((s, i) => {
        const p = (t * 0.45 + i / 5) % 1;
        s.position.set(Math.sin(t + i * 2) * 0.04, 0.35 + p * 0.28, 0.02);
        s.scale.setScalar(0.6 + p * 0.9);
      });
    });
  } else if (expId === 'gas_evolution') {
    addTubeRack(g, -0.28, 0.0, ['#6ee7b7', '#93c5fd', '#cbd5e1', '#6ee7b7', '#e2e8f0', '#93c5fd']);
    addBeaker(g, 0.24, 0.0, 0.095, 0.20, '#e0f2fe', 0.58);
    // Angled delivery tube
    g.add(makeMesh(new T.CylinderGeometry(0.010, 0.010, 0.38, 10), makeGlassMat(), 0.04, 0.32, 0.0, 0, 0, 1.38));
    g.add(makeMesh(new T.CylinderGeometry(0.010, 0.010, 0.21, 10), makeGlassMat(), 0.22, 0.20, 0.0));
    const bubbles = addParticleSpheres(g, 10, 0.014, '#e0f2fe', 0.9);
    anims.push((t) => {
      bubbles.arr.forEach((b, i) => {
        const p = (t * 1.1 + i / 10) % 1;
        b.position.set(0.24 + Math.sin(t * 4 + i) * 0.035, 0.04 + p * 0.14, Math.cos(t * 3 + i) * 0.035);
      });
    });
  } else if (expId === 'neutralization') {
    const { liqMat } = addConicalFlask(g, -0.06, 0.0, '#f472b6');
    // Thermometer probe angled into flask
    g.add(makeMesh(new T.CylinderGeometry(0.008, 0.008, 0.38, 10), makeCeramicMat('#f8fafc'), -0.03, 0.22, 0.02, 0.12, 0, -0.18));
    g.add(makeMesh(new T.SphereGeometry(0.014, 10, 8), makeLiqMat('#ef4444', 0.65), -0.06, 0.045, 0.01));
    addBeaker(g, 0.28, 0.04, 0.075, 0.17, '#60a5fa', 0.5);
    const colA = new T.Color('#f472b6');
    const colB = new T.Color('#34d399');
    const tmp = new T.Color();
    anims.push((t) => {
      const f = 0.5 + 0.5 * Math.sin(t * 0.65);
      tmp.copy(colA).lerp(colB, f);
      liqMat.color.copy(tmp);
      liqMat.emissive.copy(tmp);
    });
  } else if (expId === 'precipitation') {
    addTubeRack(g, -0.06, 0.0, ['#fef08a', '#f8fafc', '#fde68a', '#f8fafc', '#67e8f9', '#fef08a']);
    const cloud = addParticleSpheres(g, 8, 0.018, '#fef08a', 0.85);
    anims.push((t) => {
      cloud.arr.forEach((c, i) => {
        const p = (t * 0.45 + i / 8) % 1;
        const tx = -0.235 + (i % 4) * 0.07;
        c.position.set(tx, 0.18 - p * 0.12, Math.sin(t * 2 + i) * 0.008);
        c.scale.setScalar(0.55 + p * 0.5);
      });
    });
  } else if (expId === 'titration' || expId === 'redox_titration') {
    const isRedox = expId === 'redox_titration';
    const { rodX, rodZ } = addRetortStand(g, -0.02, 0.0, 0.72);
    g.add(makeMesh(new T.BoxGeometry(0.18, 0.018, 0.018), makeBrassMat(), rodX + 0.09, 0.52, rodZ));
    // Burette cylinder + stopcock
    g.add(makeMesh(new T.CylinderGeometry(0.018, 0.018, 0.40, 14, 1, true), makeGlassMat(), 0.08, 0.50, 0.0));
    g.add(makeMesh(new T.CylinderGeometry(0.012, 0.012, 0.25, 12), makeLiqMat(isRedox ? '#a855f7' : '#7dd3fc', 0.6), 0.08, 0.51, 0.0));
    g.add(makeMesh(new T.BoxGeometry(0.055, 0.014, 0.014), makeBrassMat(), 0.08, 0.32, 0.0));
    // White tile + conical flask
    g.add(makeMesh(new T.BoxGeometry(0.28, 0.014, 0.28), makeCeramicMat('#ffffff'), 0.08, 0.007, 0.0));
    const { liqMat } = addConicalFlask(g, 0.08, 0.0, isRedox ? '#86efac' : '#e0f2fe');
    const drop = addParticleSpheres(g, 2, 0.012, isRedox ? '#c084fc' : '#f472b6', 0.95);
    const baseC = new T.Color(isRedox ? '#86efac' : '#e0f2fe');
    const endC = new T.Color(isRedox ? '#a855f7' : '#f472b6');
    const tmp = new T.Color();
    anims.push((t) => {
      const f = Math.max(0, Math.sin(t * 0.7));
      tmp.copy(baseC).lerp(endC, f > 0.6 ? 1 : f * 0.6);
      liqMat.color.copy(tmp);
      liqMat.emissive.copy(tmp);
      drop.arr.forEach((d, i) => {
        const p = (t * 0.9 + i * 0.5) % 1;
        d.position.set(0.08, 0.30 - p * 0.22, 0.0);
      });
    });
  } else if (expId === 'distillation') {
    const { flame, flameMat } = addBurnerAndTripod(g, -0.26, 0.02, '#38bdf8');
    // Boiling flask
    g.add(makeMesh(new T.SphereGeometry(0.105, 18, 12), makeGlassMat(), -0.26, 0.36, 0.02));
    g.add(makeMesh(new T.CylinderGeometry(0.085, 0.068, 0.065, 16), makeLiqMat('#fb923c', 0.5), -0.26, 0.32, 0.02));
    g.add(makeMesh(new T.CylinderGeometry(0.022, 0.022, 0.16, 12, 1, true), makeGlassMat(), -0.26, 0.49, 0.02));
    // Angled Liebig condenser
    g.add(makeMesh(new T.CylinderGeometry(0.036, 0.036, 0.50, 14, 1, true), makeGlassMat('#bae6fd', 0.5), 0.04, 0.41, 0.02, 0, 0, 1.18));
    g.add(makeMesh(new T.CylinderGeometry(0.014, 0.014, 0.56, 10), makeLiqMat('#38bdf8', 0.38), 0.04, 0.41, 0.02, 0, 0, 1.18));
    // Receiving flask
    addConicalFlask(g, 0.32, 0.02, '#67e8f9');
    const drops = addParticleSpheres(g, 3, 0.012, '#67e8f9', 0.92);
    anims.push((t) => {
      flameMat.color.set('#38bdf8');
      flame.scale.set(0.88, 0.92 + Math.sin(t * 16) * 0.1, 0.88);
      drops.arr.forEach((d, i) => {
        const p = (t * 0.8 + i / 3) % 1;
        d.position.set(0.31, 0.28 - p * 0.20, 0.02);
      });
    });
  } else if (expId === 'electrolysis') {
    const base = makeDarkMat('#334155');
    g.add(makeMesh(new T.BoxGeometry(0.24, 0.20, 0.24), base, -0.28, 0.10, 0.0));
    g.add(makeMesh(new T.CylinderGeometry(0.032, 0.032, 0.02, 14), makeBrassMat(), -0.28, 0.13, 0.125, Math.PI / 2, 0, 0));
    g.add(makeMesh(new T.BoxGeometry(0.34, 0.24, 0.24), makeGlassMat(), 0.18, 0.12, 0.0));
    g.add(makeMesh(new T.BoxGeometry(0.30, 0.16, 0.20), makeLiqMat('#38bdf8', 0.48), 0.18, 0.09, 0.0));
    for (const ex of [0.10, 0.26]) {
      g.add(makeMesh(new T.CylinderGeometry(0.014, 0.014, 0.26, 10), makeDarkMat('#1e293b'), ex, 0.16, 0.0));
      g.add(makeMesh(new T.CylinderGeometry(0.026, 0.026, 0.22, 12, 1, true), makeGlassMat(), ex, 0.24, 0.0));
    }
    const bubbles = addParticleSpheres(g, 12, 0.011, '#e0f2fe', 0.92);
    anims.push((t) => {
      bubbles.arr.forEach((b, i) => {
        const isCath = i < 8; // 2:1 H2:O2 visual ratio!
        const p = (t * (isCath ? 1.2 : 0.8) + (i % 6) / 6) % 1;
        b.position.set(isCath ? 0.10 + Math.sin(t * 5 + i) * 0.012 : 0.26 + Math.cos(t * 4 + i) * 0.012, 0.06 + p * 0.22, 0.0);
      });
    });
  } else if (expId === 'clock_reaction') {
    const fA = addConicalFlask(g, -0.22, 0.0, '#e2e8f0');
    const fB = addConicalFlask(g, 0.22, 0.0, '#e2e8f0');
    const clearC = new T.Color('#f1f5f9');
    const indigoC = new T.Color('#1e1b4b');
    const amberC = new T.Color('#fbbf24');
    anims.push((t) => {
      const cyc = (t * 0.32) % 1;
      const snapped = cyc > 0.55;
      fA.liqMat.color.copy(snapped ? indigoC : clearC);
      fA.liqMat.emissive.copy(snapped ? new T.Color('#4338ca') : clearC);
      fA.liqMat.emissiveIntensity = snapped ? 0.72 : 0.22;
      fB.liqMat.color.copy(cyc > 0.75 ? indigoC : amberC);
      fB.liqMat.emissive.copy(cyc > 0.75 ? new T.Color('#4338ca') : amberC);
    });
  } else {
    // esterification, saponification, aspirin_synthesis (full reflux mantle rig!)
    const isAspirin = expId === 'aspirin_synthesis';
    const isSoap = expId === 'saponification';
    const liqHex = isAspirin ? '#67e8f9' : isSoap ? '#fde68a' : '#f59e0b';
    const { rodX, rodZ } = addRetortStand(g, -0.14, 0.0, 0.76);
    g.add(makeMesh(new T.BoxGeometry(0.18, 0.018, 0.018), makeBrassMat(), rodX + 0.09, 0.56, rodZ));
    // Heating mantle + glowing flask + vertical reflux condenser
    g.add(makeMesh(new T.CylinderGeometry(0.115, 0.135, 0.14, 22), makeDarkMat('#334155'), -0.02, 0.07, 0.0));
    g.add(makeMesh(new T.TorusGeometry(0.112, 0.012, 8, 22), makeBrassMat(), -0.02, 0.14, 0.0, Math.PI / 2, 0, 0));
    g.add(makeMesh(new T.SphereGeometry(0.105, 18, 12), makeGlassMat(), -0.02, 0.20, 0.0));
    const liqMesh = makeMesh(new T.CylinderGeometry(0.088, 0.078, 0.08, 18), makeLiqMat(liqHex, 0.65), -0.02, 0.175, 0.0);
    g.add(liqMesh);
    g.add(makeMesh(new T.CylinderGeometry(0.048, 0.048, 0.40, 18, 1, true), makeGlassMat('#bae6fd', 0.45), -0.02, 0.47, 0.0));
    for (let i = 0; i < 5; i++) {
      g.add(makeMesh(new T.TorusGeometry(0.026, 0.006, 6, 16), makeLiqMat('#38bdf8', 0.42), -0.02, 0.34 + i * 0.068, 0.0, Math.PI / 2, 0, 0));
    }
    if (isAspirin) {
      addBeaker(g, 0.30, 0.02, 0.082, 0.16, '#e0f2fe', 0.48);
    } else if (isSoap) {
      addBeaker(g, 0.30, 0.02, 0.082, 0.16, '#fef3c7', 0.56);
    }
    const motes = addParticleSpheres(g, 8, 0.016, isAspirin ? '#ffffff' : isSoap ? '#fef9c3' : '#fde68a', 0.85);
    anims.push((t) => {
      liqMesh.material.emissiveIntensity = 0.52 + 0.22 * Math.sin(t * 2.8);
      motes.arr.forEach((m, i) => {
        const p = (t * 0.58 + i / 8) % 1;
        m.position.set(
          -0.02 + Math.sin(t * 3 + i * 2) * 0.032,
          0.26 + p * 0.36,
          Math.cos(t * 2.5 + i) * 0.025
        );
        m.scale.setScalar(isAspirin ? 0.65 + 0.35 * Math.sin(t * 8 + i) : 0.7 + p * 0.45);
      });
    });
  }

  // Subtle glowing base halo ring when ready to collect
  const readyRingMat = new T.MeshBasicMaterial({
    color: '#fbbf24',
    transparent: true,
    opacity: 0.72,
    side: T.DoubleSide,
    depthWrite: false
  });
  const readyRing = new T.Mesh(new T.RingGeometry(0.46, 0.53, 32), readyRingMat);
  readyRing.rotation.x = -Math.PI / 2;
  readyRing.position.set(0, 0.008, 0);
  readyRing.visible = false;
  g.add(readyRing);

  return { group: g, anims, readyRing, readyRingMat };
}

function formatShortTime(sec) {
  if (sec <= 0) return 'Ready!';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function disposeGroup(group) {
  group.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry?.dispose?.();
    for (const m of [o.material].flat()) m?.dispose?.();
  });
}

/**
 * Renders live animated miniature 3D chemistry setups on top of active lab benches
 * plus crisp floating status badges projected into #nameplate-layer.
 */
export class BenchSimulationManager {
  constructor(room) {
    this.room = room;
    this.root = new T.Group();
    this.room.scene.add(this.root);
    this.activeRigs = new Map(); // bench_inv_id -> { exp, rig, badgeEl, anchorPos }
    this.clock = 0;
    this.syncedAtMs = Date.now();
    this.layer = document.getElementById('nameplate-layer');
    this.onBadgeClick = null;
    this._projVec = new T.Vector3();
  }

  clear() {
    for (const item of this.activeRigs.values()) {
      this.root.remove(item.rig.group);
      disposeGroup(item.rig.group);
      item.badgeEl?.remove();
    }
    this.activeRigs.clear();
    this.clearDirtyTray();
  }

  clearDirtyTray() {
    if (this.dirtyTray) {
      this.root.remove(this.dirtyTray.group);
      disposeGroup(this.dirtyTray.group);
      this.dirtyTray.badgeEl?.remove();
      this.dirtyTray = null;
    }
  }

  syncDirtyBenchIndicator(labState, placedEntries, { onCarryClick } = {}) {
    const dirtyItems = (labState?.apparatus || []).filter((a) => a.state === 'dirty');
    const runningBenchIds = new Set((labState?.experiments || []).map((e) => e.bench_inv_id));
    const freeBench = (placedEntries || []).find(
      (e) => (e.item?.item_id === 'bench' || e.item?.item_id === 'bench_extra') && !runningBenchIds.has(e.placement?.id)
    );
    if (dirtyItems.length === 0 || !freeBench) {
      this.clearDirtyTray();
      return;
    }
    const pos = freeBench.root.position;
    if (!this.dirtyTray) {
      const grp = new T.Group();
      const trayMat = makeWoodMat('#8B5E3C');
      const tray = makeMesh(new T.BoxGeometry(0.56, 0.032, 0.36), trayMat, 0, 0.016, 0);
      const rimF = makeMesh(new T.BoxGeometry(0.56, 0.06, 0.02), trayMat, 0, 0.04, 0.17);
      const rimB = makeMesh(new T.BoxGeometry(0.56, 0.06, 0.02), trayMat, 0, 0.04, -0.17);
      const murkyGlass = makeGlassMat('#cbb79c', 0.62);
      const b1 = makeMesh(new T.CylinderGeometry(0.065, 0.068, 0.15, 16), murkyGlass, -0.14, 0.105, 0.01);
      const r1 = makeMesh(new T.CylinderGeometry(0.056, 0.058, 0.045, 14), makeLiqMat('#a3835d', 0.15), -0.14, 0.055, 0.01);
      const b2 = makeMesh(new T.ConeGeometry(0.078, 0.17, 16), murkyGlass, 0.05, 0.115, -0.02);
      const r2 = makeMesh(new T.CylinderGeometry(0.048, 0.068, 0.04, 14), makeLiqMat('#90795f', 0.12), 0.05, 0.052, -0.02);
      const b3 = makeMesh(new T.CylinderGeometry(0.036, 0.036, 0.18, 12), murkyGlass, 0.19, 0.12, 0.03);
      const ringMat = new T.MeshBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.65, side: T.DoubleSide });
      const ring = new T.Mesh(new T.RingGeometry(0.32, 0.36, 32), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.008;
      grp.add(tray, rimF, rimB, b1, r1, b2, r2, b3, ring);

      const badgeEl = document.createElement('button');
      badgeEl.type = 'button';
      badgeEl.className = 'bench-float-badge dirty';
      badgeEl.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.dirtyTray?.onCarryClick?.(freeBench);
      });
      this.layer?.appendChild(badgeEl);
      this.root.add(grp);
      this.dirtyTray = {
        group: grp,
        badgeEl,
        ringMat,
        anchorPos: new T.Vector3(pos.x, 1.48, pos.z),
        onCarryClick,
        lastLabel: ''
      };
    }
    this.dirtyTray.group.position.set(pos.x, 0.802, pos.z);
    this.dirtyTray.group.rotation.y = freeBench.root.rotation.y;
    this.dirtyTray.anchorPos.set(pos.x, 1.48, pos.z);
    this.dirtyTray.onCarryClick = onCarryClick;
    this.dirtyTray.dirtyCount = dirtyItems.length;
  }

  sync(placedEntries, experiments = [], onBadgeClick = null, { isVisiting = false } = {}) {
    this.onBadgeClick = onBadgeClick;
    this.isVisiting = Boolean(isVisiting);
    this.syncedAtMs = Date.now();
    const expList = Array.isArray(experiments) ? experiments : [];
    const entryByBenchId = new Map();
    for (const e of placedEntries || []) {
      if (isBenchItem(e.item?.item_id)) {
        entryByBenchId.set(e.placement.id, e);
      }
    }

    const keepIds = new Set();
    for (const exp of expList) {
      const benchEntry = entryByBenchId.get(exp.bench_inv_id);
      if (!benchEntry) continue;
      const slotIdx = Number(exp.slot_idx || 0);
      const rigKey = `${exp.bench_inv_id}:${slotIdx}`;
      keepIds.add(rigKey);

      const existing = this.activeRigs.get(rigKey);
      const pos = benchEntry.root.position;
      const rotY = benchEntry.root.rotation.y;
      const slotCount = getBenchSlotCount(benchEntry.item);
      const localOffsetX = slotCount >= 2 ? (slotIdx === 0 ? -0.46 : 0.46) : 0;
      const rx = pos.x + Math.cos(rotY) * localOffsetX;
      const rz = pos.z - Math.sin(rotY) * localOffsetX;

      if (existing && existing.exp.id === exp.id && existing.exp.exp_id === exp.exp_id) {
        existing.exp = exp;
        existing.rig.group.position.set(rx, 0.802, rz);
        existing.rig.group.rotation.y = rotY;
        existing.anchorPos.set(rx, 1.56 + slotIdx * 0.14, rz);
        continue;
      }

      if (existing) {
        this.root.remove(existing.rig.group);
        disposeGroup(existing.rig.group);
        existing.badgeEl?.remove();
      }

      const rig = buildExperimentRig(exp.exp_id);
      rig.group.position.set(rx, 0.802, rz);
      rig.group.rotation.y = rotY;
      this.root.add(rig.group);

      const badgeEl = document.createElement('button');
      badgeEl.type = 'button';
      badgeEl.className = 'bench-float-badge';
      badgeEl.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.onBadgeClick?.(exp, benchEntry);
      });
      this.layer?.appendChild(badgeEl);

      this.activeRigs.set(rigKey, {
        exp,
        benchEntry,
        rig,
        badgeEl,
        anchorPos: new T.Vector3(rx, 1.56 + slotIdx * 0.14, rz),
        lastLabel: ''
      });
    }

    for (const [bid, obj] of this.activeRigs.entries()) {
      if (!keepIds.has(bid)) {
        this.root.remove(obj.rig.group);
        disposeGroup(obj.rig.group);
        obj.badgeEl?.remove();
        this.activeRigs.delete(bid);
      }
    }
  }

  update(dt) {
    if (this.activeRigs.size === 0 && !this.dirtyTray) return;
    this.clock += dt;
    const elapsedSec = Math.floor((Date.now() - this.syncedAtMs) / 1000);
    const cw = this.room.canvas.clientWidth || 1;
    const ch = this.room.canvas.clientHeight || 1;

    if (this.dirtyTray) {
      this.dirtyTray.ringMat.opacity = 0.42 + 0.32 * Math.sin(this.clock * 3.8);
      if (this.dirtyTray.badgeEl) {
        this._projVec.copy(this.dirtyTray.anchorPos).project(this.room.camera);
        if (this._projVec.z < -1 || this._projVec.z > 1) {
          this.dirtyTray.badgeEl.hidden = true;
        } else {
          const sx = (this._projVec.x * 0.5 + 0.5) * cw;
          const sy = (-this._projVec.y * 0.5 + 0.5) * ch;
          this.dirtyTray.badgeEl.hidden = false;
          this.dirtyTray.badgeEl.style.transform = `translate(-50%, -100%) translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
          const label = `Dirty Apparatus (${this.dirtyTray.dirtyCount}) · Carry to Sink`;
          if (label !== this.dirtyTray.lastLabel) {
            this.dirtyTray.lastLabel = label;
            this.dirtyTray.badgeEl.textContent = label;
          }
        }
      }
    }

    for (const item of this.activeRigs.values()) {
      const rem = Math.max(0, (item.exp.remainingSec ?? 0) - elapsedSec);
      const isReady = rem <= 0;

      for (const fn of item.rig.anims) {
        fn(this.clock);
      }
      item.rig.readyRing.visible = isReady;
      if (isReady) {
        item.rig.readyRingMat.opacity = 0.45 + 0.35 * Math.sin(this.clock * 4.2);
      }

      if (item.badgeEl) {
        this._projVec.copy(item.anchorPos).project(this.room.camera);
        if (this._projVec.z < -1 || this._projVec.z > 1) {
          item.badgeEl.hidden = true;
        } else {
          const sx = (this._projVec.x * 0.5 + 0.5) * cw;
          const sy = (-this._projVec.y * 0.5 + 0.5) * ch;
          item.badgeEl.hidden = false;
          item.badgeEl.style.transform = `translate(-50%, -100%) translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
          const needsVisitAssist = this.isVisiting && (!item.exp.assistedByMe || item.exp.myAssistPhase === 'extension');
          item.badgeEl.classList.toggle('ready', isReady && !needsVisitAssist);
          item.badgeEl.classList.toggle('visit-assist-ready', Boolean(needsVisitAssist));
          const assistPart =
            item.exp.assist_count > 0 ? ` · ${item.exp.assist_count} assist${item.exp.assist_count > 1 ? 's' : ''}` : '';
          const reassistRem = this.isVisiting && item.exp.assistedByMe && item.exp.reassistInSec > 0
            ? Math.max(0, item.exp.reassistInSec - elapsedSec)
            : 0;
          const label = needsVisitAssist
            ? (item.exp.myAssistPhase === 'extension'
                ? `Bonus MCQ · ${item.exp.name || item.exp.exp_id}`
                : `Assist Setup · ${item.exp.name || item.exp.exp_id}`)
            : reassistRem > 0
              ? `${item.exp.name || item.exp.exp_id} · Re-assist in ${formatShortTime(reassistRem)}`
              : `${item.exp.name || item.exp.exp_id} · ${formatShortTime(rem)}${assistPart}`;
          if (label !== item.lastLabel) {
            item.lastLabel = label;
            item.badgeEl.textContent = label;
          }
        }
      }
    }
  }
}
