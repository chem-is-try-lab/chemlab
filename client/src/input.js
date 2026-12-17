import * as T from 'three';

export class RoomInput {
  constructor(room, callbacks) {
    this.room = room;
    this.callbacks = callbacks;
    this.raycaster = new T.Raycaster();
    this.ndc = new T.Vector2();
    this.dragging = false;
    this.downPos = null;
    this.pinchDist = null;

    const canvas = room.canvas;
    canvas.addEventListener('pointerdown', (e) => this._onDown(e));
    canvas.addEventListener('pointermove', (e) => this._onMove(e));
    canvas.addEventListener('pointerup', (e) => this._onUp(e));
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.08 : 0.92;
        this.callbacks.onZoomFactor?.(factor);
      },
      { passive: false }
    );
    canvas.addEventListener('touchstart', (e) => {
      if (e.touches.length === 2) {
        this.pinchDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
      }
    });
    canvas.addEventListener(
      'touchmove',
      (e) => {
        if (e.touches.length === 2 && this.pinchDist) {
          e.preventDefault();
          const dist = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
          if (dist > 0) {
            this.callbacks.onZoomFactor?.(dist / this.pinchDist);
            this.pinchDist = dist;
          }
        }
      },
      { passive: false }
    );
    canvas.addEventListener('touchend', () => {
      this.pinchDist = null;
    });
  }

  _setNdc(e) {
    const rect = this.room.canvas.getBoundingClientRect();
    this.ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.ndc, this.room.camera);
  }

  _hitTile(e) {
    this._setNdc(e);
    const pt = new T.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.room.floorHitPlane, pt)) return null;
    const gx = Math.floor(pt.x + 4);
    const gz = Math.floor(pt.z + 4);
    if (gx < 0 || gx > 7 || gz < 0 || gz > 7) return null;
    return { x: gx, z: gz };
  }

  _onDown(e) {
    this.dragging = true;
    this.downPos = { x: e.clientX, y: e.clientY };
    if (this.callbacks.isEditMode()) {
      const tile = this._hitTile(e);
      if (tile) this.callbacks.onGridHover?.(tile);
    }
  }

  _onMove(e) {
    if (!this.callbacks.isEditMode()) return;
    if (!this.dragging && e.pointerType === 'touch') return;
    const tile = this._hitTile(e);
    if (tile) this.callbacks.onGridHover?.(tile);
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
      const tile = this._hitTile(e);
      if (tile) {
        this.callbacks.onGridTap?.(tile);
      }
    }
  }
}
