import * as T from 'three';

const roundStep = (v) => Math.round(v * 50) / 50;

export class RoomInput {
  constructor(room, callbacks) {
    this.room = room;
    this.callbacks = callbacks;
    this.raycaster = new T.Raycaster();
    this.ndc = new T.Vector2();
    this.dragging = false;
    this.downPos = null;

    const canvas = room.canvas;
    canvas.addEventListener('pointerdown', (e) => this._onDown(e));
    canvas.addEventListener('pointermove', (e) => this._onMove(e));
    canvas.addEventListener('pointerup', (e) => this._onUp(e));
  }

  _setNdc(e) {
    const rect = this.room.canvas.getBoundingClientRect();
    this.ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.ndc, this.room.camera);
  }

  _hitFloorPoint(e) {
    this._setNdc(e);
    const pt = new T.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.room.floorHitPlane, pt)) return null;
    const gw = this.room.gridW || 10;
    const gd = this.room.gridD || 10;
    const hw = gw / 2;
    const hd = gd / 2;
    if (pt.x < -(hw + 0.15) || pt.x > hw + 0.15 || pt.z < -(hd + 0.15) || pt.z > hd + 0.15) return null;
    const gx = Math.max(0, Math.min(gw, pt.x + hw));
    const gz = Math.max(0, Math.min(gd, pt.z + hd));
    return { x: roundStep(gx), z: roundStep(gz), clientX: e.clientX, clientY: e.clientY };
  }

  _onDown(e) {
    this.dragging = true;
    this.downPos = { x: e.clientX, y: e.clientY };
    if (this.callbacks.isEditMode()) {
      const pt = this._hitFloorPoint(e);
      if (pt) this.callbacks.onGridHover?.(pt);
    }
  }

  _onMove(e) {
    if (!this.callbacks.isEditMode()) return;
    if (!this.dragging && e.pointerType === 'touch') return;
    const pt = this._hitFloorPoint(e);
    if (pt) this.callbacks.onGridHover?.(pt);
    else if (this.callbacks.hasActiveSelection?.()) {
      this.callbacks.onGridHover?.({ x: (this.room.gridW || 10) / 2, z: (this.room.gridD || 10) / 2, clientX: e.clientX, clientY: e.clientY });
    }
  }

  _onUp(e) {
    const wasTap =
      this.downPos && Math.hypot(e.clientX - this.downPos.x, e.clientY - this.downPos.y) < 10;
    this.dragging = false;
    this.downPos = null;
    if (!wasTap) return;

    this._setNdc(e);

    if (!this.callbacks.isEditMode()) {
      // 1. Check actor click (host or player)
      for (const actor of this.room.actors || []) {
        if (!actor?.group) continue;
        const avatarHits = this.raycaster.intersectObject(actor.group, true);
        if (avatarHits.length > 0) {
          this.callbacks.onActorClick?.(actor);
          return;
        }
      }

      // 2. Check non-occluded placed furniture click
      const visibleMeshes = [];
      for (const entry of this.room.placedEntries) {
        if (entry.isOccluded) continue;
        for (const m of entry.meshes) visibleMeshes.push(m.mesh);
      }
      const furnHits = this.raycaster.intersectObjects(visibleMeshes, false);
      if (furnHits.length > 0) {
        const hitMesh = furnHits[0].object;
        const entry = this.room.placedEntries.find((en) => en.meshes.some((m) => m.mesh === hitMesh));
        if (entry) {
          this.callbacks.onFurnitureClick?.(entry);
          return;
        }
      }
    } else {
      if (!this.callbacks.hasActiveSelection?.()) {
        const visibleMeshes = [];
        for (const entry of this.room.placedEntries) {
          for (const m of entry.meshes) visibleMeshes.push(m.mesh);
        }
        const furnHits = this.raycaster.intersectObjects(visibleMeshes, false);
        if (furnHits.length > 0) {
          const hitMesh = furnHits[0].object;
          const entry = this.room.placedEntries.find((en) => en.meshes.some((m) => m.mesh === hitMesh));
          if (entry && this.callbacks.onEditFurnitureClick) {
            this.callbacks.onEditFurnitureClick(entry);
            return;
          }
        }
        if (this.callbacks.onEditShellObjectClick && this.room.getMovableShellTargets) {
          const targets = this.room.getMovableShellTargets();
          const meshToProp = new Map();
          const allPropMeshes = [];
          for (const prop of targets) {
            for (const m of prop.meshes || []) {
              meshToProp.set(m, prop);
              allPropMeshes.push(m);
            }
          }
          if (allPropMeshes.length > 0) {
            const hits = this.raycaster.intersectObjects(allPropMeshes, false);
            if (hits.length > 0) {
              const hitProp = meshToProp.get(hits[0].object);
              if (hitProp) {
                this.callbacks.onEditShellObjectClick(hitProp.id, hitProp.label);
                return;
              }
            }
          }
        }
      }
      const pt = this._hitFloorPoint(e);
      if (pt) {
        this.callbacks.onGridTap?.(pt);
      } else if (this.callbacks.hasActiveSelection?.()) {
        this.callbacks.onGridTap?.({ x: (this.room.gridW || 10) / 2, z: (this.room.gridD || 10) / 2, clientX: e.clientX, clientY: e.clientY });
      }
    }
  }
}
