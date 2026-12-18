import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { model } from '../models.js';

const THEMES = {
  default: { wall: '#FFFFFF', floor: '#FFFFFF', trim: '#C68F60', plinth: '#7A4C2E', wood: '#D69F68' },
  t1_1: { wall: '#EEF5EA', floor: '#F6E6CF', trim: '#8DAE8A', plinth: '#637D60', wood: '#A2BD9D' },
  t2_1: { wall: '#E5F3F7', floor: '#F0DEC8', trim: '#6D9BB0', plinth: '#4A6E80', wood: '#87B0C2' },
  t3_1: { wall: '#586791', floor: '#B28B79', trim: '#B3A2D4', plinth: '#453B5C', wood: '#9989BD' }
};

const STUDIO_GRADIENTS = {
  morning: ['#B8DFFA', '#FBF0D9', '#F4DFC0'],
  dusk: ['#C5B8E2', '#F9C9A4', '#EDB58E'],
  night: ['#1E2B4E', '#31406E', '#252E4F']
};

const WINDOW_SKY_PALETTES = {
  morning: ['#7EC8F8', '#FFF4DA'],
  dusk: ['#8EA2D8', '#FFC499'],
  night: ['#1B284D', '#374F85']
};

const LED_COVE_COLORS = {
  morning: '#FFE6A8',
  dusk: '#FFD4A3',
  night: '#75F2DD'
};

const DEFAULT_CAM_POS = new T.Vector3(11.5, 13.5, 11.5);
const DEFAULT_TARGET = new T.Vector3(0, 0.42, 0);

function disposeInstanceMaterials(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const mat of [o.material].flat()) {
      mat?.dispose?.();
    }
  });
}

function createWoodFloorTextures(size = 2048, anisotropy = 4) {
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  // Rich honey-oak plank base (stays warm and inviting under both sun and shade)
  ctx.fillStyle = '#DFBA89';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#d8d8d8';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#c4c4c4';
  rCtx.fillRect(0, 0, size, size);

  const rows = 10;
  const plankH = size / rows;
  const tones = ['#E2BE8E', '#D9B17E', '#E8C99B', '#D4A874', '#DFBA89'];
  let seed = 4219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let row = 0; row < rows; row++) {
    const y0 = row * plankH;
    const cols = 4;
    const offset = ((row % 3) * 0.27) * (size / cols);
    for (let col = -1; col <= cols; col++) {
      const x0 = col * (size / cols) + offset;
      const w = size / cols;
      const tone = tones[(row * 5 + col + 10) % tones.length];
      ctx.fillStyle = tone;
      ctx.fillRect(x0, y0, w, plankH);

      const rShade = Math.round(180 + rand() * 34);
      rCtx.fillStyle = `rgb(${rShade},${rShade},${rShade})`;
      rCtx.fillRect(x0, y0, w, plankH);

      // Warm oak wood grain streaks inside each plank
      for (let g = 0; g < 22; g++) {
        const gy = y0 + rand() * plankH;
        const gh = Math.max(1, (size / 1024) * (1.2 + rand() * 2.4));
        const alpha = 0.045 + rand() * 0.055;
        ctx.fillStyle = rand() > 0.40 ? `rgba(136, 86, 46, ${alpha})` : `rgba(255, 240, 212, ${alpha})`;
        ctx.fillRect(x0, gy, w, gh);
        bCtx.fillStyle = `rgba(148, 148, 148, ${alpha * 1.15})`;
        bCtx.fillRect(x0, gy, w, gh);
      }

      // Vertical butt seam between planks
      const seamW = Math.max(2, size / 512);
      ctx.fillStyle = 'rgba(116, 74, 42, 0.40)';
      ctx.fillRect(x0, y0, seamW, plankH);
      bCtx.fillStyle = '#505050';
      bCtx.fillRect(x0, y0, seamW, plankH);
      rCtx.fillStyle = '#ebebeb';
      rCtx.fillRect(x0, y0, seamW, plankH);
    }

    // Horizontal plank seam
    const hSeam = Math.max(2, size / 420);
    ctx.fillStyle = 'rgba(116, 74, 42, 0.44)';
    ctx.fillRect(0, y0, size, hSeam);
    bCtx.fillStyle = '#484848';
    bCtx.fillRect(0, y0, size, hSeam);
    rCtx.fillStyle = '#eeeeee';
    rCtx.fillRect(0, y0, size, hSeam);
  }

  const map = new T.CanvasTexture(albedoCanvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = anisotropy;

  const bumpMap = new T.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = T.NoColorSpace;
  bumpMap.anisotropy = anisotropy;

  const roughnessMap = new T.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = T.NoColorSpace;
  roughnessMap.anisotropy = anisotropy;

  return { map, bumpMap, roughnessMap };
}

function createWallPlasterTexture(size = 1024) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#F7EEDD';
  ctx.fillRect(0, 0, size, size);

  let seed = 8831;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 3 + rand() * 14;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(232, 214, 184, 0.09)' : 'rgba(255, 250, 240, 0.11)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function createRugTexture(size = 512) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;
  const R = size * 0.48;

  ctx.fillStyle = '#7DC2AA';
  ctx.fillRect(0, 0, size, size);

  const ring = (rad, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  };
  ring(R * 0.99, '#7DC2AA');
  ring(R * 0.87, '#9ED4BF');
  ring(R * 0.78, '#FBF2DF');
  ring(R * 0.71, '#C4E5D6');

  // Woven stitch ring
  ctx.strokeStyle = '#6FB29A';
  ctx.lineWidth = 4;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.82, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Subtle knit grain
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 2;
  for (let y = 0; y < size; y += 8) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function createPeriodicTableTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#FCF7EC';
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle poster margin
  ctx.strokeStyle = '#D9C8AE';
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, 988, 476);

  ctx.fillStyle = '#4B3A2C';
  ctx.font = 'bold 34px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PERIODIC TABLE OF THE ELEMENTS', 512, 66);

  const cols = 18;
  const cellW = 48;
  const cellH = 44;
  const gap = 4;
  const startX = (1024 - (cols * (cellW + gap) - gap)) / 2;
  const startY = 92;

  const symbols = [
    ['H', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', 'He'],
    ['Li', 'Be', '', '', '', '', '', '', '', '', '', '', 'B', 'C', 'N', 'O', 'F', 'Ne'],
    ['Na', 'Mg', '', '', '', '', '', '', '', '', '', '', 'Al', 'Si', 'P', 'S', 'Cl', 'Ar'],
    ['K', 'Ca', 'Sc', 'Ti', 'V', 'Cr', 'Mn', 'Fe', 'Co', 'Ni', 'Cu', 'Zn', 'Ga', 'Ge', 'As', 'Se', 'Br', 'Kr'],
    ['Rb', 'Sr', 'Y', 'Zr', 'Nb', 'Mo', 'Tc', 'Ru', 'Rh', 'Pd', 'Ag', 'Cd', 'In', 'Sn', 'Sb', 'Te', 'I', 'Xe'],
    ['Cs', 'Ba', 'La', 'Hf', 'Ta', 'W', 'Re', 'Os', 'Ir', 'Pt', 'Au', 'Hg', 'Tl', 'Pb', 'Bi', 'Po', 'At', 'Rn'],
    ['Fr', 'Ra', 'Ac', 'Rf', 'Db', 'Sg', 'Bh', 'Hs', 'Mt', 'Ds', 'Rg', 'Cn', 'Nh', 'Fl', 'Mc', 'Lv', 'Ts', 'Og']
  ];

  const colorFor = (r, col) => {
    if (r === 0 && col === 0) return '#7BCEAE';
    if (col === 17) return '#B8ACE2';
    if (col === 0) return '#F39A82';
    if (col === 1) return '#F4C56F';
    if (col >= 2 && col <= 11) return '#88C5E0';
    if (col === 16) return '#F6B1C3';
    if (col >= 12 && r < col - 10) return '#7BCEAE';
    return '#A6D8B8';
  };

  for (let r = 0; r < symbols.length; r++) {
    for (let col = 0; col < cols; col++) {
      const sym = symbols[r][col];
      if (!sym) continue;
      const x = startX + col * (cellW + gap);
      const y = startY + r * (cellH + gap);
      ctx.fillStyle = colorFor(r, col);
      ctx.fillRect(x, y, cellW, cellH);
      ctx.strokeStyle = 'rgba(75, 58, 44, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, cellW, cellH);

      ctx.fillStyle = '#332920';
      ctx.font = 'bold 17px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(sym, x + cellW / 2, y + 29);
    }
  }

  const tex = new T.CanvasTexture(c);
  tex.flipY = false;
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function createCorkBoardTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#C99A6B';
  ctx.fillRect(0, 0, 512, 512);
  let seed = 701;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 3200; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(130, 82, 42, 0.14)' : 'rgba(245, 214, 174, 0.14)';
    ctx.fillRect(rand() * 512, rand() * 512, 3, 3);
  }

  const note = (x, y, w, h, rot, bg, title, line) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = 'rgba(60, 35, 15, 0.18)';
    ctx.fillRect(4, 6, w, h);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#E09F3E';
    ctx.beginPath();
    ctx.arc(w / 2, 14, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3B2F26';
    ctx.font = 'bold 20px -apple-system, sans-serif';
    ctx.fillText(title, 14, 48);
    ctx.font = '16px -apple-system, sans-serif';
    ctx.fillText(line, 14, 78);
    ctx.restore();
  };

  note(36, 42, 196, 152, -0.05, '#FFF2B2', 'DSE CHEM', 'Cu2+ Blue-Green');
  note(268, 48, 200, 144, 0.06, '#CBEFE0', 'Safety First', 'Wear Goggles!');
  note(52, 240, 184, 172, 0.04, '#FCD5CE', 'Titration', '25.0 mL Endpoint');
  note(264, 248, 198, 168, -0.04, '#D6ECFA', 'Molarity', 'M = n / V');

  const tex = new T.CanvasTexture(c);
  tex.flipY = false;
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function createSunbeamTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 256, 256);
  g.addColorStop(0.0, 'rgba(255, 243, 204, 0.72)');
  g.addColorStop(0.5, 'rgba(255, 238, 192, 0.34)');
  g.addColorStop(1.0, 'rgba(255, 236, 185, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  const fade = ctx.createLinearGradient(0, 0, 0, 256);
  fade.addColorStop(0, 'rgba(0,0,0,1)');
  fade.addColorStop(0.18, 'rgba(0,0,0,0)');
  fade.addColorStop(0.82, 'rgba(0,0,0,0)');
  fade.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function createMoteSpriteTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255, 248, 214, 1.0)');
  g.addColorStop(0.45, 'rgba(255, 236, 178, 0.55)');
  g.addColorStop(1, 'rgba(255, 236, 178, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

export class LabRoom {
  constructor(canvas, lightingConfig, { onViewChanged } = {}) {
    this.canvas = canvas;
    this.lightingConfig = lightingConfig;
    this.onViewChanged = onViewChanged || null;
    this.scene = new T.Scene();
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
    const isMobile = /iPhone|iPad|Android/i.test(navigator.userAgent);
    this.isMobile = isMobile;

    this.camera = new T.OrthographicCamera(-6, 6, 6, -6, 0.1, 80);
    this.camera.position.copy(DEFAULT_CAM_POS);
    this.camera.lookAt(DEFAULT_TARGET);

    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;

    // Subtle studio reflection environment for warm glossy ceramics, brass, glass & liquids
    this.pmrem = new T.PMREMGenerator(this.renderer);
    this.envRT = this.pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.40;

    // Studio background & window sky canvas textures
    this.bgCanvas = document.createElement('canvas');
    this.bgCanvas.width = 512;
    this.bgCanvas.height = 512;
    this.bgTex = new T.CanvasTexture(this.bgCanvas);
    this.bgTex.colorSpace = T.SRGBColorSpace;
    this.scene.background = this.bgTex;

    this.winSkyCanvas = document.createElement('canvas');
    this.winSkyCanvas.width = 256;
    this.winSkyCanvas.height = 256;
    this.winSkyTex = new T.CanvasTexture(this.winSkyCanvas);
    this.winSkyTex.colorSpace = T.SRGBColorSpace;

    // High-resolution procedural textures for floor, walls, rug & boards
    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy?.() || 4);
    this.woodFloorTex = createWoodFloorTextures(isMobile ? 1024 : 2048, maxAniso);
    this.wallPlasterTex = createWallPlasterTexture(isMobile ? 512 : 1024);
    this.rugTex = createRugTexture(512);
    this.ptBoardTex = createPeriodicTableTexture();
    this.corkBoardTex = createCorkBoardTexture();

    // 3-Layer Cinematic Lighting Rig
    this.hemi = new T.HemisphereLight('#D8ECFF', '#F0D7B8', 1.05);
    this.scene.add(this.hemi);

    this.dir = new T.DirectionalLight('#FFF1D6', 2.4);
    this.dir.position.set(-8.4, 9.2, 1.9);
    this.dir.target.position.set(0.5, 0.2, 0.2);
    this.scene.add(this.dir.target);
    this.dir.castShadow = true;
    this.dir.shadow.mapSize.set(2048, 2048);
    this.dir.shadow.camera.near = 1.5;
    this.dir.shadow.camera.far = 24;
    this.dir.shadow.camera.left = -6.0;
    this.dir.shadow.camera.right = 6.0;
    this.dir.shadow.camera.top = 6.0;
    this.dir.shadow.camera.bottom = -6.0;
    this.dir.shadow.bias = -0.0005;
    this.dir.shadow.normalBias = 0.02;
    this.dir.shadow.radius = 2.5;
    this.scene.add(this.dir);

    // Warm interior wall bounce light so back & left cream walls remain luminous cream
    this.rim = new T.DirectionalLight('#FFE4BD', 0.62);
    this.rim.position.set(7.5, 6.5, 6.0);
    this.scene.add(this.rim);

    this.localLight = new T.PointLight('#73ffe2', 1.1, 2.5);
    this.localLight.position.set(0, 1.2, 0);
    this.localLight.visible = false;
    this.scene.add(this.localLight);

    this.flameLight = new T.PointLight('#38B6FF', 0, 3.2);
    this.flameLight.visible = false;
    this.scene.add(this.flameLight);
    this.flameResetTimer = 0;

    // Room shell + sunbeam + drifting dust motes
    this.roomGroup = new T.Group();
    this.scene.add(this.roomGroup);
    this.floorHitPlane = new T.Plane(new T.Vector3(0, 1, 0), 0);
    this.shellMaterials = { wall: [], floor: [], trim: [], plinth: [], wood: [], sky: [], led: [] };
    this._buildFallbackShell();

    this.sunbeamGroup = this._buildSunbeams();
    this.scene.add(this.sunbeamGroup);

    this.dustMotes = this._buildDustMotes();
    this.scene.add(this.dustMotes.points);

    this.furnitureGroup = new T.Group();
    this.scene.add(this.furnitureGroup);

    this.bubbleGroup = new T.Group();
    this.scene.add(this.bubbleGroup);
    this.bubbles = [];

    this.previewGroup = new T.Group();
    this.scene.add(this.previewGroup);

    this.burstGroup = new T.Group();
    this.scene.add(this.burstGroup);
    this.burstParticles = [];

    this.gridOverlay = this._buildGridLines();
    this.gridOverlay.visible = false;
    this.scene.add(this.gridOverlay);

    // Tightly framed, locked-in OrbitControls around the diorama island
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.target.copy(DEFAULT_TARGET);
    this.controls.minZoom = 0.98;
    this.controls.maxZoom = 2.0;
    this.controls.minPolarAngle = Math.PI * 0.24;
    this.controls.maxPolarAngle = Math.PI * 0.36;
    this.controls.minAzimuthAngle = Math.PI * 0.14;
    this.controls.maxAzimuthAngle = Math.PI * 0.36;
    this.controls.enablePan = true;
    this.controls.screenSpacePanning = true;
    this.controls.update();

    this.zoom = 1;
    this.controls.addEventListener('change', () => {
      this._clampTarget();
      this.zoom = this.camera.zoom;
      this.onViewChanged?.(this.isViewModified());
    });

    // Subtle Selective Bloom (UnrealBloomPass, toggleable for older iPads)
    const savedBloom = typeof localStorage !== 'undefined' ? localStorage.getItem('chemlab_bloom') : null;
    this.bloomEnabled = savedBloom === '1' ? true : savedBloom === '0' ? false : !isMobile && !this.reducedMotion;
    const w = this.canvas.clientWidth || window.innerWidth || 1280;
    const h = this.canvas.clientHeight || window.innerHeight || 800;
    this.composer = new EffectComposer(this.renderer);
    this.composer.setPixelRatio(this.pixelRatio);
    this.composer.setSize(w, h);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new T.Vector2(w, h), 0.11, 0.32, 0.94);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.placedEntries = [];
    this.showAll = false;
    this.selectedTile = null;
    this.actors = [];
    this.animClock = 0;
    this.currentTheme = null;
    this.lightMode = 'morning';
    this.lightTransition = null;
    this.currentBgColors = STUDIO_GRADIENTS.morning.map((c) => new T.Color(c));
    this.currentSkyColors = WINDOW_SKY_PALETTES.morning.map((c) => new T.Color(c));
    this.applyLightingMode('morning', true);

    this.raycaster = new T.Raycaster();
    this.camForward = new T.Vector3();
    this.camera.getWorldDirection(this.camForward);

    this.resize();
  }

  _clampTarget() {
    if (!this.controls) return;
    const t = this.controls.target;
    t.x = Math.max(-0.9, Math.min(0.9, t.x));
    t.y = Math.max(0.2, Math.min(0.85, t.y));
    t.z = Math.max(-0.9, Math.min(0.9, t.z));
  }

  isViewModified() {
    if (!this.controls) return false;
    const zoomDiff = Math.abs(this.camera.zoom - 1) > 0.04;
    const targetDiff = this.controls.target.distanceTo(DEFAULT_TARGET) > 0.06;
    const angleDiff = this.camera.position.distanceTo(DEFAULT_CAM_POS) > 0.35;
    return zoomDiff || targetDiff || angleDiff;
  }

  setBloomEnabled(enabled) {
    this.bloomEnabled = Boolean(enabled);
    try {
      localStorage.setItem('chemlab_bloom', this.bloomEnabled ? '1' : '0');
    } catch {}
    return this.bloomEnabled;
  }

  _drawGradientBg(topCol, midCol, botCol) {
    const ctx = this.bgCanvas.getContext('2d');
    const h = this.bgCanvas.height;
    const w = this.bgCanvas.width;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0.0, '#' + topCol.getHexString());
    g.addColorStop(0.48, '#' + midCol.getHexString());
    g.addColorStop(1.0, '#' + botCol.getHexString());
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Warm sunlit halo behind floating diorama
    const rg = ctx.createRadialGradient(w * 0.48, h * 0.47, w * 0.05, w * 0.48, h * 0.47, w * 0.62);
    rg.addColorStop(0, 'rgba(255, 249, 232, 0.38)');
    rg.addColorStop(1, 'rgba(255, 249, 232, 0.0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);

    this.bgTex.needsUpdate = true;
  }

  _drawWindowSky(topCol, botCol, mode = 'morning') {
    const ctx = this.winSkyCanvas.getContext('2d');
    const w = this.winSkyCanvas.width;
    const h = this.winSkyCanvas.height;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#' + topCol.getHexString());
    g.addColorStop(1, '#' + botCol.getHexString());
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    if (mode === 'night') {
      ctx.fillStyle = 'rgba(255, 246, 210, 0.85)';
      for (const [sx, sy, sr] of [[42, 46, 2.4], [148, 66, 3.0], [88, 128, 2.0], [198, 102, 2.4], [118, 38, 2.6]]) {
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Soft painted storybook clouds
      ctx.fillStyle = mode === 'dusk' ? 'rgba(255, 232, 210, 0.55)' : 'rgba(255, 255, 255, 0.72)';
      for (const [cx, cy, r] of [[68, 96, 26], [96, 90, 32], [126, 98, 24], [182, 136, 24], [208, 130, 30], [232, 138, 22]]) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    this.winSkyTex.needsUpdate = true;
  }

  _buildSunbeams() {
    const group = new T.Group();
    const tex = createSunbeamTexture();
    this.sunbeamMat = new T.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.22,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide
    });

    const floorPatch = new T.Mesh(new T.PlaneGeometry(4.6, 3.1), this.sunbeamMat);
    floorPatch.rotation.x = -Math.PI / 2;
    floorPatch.rotation.z = -0.18;
    floorPatch.position.set(-1.30, 0.014, 0.25);

    const rayPlane = new T.Mesh(new T.PlaneGeometry(4.2, 1.65), this.sunbeamMat);
    rayPlane.position.set(-2.30, 1.08, 0.15);
    rayPlane.rotation.y = Math.PI * 0.08;
    rayPlane.rotation.z = -0.56;

    group.add(floorPatch, rayPlane);
    return group;
  }

  _buildDustMotes() {
    const count = 36;
    const positions = new Float32Array(count * 3);
    const meta = [];
    for (let i = 0; i < count; i++) {
      const bx = -3.4 + Math.random() * 3.8;
      const by = 0.45 + Math.random() * 1.8;
      const bz = -1.5 + Math.random() * 3.0;
      positions[i * 3] = bx;
      positions[i * 3 + 1] = by;
      positions[i * 3 + 2] = bz;
      meta.push({ bx, by, bz, phase: Math.random() * Math.PI * 2, speed: 0.35 + Math.random() * 0.45 });
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(positions, 3));
    const mat = new T.PointsMaterial({
      map: createMoteSpriteTexture(),
      size: 0.095,
      transparent: true,
      opacity: 0.48,
      blending: T.AdditiveBlending,
      depthWrite: false,
      color: '#FFF4D0'
    });
    const points = new T.Points(geo, mat);
    points.visible = !this.reducedMotion;
    return { points, geo, mat, meta };
  }

  _rebuildBeakerBubbles() {
    while (this.bubbleGroup.children.length > 0) {
      const c = this.bubbleGroup.children.pop();
      c.geometry?.dispose?.();
      c.material?.dispose?.();
    }
    this.bubbles = [];
    if (this.reducedMotion) return;

    const bubbleGeo = new T.SphereGeometry(0.022, 8, 6);
    const colors = ['#73ffe2', '#fcd34d', '#7dd3fc', '#fda4af'];
    for (const entry of this.placedEntries) {
      if (entry.item.item_id !== 'bench' && entry.item.item_id !== 'titrate') continue;
      const flaskBase = entry.root.position.clone().add(new T.Vector3(-0.46, 0.92, 0.02));
      for (let i = 0; i < 8; i++) {
        const mat = new T.MeshBasicMaterial({
          color: colors[i % colors.length],
          transparent: true,
          opacity: 0.72
        });
        const mesh = new T.Mesh(bubbleGeo, mat);
        const phase = (i / 8) + Math.random() * 0.25;
        mesh.position.set(
          flaskBase.x + (Math.random() - 0.5) * 0.22,
          flaskBase.y,
          flaskBase.z + (Math.random() - 0.5) * 0.16
        );
        this.bubbleGroup.add(mesh);
        this.bubbles.push({
          mesh,
          mat,
          ox: mesh.position.x,
          oy: flaskBase.y,
          oz: mesh.position.z,
          t: phase % 1,
          speed: 0.35 + Math.random() * 0.25
        });
      }
    }
  }

  _registerShellMaterials(root) {
    this.shellMaterials = { wall: [], floor: [], trim: [], plinth: [], wood: [], sky: [], led: [] };
    const shadowCastNames = new Set([
      'LeftWall', 'WindowSill', 'WindowHead', 'WindowTransom',
      'CeilingBeamMain', 'CeilingFrieze', 'SillPot', 'SillFlask1', 'SillFlask2', 'FallbackWallX'
    ]);

    root.traverse((o) => {
      if (!o.isMesh) return;
      o.receiveShadow = true;
      o.castShadow = shadowCastNames.has(o.name) || o.name.startsWith('WindowMullion') || o.name.startsWith('BeamRafter');

      for (const mat of [o.material].flat()) {
        if (mat.name === 'mat_wall') {
          this.shellMaterials.wall.push(mat);
          mat.map = this.wallPlasterTex;
          if (mat.aoMap) mat.aoMapIntensity = 0.56;
          mat.roughness = 0.86;
          mat.needsUpdate = true;
        } else if (mat.name === 'mat_floor') {
          this.shellMaterials.floor.push(mat);
          mat.map = this.woodFloorTex.map;
          mat.bumpMap = this.woodFloorTex.bumpMap;
          mat.bumpScale = 0.016;
          mat.roughnessMap = this.woodFloorTex.roughnessMap;
          mat.roughness = 0.75;
          if (mat.aoMap) mat.aoMapIntensity = 0.72;
          mat.needsUpdate = true;
        } else if (mat.name === 'mat_rug') {
          mat.map = this.rugTex;
          mat.color.set('#ffffff');
          mat.roughness = 0.94;
          if (mat.aoMap) mat.aoMapIntensity = 0.35;
          mat.needsUpdate = true;
        } else if (mat.name === 'mat_pt_board') {
          mat.map = this.ptBoardTex;
          mat.color.set('#ffffff');
          mat.roughness = 0.72;
          if (mat.aoMap) mat.aoMapIntensity = 0.35;
          mat.needsUpdate = true;
        } else if (mat.name === 'mat_cork_board') {
          mat.map = this.corkBoardTex;
          mat.color.set('#ffffff');
          mat.roughness = 0.86;
          if (mat.aoMap) mat.aoMapIntensity = 0.35;
          mat.needsUpdate = true;
        } else if (mat.name === 'mat_trim') {
          this.shellMaterials.trim.push(mat);
          if (mat.aoMap) mat.aoMapIntensity = 0.75;
        } else if (mat.name === 'mat_plinth') {
          this.shellMaterials.plinth.push(mat);
          if (mat.aoMap) mat.aoMapIntensity = 0.75;
        } else if (mat.name === 'mat_wood') {
          this.shellMaterials.wood.push(mat);
          if (mat.aoMap) mat.aoMapIntensity = 0.75;
        } else if (mat.name === 'mat_window_sky') {
          this.shellMaterials.sky.push(mat);
          mat.map = this.winSkyTex;
          mat.emissiveMap = this.winSkyTex;
          mat.needsUpdate = true;
        } else if (mat.name === 'mat_led') {
          this.shellMaterials.led.push(mat);
        }
      }
    });
  }

  _buildFallbackShell() {
    const plinthMat = new T.MeshStandardMaterial({ color: THEMES.default.plinth, roughness: 0.74 });
    plinthMat.name = 'mat_plinth';
    const floorMat = new T.MeshStandardMaterial({ color: THEMES.default.floor, roughness: 0.75 });
    floorMat.name = 'mat_floor';
    const wallMat = new T.MeshStandardMaterial({ color: THEMES.default.wall, roughness: 0.86 });
    wallMat.name = 'mat_wall';
    const trimMat = new T.MeshStandardMaterial({ color: THEMES.default.trim, roughness: 0.68 });
    trimMat.name = 'mat_trim';

    const plinth = new T.Mesh(new T.BoxGeometry(8.56, 0.52, 8.56), plinthMat);
    plinth.position.set(0, -0.30, 0);
    const floor = new T.Mesh(new T.BoxGeometry(8.04, 0.04, 8.04), floorMat);
    floor.position.set(0, -0.02, 0);
    const wallZ = new T.Mesh(new T.BoxGeometry(8.5, 3.16, 0.26), wallMat);
    wallZ.position.set(-0.12, 1.58, -4.14);
    const wallX = new T.Mesh(new T.BoxGeometry(0.26, 3.16, 8.28), wallMat);
    wallX.name = 'FallbackWallX';
    wallX.position.set(-4.14, 1.58, -0.01);
    const skirtZ = new T.Mesh(new T.BoxGeometry(8.26, 0.18, 0.06), trimMat);
    skirtZ.position.set(-0.12, 0.09, -3.99);
    const skirtX = new T.Mesh(new T.BoxGeometry(0.06, 0.18, 8.26), trimMat);
    skirtX.position.set(-3.99, 0.09, -0.12);

    this.roomGroup.add(plinth, floor, wallZ, wallX, skirtZ, skirtX);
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
      pts.push(new T.Vector3(i, 0.018, -4), new T.Vector3(i, 0.018, 4));
      pts.push(new T.Vector3(-4, 0.018, i), new T.Vector3(4, 0.018, i));
    }
    const geo = new T.BufferGeometry().setFromPoints(pts);
    return new T.LineSegments(geo, new T.LineBasicMaterial({ color: '#2c8a72', transparent: true, opacity: 0.45 }));
  }

  setTheme(themeVariant) {
    this.currentTheme = themeVariant || 'default';
    const pal = THEMES[this.currentTheme] || THEMES.default;
    for (const m of this.shellMaterials.wall) m.color.set(pal.wall);
    for (const m of this.shellMaterials.floor) m.color.set(pal.floor);
    for (const m of this.shellMaterials.trim) m.color.set(pal.trim);
    for (const m of this.shellMaterials.plinth) m.color.set(pal.plinth);
    for (const m of this.shellMaterials.wood) m.color.set(pal.wood);
  }

  applyLightingMode(mode, instant = false) {
    const cfg = this.lightingConfig?.[mode];
    if (!cfg) return;
    this.lightMode = mode;
    const [sky, ground, hemiInt, keyColor, keyInt, localColor, exposure] = cfg;
    const bgHexes = STUDIO_GRADIENTS[mode] || STUDIO_GRADIENTS.morning;
    const winHexes = WINDOW_SKY_PALETTES[mode] || WINDOW_SKY_PALETTES.morning;
    const ledColor = new T.Color(LED_COVE_COLORS[mode] || LED_COVE_COLORS.morning);
    const beamOpacity = mode === 'morning' ? 0.22 : mode === 'dusk' ? 0.15 : 0.0;

    const target = {
      sky: new T.Color(sky),
      ground: new T.Color(ground),
      hemiInt,
      keyColor: new T.Color(keyColor),
      keyInt,
      localColor: new T.Color(localColor),
      exposure,
      bgColors: bgHexes.map((c) => new T.Color(c)),
      skyColors: winHexes.map((c) => new T.Color(c)),
      ledColor,
      beamOpacity
    };

    if (this.dustMotes) {
      this.dustMotes.points.visible = !this.reducedMotion && mode !== 'night';
    }

    if (instant) {
      this.currentBgColors = target.bgColors.map((c) => c.clone());
      this.currentSkyColors = target.skyColors.map((c) => c.clone());
      this._drawGradientBg(...this.currentBgColors);
      this._drawWindowSky(this.currentSkyColors[0], this.currentSkyColors[1], mode);
      this.hemi.color.copy(target.sky);
      this.hemi.groundColor.copy(target.ground);
      this.hemi.intensity = target.hemiInt;
      this.dir.color.copy(target.keyColor);
      this.dir.intensity = target.keyInt;
      this.localLight.color.copy(target.localColor);
      this.renderer.toneMappingExposure = target.exposure;
      if (this.sunbeamMat) {
        this.sunbeamMat.opacity = beamOpacity;
        this.sunbeamGroup.visible = beamOpacity > 0.01;
      }
      for (const m of this.shellMaterials.sky) {
        m.color.set('#ffffff');
        m.emissive?.set('#ffffff');
        m.emissiveIntensity = mode === 'night' ? 0.52 : 0.78;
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
        sky: this.hemi.color.clone(),
        ground: this.hemi.groundColor.clone(),
        hemiInt: this.hemi.intensity,
        keyColor: this.dir.color.clone(),
        keyInt: this.dir.intensity,
        localColor: this.localLight.color.clone(),
        exposure: this.renderer.toneMappingExposure,
        bgColors: this.currentBgColors.map((c) => c.clone()),
        skyColors: this.currentSkyColors.map((c) => c.clone()),
        ledColor: (this.shellMaterials.led[0]?.color || ledColor).clone(),
        beamOpacity: this.sunbeamMat?.opacity ?? 0.22
      },
      to: target
    };
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(w, h, false);
    this.composer?.setPixelRatio(this.pixelRatio);
    this.composer?.setSize(w, h);
    this.bloomPass?.setSize(w, h);

    // Tightly fit the full handcrafted diorama plinth inside the viewport
    const corners = [];
    for (const x of [-4.34, 4.34]) {
      for (const y of [-0.58, 3.24]) {
        for (const z of [-4.34, 4.34]) {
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
    const aspect = w / Math.max(1, h);
    const pad = aspect < 0.7 ? 1.08 : 1.02;
    const spanX = (maxX - minX) * pad;
    const spanY = (maxY - minY) * pad;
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
    this.controls?.update();
  }

  setZoom(nextZoom) {
    this.zoom = Math.max(0.98, Math.min(2.0, nextZoom));
    this.camera.zoom = this.zoom;
    this.camera.updateProjectionMatrix();
    this.controls?.update();
    this.onViewChanged?.(this.isViewModified());
    return this.zoom;
  }

  resetView() {
    this.zoom = 1;
    this.camera.position.copy(DEFAULT_CAM_POS);
    this.camera.zoom = 1;
    this.camera.updateProjectionMatrix();
    if (this.controls) {
      this.controls.target.copy(DEFAULT_TARGET);
      this.controls.update();
    }
    this.onViewChanged?.(false);
    return 1;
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

    this._rebuildBeakerBubbles();
    this._updateNearestGlowLight();
  }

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
    if (this.controls) {
      this.controls.enableRotate = !enabled;
      this.controls.enablePan = !enabled;
    }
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
        mat.opacity = 0.65;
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
      this.hemi.color.copy(tr.from.sky).lerp(tr.to.sky, s);
      this.hemi.groundColor.copy(tr.from.ground).lerp(tr.to.ground, s);
      this.hemi.intensity = tr.from.hemiInt + (tr.to.hemiInt - tr.from.hemiInt) * s;
      this.dir.color.copy(tr.from.keyColor).lerp(tr.to.keyColor, s);
      this.dir.intensity = tr.from.keyInt + (tr.to.keyInt - tr.from.keyInt) * s;
      this.localLight.color.copy(tr.from.localColor).lerp(tr.to.localColor, s);
      this.renderer.toneMappingExposure = tr.from.exposure + (tr.to.exposure - tr.from.exposure) * s;

      for (let i = 0; i < 3; i++) {
        this.currentBgColors[i].copy(tr.from.bgColors[i]).lerp(tr.to.bgColors[i], s);
      }
      this._drawGradientBg(...this.currentBgColors);

      for (let i = 0; i < 2; i++) {
        this.currentSkyColors[i].copy(tr.from.skyColors[i]).lerp(tr.to.skyColors[i], s);
      }
      this._drawWindowSky(this.currentSkyColors[0], this.currentSkyColors[1], t > 0.5 ? this.lightMode : 'morning');

      if (this.sunbeamMat) {
        const op = tr.from.beamOpacity + (tr.to.beamOpacity - tr.from.beamOpacity) * s;
        this.sunbeamMat.opacity = op;
        this.sunbeamGroup.visible = op > 0.01;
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

      // Ambient drifting sunbeam dust motes
      if (this.dustMotes && this.dustMotes.points.visible) {
        const attr = this.dustMotes.geo.getAttribute('position');
        for (let i = 0; i < this.dustMotes.meta.length; i++) {
          const m = this.dustMotes.meta[i];
          const t = this.animClock * m.speed + m.phase;
          attr.setXYZ(
            i,
            m.bx + Math.sin(t * 0.7) * 0.14,
            m.by + Math.cos(t * 0.9) * 0.10,
            m.bz + Math.sin(t * 0.6 + 1.2) * 0.12
          );
        }
        attr.needsUpdate = true;
      }

      // Rising reagent bubbles above active flasks
      for (const b of this.bubbles) {
        b.t = (b.t + dt * b.speed) % 1;
        b.mesh.position.set(
          b.ox + Math.sin(b.t * Math.PI * 3) * 0.025,
          b.oy + b.t * 0.34,
          b.oz
        );
        b.mat.opacity = Math.sin(b.t * Math.PI) * 0.72;
        b.mesh.scale.setScalar(0.6 + 0.5 * Math.sin(b.t * Math.PI));
      }

      // Springy hover bounce on Decor placement preview
      if (this.previewGroup.children.length > 0) {
        const pulse = 1 + 0.025 * Math.sin(this.animClock * 5.2);
        this.previewGroup.children.forEach((child, idx) => {
          if (idx === 1) child.scale.setScalar(pulse);
        });
      }

      for (let i = 0; i < this.placedEntries.length; i++) {
        const entry = this.placedEntries[i];
        for (const m of entry.meshes) {
          if (this.flameResetTimer > 0 && m.mesh === entry.flameMesh) continue;
          if (m.origEmissive > 0.2) {
            m.mat.emissiveIntensity = m.origEmissive * (1 + 0.14 * Math.sin(this.animClock * 2.2 + i));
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

    this.controls?.update();
    this._clampTarget();
    this._updateOcclusionFading(dt);

    if (this.bloomEnabled && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  _updateOcclusionFading(dt) {
    this.camera.getWorldDirection(this.camForward);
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
