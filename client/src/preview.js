import * as T from 'three';
import { model } from '../models.js';
import { applyAvatarAppearance, resolveCatalogItemByVariant } from './avatar.js';
import { updateTopTierAura } from './animalSkins.js';
import { attachWallItemArt, updateWallArtAnimations } from './wallArt.js';
import { buildExperimentRig } from './benchSim.js';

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
    activeSimAnims: [],
    simClock: 0,
    loadSeq: 0,
    rafId: 0,
    lastTs: performance.now(),
    reducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false
  };
  return sharedStage;
}

const HAIR_COLORS = {
  chestnut: '#6E422C',
  espresso: '#3B2820',
  honey: '#C79252',
  matcha: '#538A74',
  berry: '#A8586B',
  slate: '#5D6B82'
};

/**
 * Persistent single-context 3D turntable preview stage for Shop items and Avatar style previews.
 * Reuses one WebGLRenderer across every tab switch and swatch click so
 * browsers never hit MAX_WEBGL_CONTEXTS or blank the main lab canvas.
 */
export class ShopPreviewStage {
  constructor(mountOrCanvas) {
    this.shared = ensureSharedStage();
    this.canvas = this.shared.canvas;
    this.isDragging = false;
    this.lastDragX = 0;
    this.dragYaw = 0;
    this.onPointerDown = (e) => {
      this.isDragging = true;
      this.lastDragX = e.clientX;
      this.canvas.setPointerCapture?.(e.pointerId);
    };
    this.onPointerMove = (e) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.lastDragX;
      this.lastDragX = e.clientX;
      this.dragYaw += dx * 0.012;
      this.shared.turntable.rotation.y = this.dragYaw;
    };
    this.onPointerUp = () => {
      this.isDragging = false;
    };
    this.canvas.style.cursor = 'grab';
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('pointercancel', this.onPointerUp);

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
      if (s.activeSimAnims.length > 0 && !s.reducedMotion) {
        s.simClock += dt;
        for (const fn of s.activeSimAnims) fn(s.simClock);
      }
      if (!s.reducedMotion && !this.isDragging) {
        this.dragYaw += dt * 0.55;
        s.turntable.rotation.y = this.dragYaw;
      }
      updateTopTierAura(s.turntable, dt);
      updateWallArtAnimations(s.turntable, dt);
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
    if (this.disposed || !item) return;
    const s = this.shared;
    const seq = ++s.loadSeq;
    const obj = await model(item, variant?.variantMaterialOverrides || {});
    if (this.disposed || seq !== s.loadSeq) {
      disposeObjectMaterials(obj);
      return;
    }
    attachWallItemArt(obj, item.item_id, variant?.variant_id, variant?.variantMaterialOverrides);

    if (s.currentModel) {
      s.turntable.remove(s.currentModel);
      disposeObjectMaterials(s.currentModel);
      s.currentModel = null;
    }
    s.activeSimAnims = [];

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

  async showAvatar(avatarVariantMap = {}, catalogById) {
    if (this.disposed) return;
    const s = this.shared;
    const seq = ++s.loadSeq;
    const obj = await model({ actor: true, glbUrl: '/assets/models/host.glb' });
    if (this.disposed || seq !== s.loadSeq) {
      disposeObjectMaterials(obj);
      return;
    }

    applyAvatarAppearance(obj, avatarVariantMap);

    for (const [slot, variantId] of Object.entries(avatarVariantMap || {})) {
      if (!variantId || ['gender', 'skinColor', 'hairStyle', 'hairColor', 'coatStyle', 'coatColor', 'eyeStyle', 'browStyle', 'earStyle', 'mouthStyle', 'noseStyle'].includes(slot)) continue;
      const item = resolveCatalogItemByVariant(catalogById, variantId);
      if (!item) continue;
      const variant = item.variants?.find((v) => v.variant_id === variantId) || item.variants?.[0];
      const sock = obj.getObjectByName(`Socket_${slot}`);
      if (!sock) continue;
      const acc = await model(item, variant?.variantMaterialOverrides || {});
      if (this.disposed || seq !== s.loadSeq) {
        disposeObjectMaterials(acc);
        disposeObjectMaterials(obj);
        return;
      }
      if (slot === 'Head') acc.position.y += 0.03;
      if (slot === 'Face') acc.position.z += 0.02;
      sock.add(acc);
    }

    if (s.currentModel) {
      s.turntable.remove(s.currentModel);
      disposeObjectMaterials(s.currentModel);
      s.currentModel = null;
    }
    s.activeSimAnims = [];

    const box = new T.Box3().setFromObject(obj);
    const size = box.getSize(new T.Vector3());
    const center = box.getCenter(new T.Vector3());
    obj.position.set(-center.x, -box.min.y, -center.z);
    s.turntable.add(obj);
    s.currentModel = obj;
    if (!this.isDragging) {
      this.dragYaw = 0.0;
      s.turntable.rotation.y = 0.0;
    }

    const dist = Math.max(2.15, size.y * 1.95);
    s.camera.position.set(0.08, size.y * 0.62, dist);
    s.camera.lookAt(0, size.y * 0.50, 0);
  }

  showExperimentSim(expId) {
    if (this.disposed || !expId) return;
    const s = this.shared;
    ++s.loadSeq;
    if (s.currentModel) {
      s.turntable.remove(s.currentModel);
      disposeObjectMaterials(s.currentModel);
      s.currentModel = null;
    }
    s.activeSimAnims = [];

    const wrap = new T.Group();
    const benchTop = new T.Mesh(
      new T.BoxGeometry(1.48, 0.08, 0.86),
      new T.MeshStandardMaterial({ color: '#A87447', roughness: 0.62 })
    );
    benchTop.position.set(0, 0.04, 0);
    const mat = new T.Mesh(
      new T.BoxGeometry(1.22, 0.012, 0.64),
      new T.MeshStandardMaterial({ color: '#2F434A', roughness: 0.78 })
    );
    mat.position.set(0, 0.086, 0);
    wrap.add(benchTop, mat);

    const rig = buildExperimentRig(expId);
    rig.group.position.set(0, 0.092, 0);
    wrap.add(rig.group);
    s.activeSimAnims = rig.anims || [];
    s.simClock = 0;

    s.turntable.add(wrap);
    s.currentModel = wrap;
    this.dragYaw = 0.28;
    s.turntable.rotation.y = this.dragYaw;

    s.camera.position.set(1.25, 1.05, 1.65);
    s.camera.lookAt(0, 0.34, 0);
  }

  destroy() {
    if (this.disposed) return;
    this.disposed = true;
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerUp);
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
    s.activeSimAnims = [];
    if (this.canvas.parentNode) {
      this.canvas.parentNode.removeChild(this.canvas);
    }
  }
}
