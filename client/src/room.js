import * as T from 'three';
import { model } from '../models.js';

const THEMES = {
  default: { wall: '#EFE9D9', floorA: '#F8F3E8', floorB: '#EDE4D2', trim: '#C8B89A' },
  t1_1: { wall: '#DDE9D7', floorA: '#E9CDA6', floorB: '#DFC197', trim: '#92AE8E' },
  t2_1: { wall: '#C9E4ED', floorA: '#D3BB9D', floorB: '#C7AE8F', trim: '#6D9BB0' },
  t3_1: { wall: '#374263', floorA: '#745346', floorB: '#65463A', trim: '#B3A2D4' }
};

function disposeInstanceMaterials(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const mat of [o.material].flat()) {
      mat?.dispose?.();
    }
  });
}

export class LabRoom {
  constructor(canvas, lightingConfig) {
    this.canvas = canvas;
    this.lightingConfig = lightingConfig;
    this.scene = new T.Scene();

    // Orthographic camera at (10, 14.142, 10) -> 45 deg azimuth & 45 deg elevation
    this.camera = new T.OrthographicCamera(-6, 6, 6, -6, 0.1, 80);
    this.camera.position.set(10, 14.142, 10);
    this.camera.lookAt(0, 0.4, 0);

    const isMobile = /iPhone|iPad|Android/i.test(navigator.userAgent);
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;

    // Lights
    this.hemi = new T.HemisphereLight('#fff4dd', '#e3c1ad', 1.65);
    this.scene.add(this.hemi);

    this.dir = new T.DirectionalLight('#fff2d2', 2.3);
    this.dir.position.set(4, 8, 5);
    this.dir.castShadow = true;
    this.dir.shadow.mapSize.set(1024, 1024);
    this.dir.shadow.camera.near = 1;
    this.dir.shadow.camera.far = 25;
    this.dir.shadow.camera.left = -6.5;
    this.dir.shadow.camera.right = 6.5;
    this.dir.shadow.camera.top = 6.5;
    this.dir.shadow.camera.bottom = -6.5;
    this.dir.shadow.bias = -0.0008;
    this.scene.add(this.dir);

    this.localLight = new T.PointLight('#73ffe2', 1.1, 2.5);
    this.localLight.position.set(0, 1.2, 0);
    this.localLight.visible = false;
    this.scene.add(this.localLight);

    // Room architecture (floor + 2 back walls x=-4, z=-4)
    this.roomGroup = new T.Group();
    this.scene.add(this.roomGroup);
    this._buildRoomShell();

    this.furnitureGroup = new T.Group();
    this.scene.add(this.furnitureGroup);

    this.previewGroup = new T.Group();
    this.scene.add(this.previewGroup);

    this.gridOverlay = this._buildGridLines();
    this.gridOverlay.visible = false;
    this.scene.add(this.gridOverlay);

    this.placedEntries = []; // { placement, item, root, meshes: [{ mesh, origOpacity, origTransparent, origDepthWrite }], fade }
    this.showAll = false;
    this.selectedTile = null;
    this.actor = null;
    this.zoom = 1;
    this.animClock = 0;
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;

    // Smooth lighting transition (600ms)
    this.lightMode = 'morning';
    this.lightTransition = null;
    this.applyLightingMode('morning', true);

    this.raycaster = new T.Raycaster();
    this.camForward = new T.Vector3();
    this.camera.getWorldDirection(this.camForward);

    this.resize();
  }

  _buildRoomShell() {
    this.tileMeshes = [];
    const tileGeo = new T.BoxGeometry(0.98, 0.12, 0.98);
    this.floorMatA = new T.MeshStandardMaterial({ color: THEMES.default.floorA, roughness: 0.85 });
    this.floorMatB = new T.MeshStandardMaterial({ color: THEMES.default.floorB, roughness: 0.85 });
    this.entranceMat = new T.MeshStandardMaterial({ color: '#CBE8DC', roughness: 0.8 });

    for (let z = 0; z < 8; z++) {
      for (let x = 0; x < 8; x++) {
        const isEntrance = x === 7 && z === 7;
        const mat = isEntrance ? this.entranceMat : (x + z) % 2 === 0 ? this.floorMatA : this.floorMatB;
        const m = new T.Mesh(tileGeo, mat);
        m.position.set(x - 3.5, -0.06, z - 3.5);
        m.receiveShadow = true;
        m.userData = { gridX: x, gridZ: z };
        this.roomGroup.add(m);
        this.tileMeshes.push(m);
      }
    }

    this.wallMat = new T.MeshStandardMaterial({ color: THEMES.default.wall, roughness: 0.88 });
    this.trimMat = new T.MeshStandardMaterial({ color: THEMES.default.trim, roughness: 0.78 });

    const wallBackZ = new T.Mesh(new T.BoxGeometry(8.2, 2.9, 0.18), this.wallMat);
    wallBackZ.position.set(-0.09, 1.45, -4.09);
    wallBackZ.receiveShadow = true;
    this.roomGroup.add(wallBackZ);

    const wallBackX = new T.Mesh(new T.BoxGeometry(0.18, 2.9, 8.2), this.wallMat);
    wallBackX.position.set(-4.09, 1.45, -0.09);
    wallBackX.receiveShadow = true;
    this.roomGroup.add(wallBackX);

    const skirtZ = new T.Mesh(new T.BoxGeometry(8.2, 0.14, 0.22), this.trimMat);
    skirtZ.position.set(-0.09, 0.07, -4.09);
    this.roomGroup.add(skirtZ);

    const skirtX = new T.Mesh(new T.BoxGeometry(0.22, 0.14, 8.2), this.trimMat);
    skirtX.position.set(-4.09, 0.07, -0.09);
    this.roomGroup.add(skirtX);

    // Ground hit plane for drag/tap grid placement
    this.floorHitPlane = new T.Plane(new T.Vector3(0, 1, 0), 0);
  }

  _buildGridLines() {
    const pts = [];
    for (let i = -4; i <= 4; i++) {
      pts.push(new T.Vector3(i, 0.015, -4), new T.Vector3(i, 0.015, 4));
      pts.push(new T.Vector3(-4, 0.015, i), new T.Vector3(4, 0.015, i));
    }
    const geo = new T.BufferGeometry().setFromPoints(pts);
    return new T.LineSegments(geo, new T.LineBasicMaterial({ color: '#30493f', transparent: true, opacity: 0.25 }));
  }

  setTheme(themeVariant) {
    const pal = THEMES[themeVariant || 'default'] || THEMES.default;
    this.wallMat.color.set(pal.wall);
    this.floorMatA.color.set(pal.floorA);
    this.floorMatB.color.set(pal.floorB);
    this.trimMat.color.set(pal.trim);
  }

  applyLightingMode(mode, instant = false) {
    const cfg = this.lightingConfig?.[mode];
    if (!cfg) return;
    this.lightMode = mode;
    const [sky, ground, hemiInt, keyColor, keyInt, localColor, exposure] = cfg;

    const target = {
      sky: new T.Color(sky),
      ground: new T.Color(ground),
      hemiInt,
      keyColor: new T.Color(keyColor),
      keyInt,
      localColor: new T.Color(localColor),
      exposure
    };

    if (instant) {
      this.scene.background = target.sky.clone();
      this.hemi.color.copy(target.sky);
      this.hemi.groundColor.copy(target.ground);
      this.hemi.intensity = target.hemiInt;
      this.dir.color.copy(target.keyColor);
      this.dir.intensity = target.keyInt;
      this.localLight.color.copy(target.localColor);
      this.renderer.toneMappingExposure = target.exposure;
      this.lightTransition = null;
      return;
    }

    this.lightTransition = {
      elapsed: 0,
      duration: 0.6,
      from: {
        sky: (this.scene.background instanceof T.Color ? this.scene.background : new T.Color(sky)).clone(),
        ground: this.hemi.groundColor.clone(),
        hemiInt: this.hemi.intensity,
        keyColor: this.dir.color.clone(),
        keyInt: this.dir.intensity,
        localColor: this.localLight.color.clone(),
        exposure: this.renderer.toneMappingExposure
      },
      to: target
    };
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);

    // Compute orthographic frustum projecting the 8 room corners with 6% safety margin
    const corners = [];
    for (const x of [-4.2, 4.1]) {
      for (const y of [-0.1, 2.85]) {
        for (const z of [-4.2, 4.1]) {
          corners.push(new T.Vector3(x, y, z));
        }
      }
    }
    this.camera.updateMatrixWorld();
    const invCam = this.camera.matrixWorldInverse;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const c of corners) {
      const p = c.clone().applyMatrix4(invCam);
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const spanX = (maxX - minX) * 1.06;
    const spanY = (maxY - minY) * 1.06;
    const aspect = w / Math.max(1, h);
    let halfW, halfH;
    if (spanX / spanY > aspect) {
      halfW = spanX / 2;
      halfH = halfW / aspect;
    } else {
      halfH = spanY / 2;
      halfW = halfH * aspect;
    }
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    this.camera.left = cx - halfW;
    this.camera.right = cx + halfW;
    this.camera.top = cy + halfH;
    this.camera.bottom = cy - halfH;
    this.camera.zoom = this.zoom;
    this.camera.updateProjectionMatrix();
  }

  setZoom(nextZoom) {
    this.zoom = Math.max(0.75, Math.min(1.8, nextZoom));
    this.camera.zoom = this.zoom;
    this.camera.updateProjectionMatrix();
    return this.zoom;
  }

  resetView() {
    return this.setZoom(1);
  }

  async setPlacements(placements, catalogById) {
    for (const entry of this.placedEntries) {
      this.furnitureGroup.remove(entry.root);
      disposeInstanceMaterials(entry.root);
    }
    this.placedEntries = [];

    const loaded = await Promise.all(
      placements.map(async (p) => {
        const item = catalogById.get(p.item_id);
        if (!item) return null;
        const variant = item.variants.find((v) => v.variant_id === p.variant_id) || item.variants[0];
        const obj = await model(item, variant?.variantMaterialOverrides || {});
        obj.rotation.y = (-p.rotation * Math.PI) / 180;
        obj.position.set(p.x + p.w / 2 - 4, 0, p.z + p.d / 2 - 4);
        obj.userData.placement = p;
        obj.userData.item = item;

        const meshes = [];
        obj.traverse((o) => {
          if (!o.isMesh) return;
          o.userData.entryIndex = -1;
          for (const mat of [o.material].flat()) {
            meshes.push({
              mesh: o,
              mat,
              origOpacity: mat.opacity,
              origTransparent: mat.transparent,
              origDepthWrite: mat.depthWrite,
              origEmissive: mat.emissiveIntensity || 0
            });
          }
        });
        return { placement: p, item, root: obj, meshes, fade: 0 };
      })
    );

    for (const entry of loaded) {
      if (!entry) continue;
      this.furnitureGroup.add(entry.root);
      this.placedEntries.push(entry);
    }

    this._updateNearestGlowLight();
  }

  _updateNearestGlowLight() {
    let bestPos = null;
    let bestDist = Infinity;
    const origin = this.actor ? this.actor.group.position : new T.Vector3(0, 0, 0);
    for (const e of this.placedEntries) {
      const hasGlow = e.meshes.some((m) => m.mat.emissiveIntensity > 0.2);
      if (!hasGlow) continue;
      const d = e.root.position.distanceTo(origin);
      if (d < bestDist) {
        bestDist = d;
        bestPos = e.root.position;
      }
    }
    if (bestPos) {
      this.localLight.position.set(bestPos.x, 0.9, bestPos.z);
      this.localLight.visible = true;
    } else {
      this.localLight.visible = false;
    }
  }

  setEditMode(enabled) {
    this.gridOverlay.visible = enabled;
    if (!enabled) this.clearPreview();
  }

  clearPreview() {
    while (this.previewGroup.children.length > 0) {
      const child = this.previewGroup.children.pop();
      disposeInstanceMaterials(child);
    }
  }

  async showPreview(item, variantId, x, z, rotation, w, d, valid) {
    this.clearPreview();
    if (!item) return;
    const variant = item.variants.find((v) => v.variant_id === variantId) || item.variants[0];
    const obj = await model(item, variant?.variantMaterialOverrides || {});
    obj.rotation.y = (-rotation * Math.PI) / 180;
    obj.position.set(x + w / 2 - 4, 0.02, z + d / 2 - 4);
    obj.traverse((o) => {
      if (!o.isMesh) return;
      for (const mat of [o.material].flat()) {
        mat.transparent = true;
        mat.opacity = 0.6;
        mat.depthWrite = false;
        if (!valid && mat.color) mat.color.set('#d94b3d');
      }
    });
    const pad = new T.Mesh(
      new T.PlaneGeometry(w - 0.06, d - 0.06),
      new T.MeshBasicMaterial({ color: valid ? '#2c8a72' : '#d94b3d', transparent: true, opacity: 0.35 })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(x + w / 2 - 4, 0.025, z + d / 2 - 4);
    this.previewGroup.add(pad, obj);
  }

  setShowAll(showAll) {
    this.showAll = showAll;
  }

  setSelectedTile(x, z) {
    this.selectedTile = x === null ? null : { x, z };
  }

  update(dt) {
    if (this.lightTransition) {
      const tr = this.lightTransition;
      tr.elapsed += dt;
      const t = Math.min(1, tr.elapsed / tr.duration);
      const s = t * t * (3 - 2 * t);
      this.scene.background.copy(tr.from.sky).lerp(tr.to.sky, s);
      this.hemi.color.copy(tr.from.sky).lerp(tr.to.sky, s);
      this.hemi.groundColor.copy(tr.from.ground).lerp(tr.to.ground, s);
      this.hemi.intensity = tr.from.hemiInt + (tr.to.hemiInt - tr.from.hemiInt) * s;
      this.dir.color.copy(tr.from.keyColor).lerp(tr.to.keyColor, s);
      this.dir.intensity = tr.from.keyInt + (tr.to.keyInt - tr.from.keyInt) * s;
      this.localLight.color.copy(tr.from.localColor).lerp(tr.to.localColor, s);
      this.renderer.toneMappingExposure = tr.from.exposure + (tr.to.exposure - tr.from.exposure) * s;
      if (t >= 1) this.lightTransition = null;
    }

    if (this.actor) {
      this._updateNearestGlowLight();
    }

    if (!this.reducedMotion) {
      this.animClock += dt;
      for (let i = 0; i < this.placedEntries.length; i++) {
        const entry = this.placedEntries[i];
        for (const m of entry.meshes) {
          if (m.origEmissive > 0.2) {
            m.mat.emissiveIntensity = m.origEmissive * (1 + 0.12 * Math.sin(this.animClock * 2.2 + i));
          }
        }
        if (entry.item.item_id === 'observatory') {
          const outer = entry.root.getObjectByName('OuterRing');
          const inner = entry.root.getObjectByName('InnerRing');
          if (outer) outer.rotation.y += dt * 0.45;
          if (inner) inner.rotation.x += dt * 0.6;
        }
      }
    }

    this._updateOcclusionFading(dt);
    this.renderer.render(this.scene, this.camera);
  }

  _updateOcclusionFading(dt) {
    const occluded = new Set();
    if (!this.showAll && this.placedEntries.length > 0) {
      const targets = [];
      if (this.actor) {
        const p = this.actor.group.position;
        targets.push(
          new T.Vector3(p.x, 1.0, p.z),
          new T.Vector3(p.x, 0.55, p.z),
          new T.Vector3(p.x, 0.15, p.z)
        );
      }
      if (this.selectedTile) {
        const { x, z } = this.selectedTile;
        const cx = x - 3.5;
        const cz = z - 3.5;
        targets.push(
          new T.Vector3(cx - 0.35, 0.1, cz - 0.35),
          new T.Vector3(cx + 0.35, 0.1, cz - 0.35),
          new T.Vector3(cx - 0.35, 0.1, cz + 0.35),
          new T.Vector3(cx + 0.35, 0.1, cz + 0.35)
        );
      }

      const furnitureMeshes = this.placedEntries.flatMap((e) => e.meshes.map((m) => m.mesh));
      for (const target of targets) {
        const rayOrigin = target.clone().sub(this.camForward.clone().multiplyScalar(25));
        this.raycaster.set(rayOrigin, this.camForward);
        this.raycaster.far = 24.85;
        const hits = this.raycaster.intersectObjects(furnitureMeshes, false);
        for (const h of hits) {
          const entry = this.placedEntries.find((e) => e.root === h.object || e.meshes.some((m) => m.mesh === h.object));
          if (entry) occluded.add(entry);
        }
      }
    }

    for (const entry of this.placedEntries) {
      const isOcc = occluded.has(entry);
      const speed = isOcc ? 1 / 0.12 : 1 / 0.22; // 120ms fade out, 220ms restore
      entry.fade = isOcc
        ? Math.min(1, entry.fade + dt * speed)
        : Math.max(0, entry.fade - dt * speed);
      entry.isOccluded = entry.fade > 0.35;

      for (const m of entry.meshes) {
        if (entry.fade > 0.001) {
          const targetOpacity = m.origOpacity * 0.15;
          m.mat.opacity = m.origOpacity + (targetOpacity - m.origOpacity) * entry.fade;
          m.mat.transparent = true;
          m.mat.depthWrite = false;
        } else {
          m.mat.opacity = m.origOpacity;
          m.mat.transparent = m.origTransparent;
          m.mat.depthWrite = m.origDepthWrite;
        }
      }
    }
  }
}
