import * as T from 'three';

export const DETAILED_ACCESSORY_IDS = new Set([
  'a1', 'a2', 'a3', 'a5', 'a6', 'a7', 'a8', 'lim_laurel_crown'
]);

function matFrom(hex, opts = {}) {
  return new T.MeshStandardMaterial({
    color: hex,
    roughness: opts.roughness ?? 0.32,
    metalness: opts.metalness ?? 0.12,
    transparent: Boolean(opts.transparent),
    opacity: opts.opacity ?? 1.0,
    emissive: opts.emissive ? new T.Color(opts.emissive) : new T.Color('#000000'),
    emissiveIntensity: opts.emissiveIntensity ?? 0
  });
}

function add(grp, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new T.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  m.receiveShadow = true;
  grp.add(m);
  return m;
}

/**
 * Builds high-detail multi-part 3D accessories for Face / Head / Back slots.
 * Keeps Safety Goggles (a1) visually distinct from Scholar Round Glasses (a7) & Studio Square Glasses (a8).
 */
export function buildDetailedAccessory(itemId, overrides = {}) {
  if (!DETAILED_ACCESSORY_IDS.has(itemId)) return null;
  const pri = overrides?.mat_primary?.color || '#334155';
  const acc = overrides?.mat_accent?.color || '#0EA5E9';
  const liq = overrides?.mat_liquid?.color || '#38BDF8';

  const grp = new T.Group();
  grp.name = `DetailedAcc_${itemId}`;

  if (itemId === 'a1') {
    // Wrap-around Safety Goggles: thick protective frame, translucent tinted shield, side vents & elastic strap
    const rimMat = matFrom(pri, { roughness: 0.38, metalness: 0.08 });
    const strapMat = matFrom(acc, { roughness: 0.55, metalness: 0.02 });
    const lensMat = matFrom(liq, { roughness: 0.08, metalness: 0.15, transparent: true, opacity: 0.48 });

    // Dual protective lens shields + thick silicone gasket rims
    for (const sx of [-0.115, 0.115]) {
      add(grp, new T.TorusGeometry(0.086, 0.018, 12, 24), rimMat, sx, 0, 0.02, 0, 0, 0, 1.12, 0.88, 1.0);
      add(grp, new T.CylinderGeometry(0.078, 0.078, 0.022, 20), lensMat, sx, 0, 0.018, Math.PI / 2, 0, 0, 1.08, 1.0, 0.84);
    }
    // Bridge & upper brow bar
    add(grp, new T.BoxGeometry(0.07, 0.032, 0.028), rimMat, 0, 0.02, 0.024);
    add(grp, new T.BoxGeometry(0.32, 0.022, 0.025), rimMat, 0, 0.068, 0.016);
    // Side temple shields + elastic head strap
    for (const side of [-1, 1]) {
      add(grp, new T.BoxGeometry(0.024, 0.065, 0.075), rimMat, side * 0.21, 0, -0.02);
      add(grp, new T.BoxGeometry(0.014, 0.038, 0.24), strapMat, side * 0.22, 0, -0.14);
    }
    add(grp, new T.TorusGeometry(0.22, 0.018, 8, 28, Math.PI), strapMat, 0, 0, -0.24, Math.PI / 2, 0, Math.PI);
  } else if (itemId === 'a7') {
    // Scholar Round Glasses: delicate metallic rims, arched nose bridge, thin temples & clear glass
    const metalMat = matFrom(pri, { roughness: 0.18, metalness: 0.82 });
    const tipMat = matFrom(acc, { roughness: 0.4, metalness: 0.1 });
    const glassMat = matFrom(liq, { roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.26 });

    for (const sx of [-0.108, 0.108]) {
      add(grp, new T.TorusGeometry(0.076, 0.0085, 10, 28), metalMat, sx, 0, 0.02);
      add(grp, new T.CylinderGeometry(0.072, 0.072, 0.006, 24), glassMat, sx, 0, 0.02, Math.PI / 2, 0, 0);
    }
    // Curved nose bridge
    add(grp, new T.TorusGeometry(0.036, 0.007, 8, 16, Math.PI), metalMat, 0, 0.008, 0.02, 0, 0, 0);
    // Slender temple arms + ear tips
    for (const side of [-1, 1]) {
      add(grp, new T.CylinderGeometry(0.005, 0.005, 0.24, 8), metalMat, side * 0.186, 0.006, -0.10, Math.PI / 2, 0, 0);
      add(grp, new T.CylinderGeometry(0.008, 0.007, 0.07, 8), tipMat, side * 0.186, -0.008, -0.23, Math.PI / 2 + 0.32, 0, 0);
    }
  } else if (itemId === 'a8') {
    // Studio Square Glasses: crisp acetate rectangular frames, accent brow corners & clear lenses
    const frameMat = matFrom(pri, { roughness: 0.22, metalness: 0.18 });
    const accentMat = matFrom(acc, { roughness: 0.2, metalness: 0.72 });
    const glassMat = matFrom(liq, { roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.28 });

    for (const sx of [-0.112, 0.112]) {
      // Top, bottom, left, right frame bars
      add(grp, new T.BoxGeometry(0.155, 0.018, 0.016), frameMat, sx, 0.052, 0.02);
      add(grp, new T.BoxGeometry(0.150, 0.014, 0.016), frameMat, sx, -0.052, 0.02);
      add(grp, new T.BoxGeometry(0.016, 0.118, 0.016), frameMat, sx - 0.07, 0, 0.02);
      add(grp, new T.BoxGeometry(0.016, 0.118, 0.016), frameMat, sx + 0.07, 0, 0.02);
      add(grp, new T.BoxGeometry(0.132, 0.092, 0.006), glassMat, sx, 0, 0.02);
    }
    add(grp, new T.BoxGeometry(0.07, 0.016, 0.016), frameMat, 0, 0.018, 0.02);
    for (const side of [-1, 1]) {
      add(grp, new T.BoxGeometry(0.016, 0.018, 0.018), accentMat, side * 0.19, 0.048, 0.018);
      add(grp, new T.BoxGeometry(0.012, 0.016, 0.26), frameMat, side * 0.19, 0.024, -0.11);
    }
  } else if (itemId === 'a2') {
    // Cat-Ear Cap: structured cap crown, curved visor, accent band & dual sculpted cat ears
    const capMat = matFrom(pri, { roughness: 0.45, metalness: 0.05 });
    const earMat = matFrom(acc, { roughness: 0.38, metalness: 0.08 });
    const innerMat = matFrom(liq, { roughness: 0.3, metalness: 0.05 });

    add(grp, new T.SphereGeometry(0.24, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56), capMat, 0, 0, 0);
    add(grp, new T.CylinderGeometry(0.245, 0.248, 0.028, 24, 1, true), earMat, 0, 0.015, 0);
    // Visor
    add(grp, new T.CylinderGeometry(0.23, 0.24, 0.018, 20, 1, false, -Math.PI * 0.38, Math.PI * 0.76), capMat, 0, 0.01, 0.06, 0.12, 0, 0);
    // Top button
    add(grp, new T.SphereGeometry(0.024, 12, 10), earMat, 0, 0.245, 0);
    // Cat ears
    for (const side of [-1, 1]) {
      add(grp, new T.ConeGeometry(0.068, 0.14, 12), capMat, side * 0.14, 0.22, 0.02, 0.12, 0, -side * 0.28);
      add(grp, new T.ConeGeometry(0.040, 0.095, 10), innerMat, side * 0.135, 0.215, 0.042, 0.12, 0, -side * 0.28);
    }
  } else if (itemId === 'a3') {
    // Sprout Clip: glossy hair clip base + curved stem + twin sculpted leaves + dewdrop
    const stemMat = matFrom(pri, { roughness: 0.35, metalness: 0.05 });
    const leafMat = matFrom(acc, { roughness: 0.28, metalness: 0.06 });
    const dewMat = matFrom(liq, { roughness: 0.1, metalness: 0.2, emissive: liq, emissiveIntensity: 0.25 });

    add(grp, new T.BoxGeometry(0.11, 0.016, 0.028), stemMat, 0, 0.01, 0);
    add(grp, new T.CylinderGeometry(0.012, 0.016, 0.13, 10), stemMat, 0, 0.075, 0);
    for (const side of [-1, 1]) {
      add(grp, new T.SphereGeometry(0.058, 14, 10), leafMat, side * 0.058, 0.145, 0, 0.2, 0, -side * 0.45, 1.35, 0.32, 0.72);
    }
    add(grp, new T.SphereGeometry(0.018, 10, 10), dewMat, 0.055, 0.165, 0.015);
  } else if (itemId === 'a5') {
    // Stardust Backpack: contoured pack body, front pouch, twin padded straps, golden star badge
    const bodyMat = matFrom(pri, { roughness: 0.42, metalness: 0.08 });
    const trimMat = matFrom(acc, { roughness: 0.34, metalness: 0.16 });
    const starMat = matFrom(liq, { roughness: 0.18, metalness: 0.65, emissive: liq, emissiveIntensity: 0.32 });

    add(grp, new T.BoxGeometry(0.32, 0.38, 0.16), bodyMat, 0, 0, -0.08);
    add(grp, new T.BoxGeometry(0.28, 0.08, 0.15), trimMat, 0, 0.16, -0.08);
    add(grp, new T.BoxGeometry(0.24, 0.16, 0.06), trimMat, 0, -0.06, -0.17);
    // Star badge
    add(grp, new T.OctahedronGeometry(0.044, 0), starMat, 0, -0.05, -0.21, 0, 0, Math.PI / 4);
    // Shoulder straps
    for (const side of [-1, 1]) {
      add(grp, new T.TorusGeometry(0.11, 0.022, 8, 18, Math.PI), trimMat, side * 0.11, 0.04, 0.02, 0, Math.PI / 2, 0);
    }
  } else if (itemId === 'a6' || itemId === 'lim_laurel_crown') {
    // Laurel Crown / Royal Alchemist Crown: sculpted golden circlet + laurel leaf pairs + center jewel
    const goldMat = matFrom(pri, { roughness: 0.2, metalness: 0.85 });
    const leafMat = matFrom(acc, { roughness: 0.24, metalness: 0.72 });
    const gemMat = matFrom(liq, { roughness: 0.08, metalness: 0.25, emissive: liq, emissiveIntensity: 0.38 });

    add(grp, new T.TorusGeometry(0.22, 0.016, 10, 32), goldMat, 0, 0.03, 0, Math.PI / 2, 0, 0);
    const leafCount = itemId === 'lim_laurel_crown' ? 12 : 8;
    for (let i = 0; i < leafCount; i++) {
      const a = (i / leafCount) * Math.PI * 2;
      add(
        grp,
        new T.SphereGeometry(0.036, 10, 8),
        leafMat,
        Math.cos(a) * 0.22,
        0.055,
        Math.sin(a) * 0.22,
        0,
        -a,
        0.35,
        1.25,
        0.35,
        0.72
      );
    }
    add(grp, new T.OctahedronGeometry(0.038, 0), gemMat, 0, 0.075, 0.225);
  }

  return grp;
}
