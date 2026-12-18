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

let sharedStage = null;

function ensureSharedStage() {
  if (sharedStage) return sharedStage;
  const canvas = document.createElement('canvas');
  canvas.className = 'shop-preview-canvas';

  const scene = new T.Scene();
  scene.background = new T.Color('#EDE3CE');

  const camera = new T.PerspectiveCamera(34, 2.2, 0.05, 30);
  camera.position.set(2.2, 1.5, 2.2);

  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.94;

  scene.add(new T.HemisphereLight('#fff5e3', '#c8b093', 1.45));
  const key = new T.DirectionalLight('#ffedd0', 1.85);
  key.position.set(3, 5, 4);
  scene.add(key);

  const turntable = new T.Group();
  const pedestal = new T.Mesh(
    new T.CylinderGeometry(0.9, 0.95, 0.06, 36),
    new T.MeshStandardMaterial({ color: '#D7C7AA', roughness: 0.82 })
  );
  pedestal.position.y = -0.03;
  turntable.add(pedestal);
  scene.add(turntable);

  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());

  sharedStage = {
    canvas,
    scene,
    camera,
    renderer,
    turntable,
    currentModel: null,
    loadSeq: 0,
    rafId: 0,
    lastTs: performance.now(),
    reducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false
  };
  return sharedStage;
}

/**
 * Persistent single-context 3D turntable preview stage for the Shop drawer.
 * Reuses one WebGLRenderer across every tab switch and swatch click so
 * browsers never hit MAX_WEBGL_CONTEXTS or blank the main lab canvas.
 */
export class ShopPreviewStage {
  constructor(mountOrCanvas) {
    this.shared = ensureSharedStage();
    this.canvas = this.shared.canvas;
    if (mountOrCanvas && mountOrCanvas.tagName === 'CANVAS' && mountOrCanvas.parentNode) {
      mountOrCanvas.parentNode.replaceChild(this.canvas, mountOrCanvas);
    } else if (mountOrCanvas && mountOrCanvas.tagName !== 'CANVAS') {
      mountOrCanvas.prepend(this.canvas);
    }
    this.disposed = false;
    this.shared.lastTs = performance.now();
    this.resize();
    this._startLoop();
  }

  _startLoop() {
    const s = this.shared;
    if (s.rafId) return;
    const tick = (ts) => {
      if (this.disposed) {
        s.rafId = 0;
        return;
      }
      const dt = Math.min(0.1, (ts - s.lastTs) / 1000);
      s.lastTs = ts;
      if (!s.reducedMotion) {
        s.turntable.rotation.y += dt * 0.7;
      }
      s.renderer.render(s.scene, s.camera);
      s.rafId = requestAnimationFrame(tick);
    };
    s.rafId = requestAnimationFrame(tick);
  }

  resize() {
    const s = this.shared;
    const w = this.canvas.clientWidth || 320;
    const h = this.canvas.clientHeight || 148;
    s.renderer.setSize(w, h, false);
    s.camera.aspect = w / Math.max(1, h);
    s.camera.updateProjectionMatrix();
  }

  async showItem(item, variant) {
    if (this.disposed || !item || !item.glbUrl) return;
    const s = this.shared;
    const seq = ++s.loadSeq;
    const obj = await model(item, variant?.variantMaterialOverrides || {});
    if (this.disposed || seq !== s.loadSeq) {
      disposeObjectMaterials(obj);
      return;
    }

    if (s.currentModel) {
      s.turntable.remove(s.currentModel);
      disposeObjectMaterials(s.currentModel);
      s.currentModel = null;
    }

    const box = new T.Box3().setFromObject(obj);
    const size = box.getSize(new T.Vector3());
    const center = box.getCenter(new T.Vector3());
    obj.position.set(-center.x, -box.min.y, -center.z);

    s.turntable.add(obj);
    s.currentModel = obj;

    const maxDim = Math.max(0.45, size.x, size.y, size.z);
    const dist = maxDim * 2.15;
    s.camera.position.set(dist * 0.78, maxDim * 0.65 + 0.35, dist * 0.78);
    s.camera.lookAt(0, size.y * 0.48, 0);
  }

  destroy() {
    if (this.disposed) return;
    this.disposed = true;
    const s = this.shared;
    s.loadSeq++;
    if (s.rafId) {
      cancelAnimationFrame(s.rafId);
      s.rafId = 0;
    }
    if (s.currentModel) {
      s.turntable.remove(s.currentModel);
      disposeObjectMaterials(s.currentModel);
      s.currentModel = null;
    }
    if (this.canvas.parentNode) {
      this.canvas.parentNode.removeChild(this.canvas);
    }
  }
}
