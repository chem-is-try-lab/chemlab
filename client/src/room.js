import * as T from 'three';
import { model } from '../models.js';

const THEMES = {
  default: { wall: '#EEF2F5', floor: '#D8DFE4', trim: '#96A5B0' },
  t1_1: { wall: '#DDE9D7', floor: '#E9CDA6', trim: '#92AE8E' },
  t2_1: { wall: '#C9E4ED', floor: '#D3BB9D', trim: '#6D9BB0' },
  t3_1: { wall: '#374263', floor: '#745346', trim: '#B3A2D4' }
};

const WINDOW_SKY_COLORS = {
  morning: '#DCF0FC',
  dusk: '#F6BEA4',
  night: '#28365D'
};

const LED_COVE_COLORS = {
  morning: '#E2FAF4',
  dusk: '#FFE0BD',
  night: '#6EF5E0'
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
    this.dir.shadow.bias = -0.001;
    this.dir.shadow.normalBias = 0.02;
    this.scene.add(this.dir);

    this.localLight = new T.PointLight('#73ffe2', 1.1, 2.5);
    this.localLight.position.set(0, 1.2, 0);
    this.localLight.visible = false;
    this.scene.add(this.localLight);

    this.flameLight = new T.PointLight('#38B6FF', 0, 3.2);
    this.flameLight.visible = false;
    this.scene.add(this.flameLight);
    this.flameResetTimer = 0;

    // Room shell (seamless Modern University Lab from lab_shell.glb + fallback)
    this.roomGroup = new T.Group();
    this.scene.add(this.roomGroup);
    this.floorHitPlane = new T.Plane(new T.Vector3(0, 1, 0), 0);
    this.shellMaterials = { wall: [], floor: [], trim: [], sky: [], led: [] };
    this._buildFallbackShell();

    this.furnitureGroup = new T.Group();
    this.scene.add(this.furnitureGroup);

    this.previewGroup = new T.Group();
    this.scene.add(this.previewGroup);

    this.burstGroup = new T.Group();
    this.scene.add(this.burstGroup);
    this.burstParticles = [];

    this.gridOverlay = this._buildGridLines();
    this.gridOverlay.visible = false; // hidden during play/visit; visible ONLY in Decor mode
    this.scene.add(this.gridOverlay);

    this.placedEntries = [];
    this.showAll = false;
    this.selectedTile = null;
    this.actors = [];
    this.zoom = 1;
    this.animClock = 0;
    this.currentTheme = null;
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;

    this.lightMode = 'morning';
    this.lightTransition = null;
    this.applyLightingMode('morning', true);

    this.raycaster = new T.Raycaster();
    this.camForward = new T.Vector3();
    this.camera.getWorldDirection(this.camForward);

    this.resize();
  }

  _registerShellMaterials(root) {
    this.shellMaterials = { wall: [], floor: [], trim: [], sky: [], led: [] };
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.receiveShadow = true;
      for (const mat of [o.material].flat()) {
        if (mat.name === 'mat_wall') {
          this.shellMaterials.wall.push(mat);
          o.castShadow = false;
        } else if (mat.name === 'mat_floor') {
          this.shellMaterials.floor.push(mat);
          o.castShadow = false;
        } else if (mat.name === 'mat_trim') {
          this.shellMaterials.trim.push(mat);
          o.castShadow = false;
        } else if (mat.name === 'mat_window_sky') {
          this.shellMaterials.sky.push(mat);
          o.castShadow = false;
        } else if (mat.name === 'mat_led') {
          this.shellMaterials.led.push(mat);
          o.castShadow = false;
        } else {
          o.castShadow = false;
        }
      }
    });
  }

  _buildFallbackShell() {
    const floorMat = new T.MeshStandardMaterial({ color: THEMES.default.floor, roughness: 0.58 });
    floorMat.name = 'mat_floor';
    const wallMat = new T.MeshStandardMaterial({ color: THEMES.default.wall, roughness: 0.78 });
    wallMat.name = 'mat_wall';
    const trimMat = new T.MeshStandardMaterial({ color: THEMES.default.trim, roughness: 0.42 });
    trimMat.name = 'mat_trim';

    const floor = new T.Mesh(new T.BoxGeometry(8.04, 0.14, 8.04), floorMat);
    floor.position.set(0, -0.07, 0);
    const wallZ = new T.Mesh(new T.BoxGeometry(8.2, 3.1, 0.2), wallMat);
    wallZ.position.set(-0.09, 1.55, -4.1);
    const wallX = new T.Mesh(new T.BoxGeometry(0.2, 3.1, 8.2), wallMat);
    wallX.position.set(-4.1, 1.55, -0.09);
    const skirtZ = new T.Mesh(new T.BoxGeometry(8.2, 0.12, 0.06), trimMat);
    skirtZ.position.set(-0.09, 0.06, -4.0);
    const skirtX = new T.Mesh(new T.BoxGeometry(0.06, 0.12, 8.2), trimMat);
    skirtX.position.set(-4.0, 0.06, -0.09);

    this.roomGroup.add(floor, wallZ, wallX, skirtZ, skirtX);
    this._registerShellMaterials(this.roomGroup);
  }

  async loadShell() {
    try {
      const shell = await model({ glbUrl: '/assets/models/lab_shell.glb', actor: false }, {});
      while (this.roomGroup.children.length > 0) {
        const c = this.roomGroup.children.pop();
        disposeInstanceMaterials(c);
      }
      this.roomGroup.add(shell);
      this._registerShellMaterials(shell);
      this.setTheme(this.currentTheme);
      this.applyLightingMode(this.lightMode, true);
    } catch (err) {
      console.warn('Shell fallback used:', err.message);
    }
  }

  _buildGridLines() {
    const pts = [];
    for (let i = -4; i <= 4; i++) {
      pts.push(new T.Vector3(i, 0.015, -4), new T.Vector3(i, 0.015, 4));
      pts.push(new T.Vector3(-4, 0.015, i), new T.Vector3(4, 0.015, i));
    }
    const geo = new T.BufferGeometry().setFromPoints(pts);
    return new T.LineSegments(geo, new T.LineBasicMaterial({ color: '#2c8a72', transparent: true, opacity: 0.4 }));
  }

  setTheme(themeVariant) {
    this.currentTheme = themeVariant || 'default';
    const pal = THEMES[this.currentTheme] || THEMES.default;
    for (const m of this.shellMaterials.wall) m.color.set(pal.wall);
    for (const m of this.shellMaterials.floor) m.color.set(pal.floor);
    for (const m of this.shellMaterials.trim) m.color.set(pal.trim);
  }

  applyLightingMode(mode, instant = false) {
    const cfg = this.lightingConfig?.[mode];
    if (!cfg) return;
    this.lightMode = mode;
    const [sky, ground, hemiInt, keyColor, keyInt, localColor, exposure] = cfg;
    const winSkyColor = new T.Color(WINDOW_SKY_COLORS[mode] || WINDOW_SKY_COLORS.morning);
    const ledColor = new T.Color(LED_COVE_COLORS[mode] || LED_COVE_COLORS.morning);

    const target = {
      sky: new T.Color(sky),
      ground: new T.Color(ground),
      hemiInt,
      keyColor: new T.Color(keyColor),
      keyInt,
      localColor: new T.Color(localColor),
      exposure,
      winSkyColor,
      ledColor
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
      for (const m of this.shellMaterials.sky) {
        m.color.copy(winSkyColor);
        m.emissive?.copy(winSkyColor);
      }
      for (const m of this.shellMaterials.led) {
        m.color.copy(ledColor);
        m.emissive?.copy(ledColor);
      }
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
        exposure: this.renderer.toneMappingExposure,
        winSkyColor: (this.shellMaterials.sky[0]?.color || winSkyColor).clone(),
        ledColor: (this.shellMaterials.led[0]?.color || ledColor).clone()
      },
      to: target
    };
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);

    const corners = [];
    for (const x of [-4.2, 4.1]) {
      for (const y of [-0.1, 3.15]) {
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

  setActors(actors) {
    this.actors = actors.filter(Boolean);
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
        let flameMesh = null;
        obj.traverse((o) => {
          if (!o.isMesh) return;
          if (o.name === 'Flame') flameMesh = o;
          for (const mat of [o.material].flat()) {
            meshes.push({
              mesh: o,
              mat,
              origOpacity: mat.opacity,
              origTransparent: mat.transparent,
              origDepthWrite: mat.depthWrite,
              origEmissive: mat.emissiveIntensity || 0,
              origColorHex: mat.color ? '#' + mat.color.getHexString() : null,
              origEmissiveHex: mat.emissive ? '#' + mat.emissive.getHexString() : null
            });
          }
        });
        return { placement: p, item, root: obj, meshes, flameMesh, fade: 0 };
      })
    );

    for (const entry of loaded) {
      if (!entry) continue;
      this.furnitureGroup.add(entry.root);
      this.placedEntries.push(entry);
    }

    this._updateNearestGlowLight();
  }

  /**
   * Flare the live 3D Bunsen burner flame on placed bench/titrate during Flame Tests!
   */
  setBenchFlame(colorHex = null, durationSec = 0) {
    this.flameResetTimer = durationSec;
    let flamePos = null;
    for (const entry of this.placedEntries) {
      if (!entry.flameMesh) continue;
      const fm = entry.flameMesh;
      const mInfo = entry.meshes.find((x) => x.mesh === fm);
      if (colorHex) {
        fm.scale.set(1.55, 1.85, 1.55);
        for (const mat of [fm.material].flat()) {
          mat.color?.set(colorHex);
          mat.emissive?.set(colorHex);
          mat.emissiveIntensity = 3.2;
        }
        if (!flamePos) {
          flamePos = new T.Vector3();
          fm.getWorldPosition(flamePos);
        }
      } else {
        fm.scale.set(1, 1, 1);
        for (const mat of [fm.material].flat()) {
          if (mInfo?.origColorHex) mat.color?.set(mInfo.origColorHex);
          if (mInfo?.origEmissiveHex) mat.emissive?.set(mInfo.origEmissiveHex);
          if (mInfo) mat.emissiveIntensity = mInfo.origEmissive;
        }
      }
    }

    if (colorHex && flamePos) {
      this.flameLight.color.set(colorHex);
      this.flameLight.intensity = 2.8;
      this.flameLight.position.set(flamePos.x, flamePos.y + 0.25, flamePos.z);
      this.flameLight.visible = true;
    } else {
      this.flameLight.visible = false;
    }
  }

  /**
   * Spawn a celebratory 3D sparkle burst at a world position (e.g. on correct answer).
   */
  spawnCelebrationBurst(worldPos, colorHex = '#41EECE') {
    if (this.reducedMotion) return;
    const geo = new T.SphereGeometry(0.048, 8, 6);
    const origin = worldPos ? worldPos.clone() : new T.Vector3(0, 0.5, 0);

    for (let i = 0; i < 22; i++) {
      const mat = new T.MeshBasicMaterial({
        color: i % 3 === 0 ? '#FFD464' : colorHex,
        transparent: true,
        opacity: 0.95
      });
      const mesh = new T.Mesh(geo, mat);
      const ang = (i / 22) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 0.8 + Math.random() * 1.4;
      mesh.position.set(origin.x, origin.y + 0.95, origin.z);
      this.burstGroup.add(mesh);
      this.burstParticles.push({
        mesh,
        geo,
        mat,
        vx: Math.cos(ang) * spd,
        vy: 1.9 + Math.random() * 1.6,
        vz: Math.sin(ang) * spd,
        life: 0,
        maxLife: 0.9 + Math.random() * 0.35
      });
    }
  }

  _updateNearestGlowLight() {
    let bestPos = null;
    let bestDist = Infinity;
    const origin = this.actors[0] ? this.actors[0].group.position : new T.Vector3(0, 0, 0);
    for (const e of this.placedEntries) {
      const hasGlow = e.meshes.some((m) => m.origEmissive > 0.2);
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

      for (const m of this.shellMaterials.sky) {
        m.color.copy(tr.from.winSkyColor).lerp(tr.to.winSkyColor, s);
        m.emissive?.copy(m.color);
      }
      for (const m of this.shellMaterials.led) {
        m.color.copy(tr.from.ledColor).lerp(tr.to.ledColor, s);
        m.emissive?.copy(m.color);
      }
      if (t >= 1) this.lightTransition = null;
    }

    if (this.flameResetTimer > 0) {
      this.flameResetTimer -= dt;
      if (this.flameResetTimer <= 0) {
        this.setBenchFlame(null, 0);
      }
    }

    if (this.actors.length > 0) {
      this._updateNearestGlowLight();
    }

    if (!this.reducedMotion) {
      this.animClock += dt;
      for (let i = 0; i < this.placedEntries.length; i++) {
        const entry = this.placedEntries[i];
        for (const m of entry.meshes) {
          if (this.flameResetTimer > 0 && m.mesh === entry.flameMesh) continue;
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

    // Update celebration particles
    for (let i = this.burstParticles.length - 1; i >= 0; i--) {
      const p = this.burstParticles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.burstGroup.remove(p.mesh);
        p.mat.dispose();
        this.burstParticles.splice(i, 1);
        if (this.burstParticles.length === 0) p.geo.dispose();
        continue;
      }
      p.vy -= 4.2 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.05, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      p.mat.opacity = Math.max(0, 1 - p.life / p.maxLife);
      const s = 1 - 0.5 * (p.life / p.maxLife);
      p.mesh.scale.setScalar(s);
    }

    this._updateOcclusionFading(dt);
    this.renderer.render(this.scene, this.camera);
  }

  _updateOcclusionFading(dt) {
    const occluded = new Set();
    if (!this.showAll && this.placedEntries.length > 0) {
      const targets = [];
      for (const actor of this.actors) {
        const p = actor.group.position;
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
      const speed = isOcc ? 1 / 0.12 : 1 / 0.22;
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
