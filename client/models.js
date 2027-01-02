import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const cache = new Map();
const loader = new GLTFLoader();

function buildProceduralItem(itemId, [w, d]) {
  const g = new T.Group();
  function part(geometry, name, color, x, y, z, rx = 0, ry = 0, rz = 0) {
    const m = new T.MeshStandardMaterial({ color, roughness: 0.42, metalness: name === 'mat_accent' ? 0.45 : 0.15 });
    m.name = name;
    const obj = new T.Mesh(geometry, m);
    obj.position.set(x, y, z);
    obj.rotation.set(rx, ry, rz);
    g.add(obj);
    return obj;
  }

  if (itemId === 'led_screen') {
    part(new RoundedBoxGeometry(1.55, 0.92, 0.08, 4, 0.03), 'mat_primary', 0x1e293b, 0, 0.46, 0);
    part(new T.BoxGeometry(1.42, 0.78, 0.03), 'mat_liquid', 0x34d399, 0, 0.46, 0.035);
    part(new T.BoxGeometry(1.2, 0.08, 0.02), 'mat_accent', 0x38bdf8, 0, 0.72, 0.055);
    part(new T.BoxGeometry(0.95, 0.06, 0.02), 'mat_accent', 0x38bdf8, -0.1, 0.52, 0.055);
    return g;
  }
  if (itemId === 'digital_balance') {
    part(new RoundedBoxGeometry(0.42, 0.12, 0.46, 4, 0.02), 'mat_primary', 0xf8fafc, 0, 0.06, 0);
    part(new T.BoxGeometry(0.32, 0.04, 0.08), 'mat_liquid', 0x38bdf8, 0, 0.11, 0.17, -0.4);
    part(new T.CylinderGeometry(0.11, 0.11, 0.02, 20), 'mat_accent', 0x94a3b8, 0, 0.13, -0.04);
    part(new RoundedBoxGeometry(0.32, 0.24, 0.30, 2, 0.015), 'mat_glass', 0xd8f3ff, 0, 0.24, -0.04);
    return g;
  }
  if (itemId === 'magnetic_stirrer') {
    part(new RoundedBoxGeometry(0.44, 0.11, 0.44, 4, 0.02), 'mat_primary', 0xe2e8f0, 0, 0.055, 0);
    part(new T.CylinderGeometry(0.15, 0.15, 0.025, 22), 'mat_accent', 0x0d9488, 0, 0.12, -0.03);
    part(new T.CylinderGeometry(0.10, 0.12, 0.22, 18), 'mat_glass', 0xd8f3ff, 0, 0.24, -0.03);
    part(new T.CylinderGeometry(0.09, 0.105, 0.12, 18), 'mat_liquid', 0x2dd4bf, 0, 0.19, -0.03);
    part(new T.CylinderGeometry(0.025, 0.025, 0.03, 12), 'mat_accent', 0x0d9488, -0.11, 0.10, 0.16);
    part(new T.CylinderGeometry(0.025, 0.025, 0.03, 12), 'mat_accent', 0x0d9488, 0.11, 0.10, 0.16);
    return g;
  }
  if (itemId === 'smart_spectrometer') {
    part(new RoundedBoxGeometry(0.56, 0.18, 0.42, 4, 0.025), 'mat_primary', 0xf8fafc, 0, 0.09, 0);
    part(new RoundedBoxGeometry(0.24, 0.16, 0.20, 3, 0.02), 'mat_accent', 0x0284c7, -0.12, 0.22, -0.04);
    part(new T.BoxGeometry(0.22, 0.14, 0.03), 'mat_liquid', 0x38bdf8, 0.14, 0.22, 0.06, -0.35);
    return g;
  }
  if (itemId === 'glass_crystal_set') {
    part(new RoundedBoxGeometry(0.52, 0.035, 0.34, 3, 0.01), 'mat_primary', 0xc58d56, 0, 0.018, 0);
    part(new T.SphereGeometry(0.11, 18, 14), 'mat_glass', 0xd8f3ff, -0.13, 0.15, 0);
    part(new T.SphereGeometry(0.085, 16, 12), 'mat_liquid', 0x34d399, -0.13, 0.13, 0);
    part(new T.CylinderGeometry(0.03, 0.03, 0.12, 12), 'mat_glass', 0xd8f3ff, -0.13, 0.29, 0);
    part(new T.ConeGeometry(0.10, 0.24, 16), 'mat_glass', 0xd8f3ff, 0.13, 0.16, 0.02);
    part(new T.ConeGeometry(0.075, 0.13, 16), 'mat_liquid', 0x34d399, 0.13, 0.11, 0.02);
    return g;
  }
  if (itemId === 'glass_gold_burette') {
    part(new RoundedBoxGeometry(0.42, 0.035, 0.32, 3, 0.01), 'mat_primary', 0xd97706, 0, 0.018, 0);
    part(new T.CylinderGeometry(0.016, 0.016, 0.62, 10), 'mat_primary', 0xd97706, -0.12, 0.34, -0.06);
    part(new T.CylinderGeometry(0.075, 0.09, 0.16, 16), 'mat_glass', 0xd8f3ff, 0.06, 0.12, 0.02);
    part(new T.CylinderGeometry(0.065, 0.078, 0.09, 16), 'mat_liquid', 0x38bdf8, 0.06, 0.085, 0.02);
    part(new T.CylinderGeometry(0.028, 0.028, 0.42, 14), 'mat_glass', 0xd8f3ff, 0.06, 0.42, 0.02);
    part(new T.TorusGeometry(0.04, 0.01, 8, 16), 'mat_primary', 0xd97706, 0.06, 0.44, 0.02, Math.PI / 2);
    return g;
  }
  if (itemId === 'neon_molecule_art') {
    part(new RoundedBoxGeometry(1.38, 0.82, 0.05, 4, 0.02), 'mat_primary', 0x1e293b, 0, 0.41, 0);
    part(new T.TorusGeometry(0.24, 0.022, 10, 6), 'mat_liquid', 0x38bdf8, 0, 0.41, 0.045);
    part(new T.TorusGeometry(0.14, 0.014, 8, 24), 'mat_accent', 0x0ea5e9, 0, 0.41, 0.045);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      part(new T.SphereGeometry(0.038, 12, 10), 'mat_liquid', 0x38bdf8, Math.cos(a) * 0.34, 0.41 + Math.sin(a) * 0.34, 0.045);
    }
    return g;
  }
  if (itemId === 'display_cabinet') {
    part(new RoundedBoxGeometry(1.32, 0.14, 0.56, 4, 0.02), 'mat_primary', 0xa46f3d, 0, 0.07, 0);
    part(new RoundedBoxGeometry(1.32, 0.08, 0.56, 4, 0.02), 'mat_primary', 0xa46f3d, 0, 1.56, 0);
    for (const sx of [-0.62, 0.62]) {
      part(new T.BoxGeometry(0.06, 1.44, 0.52), 'mat_primary', 0xa46f3d, sx, 0.84, 0);
    }
    part(new RoundedBoxGeometry(1.18, 1.38, 0.48, 2, 0.01), 'mat_glass', 0xe0f2fe, 0, 0.84, 0);
    for (const sy of [0.55, 1.05]) {
      part(new T.BoxGeometry(1.14, 0.03, 0.42), 'mat_primary', 0xa46f3d, 0, sy, 0);
      part(new T.CylinderGeometry(0.055, 0.065, 0.18, 12), 'mat_liquid', 0x34d399, -0.28, sy + 0.11, 0);
      part(new T.SphereGeometry(0.07, 14, 12), 'mat_liquid', 0x34d399, 0.25, sy + 0.09, 0);
    }
    return g;
  }
  return null;
}

function fallback(actor, [w, d], itemId = null) {
  if (!actor && itemId) {
    const custom = buildProceduralItem(itemId, [w, d]);
    if (custom) return custom;
  }
  const g = new T.Group();
  function part(geometry, name, color, x, y, z) {
    const m = new T.MeshStandardMaterial({ color, roughness: 0.7 });
    m.name = name;
    const obj = new T.Mesh(geometry, m);
    obj.position.set(x, y, z);
    g.add(obj);
    return obj;
  }
  if (!actor) {
    part(new RoundedBoxGeometry(w - 0.12, 0.36, d - 0.12, 5, 0.085), 'mat_primary', 0xf2dbb1, 0, 0.18, 0);
    part(new RoundedBoxGeometry(w - 0.08, 0.08, d - 0.08, 4, 0.035), 'mat_accent', 0x76b3a1, 0, 0.39, 0);
    return g;
  }
  const ball = (r, ...a) => part(new T.SphereGeometry(r, 32, 20), ...a);
  ball(0.29, 'skin', 0xffdcba, 0, 1, 0);
  part(new T.CapsuleGeometry(0.186, 0.15, 10, 24), 'mat_primary', 0x69bcae, 0, 0.49, 0);
  for (const s of [-1, 1]) {
    ball(0.026, 'eye', 0x463332, 0.106 * s, 1, 0.269);
    ball(0.047, 'blush', 0xf79491, 0.155 * s, 0.933, 0.239).scale.set(1, 0.54, 0.24);
    part(new T.CapsuleGeometry(0.067, 0.13, 8, 16), 'skin', 0xffdcba, 0.215 * s, 0.5, 0).rotation.z = 0.25 * s;
    part(new T.CapsuleGeometry(0.082, 0.13, 8, 16), 'mat_accent', 0x926447, 0.092 * s, 0.147, 0);
  }
  for (const [n, y, z] of [['Head', 1.28, 0], ['Body', 0.5, 0], ['Face', 1, 0.29], ['Back', 0.54, -0.18]]) {
    const p = new T.Group();
    p.name = 'Socket_' + n;
    p.position.set(0, y, z);
    g.add(p);
  }
  return g;
}

export function setGlassQuality(root, highQuality = true) {
  if (!root) return;
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const mat of [o.material].flat()) {
      if (!mat || mat.name !== 'mat_glass' || !mat.isMeshPhysicalMaterial) continue;
      mat.transmission = highQuality ? 0.85 : 0.0;
      mat.opacity = highQuality ? 0.92 : 0.32;
      mat.roughness = highQuality ? 0.08 : 0.14;
      mat.needsUpdate = true;
    }
  });
}

export function style(root, overrides = {}) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    const copy = (m) => {
      if (m.name === 'mat_glass') {
        const p = overrides.mat_glass || {};
        const col = m.color ? m.color.clone() : new T.Color('#d8f3ff');
        if (p.color) col.set(p.color);
        const phys = new T.MeshPhysicalMaterial({
          name: 'mat_glass',
          color: col,
          roughness: Number.isFinite(p.roughness) ? p.roughness : 0.08,
          metalness: 0.0,
          transmission: Number.isFinite(p.transmission) ? p.transmission : 0.85,
          ior: 1.45,
          thickness: 0.16,
          clearcoat: 0.85,
          clearcoatRoughness: 0.06,
          envMapIntensity: 1.25,
          transparent: true,
          opacity: Number.isFinite(p.opacity) ? p.opacity : 0.92,
          depthWrite: false
        });
        return phys;
      }

      const v = m.clone();
      const p = overrides[m.name] || {};
      for (const k of ['color', 'emissive']) if (p[k] && v[k]) v[k].set(p[k]);
      for (const k of ['roughness', 'metalness', 'emissiveIntensity', 'opacity']) {
        if (Number.isFinite(p[k])) v[k] = p[k];
      }
      if (m.name === 'mat_metal' || m.name === 'mat_brass' || v.metalness >= 0.5) {
        v.metalness = Number.isFinite(p.metalness) ? p.metalness : 0.85;
        v.roughness = Number.isFinite(p.roughness) ? p.roughness : 0.28;
        v.envMapIntensity = 1.25;
      } else {
        if (!Number.isFinite(v.envMapIntensity)) v.envMapIntensity = 0.45;
        else v.envMapIntensity = Math.min(v.envMapIntensity, 0.45);
      }
      if (v.aoMap) {
        v.aoMapIntensity = Math.max(v.aoMapIntensity || 0.7, 0.85);
      }
      if (v.opacity < 1) {
        v.transparent = true;
        v.depthWrite = false;
      }
      return v;
    };
    o.material = Array.isArray(o.material) ? o.material.map(copy) : copy(o.material);
    o.castShadow = ![o.material].flat().some((m) => m.transparent);
    o.receiveShadow = true;
  });
  return root;
}

export async function model({ item_id, glbUrl, footprint = [1, 1], actor = false }, variantMaterialOverrides = {}) {
  let root;
  const effectiveGlbUrl = variantMaterialOverrides?.glbUrl || glbUrl;
  if (effectiveGlbUrl) {
    const versionedUrl = effectiveGlbUrl.includes('?') ? effectiveGlbUrl : `${effectiveGlbUrl}?v=42`;
    try {
      if (!cache.has(versionedUrl)) cache.set(versionedUrl, loader.loadAsync(versionedUrl));
      const asset = await cache.get(versionedUrl);
      root = clone(asset.scene);
      root.animations = asset.animations;
    } catch (err) {
      cache.delete(versionedUrl);
      console.warn('Asset fallback', versionedUrl, err.message);
    }
  }
  return style(root || fallback(actor, footprint, item_id), variantMaterialOverrides);
}
