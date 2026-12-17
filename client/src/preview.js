import * as T from 'three';
import { model } from '../models.js';

function disposeObjectMaterials(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const mat of [o.material].flat()) {
      mat?.dispose?.();
    }
  });
}

/**
 * Lightweight 3D turntable preview stage for the Shop drawer.
 * Automatically frames each furniture/wearable model and disposes its WebGL context on close.
 */
export class ShopPreviewStage {
  constructor(canvas) {
    this.canvas = canvas;
    this.disposed = false;
    this.scene = new T.Scene();
    this.scene.background = new T.Color('#F5EFE1');

    this.camera = new T.PerspectiveCamera(34, 2.2, 0.05, 30);
    this.camera.position.set(2.2, 1.5, 2.2);

    this.renderer = new T.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;

    this.scene.add(new T.HemisphereLight('#fff8eb', '#d7c3aa', 1.7));
    const key = new T.DirectionalLight('#fff2d2', 2.0);
    key.position.set(3, 5, 4);
    this.scene.add(key);

    this.turntable = new T.Group();
    const pedestal = new T.Mesh(
      new T.CylinderGeometry(0.9, 0.95, 0.06, 36),
      new T.MeshStandardMaterial({ color: '#e6dcc6', roughness: 0.85 })
    );
    pedestal.position.y = -0.03;
    this.turntable.add(pedestal);
    this.scene.add(this.turntable);

    this.currentModel = null;
    this.loadSeq = 0;
    this.rafId = 0;
    this.lastTs = performance.now();
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;

    this.resize();
    const tick = (ts) => {
      if (this.disposed) return;
      const dt = Math.min(0.1, (ts - this.lastTs) / 1000);
      this.lastTs = ts;
      if (!this.reducedMotion) {
        this.turntable.rotation.y += dt * 0.7;
      }
      this.renderer.render(this.scene, this.camera);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  resize() {
    if (this.disposed) return;
    const w = this.canvas.clientWidth || 320;
    const h = this.canvas.clientHeight || 140;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  async showItem(item, variant) {
    if (this.disposed || !item || !item.glbUrl) return;
    const seq = ++this.loadSeq;
    const obj = await model(item, variant?.variantMaterialOverrides || {});
    if (this.disposed || seq !== this.loadSeq) {
      disposeObjectMaterials(obj);
      return;
    }

    if (this.currentModel) {
      this.turntable.remove(this.currentModel);
      disposeObjectMaterials(this.currentModel);
      this.currentModel = null;
    }

    const box = new T.Box3().setFromObject(obj);
    const size = box.getSize(new T.Vector3());
    const center = box.getCenter(new T.Vector3());
    obj.position.set(-center.x, -box.min.y, -center.z);

    this.turntable.add(obj);
    this.currentModel = obj;

    const maxDim = Math.max(0.45, size.x, size.y, size.z);
    const dist = maxDim * 2.15;
    this.camera.position.set(dist * 0.78, maxDim * 0.65 + 0.35, dist * 0.78);
    this.camera.lookAt(0, size.y * 0.48, 0);
  }

  destroy() {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    if (this.currentModel) {
      this.turntable.remove(this.currentModel);
      disposeObjectMaterials(this.currentModel);
    }
    this.renderer.dispose();
  }
}
