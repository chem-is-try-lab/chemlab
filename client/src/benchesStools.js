import * as T from 'three';

export const MODERN_BENCH_STOOL_IDS = new Set([
  'bench_compact_island',
  'bench_modern_glass',
  'bench_pro_executive',
  'stool_swivel_modern',
  'stool_hex_lounge'
]);

function mat(hex, opts = {}) {
  return new T.MeshStandardMaterial({
    color: hex,
    roughness: opts.roughness ?? 0.35,
    metalness: opts.metalness ?? 0.15,
    transparent: Boolean(opts.transparent),
    opacity: opts.opacity ?? 1.0,
    emissive: opts.emissive ? new T.Color(opts.emissive) : new T.Color('#000000'),
    emissiveIntensity: opts.emissiveIntensity ?? 0
  });
}

function box(grp, w, h, d, material, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(new T.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  grp.add(m);
  return m;
}

function cyl(grp, rt, rb, h, seg, material, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  grp.add(m);
  return m;
}

/**
 * Builds sleek contemporary 3D Benches (1x1, 2x1, 3x1) & Stools (1x1).
 */
export function buildModernBenchOrStool(itemId, overrides = {}) {
  if (!MODERN_BENCH_STOOL_IDS.has(itemId)) return null;
  const pri = overrides?.mat_primary?.color || '#F8FAFC';
  const acc = overrides?.mat_accent?.color || '#0F766E';
  const liq = overrides?.mat_liquid?.color || '#38BDF8';

  const grp = new T.Group();
  grp.name = `Modern_${itemId}`;

  const bodyMat = mat(pri, { roughness: 0.38, metalness: 0.08 });
  const frameMat = mat(acc, { roughness: 0.24, metalness: 0.72 });
  const glassMat = mat(liq, { roughness: 0.08, metalness: 0.15, transparent: true, opacity: 0.68 });
  const chromeMat = mat('#E2E8F0', { roughness: 0.16, metalness: 0.88 });

  if (itemId === 'bench_compact_island') {
    // 1x1 Compact Prep Island Bench
    box(grp, 0.88, 0.06, 0.84, bodyMat, 0, 0.77, 0);
    box(grp, 0.84, 0.025, 0.80, glassMat, 0, 0.812, 0);
    // Corner steel legs
    for (const lx of [-0.37, 0.37]) {
      for (const lz of [-0.35, 0.35]) {
        box(grp, 0.05, 0.74, 0.05, frameMat, lx, 0.37, lz);
      }
    }
    // Under-counter drawer box + lower shelf
    box(grp, 0.76, 0.22, 0.74, bodyMat, 0, 0.63, 0);
    box(grp, 0.28, 0.025, 0.03, chromeMat, 0, 0.63, 0.38);
    box(grp, 0.76, 0.035, 0.74, frameMat, 0, 0.18, 0);
  } else if (itemId === 'bench_modern_glass') {
    // 2x1 Sleek Glass-Steel Lab Bench
    box(grp, 1.84, 0.055, 0.86, bodyMat, 0, 0.76, 0);
    box(grp, 1.78, 0.028, 0.80, glassMat, 0, 0.802, 0);
    // Architectural side frame loops
    for (const lx of [-0.84, 0.84]) {
      box(grp, 0.055, 0.74, 0.78, frameMat, lx, 0.37, 0);
    }
    box(grp, 1.72, 0.04, 0.05, frameMat, 0, 0.14, -0.32);
    // Twin handleless drawers
    for (const dx of [-0.42, 0.42]) {
      box(grp, 0.74, 0.22, 0.72, bodyMat, dx, 0.62, 0);
      box(grp, 0.36, 0.02, 0.03, frameMat, dx, 0.66, 0.37);
    }
  } else if (itemId === 'bench_pro_executive') {
    // 3x1 Executive Long Lab Island
    box(grp, 2.86, 0.07, 0.90, bodyMat, 0, 0.77, 0);
    box(grp, 2.78, 0.03, 0.82, glassMat, 0, 0.82, 0);
    // Waterfall side panels
    for (const lx of [-1.39, 1.39]) {
      box(grp, 0.07, 0.78, 0.90, bodyMat, lx, 0.39, 0);
      box(grp, 0.075, 0.06, 0.91, frameMat, lx, 0.03, 0);
    }
    // 3 drawers + brushed chrome pulls
    for (const dx of [-0.86, 0, 0.86]) {
      box(grp, 0.80, 0.26, 0.78, bodyMat, dx, 0.60, 0);
      box(grp, 0.34, 0.025, 0.03, chromeMat, dx, 0.64, 0.40);
    }
    // Center recessed plinth
    box(grp, 2.68, 0.08, 0.70, frameMat, 0, 0.04, 0);
  } else if (itemId === 'stool_swivel_modern') {
    // 1x1 Modern Pneumatic Swivel Lab Stool
    cyl(grp, 0.21, 0.22, 0.07, 24, bodyMat, 0, 0.50, 0);
    cyl(grp, 0.215, 0.215, 0.02, 24, frameMat, 0, 0.46, 0);
    cyl(grp, 0.032, 0.036, 0.38, 14, chromeMat, 0, 0.27, 0);
    // Footrest ring
    const ring = new T.Mesh(new T.TorusGeometry(0.16, 0.012, 8, 24), chromeMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.20;
    grp.add(ring);
    // 5-star base
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      const leg = new T.Mesh(new T.BoxGeometry(0.03, 0.03, 0.22), chromeMat);
      leg.position.set(Math.sin(a) * 0.11, 0.04, Math.cos(a) * 0.11);
      leg.rotation.y = a;
      grp.add(leg);
    }
  } else if (itemId === 'stool_hex_lounge') {
    // 1x1 Geometric Hexagonal Cushioned Stool
    cyl(grp, 0.24, 0.24, 0.10, 6, bodyMat, 0, 0.46, 0);
    cyl(grp, 0.245, 0.245, 0.025, 6, frameMat, 0, 0.40, 0);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const leg = new T.Mesh(new T.CylinderGeometry(0.018, 0.014, 0.40, 8), frameMat);
      leg.position.set(Math.cos(a) * 0.16, 0.20, Math.sin(a) * 0.16);
      leg.rotation.z = Math.cos(a) * 0.12;
      leg.rotation.x = -Math.sin(a) * 0.12;
      grp.add(leg);
    }
  }

  return grp;
}
