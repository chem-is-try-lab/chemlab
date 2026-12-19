import * as T from 'three';

const ZERO_MAT = new T.Matrix4().makeScale(0, 0, 0);
const tmpObj = new T.Object3D();
const tmpColor = new T.Color();

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Reusable 3D Cinematic Camera & Chemical Reaction FX Engine.
 * Uses GPU InstancedMesh pools for droplets, bubbles, steam wisps, flame embers,
 * and crystallization sparkles to maintain silky framerate with minimal draw calls.
 */
export class CinematicLabController {
  constructor(room) {
    this.room = room;
    this.group = new T.Group();
    this.room.scene.add(this.group);

    this.skipMotion = false;
    this.isDollying = false;
    this.dollyAnim = null;
    this.activeBench = null;
    this.focusDim = 0;
    this.targetFocusDim = 0;
    this.baseHemiInt = null;
    this.baseRimInt = null;

    // Dedicated warm overhead hero spot/point light for bench reactions
    this.focusLight = new T.PointLight('#fff4d8', 0, 5.2);
    this.focusLight.position.set(0, 2.2, -1.5);
    this.focusLight.visible = false;
    this.room.scene.add(this.focusLight);

    // InstancedMesh particle pools
    this.pools = {
      droplets: this._makePool(new T.SphereGeometry(0.020, 8, 6), 12, '#93c5fd', 0.92),
      bubbles: this._makePool(new T.SphereGeometry(0.022, 8, 6), 48, '#a7f3d0', 0.85),
      steam: this._makePool(new T.SphereGeometry(0.055, 8, 6), 28, '#f8fafc', 0.34),
      embers: this._makePool(new T.SphereGeometry(0.024, 6, 6), 24, '#ffcc22', 0.92),
      sparkles: this._makePool(new T.OctahedronGeometry(0.036, 0), 56, '#ffd464', 0.96)
    };

    this.activeReactions = [];
    this.clock = 0;

    // Dedicated continuous running water stream + splash ring for Washing Tap rinse FX
    this.waterStreamMat = new T.MeshBasicMaterial({
      color: '#38BDF8',
      transparent: true,
      opacity: 0.78,
      depthWrite: false
    });
    this.waterStreamMesh = new T.Mesh(new T.CylinderGeometry(0.022, 0.032, 1.0, 14), this.waterStreamMat);
    this.waterStreamMesh.visible = false;
    this.waterStreamMesh.renderOrder = 6;
    this.group.add(this.waterStreamMesh);

    this.waterSplashMat = new T.MeshBasicMaterial({
      color: '#E0F2FE',
      transparent: true,
      opacity: 0.85,
      side: T.DoubleSide,
      depthWrite: false
    });
    this.waterSplashRing = new T.Mesh(new T.RingGeometry(0.055, 0.14, 24), this.waterSplashMat);
    this.waterSplashRing.rotation.x = -Math.PI / 2;
    this.waterSplashRing.visible = false;
    this.waterSplashRing.renderOrder = 6;
    this.group.add(this.waterSplashRing);
  }

  _makePool(geometry, capacity, defaultHex, opacity = 0.9) {
    const mat = new T.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity,
      depthWrite: false
    });
    const mesh = new T.InstancedMesh(geometry, mat, capacity);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled = false;
    tmpColor.set(defaultHex);
    for (let i = 0; i < capacity; i++) {
      mesh.setMatrixAt(i, ZERO_MAT);
      mesh.setColorAt(i, tmpColor);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.group.add(mesh);
    return {
      mesh,
      geometry,
      mat,
      capacity,
      particles: []
    };
  }

  setSkipMotion(skip) {
    this.skipMotion = Boolean(skip);
    if (this.skipMotion && this.dollyAnim) {
      // Snap cleanly when skipping motion
      this.room.camera.position.copy(this.dollyAnim.toPos);
      this.room.camera.zoom = this.dollyAnim.toZoom;
      this.room.camera.updateProjectionMatrix();
      if (this.room.controls) {
        this.room.controls.target.copy(this.dollyAnim.toTarget);
        this.room.controls.update();
      }
      this.dollyAnim = null;
    }
  }

  _findBenchEntry(benchEntry = null) {
    if (benchEntry) return benchEntry;
    return (
      this.room.placedEntries.find((e) => e.item.item_id === 'bench' || e.item.item_id === 'bench_extra' || e.item.item_id === 'titrate') ||
      this.room.placedEntries[0] ||
      null
    );
  }

  _getBenchAnchors(benchEntry) {
    const entry = this._findBenchEntry(benchEntry);
    const rootPos = entry ? entry.root.position.clone() : new T.Vector3(0, 0, -1.5);
    let flaskPos = rootPos.clone().add(new T.Vector3(-0.46, 0.92, 0.04));
    let burettePos = rootPos.clone().add(new T.Vector3(-0.46, 1.16, 0.04));
    let flamePos = rootPos.clone().add(new T.Vector3(0.48, 1.05, 0.04));
    let liquidMeshes = [];
    let flameMesh = entry?.flameMesh || null;

    if (entry) {
      entry.root.updateWorldMatrix(true, true);
      const getWorld = (name) => {
        const obj = entry.root.getObjectByName(name);
        if (!obj) return null;
        const v = new T.Vector3();
        obj.getWorldPosition(v);
        return v;
      };

      const conical = getWorld('ConicalLiq') || getWorld('Indicator') || getWorld('RoundLiq');
      if (conical) flaskPos.copy(conical);
      const tip = getWorld('BuretteTip') || getWorld('BuretteTube');
      if (tip) burettePos.copy(tip);
      else burettePos.copy(flaskPos).add(new T.Vector3(0, 0.28, 0));

      if (flameMesh) flameMesh.getWorldPosition(flamePos);

      for (const name of ['ConicalLiq', 'Indicator', 'RoundLiq', 'BuretteLiq', 'Titrant']) {
        const m = entry.root.getObjectByName(name);
        if (m) liquidMeshes.push(m);
      }
    }

    return { entry, rootPos, flaskPos, burettePos, flamePos, liquidMeshes, flameMesh };
  }

  dollyToBench(benchEntry = null) {
    const entry = this._findBenchEntry(benchEntry);
    this.activeBench = entry;
    if (!entry) return;

    const { rootPos } = this._getBenchAnchors(entry);
    const aspect = (this.room.canvas.clientWidth || 1280) / Math.max(1, this.room.canvas.clientHeight || 800);
    // Offset camera target slightly so desktop keeps bench clear on left 60%, mobile clears bottom sheet
    const camRight = new T.Vector3();
    const camUp = new T.Vector3(0, 1, 0);
    const camFwd = new T.Vector3();
    this.room.camera.getWorldDirection(camFwd);
    camRight.crossVectors(camFwd, camUp).normalize();

    const offsetTarget = rootPos.clone().add(new T.Vector3(0, 0.78, 0));
    if (aspect >= 0.85) {
      offsetTarget.addScaledVector(camRight, 0.72);
    } else {
      offsetTarget.y -= 0.32;
    }

    const toPos = new T.Vector3(
      Math.max(-4.35, Math.min(4.35, rootPos.x + 0.65)),
      Math.max(1.10, Math.min(4.45, rootPos.y + 1.92)),
      Math.max(-3.80, Math.min(8.85, rootPos.z + (aspect >= 0.85 ? 2.65 : 3.15)))
    );
    const toZoom = 1.0;

    this.targetFocusDim = 1;
    this.focusLight.position.set(rootPos.x, 2.25, rootPos.z + 0.3);
    this.focusLight.visible = true;

    if (this.baseHemiInt === null) this.baseHemiInt = this.room.hemi.intensity;
    if (this.baseRimInt === null) this.baseRimInt = this.room.rim.intensity;

    if (this.skipMotion || this.room.reducedMotion) {
      this.isDollying = true;
      if (this.room.controls) this.room.controls.enabled = false;
      this.room.camera.position.copy(toPos);
      this.room.camera.zoom = toZoom;
      this.room.camera.updateProjectionMatrix();
      this.room.controls?.target.copy(offsetTarget);
      this.room.controls?.update();
      return;
    }

    this.isDollying = true;
    if (this.room.controls) this.room.controls.enabled = false;
    this.dollyAnim = {
      elapsed: 0,
      duration: 0.75,
      returning: false,
      fromPos: this.room.camera.position.clone(),
      toPos,
      fromTarget: (this.room.controls?.target || new T.Vector3(0, 0.36, 0)).clone(),
      toTarget: offsetTarget,
      fromZoom: this.room.camera.zoom,
      toZoom
    };
  }

  dollyBack() {
    this.targetFocusDim = 0;
    this.activeBench = null;
    if (!this.isDollying && !this.dollyAnim) return;

    const restPos = new T.Vector3(0.0, 4.48, 8.65);
    const restTarget = new T.Vector3(0.0, 0.88, -0.85);

    if (this.skipMotion || this.room.reducedMotion) {
      this.isDollying = false;
      this.dollyAnim = null;
      this.room.resetView();
      if (this.room.controls) this.room.controls.enabled = true;
      return;
    }

    this.dollyAnim = {
      elapsed: 0,
      duration: 0.72,
      returning: true,
      fromPos: this.room.camera.position.clone(),
      toPos: restPos,
      fromTarget: (this.room.controls?.target || restTarget).clone(),
      toTarget: restTarget,
      fromZoom: this.room.camera.zoom,
      toZoom: 1.0
    };
  }

  dollyToTap(tapEntry) {
    if (!tapEntry) return;
    this.activeBench = tapEntry;
    const rootPos = tapEntry.root.position.clone();
    const aspect = (this.room.canvas.clientWidth || 1280) / Math.max(1, this.room.canvas.clientHeight || 800);
    const offsetTarget = rootPos.clone().add(new T.Vector3(aspect >= 0.85 ? 0.58 : 0, 0.82, 0));
    const toPos = new T.Vector3(
      Math.max(-4.35, Math.min(4.35, rootPos.x + 0.45)),
      Math.max(1.20, Math.min(4.35, rootPos.y + 1.72)),
      Math.max(-3.80, Math.min(8.85, rootPos.z + (aspect >= 0.85 ? 2.35 : 2.85)))
    );
    this.targetFocusDim = 0.65;
    this.focusLight.position.set(rootPos.x, 2.05, rootPos.z + 0.35);
    this.focusLight.visible = true;
    if (this.baseHemiInt === null) this.baseHemiInt = this.room.hemi.intensity;
    if (this.baseRimInt === null) this.baseRimInt = this.room.rim.intensity;
    this.isDollying = true;
    if (this.room.controls) this.room.controls.enabled = false;
    if (this.skipMotion || this.room.reducedMotion) {
      this.room.camera.position.copy(toPos);
      this.room.camera.zoom = 1.0;
      this.room.camera.updateProjectionMatrix();
      this.room.controls?.target.copy(offsetTarget);
      this.room.controls?.update();
      return;
    }
    this.dollyAnim = {
      elapsed: 0,
      duration: 0.72,
      returning: false,
      fromPos: this.room.camera.position.clone(),
      toPos,
      fromTarget: (this.room.controls?.target || new T.Vector3(0, 0.88, -0.85)).clone(),
      toTarget: offsetTarget,
      fromZoom: this.room.camera.zoom,
      toZoom: 1.0
    };
  }

  playWaterRinseFx(tapEntry, duration = 4.5) {
    if (!tapEntry?.root) return;
    tapEntry.root.updateWorldMatrix(true, true);
    const spoutObj = tapEntry.root.getObjectByName('TapSpout');
    const spoutPos = new T.Vector3();
    if (spoutObj) {
      spoutObj.getWorldPosition(spoutPos);
    } else {
      tapEntry.root.getWorldPosition(spoutPos);
      spoutPos.y += 1.08;
    }
    const basinPos = spoutPos.clone();
    const basinObj = tapEntry.root.getObjectByName('BasinWater');
    if (basinObj) {
      const bw = new T.Vector3();
      basinObj.getWorldPosition(bw);
      basinPos.y = bw.y + 0.015;
    } else {
      basinPos.y -= 0.27;
    }
    // Replace any existing water_rinse reaction so repeated clicks refresh cleanly
    this.activeReactions = this.activeReactions.filter((x) => x.kind !== 'water_rinse');
    this.activeReactions.push({
      kind: 'water_rinse',
      elapsed: 0,
      duration,
      spoutPos,
      basinPos,
      dropAcc: 0.08,
      bubbleAcc: 0.08,
      waterCol: new T.Color('#38BDF8'),
      foamCol: new T.Color('#E0F2FE')
    });
    // Position continuous water stream immediately on click so frame 1 is unmistakably visible
    const h = Math.max(0.18, spoutPos.y - basinPos.y);
    this.waterStreamMesh.position.set(spoutPos.x, (spoutPos.y + basinPos.y) * 0.5, spoutPos.z);
    this.waterStreamMesh.scale.set(1, h, 1);
    this.waterStreamMesh.visible = true;
    this.waterSplashRing.position.set(spoutPos.x, basinPos.y + 0.012, spoutPos.z);
    this.waterSplashRing.visible = true;
  }

  playTitration({ benchEntry = null, fromColor = '#93c5fd', toColor = '#f472b6', duration = 3.2 } = {}) {
    const anchors = this._getBenchAnchors(benchEntry || this.activeBench);
    this._tintLiquids(anchors.liquidMeshes, fromColor, 1.35);

    this.activeReactions.push({
      kind: 'titration',
      elapsed: 0,
      duration,
      anchors,
      fromCol: new T.Color(fromColor),
      toCol: new T.Color(toColor),
      dropInterval: 0.36,
      dropAcc: 0.25
    });
  }

  playEffervescence({ benchEntry = null, liquidColor = '#6ee7b7', duration = 3.2 } = {}) {
    const anchors = this._getBenchAnchors(benchEntry || this.activeBench);
    this._tintLiquids(anchors.liquidMeshes, liquidColor, 1.45);

    this.activeReactions.push({
      kind: 'effervescence',
      elapsed: 0,
      duration,
      anchors,
      col: new T.Color(liquidColor),
      emitAcc: 0
    });
  }

  playFlameTest({ benchEntry = null, colorHex = '#FFCC22', duration = 3.8 } = {}) {
    const anchors = this._getBenchAnchors(benchEntry || this.activeBench);
    this.room.setBenchFlame(colorHex, duration);

    this.activeReactions.push({
      kind: 'flame',
      elapsed: 0,
      duration,
      anchors,
      col: new T.Color(colorHex),
      emitAcc: 0
    });
  }

  playSuccess({ benchEntry = null, colorHex = '#FFD464', avatar = null } = {}) {
    const anchors = this._getBenchAnchors(benchEntry || this.activeBench);
    avatar?.triggerCelebrate?.();
    if (this.skipMotion || this.room.reducedMotion) return;

    // Pulse beaker emissive and spawn crystallization sparkles
    this.activeReactions.push({
      kind: 'success_pulse',
      elapsed: 0,
      duration: 1.4,
      anchors,
      col: new T.Color(colorHex)
    });

    const origin = anchors.flaskPos.clone().add(new T.Vector3(0, 0.12, 0));
    const count = this.room.qualityMode === 'eco' ? 28 : 52;
    const colA = new T.Color('#FFD464');
    const colB = new T.Color(colorHex);
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 0.7 + Math.random() * 1.3;
      this._spawnParticle('sparkles', {
        x: origin.x + (Math.random() - 0.5) * 0.25,
        y: origin.y,
        z: origin.z + (Math.random() - 0.5) * 0.25,
        vx: Math.cos(ang) * spd,
        vy: 1.4 + Math.random() * 1.5,
        vz: Math.sin(ang) * spd,
        scale: 0.9 + Math.random() * 0.8,
        life: 0,
        maxLife: 0.85 + Math.random() * 0.45,
        spin: (Math.random() - 0.5) * 8,
        color: i % 2 === 0 ? colA : colB
      });
    }
  }

  playCurious({ benchEntry = null, avatar = null } = {}) {
    avatar?.triggerCurious?.();
    if (this.skipMotion || this.room.reducedMotion) return;
    const anchors = this._getBenchAnchors(benchEntry || this.activeBench);
    const col = new T.Color('#cbd5e1');
    for (let i = 0; i < 10; i++) {
      this._spawnParticle('steam', {
        x: anchors.flaskPos.x + (Math.random() - 0.5) * 0.16,
        y: anchors.flaskPos.y + 0.08,
        z: anchors.flaskPos.z + (Math.random() - 0.5) * 0.16,
        vx: (Math.random() - 0.5) * 0.25,
        vy: 0.55 + Math.random() * 0.35,
        vz: (Math.random() - 0.5) * 0.25,
        scale: 0.7 + Math.random() * 0.5,
        life: 0,
        maxLife: 0.9 + Math.random() * 0.4,
        color: col
      });
    }
  }

  playForTopic(text = '') {
    const s = String(text).toLowerCase();
    if (/acid|base|alkali|ph|titrat|neutral|indicator|phenolphthalein|methyl/.test(s)) {
      this.playTitration({ fromColor: '#7dd3fc', toColor: '#f472b6', duration: 3.4 });
    } else if (/flame|atomic|sodium|potassium|copper|calcium|lithium|burn|combust/.test(s)) {
      this.playFlameTest({ colorHex: '#38B6FF', duration: 3.4 });
    } else {
      this.playEffervescence({ liquidColor: '#6ee7b7', duration: 3.4 });
    }
  }

  _tintLiquids(meshes, hex, emissiveIntensity = 1.35) {
    for (const m of meshes) {
      for (const mat of [m.material].flat()) {
        mat.color?.set(hex);
        mat.emissive?.set(hex);
        mat.emissiveIntensity = emissiveIntensity;
      }
    }
  }

  _spawnParticle(poolName, p) {
    const pool = this.pools[poolName];
    if (!pool) return;
    if (pool.particles.length >= pool.capacity) {
      pool.particles.shift();
    }
    pool.particles.push(p);
  }

  update(dt) {
    this.clock += dt;

    // 1. Camera dolly interpolation (Cubic Ease-in-out)
    if (this.dollyAnim) {
      const a = this.dollyAnim;
      a.elapsed += dt;
      const raw = Math.min(1, a.elapsed / a.duration);
      const e = easeInOutCubic(raw);

      this.room.camera.position.lerpVectors(a.fromPos, a.toPos, e);
      this.room.camera.zoom = a.fromZoom + (a.toZoom - a.fromZoom) * e;
      this.room.camera.updateProjectionMatrix();

      if (this.room.controls) {
        this.room.controls.target.lerpVectors(a.fromTarget, a.toTarget, e);
        this.room.controls.update();
      }

      if (raw >= 1) {
        const wasReturning = a.returning;
        this.dollyAnim = null;
        if (wasReturning) {
          this.isDollying = false;
          if (this.room.controls) this.room.controls.enabled = true;
          this.room.onViewChanged?.(false);
        }
      }
    }

    // 2. Smooth ambient focus dimming & warm spot over hero bench
    this.focusDim += (this.targetFocusDim - this.focusDim) * Math.min(1, dt * 5);
    if (this.baseHemiInt !== null && this.baseRimInt !== null) {
      const factor = 1 - 0.22 * this.focusDim;
      this.room.hemi.intensity = this.baseHemiInt * factor;
      this.room.rim.intensity = this.baseRimInt * factor;
      this.focusLight.intensity = 2.6 * this.focusDim;
      this.focusLight.visible = this.focusDim > 0.02;
      if (this.focusDim <= 0.02 && this.targetFocusDim === 0) {
        this.room.hemi.intensity = this.baseHemiInt;
        this.room.rim.intensity = this.baseRimInt;
        this.baseHemiInt = null;
        this.baseRimInt = null;
      }
    }

    // 3. Advance active reactions
    const isEco = this.room.qualityMode === 'eco';
    for (let i = this.activeReactions.length - 1; i >= 0; i--) {
      const r = this.activeReactions[i];
      r.elapsed += dt;
      const p = Math.min(1, r.elapsed / r.duration);

      if (r.kind === 'titration') {
        r.dropAcc += dt;
        if (!this.skipMotion && r.dropAcc >= r.dropInterval && p < 0.72) {
          r.dropAcc = 0;
          this._spawnParticle('droplets', {
            x: r.anchors.burettePos.x,
            y: r.anchors.burettePos.y,
            z: r.anchors.burettePos.z,
            vx: 0,
            vy: -0.95,
            vz: 0,
            scale: 1.0,
            life: 0,
            maxLife: 0.34,
            color: r.toCol
          });
        }
        // Smooth pH indicator color transition once droplets begin mixing
        const mixT = Math.max(0, Math.min(1, (p - 0.15) / 0.65));
        const curCol = tmpColor.copy(r.fromCol).lerp(r.toCol, mixT);
        for (const m of r.anchors.liquidMeshes) {
          for (const mat of [m.material].flat()) {
            mat.color?.copy(curCol);
            mat.emissive?.copy(curCol);
            mat.emissiveIntensity = 1.35 + Math.sin(p * Math.PI) * 0.45;
          }
        }
      } else if (r.kind === 'effervescence' && !this.skipMotion) {
        r.emitAcc += dt;
        const rate = isEco ? 0.08 : 0.045;
        while (r.emitAcc >= rate) {
          r.emitAcc -= rate;
          this._spawnParticle('bubbles', {
            x: r.anchors.flaskPos.x + (Math.random() - 0.5) * 0.14,
            y: r.anchors.flaskPos.y,
            z: r.anchors.flaskPos.z + (Math.random() - 0.5) * 0.12,
            vx: (Math.random() - 0.5) * 0.12,
            vy: 0.55 + Math.random() * 0.45,
            vz: (Math.random() - 0.5) * 0.12,
            scale: 0.7 + Math.random() * 0.6,
            life: 0,
            maxLife: 0.75 + Math.random() * 0.35,
            color: r.col
          });
          if (Math.random() > 0.45) {
            this._spawnParticle('steam', {
              x: r.anchors.flaskPos.x + (Math.random() - 0.5) * 0.10,
              y: r.anchors.flaskPos.y + 0.14,
              z: r.anchors.flaskPos.z + (Math.random() - 0.5) * 0.10,
              vx: (Math.random() - 0.5) * 0.18,
              vy: 0.48 + Math.random() * 0.32,
              vz: (Math.random() - 0.5) * 0.18,
              scale: 0.65 + Math.random() * 0.55,
              life: 0,
              maxLife: 1.05 + Math.random() * 0.4,
              color: new T.Color('#ffffff')
            });
          }
        }
      } else if (r.kind === 'flame') {
        const fm = r.anchors.flameMesh;
        if (fm) {
          const flicker = 1 + 0.16 * Math.sin(this.clock * 22) + 0.08 * Math.cos(this.clock * 35);
          fm.scale.set(1.55 * flicker, 1.85 * (1 + 0.14 * Math.sin(this.clock * 19)), 1.55 * flicker);
        }
        if (!this.skipMotion) {
          r.emitAcc += dt;
          const rate = isEco ? 0.12 : 0.07;
          while (r.emitAcc >= rate) {
            r.emitAcc -= rate;
            this._spawnParticle('embers', {
              x: r.anchors.flamePos.x + (Math.random() - 0.5) * 0.06,
              y: r.anchors.flamePos.y + 0.08,
              z: r.anchors.flamePos.z + (Math.random() - 0.5) * 0.06,
              vx: (Math.random() - 0.5) * 0.25,
              vy: 0.75 + Math.random() * 0.55,
              vz: (Math.random() - 0.5) * 0.25,
              scale: 0.65 + Math.random() * 0.5,
              life: 0,
              maxLife: 0.65 + Math.random() * 0.35,
              color: r.col
            });
          }
        }
      } else if (r.kind === 'water_rinse') {
        const pulse = 1 + 0.14 * Math.sin(this.clock * 28);
        const h = Math.max(0.18, r.spoutPos.y - r.basinPos.y);
        const fade = p > 0.85 ? Math.max(0, (1 - p) / 0.15) : 1.0;
        this.waterStreamMesh.position.set(r.spoutPos.x, (r.spoutPos.y + r.basinPos.y) * 0.5, r.spoutPos.z);
        this.waterStreamMesh.scale.set(pulse, h, pulse);
        this.waterStreamMat.opacity = 0.80 * fade;
        this.waterStreamMesh.visible = true;

        const ringPulse = 0.82 + 0.45 * ((this.clock * 1.9) % 1);
        this.waterSplashRing.position.set(r.spoutPos.x, r.basinPos.y + 0.014, r.spoutPos.z);
        this.waterSplashRing.scale.setScalar(ringPulse);
        this.waterSplashMat.opacity = 0.88 * (1 - 0.55 * ((this.clock * 1.9) % 1)) * fade;
        this.waterSplashRing.visible = true;

        if (!this.skipMotion) {
          r.dropAcc += dt;
          const dropRate = isEco ? 0.05 : 0.03;
          while (r.dropAcc >= dropRate) {
            r.dropAcc -= dropRate;
            this._spawnParticle('droplets', {
              x: r.spoutPos.x + (Math.random() - 0.5) * 0.04,
              y: r.basinPos.y + 0.04,
              z: r.spoutPos.z + (Math.random() - 0.5) * 0.04,
              vx: (Math.random() - 0.5) * 0.35,
              vy: 0.45 + Math.random() * 0.35,
              vz: (Math.random() - 0.5) * 0.35,
              scale: 1.05,
              life: 0,
              maxLife: 0.42,
              color: r.waterCol
            });
          }
          r.bubbleAcc += dt;
          const bubRate = isEco ? 0.09 : 0.05;
          while (r.bubbleAcc >= bubRate) {
            r.bubbleAcc -= bubRate;
            this._spawnParticle('bubbles', {
              x: r.spoutPos.x + (Math.random() - 0.5) * 0.24,
              y: r.basinPos.y + 0.03,
              z: r.spoutPos.z + (Math.random() - 0.5) * 0.20,
              vx: (Math.random() - 0.5) * 0.14,
              vy: 0.38 + Math.random() * 0.32,
              vz: (Math.random() - 0.5) * 0.14,
              scale: 1.05 + Math.random() * 0.65,
              life: 0,
              maxLife: 0.95 + Math.random() * 0.35,
              color: r.foamCol
            });
          }
        }
      } else if (r.kind === 'success_pulse') {
        const glowBoost = 1.45 + Math.sin(p * Math.PI) * 1.15;
        for (const m of r.anchors.liquidMeshes) {
          for (const mat of [m.material].flat()) {
            mat.emissiveIntensity = glowBoost;
          }
        }
      }

      if (r.elapsed >= r.duration) {
        if (r.kind === 'water_rinse') {
          this.waterStreamMesh.visible = false;
          this.waterSplashRing.visible = false;
        }
        this.activeReactions.splice(i, 1);
      }
    }

    // 4. Step & flush all InstancedMesh particle pools
    this._stepPool('droplets', dt, (pt) => {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
      return pt.scale;
    });
    this._stepPool('bubbles', dt, (pt) => {
      pt.x += pt.vx * dt + Math.sin(this.clock * 8 + pt.life * 6) * 0.002;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
      return pt.scale * Math.sin((pt.life / pt.maxLife) * Math.PI);
    });
    this._stepPool('steam', dt, (pt) => {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
      const t = pt.life / pt.maxLife;
      return pt.scale * (0.5 + t * 1.6) * Math.sin(t * Math.PI);
    });
    this._stepPool('embers', dt, (pt) => {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
      const t = pt.life / pt.maxLife;
      return pt.scale * (1 - t);
    });
    this._stepPool('sparkles', dt, (pt) => {
      pt.vy -= 2.6 * dt;
      pt.x += pt.vx * dt;
      pt.y = Math.max(0.1, pt.y + pt.vy * dt);
      pt.z += pt.vz * dt;
      const t = pt.life / pt.maxLife;
      return pt.scale * Math.sin(t * Math.PI);
    });
  }

  _stepPool(name, dt, moveFn) {
    const pool = this.pools[name];
    const list = pool.particles;
    for (let i = list.length - 1; i >= 0; i--) {
      const pt = list[i];
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        list.splice(i, 1);
      }
    }

    for (let i = 0; i < pool.capacity; i++) {
      if (i < list.length) {
        const pt = list[i];
        const s = Math.max(0, moveFn(pt));
        tmpObj.position.set(pt.x, pt.y, pt.z);
        tmpObj.rotation.set(pt.spin ? pt.life * pt.spin : 0, pt.spin ? pt.life * pt.spin : 0, 0);
        tmpObj.scale.setScalar(s);
        tmpObj.updateMatrix();
        pool.mesh.setMatrixAt(i, tmpObj.matrix);
        pool.mesh.setColorAt(i, pt.color);
      } else {
        pool.mesh.setMatrixAt(i, ZERO_MAT);
      }
    }
    pool.mesh.instanceMatrix.needsUpdate = true;
    if (pool.mesh.instanceColor) pool.mesh.instanceColor.needsUpdate = true;
  }

  reset() {
    this.activeReactions = [];
    if (this.waterStreamMesh) this.waterStreamMesh.visible = false;
    if (this.waterSplashRing) this.waterSplashRing.visible = false;
    for (const pool of Object.values(this.pools)) {
      pool.particles = [];
      for (let i = 0; i < pool.capacity; i++) {
        pool.mesh.setMatrixAt(i, ZERO_MAT);
      }
      pool.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose() {
    this.reset();
    for (const pool of Object.values(this.pools)) {
      this.group.remove(pool.mesh);
      pool.geometry.dispose();
      pool.mat.dispose();
    }
    this.group.remove(this.waterStreamMesh);
    this.waterStreamMesh.geometry.dispose();
    this.waterStreamMat.dispose();
    this.group.remove(this.waterSplashRing);
    this.waterSplashRing.geometry.dispose();
    this.waterSplashMat.dispose();
    this.room.scene.remove(this.group);
    this.room.scene.remove(this.focusLight);
  }
}
