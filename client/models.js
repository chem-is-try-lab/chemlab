import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const cache = new Map();
const loader = new GLTFLoader();

function fallback(actor, [w, d]) {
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

export async function model({ glbUrl, footprint = [1, 1], actor = false }, variantMaterialOverrides = {}) {
  let root;
  if (glbUrl) {
    try {
      if (!cache.has(glbUrl)) cache.set(glbUrl, loader.loadAsync(glbUrl));
      const asset = await cache.get(glbUrl);
      root = clone(asset.scene);
      root.animations = asset.animations;
    } catch (err) {
      cache.delete(glbUrl);
      console.warn('Asset fallback', glbUrl, err.message);
    }
  }
  return style(root || fallback(actor, footprint), variantMaterialOverrides);
}
