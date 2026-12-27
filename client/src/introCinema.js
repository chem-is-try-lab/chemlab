import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const ELEMENTS = [
  { sym: 'Au', num: '79', accent: '#E5B454' },
  { sym: 'Pt', num: '78', accent: '#94A3B8' },
  { sym: 'C', num: '6', accent: '#38BDF8' },
  { sym: 'H', num: '1', accent: '#F43F5E' },
  { sym: 'O', num: '8', accent: '#2DD4BF' },
  { sym: 'Na', num: '11', accent: '#A78BFA' },
  { sym: 'Cu', num: '29', accent: '#F59E0B' },
  { sym: 'Ag', num: '47', accent: '#CBD5E1' },
  { sym: 'Fe', num: '26', accent: '#FB923C' },
  { sym: 'Ne', num: '10', accent: '#22D3EE' },
  { sym: 'Cl', num: '17', accent: '#4ADE80' },
  { sym: 'K', num: '19', accent: '#C084FC' },
  { sym: 'Mg', num: '12', accent: '#60A5FA' },
  { sym: 'Ca', num: '20', accent: '#FBBF24' },
  { sym: 'Zn', num: '30', accent: '#93C5FD' },
  { sym: 'Br', num: '35', accent: '#F87171' },
  { sym: 'I', num: '53', accent: '#A855F7' },
  { sym: 'He', num: '2', accent: '#34D399' }
];

function easeOutCubic(t) {
  return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
}

function easeOutBack(t) {
  const x = Math.max(0, Math.min(1, t));
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function sampleLogoTargets(count = 116) {
  const off = document.createElement('canvas');
  off.width = 760;
  off.height = 300;
  const ctx = off.getContext('2d');
  if (!ctx) return [];
  ctx.clearRect(0, 0, off.width, off.height);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 102px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", sans-serif';
  ctx.fillText('STAR', off.width * 0.5, 92);
  ctx.font = '900 94px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", sans-serif';
  ctx.fillText('CHEMLAB', off.width * 0.5, 206);

  const img = ctx.getImageData(0, 0, off.width, off.height).data;
  const pts = [];
  const step = 7;
  for (let y = 0; y < off.height; y += step) {
    for (let x = 0; x < off.width; x += step) {
      if (img[(y * off.width + x) * 4 + 3] > 140) {
        pts.push({
          nx: (x - off.width * 0.5) / (off.width * 0.5),
          ny: (y - off.height * 0.5) / (off.height * 0.5)
        });
      }
    }
  }
  if (!pts.length) return [];
  const out = [];
  for (let i = 0; i < count; i++) {
    const idx = Math.floor((i * 197 + 31) % pts.length);
    out.push(pts[idx]);
  }
  return out;
}

function drawFourPointFlare(ctx, x, y, r, color, alpha = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4;
    const rad = i % 2 === 0 ? r : r * 0.22;
    const px = Math.cos(ang) * rad;
    const py = Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawElementPlaque(ctx, x, y, size, el, rot) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  const hs = size * 0.5;
  const rad = Math.max(3, size * 0.16);
  ctx.beginPath();
  ctx.roundRect(-hs, -hs, size, size, rad);
  ctx.fillStyle = 'rgba(13, 28, 36, 0.94)';
  ctx.fill();
  ctx.lineWidth = Math.max(1.2, size * 0.06);
  ctx.strokeStyle = el.accent;
  ctx.stroke();

  ctx.fillStyle = 'rgba(229, 180, 84, 0.9)';
  ctx.font = `700 ${Math.max(7, size * 0.22)}px -apple-system, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(el.num, -hs + size * 0.12, -hs + size * 0.10);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = `900 ${Math.max(10, size * 0.44)}px -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(el.sym, 0, size * 0.08);
  ctx.restore();
}

function drawBenzene(ctx, x, y, r, rot, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.4, r * 0.11);
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#F8FAFC';
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r, Math.sin(a) * r, Math.max(1.6, r * 0.13), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawVectorFlask(ctx, x, y, size, rot, liquidColor) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  const s = size;
  // Conical body
  ctx.beginPath();
  ctx.moveTo(-s * 0.16, -s * 0.52);
  ctx.lineTo(s * 0.16, -s * 0.52);
  ctx.lineTo(s * 0.16, -s * 0.22);
  ctx.lineTo(s * 0.48, s * 0.42);
  ctx.quadraticCurveTo(s * 0.50, s * 0.52, s * 0.36, s * 0.52);
  ctx.lineTo(-s * 0.36, s * 0.52);
  ctx.quadraticCurveTo(-s * 0.50, s * 0.52, -s * 0.48, s * 0.42);
  ctx.lineTo(-s * 0.16, -s * 0.22);
  ctx.closePath();
  ctx.fillStyle = 'rgba(210, 244, 255, 0.18)';
  ctx.fill();
  ctx.lineWidth = Math.max(1.3, s * 0.06);
  ctx.strokeStyle = 'rgba(226, 248, 255, 0.88)';
  ctx.stroke();

  // Luminous liquid inside
  ctx.beginPath();
  ctx.moveTo(-s * 0.27, s * 0.08);
  ctx.lineTo(s * 0.27, s * 0.08);
  ctx.lineTo(s * 0.43, s * 0.41);
  ctx.quadraticCurveTo(s * 0.44, s * 0.48, s * 0.33, s * 0.48);
  ctx.lineTo(-s * 0.33, s * 0.48);
  ctx.quadraticCurveTo(-s * 0.44, s * 0.48, -s * 0.43, s * 0.41);
  ctx.closePath();
  ctx.fillStyle = liquidColor;
  ctx.fill();
  ctx.restore();
}

function drawH2O(ctx, x, y, r, rot) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.85)';
  ctx.lineWidth = Math.max(1.4, r * 0.16);
  ctx.beginPath();
  ctx.moveTo(-r * 0.82, r * 0.55);
  ctx.lineTo(0, 0);
  ctx.lineTo(r * 0.82, r * 0.55);
  ctx.stroke();

  ctx.fillStyle = '#E11D48';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.46, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#F8FAFC';
  for (const hx of [-r * 0.82, r * 0.82]) {
    ctx.beginPath();
    ctx.arc(hx, r * 0.55, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawMonumentalTitle(ctx, cx, cy, scale, t, compact = false) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  const wBase = compact ? 310 : 460;
  // Twin precision champagne-gold orbital ellipses behind title
  if (!compact) {
    for (const [rx, ry, tilt, alpha] of [
      [wBase * 0.58, 128, -0.18, 0.45],
      [wBase * 0.49, 102, 0.22, 0.35]
    ]) {
      ctx.save();
      ctx.rotate(tilt + Math.sin(t * 1.1) * 0.03);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(229, 180, 84, ${alpha})`;
      ctx.lineWidth = 2.0;
      ctx.stroke();
      ctx.restore();
    }
  }

  // Brushed Gold "STAR"
  const starSize = compact ? 34 : 68;
  const chemSize = compact ? 31 : 62;
  const starY = compact ? -17 : -34;
  const chemY = compact ? 18 : 34;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // True 3D Extruded Beveled Metallic "STAR" (same design, deep 3D stack)
  const depthSteps = compact ? 5 : 9;
  ctx.font = `900 ${starSize}px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", sans-serif`;
  for (let d = depthSteps; d >= 1; d--) {
    const ox = d * (compact ? 0.55 : 0.9);
    const oy = d * (compact ? 0.95 : 1.55);
    ctx.lineWidth = compact ? 5 : 8;
    ctx.strokeStyle = d === depthSteps ? '#040C10' : '#4A2E08';
    ctx.strokeText('STAR', ox, starY + oy);
    ctx.fillStyle = d <= 2 ? '#8A5B14' : '#573609';
    ctx.fillText('STAR', ox, starY + oy);
  }
  // Crisp metallic bevel rim
  ctx.lineWidth = compact ? 2.5 : 4;
  ctx.strokeStyle = '#FFF9DB';
  ctx.strokeText('STAR', 0, starY);

  const goldGrad = ctx.createLinearGradient(0, starY - starSize * 0.5, 0, starY + starSize * 0.5);
  goldGrad.addColorStop(0, '#FFF8DC');
  goldGrad.addColorStop(0.32, '#F7D070');
  goldGrad.addColorStop(0.55, '#E5B454');
  goldGrad.addColorStop(1, '#9E6614');
  ctx.fillStyle = goldGrad;
  ctx.fillText('STAR', 0, starY);

  // True 3D Extruded Beveled Platinum-Teal "CHEMLAB"
  ctx.font = `900 ${chemSize}px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", sans-serif`;
  for (let d = depthSteps; d >= 1; d--) {
    const ox = d * (compact ? 0.55 : 0.9);
    const oy = d * (compact ? 0.95 : 1.55);
    ctx.lineWidth = compact ? 5 : 8;
    ctx.strokeStyle = d === depthSteps ? '#040C10' : '#0B363A';
    ctx.strokeText('CHEMLAB', ox, chemY + oy);
    ctx.fillStyle = d <= 2 ? '#0F766E' : '#0B4649';
    ctx.fillText('CHEMLAB', ox, chemY + oy);
  }
  ctx.lineWidth = compact ? 2.5 : 4;
  ctx.strokeStyle = '#E6FFFA';
  ctx.strokeText('CHEMLAB', 0, chemY);

  const platGrad = ctx.createLinearGradient(0, chemY - chemSize * 0.5, 0, chemY + chemSize * 0.5);
  platGrad.addColorStop(0, '#FFFFFF');
  platGrad.addColorStop(0.42, '#D9F5F0');
  platGrad.addColorStop(0.72, '#5EEAD4');
  platGrad.addColorStop(1, '#0D9488');
  ctx.fillStyle = platGrad;
  ctx.fillText('CHEMLAB', 0, chemY);

  // Side 4-point flares
  const flareOff = compact ? 82 : 148;
  const flareR = compact ? 11 : 22;
  drawFourPointFlare(ctx, -flareOff, starY, flareR, '#FDE047', 0.95);
  drawFourPointFlare(ctx, flareOff, starY, flareR, '#FDE047', 0.95);

  if (!compact) {
    ctx.fillStyle = 'rgba(216, 243, 238, 0.86)';
    ctx.font = '700 12px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('HKDSE CHEMISTRY · PERSONAL 3D LAB', 0, chemY + 52);
  }
  ctx.restore();
}

function makeOakFloorTextures() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d');
  const b = document.createElement('canvas');
  b.width = 1024;
  b.height = 1024;
  const bctx = b.getContext('2d');

  ctx.fillStyle = '#B77D49';
  ctx.fillRect(0, 0, 1024, 1024);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 1024, 1024);

  const tones = ['#C18752', '#B47945', '#C8905C', '#AD723E', '#BC824D'];
  const rows = 8;
  const rowH = 1024 / rows;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * 256;
    for (let col = -1; col < 3; col++) {
      const x = col * 512 + offset;
      const y = r * rowH;
      ctx.fillStyle = tones[(r * 3 + col + 4) % tones.length];
      ctx.fillRect(x + 2, y + 2, 508, rowH - 4);
      // Subtle wood grain lines
      ctx.strokeStyle = 'rgba(110, 62, 24, 0.14)';
      ctx.lineWidth = 1.5;
      for (let g = 0; g < 6; g++) {
        const gy = y + 12 + g * (rowH / 6.5);
        ctx.beginPath();
        ctx.moveTo(x + 6, gy);
        ctx.bezierCurveTo(x + 170, gy + ((g % 2) * 4 - 2), x + 340, gy - ((g % 2) * 4 - 2), x + 504, gy);
        ctx.stroke();
      }
      // Plank seams
      ctx.strokeStyle = 'rgba(84, 48, 20, 0.45)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 1, y + 1, 510, rowH - 2);
      bctx.strokeStyle = '#303030';
      bctx.lineWidth = 4;
      bctx.strokeRect(x + 1, y + 1, 510, rowH - 2);
    }
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(3, 3);
  const bumpMap = new T.CanvasTexture(b);
  bumpMap.wrapS = bumpMap.wrapT = T.RepeatWrapping;
  bumpMap.repeat.set(3, 3);
  return { map, bumpMap };
}

function makeRugTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);
  ctx.save();
  ctx.beginPath();
  ctx.arc(256, 256, 248, 0, Math.PI * 2);
  ctx.fillStyle = '#D9F2E8';
  ctx.fill();
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#7DC4AD';
  ctx.stroke();

  for (const [r, col, lw] of [
    [212, '#B6E6D5', 8],
    [164, '#F9F3E3', 6],
    [114, '#A8DFCC', 6]
  ]) {
    ctx.beginPath();
    ctx.arc(256, 256, r, 0, Math.PI * 2);
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
  ctx.restore();
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function makeChalkboardTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#16382E');
  g.addColorStop(1, '#102922');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 512);

  // Header
  ctx.fillStyle = '#FDE68A';
  ctx.font = '800 30px -apple-system, sans-serif';
  ctx.fillText('STAR CHEMLAB · HKDSE', 46, 68);

  // Equations
  ctx.fillStyle = '#ECFDF5';
  ctx.font = '700 34px -apple-system, sans-serif';
  ctx.fillText('HCl + NaOH  →  NaCl + H₂O', 46, 152);
  ctx.fillStyle = '#99F6E4';
  ctx.font = '600 26px -apple-system, sans-serif';
  ctx.fillText('ΔH° = −57.3 kJ mol⁻¹   |   pH = 7.00', 46, 206);

  // Colorful Mini Periodic Table Grid (bottom-left)
  const rowCols = ['#FB7185', '#FBBF24', '#34D399', '#38BDF8', '#A78BFA'];
  const labels = ['H', 'He', 'Li', 'Be', 'B', 'C', 'N', 'O', 'F', 'Ne', 'Na', 'Mg', 'Al', 'Si', 'P', 'S', 'Cl', 'Ar'];
  let idx = 0;
  for (let r = 0; r < 3; r++) {
    for (let col = 0; col < 6; col++) {
      const bx = 46 + col * 62;
      const by = 258 + r * 62;
      ctx.fillStyle = rowCols[(r + col) % rowCols.length];
      ctx.beginPath();
      ctx.roundRect(bx, by, 52, 52, 8);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.font = '800 22px -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labels[idx++ % labels.length], bx + 26, by + 27);
    }
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // Drawn Benzene Ring on right
  ctx.save();
  ctx.translate(820, 320);
  ctx.strokeStyle = '#FDE68A';
  ctx.lineWidth = 6;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const px = Math.cos(a) * 92;
    const py = Math.sin(a) * 92;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 52, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function makeWindowSkyTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#6BC0F7');
  g.addColorStop(0.65, '#BAE6FD');
  g.addColorStop(1, '#FFF3D6');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  // Soft sunlit clouds
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  for (const [cx, cy, r] of [
    [130, 175, 48],
    [175, 160, 58],
    [225, 178, 44],
    [355, 250, 42],
    [398, 240, 50],
    [438, 255, 38]
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function buildLabStage(container) {
  let renderer;
  let composer;
  let bloomPass;
  let scene;
  let camera;
  let pmrem;
  let envRT;
  let destroyed = false;
  const disposables = [];
  const animated = { protag: null, cheers: [], liquidGlow: null };

  const glCanvas = document.createElement('canvas');
  glCanvas.className = 'intro-cinema-canvas';
  container.appendChild(glCanvas);

  try {
    renderer = new T.WebGLRenderer({ canvas: glCanvas, antialias: true, powerPreference: 'high-performance' });
  } catch {
    glCanvas.remove();
    const fallback = document.createElement('img');
    fallback.className = 'intro-cinema-canvas';
    fallback.style.objectFit = 'cover';
    fallback.src = '/assets/previews/shot2_lab_still.png';
    container.appendChild(fallback);
    return {
      renderFrame() {},
      resize() {},
      destroy() {
        fallback.remove();
      }
    };
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.96;
  glCanvas.style.filter = 'contrast(1.06) saturate(1.16)';
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;

  scene = new T.Scene();
  scene.background = new T.Color('#CFE8FA');
  pmrem = new T.PMREMGenerator(renderer);
  envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.28;

  camera = new T.PerspectiveCamera(44, 1, 0.1, 45);
  camera.position.set(-1.35, 1.96, 5.75);
  camera.lookAt(0, 0.92, -0.35);

  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  // Shot 2: Solid crisp daylight colors with zero hazy bloom wash
  bloomPass = new UnrealBloomPass(new T.Vector2(800, 600), 0.0, 0.0, 1.0);
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());

  // Crisp Daylight Lighting Rig (solid contrast, zero washout)
  const hemi = new T.HemisphereLight('#D8EEFF', '#E8C49A', 0.56);
  scene.add(hemi);

  const sun = new T.DirectionalLight('#FFF1D0', 1.45);
  sun.position.set(-3.6, 4.5, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 0.5;
  sun.shadow.camera.far = 14;
  sun.shadow.camera.left = -3.8;
  sun.shadow.camera.right = 3.8;
  sun.shadow.camera.top = 3.8;
  sun.shadow.camera.bottom = -3.8;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);

  const lampPt = new T.PointLight('#FFD89B', 0.42, 5.5);
  lampPt.position.set(1.6, 1.85, -1.2);
  scene.add(lampPt);

  const flaskPt = new T.PointLight('#34D399', 0.10, 2.2);
  flaskPt.position.set(0.0, 0.88, 0.22);
  scene.add(flaskPt);

  // High-Res Textured Floor, Rug, Walls, Window & Chalkboard
  const addBox = (w, h, d, color, rough, metal, x, y, z, shadow = true) => {
    const geo = new T.BoxGeometry(w, h, d);
    const mat = new T.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
    const mesh = new T.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    mesh.castShadow = shadow;
    scene.add(mesh);
    disposables.push(geo, mat);
    return mesh;
  };

  const { map: oakMap, bumpMap: oakBump } = makeOakFloorTextures();
  const floorGeo = new T.PlaneGeometry(12, 10);
  const floorMat = new T.MeshStandardMaterial({
    map: oakMap,
    bumpMap: oakBump,
    bumpScale: 0.015,
    roughness: 0.46,
    metalness: 0.02
  });
  const floorMesh = new T.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);
  disposables.push(oakMap, oakBump, floorGeo, floorMat);

  // Soft Woven Mint Round Rug
  const rugTex = makeRugTexture();
  const rugGeo = new T.CircleGeometry(1.55, 48);
  const rugMat = new T.MeshStandardMaterial({ map: rugTex, transparent: true, roughness: 0.92, depthWrite: false });
  const rugMesh = new T.Mesh(rugGeo, rugMat);
  rugMesh.rotation.x = -Math.PI / 2;
  rugMesh.position.set(0, 0.005, 0.08);
  rugMesh.receiveShadow = true;
  scene.add(rugMesh);
  disposables.push(rugTex, rugGeo, rugMat);

  // Warm Cream Plaster Walls + Sage-Mint Wainscoting + Oak Dado & Baseboard
  addBox(12, 5.0, 0.1, '#F2EBDC', 0.90, 0.0, 0, 2.5, -2.35, false);
  addBox(0.1, 5.0, 10, '#F2EBDC', 0.90, 0.0, -3.15, 2.5, 0, false);
  addBox(12, 0.94, 0.12, '#6EA898', 0.72, 0.0, 0, 0.47, -2.31, false);
  addBox(0.12, 0.94, 10, '#6EA898', 0.72, 0.0, -3.11, 0.47, 0, false);
  addBox(12, 0.07, 0.15, '#B67B48', 0.45, 0.05, 0, 0.95, -2.29, false);
  addBox(0.15, 0.07, 10, '#B67B48', 0.45, 0.05, -3.09, 0.95, 0, false);
  addBox(12, 0.12, 0.14, '#A86E3E', 0.48, 0.04, 0, 0.06, -2.29, false);

  // Recessed Multi-Pane Sunlit Window on Left Wall
  addBox(0.14, 1.52, 1.72, '#9E6637', 0.46, 0.04, -3.08, 1.74, -0.35, false);
  const winTex = makeWindowSkyTexture();
  const winPaneGeo = new T.PlaneGeometry(1.52, 1.32);
  const winPaneMat = new T.MeshBasicMaterial({ map: winTex });
  const winPane = new T.Mesh(winPaneGeo, winPaneMat);
  winPane.position.set(-2.99, 1.74, -0.35);
  winPane.rotation.y = Math.PI / 2;
  scene.add(winPane);
  disposables.push(winTex, winPaneGeo, winPaneMat);
  // Window mullions
  addBox(0.04, 1.34, 0.04, '#F8F4EA', 0.5, 0, -2.98, 1.74, -0.35, false);
  addBox(0.04, 0.04, 1.54, '#F8F4EA', 0.5, 0, -2.98, 1.74, -0.35, false);

  // 3 Diagonal Volumetric Morning Sunbeam Planes
  for (const [bx, bz, rotY] of [
    [-1.75, -0.45, 0.15],
    [-1.55, -0.10, 0.10],
    [-1.65, 0.25, 0.05]
  ]) {
    const beamGeo = new T.PlaneGeometry(2.8, 1.45);
    const beamMat = new T.MeshBasicMaterial({
      color: '#FFF0C8',
      transparent: true,
      opacity: 0.028,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide
    });
    const beam = new T.Mesh(beamGeo, beamMat);
    beam.position.set(bx, 1.25, bz);
    beam.rotation.set(0, rotY, -0.56);
    scene.add(beam);
    disposables.push(beamGeo, beamMat);
  }

  // Framed Chalkboard with Periodic Table & Chemistry Equations
  addBox(2.34, 1.12, 0.08, '#A66E3E', 0.45, 0.05, -0.15, 1.68, -2.28, false);
  const cbTex = makeChalkboardTexture();
  const cbGeo = new T.PlaneGeometry(2.16, 0.96);
  const cbMat = new T.MeshStandardMaterial({ map: cbTex, roughness: 0.78, metalness: 0.0 });
  const cbMesh = new T.Mesh(cbGeo, cbMat);
  cbMesh.position.set(-0.15, 1.68, -2.235);
  scene.add(cbMesh);
  disposables.push(cbTex, cbGeo, cbMat);

  const loader = new GLTFLoader();
  const upgradeGlb = (root, { liquidHex = '#10B981', primaryHex = null, accentHex = null } = {}) => {
    root.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      const mat = obj.material;
      if (!mat) return;
      const cloned = mat.clone();
      disposables.push(obj.geometry, cloned);
      const n = (cloned.name || '').toLowerCase();
      if (n.includes('glass')) {
        obj.material = new T.MeshPhysicalMaterial({
          color: '#F6FCFF',
          roughness: 0.04,
          metalness: 0.0,
          transmission: 0.88,
          transparent: true,
          opacity: 0.55,
          ior: 1.46
        });
        disposables.push(obj.material);
      } else {
        if (n.includes('liq_sky')) {
          cloned.color.set('#0EA5E9');
          cloned.emissive?.set('#38BDF8');
          cloned.emissiveIntensity = 0.65;
        } else if (n.includes('liq_coral')) {
          cloned.color.set('#F43F5E');
          cloned.emissive?.set('#FB7185');
          cloned.emissiveIntensity = 0.65;
        } else if (n.includes('liquid')) {
          cloned.color.set(liquidHex);
          cloned.emissive?.set(liquidHex);
          cloned.emissiveIntensity = 0.75;
        } else if (primaryHex && n.includes('mat_primary')) {
          cloned.color.set(primaryHex);
        } else if (accentHex && n.includes('mat_accent')) {
          cloned.color.set(accentHex);
        }
        obj.material = cloned;
      }
    });
  };

  const loadAsset = (file) =>
    new Promise((resolve) => {
      loader.load(
        `/assets/models/${file}`,
        (gltf) => {
          if (destroyed) return resolve(null);
          resolve(gltf.scene);
        },
        undefined,
        () => resolve(null)
      );
    });

  const loadHost = (pos, scaleVal, rotY, hairStyle, coatStyle, hairHex, accentHex) =>
    loadAsset('host.glb').then((root) => {
      if (!root || destroyed) return null;
      root.position.set(...pos);
      root.scale.setScalar(scaleVal);
      root.rotation.y = rotY;
      root.traverse((obj) => {
        if (obj.name.startsWith('HairStyle_')) obj.visible = obj.name === hairStyle;
        if (obj.name.startsWith('CoatStyle_')) obj.visible = obj.name === coatStyle;
        if (obj.isMesh && obj.material) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          const m = obj.material.clone();
          disposables.push(obj.geometry, m);
          const mn = (m.name || '').toLowerCase();
          if (mn.includes('mat_hair')) m.color.set(hairHex);
          else if (mn.includes('mat_tie') || mn.includes('mat_sweater') || mn.includes('mat_accent')) m.color.set(accentHex);
          else if (mn.includes('mat_primary')) m.color.set('#FFFFFF');
          obj.material = m;
        }
      });
      scene.add(root);
      return {
        root,
        baseY: pos[1],
        armL: root.getObjectByName('ArmLPivot'),
        armR: root.getObjectByName('ArmRPivot'),
        handR: root.getObjectByName('Socket_HandR')
      };
    });

  Promise.all([
    loadAsset('bench.glb'),
    loadAsset('glass_crystal_set.glb'),
    loadAsset('beakers.glb'),
    loadAsset('glass_gold_burette.glb'),
    loadAsset('cupboard.glb'),
    loadAsset('decor_neon_dna.glb'),
    loadAsset('decor_terrarium.glb'),
    loadAsset('decor_arch_lamp.glb'),
    loadAsset('decor_library.glb'),
    loadHost([0.04, 0, -0.18], 0.96, 0.0, 'HairStyle_wavy', 'CoatStyle_ribbon', '#5A3620', '#10B981'),
    loadHost([-1.32, 0, -1.30], 0.90, 0.32, 'HairStyle_pigtails', 'CoatStyle_cardigan', '#6E3A24', '#F43F5E'),
    loadHost([-0.48, 0, -1.56], 0.90, 0.12, 'HairStyle_ponytail', 'CoatStyle_blazer', '#1E293B', '#0EA5E9'),
    loadHost([0.62, 0, -1.52], 0.90, -0.16, 'HairStyle_bun', 'CoatStyle_classic', '#B87333', '#8B5CF6'),
    loadHost([1.18, 0, -1.18], 0.90, -0.34, 'HairStyle_bob', 'CoatStyle_ribbon', '#3B2820', '#F59E0B')
  ]).then(([bench, crystal, beakers, burette, cupboard, dna, terrarium, archLamp, library, protag, c1, c2, c3, c4]) => {
    if (destroyed) return;
    if (protag?.handR) {
      const vGeo = new T.CylinderGeometry(0.022, 0.022, 0.11, 14);
      const vMat = new T.MeshPhysicalMaterial({
        color: '#10B981',
        emissive: '#34D399',
        emissiveIntensity: 0.95,
        roughness: 0.06,
        transparent: true,
        opacity: 0.90
      });
      const vial = new T.Mesh(vGeo, vMat);
      vial.position.set(0, 0.03, 0);
      protag.handR.add(vial);
      disposables.push(vGeo, vMat);
    }
    if (bench) {
      bench.position.set(0, 0, 0.22);
      bench.scale.setScalar(0.80);
      upgradeGlb(bench, { liquidHex: '#10B981', primaryHex: '#7D4E2A', accentHex: '#1F2E32' });
      scene.add(bench);
    }
    if (crystal) {
      crystal.position.set(0, 0.63, 0.20);
      crystal.scale.setScalar(0.74);
      upgradeGlb(crystal, { liquidHex: '#10B981', primaryHex: '#1A242B', accentHex: '#14B8A6' });
      scene.add(crystal);
    }
    if (beakers) {
      beakers.position.set(-0.42, 0.63, 0.24);
      beakers.scale.setScalar(0.48);
      upgradeGlb(beakers, { liquidHex: '#F59E0B', primaryHex: '#6E4224', accentHex: '#E5B454' });
      scene.add(beakers);
    }
    if (burette) {
      burette.position.set(0.42, 0.63, 0.24);
      burette.scale.setScalar(0.54);
      upgradeGlb(burette, { liquidHex: '#0EA5E9', primaryHex: '#C99A42', accentHex: '#38BDF8' });
      scene.add(burette);
    }
    if (cupboard) {
      cupboard.position.set(-1.95, 0, -1.65);
      cupboard.rotation.y = 0.38;
      upgradeGlb(cupboard, { liquidHex: '#10B981', primaryHex: '#6E4224', accentHex: '#264640' });
      scene.add(cupboard);
    }
    if (dna) {
      dna.position.set(2.25, 0, -1.72);
      dna.rotation.y = -0.35;
      upgradeGlb(dna, { liquidHex: '#38BDF8', primaryHex: '#1E293B', accentHex: '#2DD4BF' });
      scene.add(dna);
    }
    if (terrarium) {
      terrarium.position.set(2.18, 0, -0.78);
      upgradeGlb(terrarium, { liquidHex: '#34D399', primaryHex: '#7D4E2A', accentHex: '#34D399' });
      scene.add(terrarium);
    }
    if (archLamp) {
      archLamp.position.set(2.55, 0, -1.12);
      archLamp.rotation.y = -0.7;
      upgradeGlb(archLamp, { liquidHex: '#FDE68A', primaryHex: '#C99A42', accentHex: '#FFF3C4' });
      scene.add(archLamp);
    }
    if (library) {
      library.position.set(-2.45, 0, -0.85);
      library.rotation.y = 1.1;
      upgradeGlb(library, { liquidHex: '#38BDF8', primaryHex: '#8C582D', accentHex: '#264640' });
      scene.add(library);
    }
    animated.protag = protag;
    animated.cheers = [c1, c2, c3, c4].filter(Boolean);
  });

  const resize = (w, h) => {
    if (!w || !h || destroyed) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    bloomPass.resolution.set(w, h);
  };

  const renderFrame = (t) => {
    if (destroyed) return;
    camera.position.x = -1.05 + Math.sin(t * 0.34) * 0.42;
    camera.position.y = 1.96 + Math.sin(t * 0.65) * 0.04;
    camera.position.z = 5.75 + Math.cos(t * 0.34) * 0.18;
    camera.lookAt(0, 0.92, -0.35);

    if (animated.protag) {
      const p = animated.protag;
      p.root.position.y = p.baseY + Math.abs(Math.sin(t * 3.4)) * 0.028;
      if (p.armR) p.armR.rotation.x = -0.92 + Math.sin(t * 4.0) * 0.18;
      if (p.armL) p.armL.rotation.z = -1.65 + Math.cos(t * 3.4) * 0.22;
    }
    animated.cheers.forEach((ch, idx) => {
      const ph = idx * 1.4;
      ch.root.position.y = ch.baseY + Math.max(0, Math.sin(t * 4.2 + ph)) * 0.095;
      const w = Math.sin(t * 4.8 + ph) * 0.26;
      if (ch.armL) ch.armL.rotation.z = -2.25 + w;
      if (ch.armR) ch.armR.rotation.z = 2.25 - w;
    });

    composer.render();
  };

  const destroy = () => {
    destroyed = true;
    for (const d of disposables) {
      try {
        d.dispose?.();
      } catch {}
    }
    composer?.dispose?.();
    envRT?.dispose?.();
    pmrem?.dispose?.();
    renderer.dispose();
    glCanvas.remove();
  };

  return { renderFrame, resize, destroy };
}

export function mountStarIntroCinema(container, { skipIntro = false, onTitleReady } = {}) {
  const stage = document.createElement('div');
  stage.className = 'intro-cinema-stage';
  container.appendChild(stage);

  const labStage = buildLabStage(stage);

  const fxCanvas = document.createElement('canvas');
  fxCanvas.className = 'intro-cinema-canvas';
  stage.appendChild(fxCanvas);
  const ctx = fxCanvas.getContext('2d');

  // Build 216 3D-projected swarming symbols targeting exact STAR CHEMLAB letter strokes
  const targets = sampleLogoTargets(216);
  const liquidColors = ['#34D399', '#FBBF24', '#38BDF8', '#FB7185'];
  const particles = targets.map((pt, i) => {
    const ang = (i / Math.max(1, targets.length)) * Math.PI * 6;
    const rad = 1.45 + (i % 5) * 0.28;
    const isHero = i % 4 === 0;
    const oa = (i / Math.max(1, targets.length)) * Math.PI * 2;
    return {
      kind: i % 4, // 0: Element Plaque, 1: Flask, 2: Benzene, 3: H2O / Flare
      el: ELEMENTS[i % ELEMENTS.length],
      liq: liquidColors[i % liquidColors.length],
      sx: Math.cos(ang) * rad,
      sy: Math.sin(ang) * rad * 0.85,
      sz: 0.2 + (i % 6) * 0.35,
      tx: pt.nx,
      ty: pt.ny,
      ox: Math.cos(oa) * 1.15,
      oy: Math.sin(oa) * 0.72,
      isHero,
      phase: i * 0.43
    };
  });

  // Act 2 rising bubbles & sunlit golden motes
  const labFx = Array.from({ length: 30 }, (_, i) => ({
    x: 0.38 + ((i * 37) % 24) / 100,
    y: 0.50 + ((i * 19) % 28) / 100,
    vy: 0.0018 + (i % 5) * 0.0005,
    r: 2.2 + (i % 4) * 1.2,
    isStar: i % 3 === 0,
    phase: i * 0.7
  }));

  let mode = skipIntro ? 'title' : 'act1';
  let loginMode = false;
  let act1Start = performance.now();
  let titleNotified = skipIntro;
  let rafId = 0;
  let destroyed = false;

  const syncSize = () => {
    const w = stage.clientWidth || window.innerWidth;
    const h = stage.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (fxCanvas.width !== Math.round(w * dpr) || fxCanvas.height !== Math.round(h * dpr)) {
      fxCanvas.width = Math.round(w * dpr);
      fxCanvas.height = Math.round(h * dpr);
    }
    labStage.resize(w, h);
  };
  syncSize();
  window.addEventListener('resize', syncSize);

  const renderAct1 = (elapsed, w, h) => {
    // Architectural obsidian-teal backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#040B10');
    bg.addColorStop(0.55, '#0B212C');
    bg.addColorStop(1, '#113442');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle sweeping volumetric gold-cyan light shafts
    ctx.save();
    const beam = ctx.createLinearGradient(0, 0, w * 0.85, h * 0.9);
    beam.addColorStop(0, 'rgba(229, 180, 84, 0.14)');
    beam.addColorStop(0.5, 'rgba(45, 212, 191, 0.08)');
    beam.addColorStop(1, 'rgba(4, 11, 16, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w * 0.42, 0);
    ctx.lineTo(w, h * 0.72);
    ctx.lineTo(w * 0.18, h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    const cx = w * 0.5;
    const cy = h * 0.48;
    const logoW = Math.min(w * 0.78, 540);
    const logoH = logoW * 0.40;
    const isNarrow = w < 520;
    const titleScale = isNarrow ? Math.min(1, w / 430) : 1.08;

    // 1. Swarming 3D-projected symbols converging into STAR CHEMLAB strokes (0..1.48s)
    const assembleT = easeOutCubic(elapsed / 1.42);
    const burstT = Math.max(0, (elapsed - 1.42) / 0.45);

    for (const p of particles) {
      let px;
      let py;
      let sc = 1;
      let alpha = 1;

      if (elapsed <= 1.42) {
        const arc = Math.sin(assembleT * Math.PI) * 38;
        px = cx + (p.sx * w * 0.55) * (1 - assembleT) + (p.tx * logoW * 0.5) * assembleT;
        py = cy + (p.sy * h * 0.55) * (1 - assembleT) + (p.ty * logoH * 0.5) * assembleT - arc;
        sc = 0.65 + 0.45 * assembleT;
      } else if (p.isHero) {
        const bu = easeOutCubic(Math.min(1, burstT));
        const orbitSpd = (elapsed - 1.42) * 0.9;
        const ox = p.ox * Math.min(w * 0.44, 340) + Math.cos(orbitSpd + p.phase) * 14;
        const oy = p.oy * Math.min(h * 0.34, 210) + Math.sin(orbitSpd + p.phase) * 14;
        px = cx + (p.tx * logoW * 0.5) * (1 - bu) + ox * bu;
        py = cy + (p.ty * logoH * 0.5) * (1 - bu) + oy * bu;
        sc = 0.95 + 0.2 * bu;
      } else {
        const fade = Math.max(0, 1 - burstT * 1.4);
        if (fade <= 0.02) continue;
        px = cx + p.tx * logoW * 0.5 * (1 + burstT * 0.22);
        py = cy + p.ty * logoH * 0.5 * (1 + burstT * 0.22);
        alpha = fade;
        sc = 0.85 * (1 - burstT * 0.4);
      }

      ctx.save();
      ctx.globalAlpha = alpha;
      const sz = (isNarrow ? 18 : 24) * sc;
      const rot = (1 - assembleT) * p.phase + Math.sin(elapsed * 2 + p.phase) * 0.22;
      if (p.kind === 0) drawElementPlaque(ctx, px, py, sz, p.el, rot);
      else if (p.kind === 1) drawVectorFlask(ctx, px, py, sz * 1.05, rot, p.liq);
      else if (p.kind === 2) drawBenzene(ctx, px, py, sz * 0.48, rot, '#E5B454');
      else if (p.phase % 2 > 1) drawH2O(ctx, px, py, sz * 0.42, rot);
      else drawFourPointFlare(ctx, px, py, sz * 0.52, '#FDE047', alpha);
      ctx.restore();
    }

    // 2. Forging shockwave ring & monumental metallic STAR CHEMLAB reveal (t >= 1.25s)
    if (elapsed >= 1.25) {
      const pop = easeOutBack((elapsed - 1.25) / 0.42);
      drawMonumentalTitle(ctx, cx, cy, titleScale * pop, elapsed, false);
    }

    if (elapsed >= 1.42 && elapsed <= 2.15) {
      const ringU = (elapsed - 1.42) / 0.73;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, 40 + ringU * Math.min(w, h) * 0.46, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(253, 224, 71, ${(1 - ringU) * 0.65})`;
      ctx.lineWidth = 3.5 * (1 - ringU);
      ctx.stroke();
      ctx.restore();
    }

    // Smooth cinema cross-dissolve into live 3D lab at 2.15s..2.50s
    if (elapsed >= 2.15) {
      const fadeOut = easeOutCubic((elapsed - 2.15) / 0.35);
      ctx.globalAlpha = 1 - fadeOut;
    }
  };

  const renderAct2Overlay = (t, w, h) => {
    // Rising luminous bubbles & golden 4-point star sparkles above center flask
    for (const b of labFx) {
      b.y -= b.vy;
      if (b.y < 0.24) b.y = 0.68;
      const bx = (b.x + Math.sin(t * 1.4 + b.phase) * 0.02) * w;
      const by = b.y * h;
      const alpha = 0.45 + 0.35 * Math.sin(t * 3 + b.phase);
      if (b.isStar) {
        drawFourPointFlare(ctx, bx, by, b.r * 1.9, '#FDE047', alpha);
      } else {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(bx, by, b.r, 0, Math.PI * 2);
        ctx.fillStyle = '#6EE7B7';
        ctx.fill();
        ctx.restore();
      }
    }

    // Reuse the exact Act 1 STAR CHEMLAB monumental title at top when on Title Screen
    if (!loginMode) {
      const crestY = w < 520 ? 112 : 108;
      const crestScale = w < 520 ? 0.56 : 0.68;
      drawMonumentalTitle(ctx, w * 0.5, crestY, crestScale, t, false);
    }
  };

  const tick = (now) => {
    if (destroyed) return;
    syncSize();
    const w = stage.clientWidth || window.innerWidth;
    const h = stage.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const t = now * 0.001;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, w, h);

    if (mode === 'act1') {
      const elapsed = (now - act1Start) * 0.001;
      if (elapsed >= 2.15) {
        labStage.renderFrame(t);
      }
      renderAct1(elapsed, w, h);
      if (elapsed >= 2.50) {
        mode = 'title';
        if (!titleNotified) {
          titleNotified = true;
          onTitleReady?.();
        }
      }
    } else {
      labStage.renderFrame(t);
      renderAct2Overlay(t, w, h);
    }

    rafId = requestAnimationFrame(tick);
  };

  rafId = requestAnimationFrame(tick);

  return {
    showLoginMode(active) {
      loginMode = Boolean(active);
    },
    skipToTitle() {
      mode = 'title';
      if (!titleNotified) {
        titleNotified = true;
        onTitleReady?.();
      }
    },
    replay() {
      mode = 'act1';
      loginMode = false;
      titleNotified = false;
      act1Start = performance.now();
    },
    destroy() {
      destroyed = true;
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', syncSize);
      labStage.destroy();
      stage.remove();
    }
  };
}
