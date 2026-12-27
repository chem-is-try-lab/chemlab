import * as T from 'three';
import { model } from '../models.js';
import { RAW_MATERIALS_BY_ID } from '../../config/gameRules.js';

function makeReagentBottle(colorHex) {
  const g = new T.Group();
  const glass = new T.MeshPhysicalMaterial({
    color: '#eef8ff',
    roughness: 0.1,
    transmission: 0.55,
    ior: 1.45,
    transparent: true,
    opacity: 0.48,
    depthWrite: false
  });
  const liq = new T.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.35,
    roughness: 0.22
  });
  const cap = new T.MeshStandardMaterial({ color: '#453022', roughness: 0.58 });
  const body = new T.Mesh(new T.CylinderGeometry(0.055, 0.055, 0.14, 14), glass);
  body.position.y = 0.07;
  const fill = new T.Mesh(new T.CylinderGeometry(0.044, 0.044, 0.095, 12), liq);
  fill.position.y = 0.055;
  const neck = new T.Mesh(new T.CylinderGeometry(0.022, 0.032, 0.045, 12), glass);
  neck.position.y = 0.155;
  const stopper = new T.Mesh(new T.CylinderGeometry(0.024, 0.022, 0.032, 10), cap);
  stopper.position.y = 0.188;
  g.add(fill, body, neck, stopper);
  return g;
}

function disposeShelfGroup(group) {
  group.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [o.material].flat()) m?.dispose?.();
  });
}

/**
 * Displays miniature 3D clones of owned apparatus and reagent bottles directly
 * inside the 3 open shelves of the lab's Apparatus & Chemical Cupboard.
 */
export class CupboardDisplayManager {
  constructor(room) {
    this.room = room;
    this.root = new T.Group();
    this.room.scene.add(this.root);
    this.version = 0;
  }

  clear() {
    this.version++;
    while (this.root.children.length > 0) {
      const c = this.root.children.pop();
      disposeShelfGroup(c);
    }
  }

  async sync(placedEntries, catalogById, apparatus = [], materials = {}) {
    this.clear();
    const myVer = this.version;
    const cupEntry = (placedEntries || []).find((e) => e.item?.item_id === 'cupboard');
    if (!cupEntry) return;

    const shelfRoot = new T.Group();
    shelfRoot.position.copy(cupEntry.root.position);
    shelfRoot.rotation.y = cupEntry.root.rotation.y;
    this.root.add(shelfRoot);

    // 3 shelf heights matching build_cupboard in Blender (z=0.74, 1.17, 1.60 -> Three.js Y)
    const shelfY = [0.745, 1.175, 1.605];
    const slotXs = [-0.62, -0.31, 0.0, 0.31, 0.62];

    // Deduplicate visually by item_id while prioritizing clean/dirty over in_use/washing
    const cleanOrDirty = [];
    const seen = new Map();
    for (const a of apparatus || []) {
      const prev = seen.get(a.item_id);
      const score = (s) => (s === 'clean' ? 3 : s === 'dirty' ? 2 : 0);
      if (!prev || score(a.state) > score(prev.state)) seen.set(a.item_id, a);
    }
    for (const a of seen.values()) {
      if (a.state === 'clean' || a.state === 'dirty') {
        cleanOrDirty.push(a);
      }
    }

    // Place owned apparatus across bottom shelf (0) and middle shelf (1)
    // Ensure every cupboard visibly showcases apparatus even before extra purchases
    const toLoad = cleanOrDirty.slice(0, 10);
    if (toLoad.length === 0 && catalogById) {
      for (const fallbackId of ['f03', 'f04', 'f05']) {
        if (catalogById.has(fallbackId)) {
          toLoad.push({ item_id: fallbackId, state: 'clean' });
        }
      }
    }
    await Promise.all(
      toLoad.map(async (app, idx) => {
        const catItem = catalogById?.get(app.item_id);
        if (!catItem) return;
        const variant = catItem.variants?.[0];
        const mini = await model(catItem, variant?.variantMaterialOverrides || {});
        if (myVer !== this.version) {
          disposeShelfGroup(mini);
          return;
        }
        const box = new T.Box3().setFromObject(mini);
        const size = new T.Vector3();
        box.getSize(size);
        const maxDim = Math.max(0.1, size.x, size.y, size.z);
        const targetH = app.item_id === 'hood' || app.item_id === 'reflux_rig' ? 0.34 : 0.30;
        const sc = Math.min(targetH / Math.max(0.1, size.y), 0.28 / maxDim);
        mini.scale.setScalar(sc);

        const row = idx < 5 ? 0 : 1;
        const col = idx % 5;
        mini.position.set(slotXs[col], shelfY[row] - box.min.y * sc, -0.02);

        if (app.state === 'dirty') {
          mini.traverse((o) => {
            if (o.isMesh && o.material?.color) {
              o.material.color.lerp(new T.Color('#8a6b48'), 0.42);
            }
          });
        }
        shelfRoot.add(mini);
      })
    );

    if (myVer !== this.version) return;

    // Place sleek miniature colored reagent bottles along the top shelf (row 2) for owned raw materials
    const ownedMats = Object.entries(materials || {})
      .filter(([, qty]) => qty > 0)
      .slice(0, 9);
    ownedMats.forEach(([matId], idx) => {
      const def = RAW_MATERIALS_BY_ID.get(matId);
      const bottle = makeReagentBottle(def?.color || '#38bdf8');
      const spread = ownedMats.length === 1 ? 0 : (idx / (ownedMats.length - 1) - 0.5) * 1.40;
      bottle.position.set(spread, shelfY[2], 0.0);
      shelfRoot.add(bottle);
    });
  }
}
