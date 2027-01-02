import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { model, setGlassQuality } from '../models.js';
import { CinematicLabController } from './cinematic.js';
import { BenchSimulationManager } from './benchSim.js';
import { CupboardDisplayManager } from './cupboardDisplay.js';
import { attachWallItemArt, updateWallArtAnimations } from './wallArt.js';
import { buildModernBenchOrStool } from './benchesStools.js';
import {
  SHOP_SPECIAL_FINISHES_BY_ID,
  getRoomDimensions,
  resolveFloorFinish,
  resolveRugFinish,
  resolveWallFinish
} from '../../config/gameRules.js';

const THEMES = {
  default: { wall: '#FFFFFF', floor: '#FFFFFF', trim: '#9E683B', plinth: '#522E1A', wood: '#B07744' },
  t1_1: { wall: '#EEF5EA', floor: '#F6E6CF', trim: '#789E75', plinth: '#4D694A', wood: '#89AB84' },
  t2_1: { wall: '#E5F3F7', floor: '#F0DEC8', trim: '#56859C', plinth: '#395A6B', wood: '#709DB2' },
  t3_1: { wall: '#46547C', floor: '#9E7664', trim: '#9E8DC2', plinth: '#352C4A', wood: '#8373A8' }
};

function styleCupboardShowcase(obj, variantId = 'cupboard_1') {
  if (!obj) return;
  obj.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m) continue;
      if (m.name === 'mat_glass' || /glass|pane|window/i.test(o.name) || (/door/i.test(o.name) && o.position.y > 0.65)) {
        m.transparent = true;
        m.opacity = 0.22;
        m.depthWrite = false;
        m.roughness = 0.08;
        m.needsUpdate = true;
      }
    }
  });
  if (variantId === 'cupboard_2' || variantId === 'cupboard_3' || variantId === 'cupboard_5') {
    const tint = variantId === 'cupboard_3' ? '#38bdf8' : variantId === 'cupboard_2' ? '#e2e8f0' : '#f8fafc';
    const frameColor = variantId === 'cupboard_3' ? '#334155' : variantId === 'cupboard_2' ? '#475569' : '#78350f';
    const glassMat = new T.MeshPhysicalMaterial({
      color: tint,
      transparent: true,
      opacity: 0.10,
      roughness: 0.08,
      metalness: 0.05,
      depthWrite: false
    });
    const frameMat = new T.MeshStandardMaterial({ color: frameColor, roughness: 0.42, metalness: 0.35 });
    for (const side of [-1, 1]) {
      const pane = new T.Mesh(new T.BoxGeometry(0.74, 1.06, 0.015), glassMat);
      pane.position.set(side * 0.40, 1.24, 0.265);
      const handle = new T.Mesh(new T.BoxGeometry(0.025, 0.14, 0.03), frameMat);
      handle.position.set(side * 0.08, 1.22, 0.28);
      const mullion = new T.Mesh(new T.BoxGeometry(0.76, 0.026, 0.022), frameMat);
      mullion.position.set(side * 0.40, 1.24, 0.268);
      obj.add(pane, handle, mullion);
    }
  }
}

const STUDIO_GRADIENTS = {
  morning: ['#263040', '#1E2634', '#161C27'],
  dusk: ['#263040', '#1E2634', '#161C27'],
  night: ['#263040', '#1E2634', '#161C27']
};

const WINDOW_SKY_PALETTES = {
  morning: ['#74BFF2', '#FFF4DA'],
  dusk: ['#74BFF2', '#FFF4DA'],
  night: ['#74BFF2', '#FFF4DA']
};

const LED_COVE_COLORS = {
  morning: '#FFE2A4',
  dusk: '#FFE2A4',
  night: '#FFE2A4'
};

const DEFAULT_CAM_POS = new T.Vector3(0.0, 2.55, 11.6);
const DEFAULT_TARGET = new T.Vector3(0.0, 1.32, -0.35);
const DEFAULT_CAM_DIST = DEFAULT_CAM_POS.distanceTo(DEFAULT_TARGET);
const STARTER_STYLE_IDS = [
  'classic', 'greenhouse', 'cleanroom', 'apothecary', 'observatory', 'marine', 'gold_vault', 'copper_earth', 'school_lab',
  'nordic_glass', 'kyoto_zen', 'cyber_quantum', 'art_deco', 'steampunk_brass', 'crystal_cavern', 'paris_atelier', 'aurora_ice'
];
const STYLE_TRIM_PALETTES = {
  classic: { trim: '#7A4520', wood: '#9C6234', plinth: '#422616' },
  greenhouse: { trim: '#4CA868', wood: '#7BC98E', plinth: '#2F6B43' },
  cleanroom: { trim: '#94A3B8', wood: '#F1F5F9', plinth: '#64748B' },
  apothecary: { trim: '#5E2918', wood: '#8C3E27', plinth: '#2B130B' },
  observatory: { trim: '#4F46E5', wood: '#312E81', plinth: '#1E1B4B' },
  marine: { trim: '#0284C7', wood: '#0E7490', plinth: '#164E63' },
  gold_vault: { trim: '#F59E0B', wood: '#1B4332', plinth: '#0F291E' },
  copper_earth: { trim: '#C8734A', wood: '#475569', plinth: '#1E293B' },
  school_lab: { trim: '#267F68', wood: '#C58D56', plinth: '#4A3525' },
  nordic_glass: { trim: '#64748B', wood: '#94A3B8', plinth: '#334155' },
  kyoto_zen: { trim: '#EC4899', wood: '#D6CBB8', plinth: '#9D174D' },
  cyber_quantum: { trim: '#06B6D4', wood: '#1E293B', plinth: '#090D16' },
  art_deco: { trim: '#FBBF24', wood: '#7F1D1D', plinth: '#450A0A' },
  steampunk_brass: { trim: '#D97706', wood: '#593425', plinth: '#3A2117' },
  crystal_cavern: { trim: '#A855F7', wood: '#3B4268', plinth: '#1E1B4B' },
  paris_atelier: { trim: '#3B82F6', wood: '#E2DACB', plinth: '#1D4ED8' },
  aurora_ice: { trim: '#22D3EE', wood: '#CFFAFE', plinth: '#155E75' }
};
const ZERO_MAT = new T.Matrix4().makeScale(0, 0, 0);
const tmpObj = new T.Object3D();
const tmpCol = new T.Color();

const SURFACE_HEIGHTS = {
  bench: 0.80,
  bench_extra: 0.80,
  bench_compact_island: 0.81,
  bench_modern_glass: 0.81,
  bench_pro_executive: 0.82,
  furniture_computer_desk: 0.79,
  furniture_display_stage: 0.34,
  titrate: 0.21,
  f09: 0.82,
  sink: 0.83,
  shelf: 1.57,
  cabinet: 1.61,
  cupboard: 1.48,
  hood: 0.92,
  f08: 1.48,
  display_cabinet: 1.56,
  side_table: 0.68,
  coffee_table: 0.46,
  wall_bookcase: 1.52,
  corner_console: 0.84,
  windowsill: 1.24
};

const WALL_SLOT_TRANSFORMS = {
  back_left: [-3.15, 1.35, -4.89, 0],
  back_right: [4.10, 1.35, -4.89, 0],
  left_front: [-4.89, 1.35, 3.55, Math.PI / 2]
};

function disposeInstanceMaterials(root) {
  root.traverse((o) => {
    if (!o.isMesh || o.userData?.isContactShadow) return;
    for (const mat of [o.material].flat()) {
      mat?.dispose?.();
    }
  });
}

function hexToRgb(hex) {
  const clean = String(hex || '#D4C4AA').replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16) || 0;
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbToHex(r, g, b) {
  const cl = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${cl(r)}${cl(g)}${cl(b)}`;
}

function mixHex(a, b, t) {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  return rgbToHex(ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t);
}

function adjustHex(hex, factor) {
  const [r, g, b] = hexToRgb(hex);
  if (factor >= 0) {
    return rgbToHex(r + (255 - r) * factor, g + (255 - g) * factor, b + (255 - b) * factor);
  }
  const f = 1 + factor;
  return rgbToHex(r * f, g * f, b * f);
}

function createWoodFloorTextures(baseHex = '#9D683A', size = 2048, anisotropy = 4) {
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

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#dcdcdc';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#bcbcbc';
  rCtx.fillRect(0, 0, size, size);

  const rows = 24;
  const plankH = size / rows;
  const tones = [
    adjustHex(baseHex, 0.04),
    adjustHex(baseHex, -0.06),
    adjustHex(baseHex, 0.10),
    adjustHex(baseHex, -0.12),
    baseHex
  ];
  const seamRgb = hexToRgb(adjustHex(baseHex, -0.45));
  const darkStreakRgb = hexToRgb(adjustHex(baseHex, -0.28));
  let seed = 4219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let row = 0; row < rows; row++) {
    const y0 = row * plankH;
    const cols = 5;
    const offset = ((row % 3) * 0.31) * (size / cols);
    for (let col = -1; col <= cols; col++) {
      const x0 = col * (size / cols) + offset;
      const w = size / cols;
      const tone = tones[(row * 5 + col + 10) % tones.length];
      ctx.fillStyle = tone;
      ctx.fillRect(x0, y0, w, plankH);

      const rShade = Math.round(174 + rand() * 22);
      rCtx.fillStyle = `rgb(${rShade},${rShade},${rShade})`;
      rCtx.fillRect(x0, y0, w, plankH);

      // Clean lengthwise wood grain streaks without noisy speckle
      for (let g = 0; g < 6; g++) {
        const gy = y0 + (g + 0.5) * (plankH / 6);
        const gh = Math.max(1, (size / 1024) * 1.1);
        const alpha = 0.022 + rand() * 0.016;
        ctx.fillStyle = rand() > 0.45
          ? `rgba(${darkStreakRgb[0]}, ${darkStreakRgb[1]}, ${darkStreakRgb[2]}, ${alpha})`
          : `rgba(255, 244, 224, ${alpha})`;
        ctx.fillRect(x0, gy, w, gh);
        bCtx.fillStyle = `rgba(182, 182, 182, ${alpha * 1.25})`;
        bCtx.fillRect(x0, gy, w, gh);
      }

      const seamW = Math.max(2, size / 680);
      ctx.fillStyle = `rgba(${seamRgb[0]}, ${seamRgb[1]}, ${seamRgb[2]}, 0.30)`;
      ctx.fillRect(x0, y0, seamW, plankH);
      bCtx.fillStyle = '#707070';
      bCtx.fillRect(x0, y0, seamW, plankH);
      rCtx.fillStyle = '#e5e5e5';
      rCtx.fillRect(x0, y0, seamW, plankH);
    }

    const hSeam = Math.max(2, size / 560);
    ctx.fillStyle = `rgba(${seamRgb[0]}, ${seamRgb[1]}, ${seamRgb[2]}, 0.34)`;
    ctx.fillRect(0, y0, size, hSeam);
    bCtx.fillStyle = '#686868';
    bCtx.fillRect(0, y0, size, hSeam);
    rCtx.fillStyle = '#e8e8e8';
    rCtx.fillRect(0, y0, size, hSeam);
  }

  const map = new T.CanvasTexture(albedoCanvas);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = T.RepeatWrapping;
  map.wrapT = T.RepeatWrapping;
  map.anisotropy = anisotropy;

  const bumpMap = new T.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = T.NoColorSpace;
  bumpMap.wrapS = T.RepeatWrapping;
  bumpMap.wrapT = T.RepeatWrapping;
  bumpMap.anisotropy = anisotropy;

  const roughnessMap = new T.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = T.NoColorSpace;
  roughnessMap.wrapS = T.RepeatWrapping;
  roughnessMap.wrapT = T.RepeatWrapping;
  roughnessMap.anisotropy = anisotropy;

  return { map, bumpMap, roughnessMap };
}

function createWallStyleTexture(design = 'cream_plaster', colorHex = '#D4C4AA', size = 1024) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  if (design === 'mint_tile') {
    const grout = adjustHex(colorHex, -0.22);
    ctx.fillStyle = grout;
    ctx.fillRect(0, 0, size, size);
    const cols = 12;
    const rows = 12;
    const tw = size / cols;
    const th = size / rows;
    const tones = [colorHex, adjustHex(colorHex, -0.05), adjustHex(colorHex, 0.08), adjustHex(colorHex, -0.02)];
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (tw * 0.5);
      for (let col = -1; col <= cols; col++) {
        ctx.fillStyle = tones[(r * 5 + col + 12) % tones.length];
        ctx.fillRect(col * tw + off + 3, r * th + 3, tw - 6, th - 6);
      }
    }
    const lineRgb = hexToRgb(adjustHex(colorHex, -0.30));
    ctx.strokeStyle = `rgba(${lineRgb[0]}, ${lineRgb[1]}, ${lineRgb[2]}, 0.35)`;
    ctx.lineWidth = 3;
    for (let r = 0; r <= rows; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * th);
      ctx.lineTo(size, r * th);
      ctx.stroke();
    }
  } else if (design === 'vintage_brick') {
    const mortar = mixHex(colorHex, '#DED6C6', 0.48);
    ctx.fillStyle = mortar;
    ctx.fillRect(0, 0, size, size);
    const cols = 8;
    const rows = 16;
    const bw = size / cols;
    const bh = size / rows;
    const tones = [
      colorHex,
      adjustHex(colorHex, 0.09),
      adjustHex(colorHex, -0.10),
      adjustHex(colorHex, 0.04)
    ];
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (bw * 0.5);
      for (let col = -1; col <= cols; col++) {
        ctx.fillStyle = tones[(r * 7 + col + 16) % tones.length];
        ctx.fillRect(col * bw + off + 4, r * bh + 4, bw - 8, bh - 8);
      }
    }
  } else if (design === 'wainscot_panel') {
    const upperTop = adjustHex(colorHex, 0.08);
    const upperBot = colorHex;
    const g = ctx.createLinearGradient(0, 0, 0, size * 0.62);
    g.addColorStop(0.0, upperTop);
    g.addColorStop(1.0, upperBot);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size * 0.62);

    const railY = size * 0.60;
    const railH = size * 0.032;
    const lowerBase = mixHex(colorHex, '#E8DFCF', 0.34);
    ctx.fillStyle = lowerBase;
    ctx.fillRect(0, railY + railH, size, size - (railY + railH));

    // Recessed vertical wainscoting panels
    const panelCount = 8;
    const pw = size / panelCount;
    const padX = pw * 0.14;
    const pTop = railY + railH + size * 0.04;
    const pH = size - pTop - size * 0.05;
    for (let i = 0; i < panelCount; i++) {
      const x = i * pw + padX;
      ctx.fillStyle = adjustHex(lowerBase, -0.07);
      ctx.fillRect(x, pTop, pw - padX * 2, pH);
      ctx.strokeStyle = adjustHex(lowerBase, 0.18);
      ctx.lineWidth = 4;
      ctx.strokeRect(x + 6, pTop + 6, pw - padX * 2 - 12, pH - 12);
    }
    // Dado rail molding band
    ctx.fillStyle = adjustHex(colorHex, -0.20);
    ctx.fillRect(0, railY, size, railH);
    ctx.fillStyle = adjustHex(colorHex, 0.20);
    ctx.fillRect(0, railY + 2, size, 6);
  } else if (design === 'school_tile') {
    const upperTop = adjustHex(colorHex, 0.24);
    const upperBot = mixHex(colorHex, '#F2EEE5', 0.62);
    const g = ctx.createLinearGradient(0, 0, 0, size * 0.56);
    g.addColorStop(0.0, upperTop);
    g.addColorStop(1.0, upperBot);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size * 0.56);

    const railY = size * 0.55;
    const railH = size * 0.025;
    const dadoTop = railY + railH;
    ctx.fillStyle = adjustHex(colorHex, -0.18);
    ctx.fillRect(0, dadoTop, size, size - dadoTop);
    const cols = 16;
    const rows = 8;
    const tw = size / cols;
    const th = (size - dadoTop) / rows;
    const tones = [colorHex, adjustHex(colorHex, 0.06), adjustHex(colorHex, -0.04)];
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        ctx.fillStyle = tones[(r * 3 + col) % tones.length];
        ctx.fillRect(col * tw + 2, dadoTop + r * th + 2, tw - 4, th - 4);
      }
    }
    ctx.fillStyle = '#53625C';
    ctx.fillRect(0, railY, size, railH);
  } else if (design === 'hex_lab_tile') {
    ctx.fillStyle = adjustHex(colorHex, -0.18);
    ctx.fillRect(0, 0, size, size);
    const rad = size / 24;
    const dx = rad * 1.5;
    const dy = rad * Math.sqrt(3);
    const tones = [colorHex, adjustHex(colorHex, 0.08), adjustHex(colorHex, -0.05), adjustHex(colorHex, 0.03)];
    let idx = 0;
    for (let col = -1; col <= Math.ceil(size / dx) + 1; col++) {
      const cx = col * dx;
      const yOff = (col % 2) * (dy / 2);
      for (let row = -1; row <= Math.ceil(size / dy) + 1; row++) {
        const cy = row * dy + yOff;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const ang = (Math.PI / 3) * k;
          const px = cx + Math.cos(ang) * (rad - 3);
          const py = cy + Math.sin(ang) * (rad - 3);
          if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = tones[(idx++ + row * 3 + col * 5 + 100) % tones.length];
        ctx.fill();
      }
    }
  } else if (design === 'chalkboard_panel') {
    const g = ctx.createLinearGradient(0, 0, 0, size);
    g.addColorStop(0.0, adjustHex(colorHex, 0.05));
    g.addColorStop(1.0, adjustHex(colorHex, -0.12));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
    ctx.lineWidth = 2;
    const step = size / 16;
    for (let i = 1; i < 16; i++) {
      ctx.beginPath(); ctx.moveTo(0, i * step); ctx.lineTo(size, i * step); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(i * step, 0); ctx.lineTo(i * step, size); ctx.stroke();
    }
    ctx.fillStyle = '#7D5836';
    ctx.fillRect(0, 0, size, size * 0.024);
    ctx.fillRect(0, size * 0.96, size, size * 0.04);
  } else if (design === 'cedar_shiplap') {
    const slatCount = 18;
    const sh = size / slatCount;
    const tones = [colorHex, adjustHex(colorHex, 0.07), adjustHex(colorHex, -0.06), adjustHex(colorHex, 0.03)];
    for (let i = 0; i < slatCount; i++) {
      ctx.fillStyle = tones[i % tones.length];
      ctx.fillRect(0, i * sh, size, sh - 4);
      ctx.fillStyle = adjustHex(colorHex, -0.26);
      ctx.fillRect(0, (i + 1) * sh - 4, size, 4);
      ctx.fillStyle = adjustHex(colorHex, 0.14);
      ctx.fillRect(0, i * sh, size, 2);
    }
  } else if (design === 'botanical_mural') {
    const g = ctx.createLinearGradient(0, 0, 0, size);
    g.addColorStop(0.0, adjustHex(colorHex, 0.14));
    g.addColorStop(1.0, adjustHex(colorHex, -0.06));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = adjustHex(colorHex, -0.24);
    ctx.lineWidth = 4;
    for (let i = 0; i < 9; i++) {
      const hx = (i + 0.5) * (size / 9) + (i % 2 === 0 ? 18 : -18);
      const hy = size * (0.25 + (i % 3) * 0.22);
      const hr = size * 0.065;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const ang = (Math.PI / 3) * k - Math.PI / 6;
        const px = hx + Math.cos(ang) * hr;
        const py = hy + Math.sin(ang) * hr;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.globalAlpha = 0.28;
      ctx.stroke();
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = i % 2 === 0 ? '#4D7D5B' : '#7CA88A';
      ctx.beginPath();
      ctx.ellipse(hx + 20, hy + 28, hr * 0.42, hr * 0.18, -0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  } else if (design === 'starry_navy') {
    const g = ctx.createLinearGradient(0, 0, 0, size);
    g.addColorStop(0.0, adjustHex(colorHex, -0.18));
    g.addColorStop(1.0, adjustHex(colorHex, 0.08));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    let seed = 9183;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 65; i++) {
      const sx = rand() * size;
      const sy = rand() * size * 0.85;
      const sr = 2 + rand() * 3.5;
      ctx.fillStyle = `rgba(255, 241, 186, ${0.42 + rand() * 0.45})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, size);
    g.addColorStop(0.0, adjustHex(colorHex, 0.08));
    g.addColorStop(1.0, adjustHex(colorHex, -0.06));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function createLoungeMatTexture(size = 512) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.48;

  ctx.fillStyle = '#5C9680';
  ctx.fillRect(0, 0, size, size);

  const ring = (rad, col) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  };
  ring(r * 0.99, '#5C9680');
  ring(r * 0.90, '#D6B48B');
  ring(r * 0.80, '#EAE0CD');
  ring(r * 0.68, '#82B39F');

  ctx.strokeStyle = 'rgba(66, 114, 95, 0.72)';
  ctx.lineWidth = 3.5;
  ctx.setLineDash([12, 9]);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.85, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1.5;
  for (let y = 0; y < size; y += 10) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture(size = 128) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.14, size / 2, size / 2, size * 0.5);
  g.addColorStop(0.0, 'rgba(38, 28, 20, 0.12)');
  g.addColorStop(0.62, 'rgba(38, 28, 20, 0.05)');
  g.addColorStop(1.0, 'rgba(38, 28, 20, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function createFloorStyleTextures(design = 'warm_oak', colorHex = '#9D683A', size = 2048, anisotropy = 4) {
  if (design === 'warm_oak') {
    return createWoodFloorTextures(colorHex, size, anisotropy);
  }
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bCtx = b.getContext('2d');

  const r = document.createElement('canvas');
  r.width = size;
  r.height = size;
  const rCtx = r.getContext('2d');

  if (design === 'checkered_tile') {
    const mate = mixHex(colorHex, '#EAE4D8', 0.68);
    const groutRgb = hexToRgb(adjustHex(colorHex, -0.35));
    const cells = 10;
    const step = size / cells;
    for (let row = 0; row < cells; row++) {
      for (let col = 0; col < cells; col++) {
        ctx.fillStyle = (row + col) % 2 === 0 ? mate : colorHex;
        ctx.fillRect(col * step, row * step, step, step);
        ctx.strokeStyle = `rgba(${groutRgb[0]}, ${groutRgb[1]}, ${groutRgb[2]}, 0.24)`;
        ctx.lineWidth = Math.max(2, size / 400);
        ctx.strokeRect(col * step, row * step, step, step);
      }
    }
    bCtx.fillStyle = '#dcdcdc';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#a8a8a8';
    rCtx.fillRect(0, 0, size, size);
  } else if (design === 'honey_herringbone' || design === 'walnut_parquet') {
    const tones = [
      colorHex,
      adjustHex(colorHex, -0.09),
      adjustHex(colorHex, 0.11),
      adjustHex(colorHex, -0.15)
    ];
    const pw = size / 8;
    const ph = size / 16;
    ctx.fillStyle = adjustHex(colorHex, -0.28);
    ctx.fillRect(0, 0, size, size);
    for (let rIdx = 0; rIdx < 16; rIdx++) {
      for (let cIdx = 0; cIdx < 8; cIdx++) {
        ctx.fillStyle = tones[(rIdx * 3 + cIdx * 5) % tones.length];
        ctx.fillRect(cIdx * pw, rIdx * ph, pw - 3, ph - 3);
      }
    }
    bCtx.fillStyle = '#d8d8d8';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#aeaeae';
    rCtx.fillRect(0, 0, size, size);
  } else if (design === 'beige_stone' || design === 'cream_marble') {
    ctx.fillStyle = adjustHex(colorHex, -0.18);
    ctx.fillRect(0, 0, size, size);
    const cols = 5;
    const rows = 5;
    const sw = size / cols;
    const sh = size / rows;
    const tones = [colorHex, adjustHex(colorHex, -0.06), adjustHex(colorHex, 0.08), adjustHex(colorHex, -0.10)];
    for (let row = 0; row < rows; row++) {
      const off = (row % 2) * (sw * 0.5);
      for (let col = -1; col <= cols; col++) {
        ctx.fillStyle = tones[(row * 3 + col + 8) % tones.length];
        ctx.fillRect(col * sw + off + 4, row * sh + 4, sw - 8, sh - 8);
      }
    }
    bCtx.fillStyle = '#d4d4d4';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#cccccc';
    rCtx.fillRect(0, 0, size, size);
  } else if (design === 'epoxy_lab') {
    const base = mixHex(colorHex, '#D2D8DC', 0.28);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);
    const cells = 4;
    const step = size / cells;
    ctx.strokeStyle = adjustHex(base, -0.22);
    ctx.lineWidth = Math.max(2, size / 512);
    for (let i = 1; i < cells; i++) {
      ctx.beginPath(); ctx.moveTo(i * step, 0); ctx.lineTo(i * step, size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * step); ctx.lineTo(size, i * step); ctx.stroke();
    }
    let seed = 4421;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < 650; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(55,68,78,0.12)';
      ctx.fillRect(rand() * size, rand() * size, 3 + rand() * 4, 3 + rand() * 4);
    }
    bCtx.fillStyle = '#e0e0e0'; bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#929292'; rCtx.fillRect(0, 0, size, size);
  } else if (design === 'slate_mosaic') {
    ctx.fillStyle = adjustHex(colorHex, -0.26);
    ctx.fillRect(0, 0, size, size);
    const cells = 8;
    const step = size / cells;
    const t1 = adjustHex(colorHex, 0.14);
    const t2 = adjustHex(colorHex, -0.06);
    for (let row = 0; row < cells; row++) {
      for (let col = 0; col < cells; col++) {
        ctx.fillStyle = (row + col) % 2 === 0 ? t1 : t2;
        ctx.fillRect(col * step + 4, row * step + 4, step - 8, step - 8);
      }
    }
    ctx.fillStyle = '#ECE6DA';
    for (let row = 1; row < cells; row++) {
      for (let col = 1; col < cells; col++) {
        ctx.save();
        ctx.translate(col * step, row * step);
        ctx.rotate(Math.PI / 4);
        const d = step * 0.13;
        ctx.fillRect(-d / 2, -d / 2, d, d);
        ctx.restore();
      }
    }
    bCtx.fillStyle = '#cfcfcf'; bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#b4b4b4'; rCtx.fillRect(0, 0, size, size);
  } else if (design === 'chevron_parquet') {
    ctx.fillStyle = adjustHex(colorHex, -0.24);
    ctx.fillRect(0, 0, size, size);
    const cols = 8;
    const rows = 16;
    const cw = size / cols;
    const rh = size / rows;
    const tones = [colorHex, adjustHex(colorHex, 0.08), adjustHex(colorHex, -0.08), adjustHex(colorHex, 0.03)];
    for (let col = 0; col < cols; col++) {
      const dir = col % 2 === 0 ? 1 : -1;
      for (let row = -1; row <= rows + 1; row++) {
        const y0 = row * rh;
        ctx.fillStyle = tones[(row * 5 + col * 3 + 64) % tones.length];
        ctx.beginPath();
        ctx.moveTo(col * cw, y0);
        ctx.lineTo((col + 1) * cw, y0 + dir * rh * 0.65);
        ctx.lineTo((col + 1) * cw, y0 + dir * rh * 0.65 + rh - 3);
        ctx.lineTo(col * cw, y0 + rh - 3);
        ctx.closePath();
        ctx.fill();
      }
    }
    bCtx.fillStyle = '#d4d4d4'; bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#a8a8a8'; rCtx.fillRect(0, 0, size, size);
  } else if (design === 'brick_tile') {
    const mortar = mixHex(colorHex, '#E5E0D8', 0.65);
    ctx.fillStyle = mortar;
    ctx.fillRect(0, 0, size, size);
    const rows = 12;
    const cols = 6;
    const bh = size / rows;
    const bw = size / cols;
    const tones = [colorHex, adjustHex(colorHex, -0.08), adjustHex(colorHex, 0.07), adjustHex(colorHex, -0.14)];
    for (let row = 0; row < rows; row++) {
      const off = (row % 2) * (bw * 0.5);
      for (let col = -1; col <= cols; col++) {
        ctx.fillStyle = tones[(row * 3 + col + 16) % tones.length];
        ctx.fillRect(col * bw + off + 5, row * bh + 5, bw - 10, bh - 10);
      }
    }
    bCtx.fillStyle = '#b8b8b8'; bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#c8c8c8'; rCtx.fillRect(0, 0, size, size);
  } else if (design === 'marble_tile') {
    const base = mixHex(colorHex, '#F8FAFC', 0.35);
    ctx.fillStyle = adjustHex(base, -0.16);
    ctx.fillRect(0, 0, size, size);
    const cells = 4;
    const step = size / cells;
    for (let row = 0; row < cells; row++) {
      for (let col = 0; col < cells; col++) {
        ctx.fillStyle = (row + col) % 2 === 0 ? base : adjustHex(base, -0.04);
        ctx.fillRect(col * step + 4, row * step + 4, step - 8, step - 8);
        ctx.strokeStyle = 'rgba(100,116,139,0.20)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(col * step + 18, row * step + 28);
        ctx.bezierCurveTo(col * step + step * 0.4, row * step + step * 0.25, col * step + step * 0.65, row * step + step * 0.78, col * step + step - 18, row * step + step - 26);
        ctx.stroke();
      }
    }
    bCtx.fillStyle = '#e8e8e8'; bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#6e6e6e'; rCtx.fillRect(0, 0, size, size);
  } else if (design === 'hex_tile') {
    const mortar = adjustHex(colorHex, -0.25);
    ctx.fillStyle = mortar;
    ctx.fillRect(0, 0, size, size);
    const rHex = size / 14;
    const wStep = rHex * 1.732;
    const hStep = rHex * 1.5;
    const tones = [colorHex, adjustHex(colorHex, 0.08), adjustHex(colorHex, -0.07)];
    for (let row = -1; row < 16; row++) {
      for (let col = -1; col < 12; col++) {
        const cx = col * wStep + (row % 2 === 0 ? 0 : wStep * 0.5);
        const cy = row * hStep;
        ctx.fillStyle = tones[(row * 5 + col * 3 + 32) % tones.length];
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3 + Math.PI / 6;
          const px = cx + Math.cos(a) * (rHex - 4);
          const py = cy + Math.sin(a) * (rHex - 4);
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      }
    }
    bCtx.fillStyle = '#cccccc'; bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#a4a4a4'; rCtx.fillRect(0, 0, size, size);
  } else if (design === 'plush_carpet' || design === 'woven_carpet' || design === 'velvet_carpet') {
    ctx.fillStyle = colorHex;
    ctx.fillRect(0, 0, size, size);
    let seed = design === 'plush_carpet' ? 911 : design === 'woven_carpet' ? 2027 : 3307;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    if (design === 'woven_carpet') {
      const step = size / 32;
      ctx.strokeStyle = adjustHex(colorHex, -0.12);
      ctx.lineWidth = Math.max(2, step * 0.14);
      for (let i = 0; i < 32; i++) {
        ctx.beginPath(); ctx.moveTo(i * step, 0); ctx.lineTo(i * step, size); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i * step); ctx.lineTo(size, i * step); ctx.stroke();
      }
    }
    const flecks = design === 'velvet_carpet' ? 1800 : 2800;
    for (let i = 0; i < flecks; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.07)';
      ctx.fillRect(rand() * size, rand() * size, 4 + rand() * 5, 4 + rand() * 5);
    }
    if (design === 'velvet_carpet') {
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      for (let i = 0; i < 120; i++) {
        ctx.beginPath();
        ctx.arc(rand() * size, rand() * size, 3 + rand() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    bCtx.fillStyle = '#bcbcbc'; bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#e6e6e6'; rCtx.fillRect(0, 0, size, size);
  } else {
    // terrazzo tinted with chosen colorHex + harmonious mineral chips
    const base = mixHex(colorHex, '#EAE3D6', 0.42);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);
    let seed = 3117;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const chips = [
      adjustHex(colorHex, -0.25),
      adjustHex(colorHex, 0.25),
      '#D97F52',
      '#5894B2',
      adjustHex(colorHex, -0.12)
    ];
    for (let i = 0; i < 820; i++) {
      ctx.save();
      ctx.translate(rand() * size, rand() * size);
      ctx.rotate(rand() * Math.PI * 2);
      ctx.fillStyle = chips[i % chips.length];
      const cw = 8 + rand() * 18;
      const ch = 6 + rand() * 14;
      ctx.fillRect(-cw / 2, -ch / 2, cw, ch);
      ctx.restore();
    }
    bCtx.fillStyle = '#dcdcdc';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#b4b4b4';
    rCtx.fillRect(0, 0, size, size);
  }

  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = T.RepeatWrapping;
  map.wrapT = T.RepeatWrapping;
  map.anisotropy = anisotropy;
  const bumpMap = new T.CanvasTexture(b);
  bumpMap.colorSpace = T.NoColorSpace;
  bumpMap.wrapS = T.RepeatWrapping;
  bumpMap.wrapT = T.RepeatWrapping;
  const roughnessMap = new T.CanvasTexture(r);
  roughnessMap.colorSpace = T.NoColorSpace;
  roughnessMap.wrapS = T.RepeatWrapping;
  roughnessMap.wrapT = T.RepeatWrapping;
  return { map, bumpMap, roughnessMap };
}

function createObsChartTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const cx = 256;
  const cy = 256;
  const g = ctx.createRadialGradient(cx, cy, 18, cx, cy, 250);
  g.addColorStop(0.0, '#1C366B');
  g.addColorStop(0.65, '#102044');
  g.addColorStop(1.0, '#091229');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  // Orbital rings
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.55)';
  ctx.lineWidth = 2.5;
  for (const r of [68, 122, 178, 224]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.58)';
  ctx.save();
  ctx.translate(cx, cy);
  for (const ang of [0.35, -0.55, 1.2]) {
    ctx.save();
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.ellipse(0, 0, 195, 76, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // Central glowing nucleus + orbiting electron stars
  ctx.fillStyle = '#FCD34D';
  ctx.beginPath();
  ctx.arc(cx, cy, 18, 0, Math.PI * 2);
  ctx.fill();
  let seed = 4421;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = i % 5 === 0 ? '#7DD3FC' : '#FEF3C7';
    ctx.beginPath();
    ctx.arc(rand() * 512, rand() * 512, 1.2 + rand() * 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function createAquariumTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, '#1CA3C4');
  g.addColorStop(0.55, '#0F6E8C');
  g.addColorStop(1.0, '#093B52');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 512);

  // Diagonal caustic light rays
  for (let i = 0; i < 6; i++) {
    const x = 110 + i * 165;
    const rg = ctx.createLinearGradient(x, 0, x + 90, 460);
    rg.addColorStop(0, 'rgba(186, 230, 253, 0.28)');
    rg.addColorStop(1, 'rgba(186, 230, 253, 0.0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(x - 30, 0);
    ctx.lineTo(x + 45, 0);
    ctx.lineTo(x + 150, 512);
    ctx.lineTo(x + 35, 512);
    ctx.closePath();
    ctx.fill();
  }
  // Subtle electrolysis bubble streams around electrodes
  let seed = 8821;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (const bx of [225, 795]) {
    for (let i = 0; i < 55; i++) {
      const px = bx + (rand() - 0.5) * 85;
      const py = 60 + rand() * 410;
      const r = 3 + rand() * 11;
      ctx.strokeStyle = `rgba(224, 242, 254, ${0.35 + rand() * 0.45})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.fillStyle = 'rgba(224, 242, 254, 0.72)';
  ctx.font = 'bold 28px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ELECTROLYSIS · CuSO4 (aq) CELL', 512, 62);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function createWallArtTexture(art = 'periodic_classic') {
  if (art === 'periodic_classic') return createPeriodicTableTexture();
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d');

  if (art === 'neon_molecules') {
    ctx.fillStyle = '#1B2540';
    ctx.fillRect(0, 0, 1024, 512);
    ctx.strokeStyle = '#6EE7B7';
    ctx.lineWidth = 5;
    ctx.strokeRect(20, 20, 984, 472);
    ctx.fillStyle = '#E6FBF3';
    ctx.font = 'bold 34px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MOLECULAR NEON LAB · ORGANIC & WATER', 512, 72);
    // Benzene hexagon
    ctx.strokeStyle = '#7DD3FC';
    ctx.lineWidth = 8;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
      const px = 260 + Math.cos(a) * 104;
      const py = 280 + Math.sin(a) * 104;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(260, 280, 62, 0, Math.PI * 2);
    ctx.stroke();
    // H2O molecule
    ctx.strokeStyle = '#FDE68A';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(570, 320);
    ctx.lineTo(660, 240);
    ctx.lineTo(750, 320);
    ctx.stroke();
    for (const [cx, cy, rad, col, txt] of [
      [660, 240, 44, '#FDA4AF', 'O'],
      [570, 320, 30, '#93C5FD', 'H'],
      [750, 320, 30, '#93C5FD', 'H'],
      [880, 280, 38, '#6EE7B7', 'C']
    ]) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1B2540';
      ctx.font = 'bold 28px -apple-system, sans-serif';
      ctx.fillText(txt, cx, cy + 10);
    }
  } else if (art === 'botanical_lab') {
    ctx.fillStyle = '#F8F4E8';
    ctx.fillRect(0, 0, 1024, 512);
    ctx.strokeStyle = '#84B89F';
    ctx.lineWidth = 8;
    ctx.strokeRect(22, 22, 980, 468);
    ctx.fillStyle = '#335243';
    ctx.font = 'bold 34px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GREEN CHEMISTRY & NATURAL EXTRACTS', 512, 74);
    for (const [fx, col, lbl] of [[240, '#84C6AF', 'pH Indicator'], [512, '#C8A6D8', 'Lavender Oil'], [784, '#F2BE72', 'Citric Acid']]) {
      ctx.fillStyle = '#E5F2EC';
      ctx.fillRect(fx - 95, 118, 190, 320);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(fx, 290, 68, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(fx - 22, 168, 44, 72);
      ctx.fillStyle = '#3B342C';
      ctx.font = 'bold 22px -apple-system, sans-serif';
      ctx.fillText(lbl, fx, 410);
    }
  } else {
    // dse_formulas
    ctx.fillStyle = '#FCF9F0';
    ctx.fillRect(0, 0, 1024, 512);
    ctx.strokeStyle = '#2C8A72';
    ctx.lineWidth = 8;
    ctx.strokeRect(20, 20, 984, 472);
    ctx.fillStyle = '#1E5B4B';
    ctx.font = 'bold 34px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HKDSE ESSENTIAL CHEMISTRY FORMULAS', 512, 70);
    const cards = [
      ['Moles', 'n = m / M = M × V(dm³)', '#DDF2E9'],
      ['Acids & pH', 'pH = -log₁₀[H⁺(aq)]', '#DCECF8'],
      ['Energetics', 'ΔH = -m c ΔT / n', '#FBE8D6'],
      ['Equilibrium', 'Kc = [C]^c[D]^d / [A]^a[B]^b', '#EFE4F8']
    ];
    cards.forEach(([title, eq, bg], idx) => {
      const x = 64 + (idx % 2) * 468;
      const y = 110 + Math.floor(idx / 2) * 182;
      ctx.fillStyle = bg;
      ctx.fillRect(x, y, 428, 150);
      ctx.fillStyle = '#2A332E';
      ctx.font = 'bold 24px -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(title, x + 24, y + 48);
      ctx.font = 'bold 28px monospace';
      ctx.fillText(eq, x + 24, y + 106);
    });
  }

  const tex = new T.CanvasTexture(c);
  tex.flipY = false;
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function createRugTexture(design = 'sage_oval', colorHex = '#68A18D', size = 512) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;
  const R = size * 0.48;

  const c1 = adjustHex(colorHex, -0.10);
  const c2 = colorHex;
  const c3 = mixHex(colorHex, '#F2EBDC', 0.72);
  const c4 = adjustHex(colorHex, 0.22);
  const dashRgb = hexToRgb(adjustHex(colorHex, -0.30));
  const dash = `rgba(${dashRgb[0]}, ${dashRgb[1]}, ${dashRgb[2]}, 0.78)`;

  ctx.fillStyle = c1;
  ctx.fillRect(0, 0, size, size);

  const ring = (rad, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  };

  if (design === 'rose_braid') {
    ring(R * 0.99, c1);
    ring(R * 0.90, c3);
    ring(R * 0.82, c2);
    ring(R * 0.70, c4);
    ring(R * 0.54, c3);
    ring(R * 0.42, c2);
    ctx.strokeStyle = dash;
    ctx.lineWidth = 6;
    ctx.setLineDash([14, 8]);
    for (const rr of [0.86, 0.62, 0.48]) {
      ctx.beginPath();
      ctx.arc(cx, cy, R * rr, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  } else if (design === 'sky_cloud') {
    ring(R * 0.99, c1);
    const petals = 16;
    ctx.fillStyle = c3;
    for (let i = 0; i < petals; i++) {
      const a = (i / petals) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * R * 0.74, cy + Math.sin(a) * R * 0.74, R * 0.16, 0, Math.PI * 2);
      ctx.fill();
    }
    ring(R * 0.76, c2);
    ring(R * 0.62, c4);
    ctx.strokeStyle = dash;
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.69, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    ring(R * 0.99, c1);
    ring(R * 0.89, c2);
    ring(R * 0.80, c3);
    ring(R * 0.72, c4);
    ctx.strokeStyle = dash;
    ctx.lineWidth = 3.5;
    ctx.setLineDash([12, 9]);
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.845, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1.5;
  for (let y = 0; y < size; y += 10) {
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

  ctx.fillStyle = '#EFE5D0';
  ctx.fillRect(0, 0, 1024, 512);

  ctx.strokeStyle = '#C4B192';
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

  ctx.fillStyle = '#AD7E4F';
  ctx.fillRect(0, 0, 512, 512);
  let seed = 701;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(130, 82, 42, 0.08)' : 'rgba(245, 214, 174, 0.08)';
    ctx.fillRect(rand() * 512, rand() * 512, 3, 3);
  }

  const note = (x, y, w, h, rot, bg, title, line) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = 'rgba(60, 35, 15, 0.16)';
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
    this.isMobile = /iPhone|iPad|Android/i.test(navigator.userAgent);

    const savedPref = typeof localStorage !== 'undefined' ? localStorage.getItem('chemlab_quality') : null;
    this.qualityPref = ['auto', 'high', 'eco'].includes(savedPref) ? savedPref : 'auto';
    this.qualityMode = this._resolveQuality(this.qualityPref);

    const initW = canvas.clientWidth || window.innerWidth || 1280;
    const initH = Math.max(1, canvas.clientHeight || window.innerHeight || 800);
    this.camera = new T.PerspectiveCamera(40, initW / initH, 0.15, 45);
    this.camera.position.copy(DEFAULT_CAM_POS);
    this.camera.lookAt(DEFAULT_TARGET);

    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, this.qualityMode === 'eco' ? 1.5 : 2);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.90;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.canvas = canvas;
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });
    this.toggledGlowIds = new Set();

    // Subtle studio reflection environment for physical glass, brass & liquids
    this.pmrem = new T.PMREMGenerator(this.renderer);
    this.envRT = this.pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.30;

    this.bgCanvas = document.createElement('canvas');
    this.bgCanvas.width = 512;
    this.bgCanvas.height = 512;
    this.bgTex = new T.CanvasTexture(this.bgCanvas);
    this.bgTex.colorSpace = T.SRGBColorSpace;
    this.scene.background = this.bgTex;

    this.winSkyCanvas = document.createElement('canvas');
    this.winSkyCanvas.width = 512;
    this.winSkyCanvas.height = 512;
    this.winSkyTex = new T.CanvasTexture(this.winSkyCanvas);
    this.winSkyTex.colorSpace = T.SRGBColorSpace;

    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy?.() || 4);
    this.floorTexSize = this.qualityMode === 'eco' ? 1024 : 2048;
    this.maxAniso = maxAniso;
    this.styleTexCache = { wall: new Map(), floor: new Map(), art: new Map(), rug: new Map() };
    this.currentShellStyle = {
      wallStyle: 'cream_plaster',
      floorStyle: 'warm_oak',
      wallArt: 'periodic_classic',
      rugStyle: 'sage_oval'
    };
    this.woodFloorTex = createFloorStyleTextures('warm_oak', '#9D683A', this.floorTexSize, maxAniso);
    this.styleTexCache.floor.set('warm_oak::#9D683A', this.woodFloorTex);
    this.wallPlasterTex = createWallStyleTexture('cream_plaster', '#D4C4AA', 1024);
    this.styleTexCache.wall.set('cream_plaster::#D4C4AA', this.wallPlasterTex);
    this.rugTex = createRugTexture('sage_oval', '#68A18D', 512);
    this.styleTexCache.rug.set('sage_oval::#68A18D', this.rugTex);
    this.loungeMatTex = createLoungeMatTexture(512);
    this.contactShadowGeo = new T.PlaneGeometry(1, 1);
    this.contactShadowMat = new T.MeshBasicMaterial({
      map: createContactShadowTexture(128),
      transparent: true,
      depthWrite: false
    });
    this.ptBoardTex = createWallArtTexture('periodic_classic');
    this.styleTexCache.art.set('periodic_classic', this.ptBoardTex);
    this.corkBoardTex = createCorkBoardTexture();
    this.obsChartTex = createObsChartTexture();
    this.aquariumTex = createAquariumTexture();

    // Soft balanced lighting rig (minor, gentle shadows only)
    this.hemi = new T.HemisphereLight('#D8ECFF', '#DFC3A2', 0.92);
    this.scene.add(this.hemi);

    const shadowRes = this.qualityMode === 'eco' ? 1024 : 2048;
    this.dir = new T.DirectionalLight('#FFF0D6', 1.10);
    this.dir.position.set(-10.2, 11.2, 2.4);
    this.dir.target.position.set(0.4, 0.2, 0.2);
    this.scene.add(this.dir.target);
    this.dir.castShadow = true;
    this.dir.shadow.mapSize.set(shadowRes, shadowRes);
    this.dir.shadow.camera.near = 1.5;
    this.dir.shadow.camera.far = 28;
    this.dir.shadow.camera.left = -7.0;
    this.dir.shadow.camera.right = 7.0;
    this.dir.shadow.camera.top = 7.0;
    this.dir.shadow.camera.bottom = -7.0;
    this.dir.shadow.bias = -0.0005;
    this.dir.shadow.normalBias = 0.025;
    this.dir.shadow.radius = 4.5;
    this.scene.add(this.dir);

    this.rim = new T.DirectionalLight('#FFE4BD', 0.34);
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

    this.roomGroup = new T.Group();
    this.scene.add(this.roomGroup);
    this.gridW = 10;
    this.gridD = 10;
    this.roomShape = 'square';
    this.bayArchitectureGroup = this._buildBayArchitecture();
    this.bayArchitectureGroup.visible = false;
    this.scene.add(this.bayArchitectureGroup);
    this.floorHitPlane = new T.Plane(new T.Vector3(0, 1, 0), 0);
    this.shellMaterials = { wall: [], floor: [], trim: [], plinth: [], wood: [], sky: [], led: [] };
    this._buildFallbackShell();

    this.sunbeamGroup = new T.Group();
    this.sunbeamGroup.visible = false;

    this.dustMotes = this._buildDustMotes();
    this.scene.add(this.dustMotes.points);

    this.furnitureGroup = new T.Group();
    this.scene.add(this.furnitureGroup);

    // InstancedMesh pools for ambient rising flask bubbles & celebration bursts
    this.ambientBubbles = [];
    this.ambientBubbleMesh = this._makeInstancedPool(new T.SphereGeometry(0.021, 8, 6), 32, 0.72);
    this.scene.add(this.ambientBubbleMesh);

    this.burstParticles = [];
    this.burstMesh = this._makeInstancedPool(new T.SphereGeometry(0.044, 8, 6), 48, 0.94);
    this.scene.add(this.burstMesh);

    this.styleAccentGroups = new Map();
    this.backdropClusters = new Map();
    this.rugDefaultPos = null;
    this.previewGroup = new T.Group();
    this.scene.add(this.previewGroup);

    // 3D selection pointer indicator (floating downward arrow + glowing floor ring)
    this.selectionPointerGroup = new T.Group();
    this.selectionPointerGroup.visible = false;
    this.selectionPointerBaseY = 1.4;
    const ptrArrowMat = new T.MeshStandardMaterial({
      color: '#F59E0B',
      emissive: '#D97706',
      emissiveIntensity: 0.72,
      roughness: 0.25,
      metalness: 0.15,
      depthTest: false,
      transparent: true,
      opacity: 0.96
    });
    const ptrRingMat = new T.MeshBasicMaterial({
      color: '#14B8A6',
      transparent: true,
      opacity: 0.85,
      side: T.DoubleSide,
      depthWrite: false
    });
    this.selectionArrow = new T.Group();
    const arrowCone = new T.Mesh(new T.ConeGeometry(0.18, 0.34, 16), ptrArrowMat);
    arrowCone.rotation.x = Math.PI;
    arrowCone.renderOrder = 20;
    const arrowStem = new T.Mesh(new T.CylinderGeometry(0.065, 0.065, 0.26, 12), ptrArrowMat);
    arrowStem.position.y = 0.27;
    arrowStem.renderOrder = 20;
    this.selectionArrow.add(arrowCone, arrowStem);
    this.selectionRing = new T.Mesh(new T.RingGeometry(0.50, 0.64, 36), ptrRingMat);
    this.selectionRing.rotation.x = -Math.PI / 2;
    this.selectionRing.position.y = 0.032;
    this.selectionRing.renderOrder = 19;
    this.selectionPointerGroup.add(this.selectionArrow, this.selectionRing);
    this.scene.add(this.selectionPointerGroup);

    // Free-drag enclosed interior PerspectiveCamera OrbitControls (zero outbound area visible)
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.target.copy(DEFAULT_TARGET);
    this.controls.enableRotate = true;
    this.controls.rotateSpeed = 0.78;
    this.controls.enablePan = true;
    this.controls.panSpeed = 0.65;
    this.controls.minDistance = 3.2;
    this.controls.maxDistance = 24.5;
    this.controls.minPolarAngle = Math.PI * 0.14;
    this.controls.maxPolarAngle = Math.PI * 0.48;
    this.controls.minAzimuthAngle = -Infinity;
    this.controls.maxAzimuthAngle = Infinity;
    this.controls.screenSpacePanning = false;
    this.controls.update();

    this.zoom = 1;
    this.isUserDragging = false;
    this.controls.addEventListener('start', () => { this.isUserDragging = true; });
    this.controls.addEventListener('end', () => { this.isUserDragging = false; });
    this.controls.addEventListener('change', () => {
      this._clampTarget();
      const dist = this.camera.position.distanceTo(this.controls.target);
      this.zoom = Number((DEFAULT_CAM_DIST / Math.max(0.5, dist)).toFixed(2));
      this.onViewChanged?.(this.isViewModified());
    });

    // Direct crisp MSAA WebGL rendering without hazy bloom wash
    this.bloomEnabled = false;
    const w = this.canvas.clientWidth || window.innerWidth || 1280;
    const h = this.canvas.clientHeight || window.innerHeight || 800;
    this.composer = new EffectComposer(this.renderer);
    this.composer.setPixelRatio(this.pixelRatio);
    this.composer.setSize(w, h);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new T.Vector2(w, h), 0.08, 0.25, 0.96);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.cinematic = new CinematicLabController(this);
    this.benchSims = new BenchSimulationManager(this);
    this.cupboardDisplay = new CupboardDisplayManager(this);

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

  _resolveQuality(pref) {
    if (pref === 'high' || pref === 'eco') return pref;
    return this.isMobile || this.reducedMotion ? 'eco' : 'high';
  }

  _makeInstancedPool(geometry, capacity, opacity) {
    const mat = new T.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity,
      depthWrite: false
    });
    const mesh = new T.InstancedMesh(geometry, mat, capacity);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled = false;
    tmpCol.set('#ffffff');
    for (let i = 0; i < capacity; i++) {
      mesh.setMatrixAt(i, ZERO_MAT);
      mesh.setColorAt(i, tmpCol);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    return mesh;
  }

  setQualityPref(pref) {
    const next = ['auto', 'high', 'eco'].includes(pref) ? pref : 'auto';
    this.qualityPref = next;
    this.qualityMode = this._resolveQuality(next);
    try {
      localStorage.setItem('chemlab_quality', next);
    } catch {}

    const isHigh = this.qualityMode === 'high';
    this.bloomEnabled = false;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, isHigh ? 2 : 1.5);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.composer?.setPixelRatio(this.pixelRatio);

    const shadowRes = isHigh ? 2048 : 1024;
    if (this.dir.shadow.mapSize.width !== shadowRes) {
      this.dir.shadow.mapSize.set(shadowRes, shadowRes);
      this.dir.shadow.map?.dispose?.();
      this.dir.shadow.map = null;
      this.dir.shadow.needsUpdate = true;
    }

    setGlassQuality(this.roomGroup, isHigh);
    for (const entry of this.placedEntries) {
      setGlassQuality(entry.root, isHigh);
    }
    this.resize();
    return { pref: this.qualityPref, mode: this.qualityMode };
  }

  _buildBayArchitecture() {
    const grp = new T.Group();
    const timberMat = new T.MeshStandardMaterial({ color: '#6E4224', roughness: 0.62, metalness: 0.05 });
    const plasterMat = new T.MeshStandardMaterial({ color: '#E8DEC8', roughness: 0.88, metalness: 0.0 });
    const brassMat = new T.MeshStandardMaterial({ color: '#C99A4E', roughness: 0.30, metalness: 0.82 });
    const corners = [
      [-1, -1, Math.PI * 0.25],
      [1, -1, -Math.PI * 0.25],
      [-1, 1, Math.PI * 0.75],
      [1, 1, -Math.PI * 0.75]
    ];
    grp.userData.cornerGroups = [];
    for (const [sx, sz, rotY] of corners) {
      const c = new T.Group();
      c.userData = { sx, sz };
      const column = new T.Mesh(new T.BoxGeometry(1.15, 3.22, 0.42), plasterMat);
      column.position.set(0, 1.61, 0.14);
      column.castShadow = true;
      column.receiveShadow = true;
      const trimTop = new T.Mesh(new T.BoxGeometry(1.26, 0.14, 0.50), timberMat);
      trimTop.position.set(0, 3.12, 0.16);
      const trimMid = new T.Mesh(new T.BoxGeometry(1.22, 0.09, 0.48), timberMat);
      trimMid.position.set(0, 1.05, 0.16);
      const brassBand = new T.Mesh(new T.BoxGeometry(1.24, 0.035, 0.49), brassMat);
      brassBand.position.set(0, 1.11, 0.16);
      const ledge = new T.Mesh(new T.BoxGeometry(1.08, 0.07, 0.34), timberMat);
      ledge.position.set(0, 1.0, 0.34);
      c.add(column, trimTop, trimMid, brassBand, ledge);
      c.rotation.y = rotY;
      grp.add(c);
      grp.userData.cornerGroups.push(c);
    }
    return grp;
  }

  _positionBayArchitecture() {
    if (!this.bayArchitectureGroup?.userData?.cornerGroups) return;
    const hw = this.gridW / 2 - 0.18;
    const hd = this.gridD / 2 - 0.18;
    for (const c of this.bayArchitectureGroup.userData.cornerGroups) {
      c.position.set(c.userData.sx * hw, 0, c.userData.sz * hd);
    }
  }

  _clampTarget() {
    if (!this.controls || this.cinematic?.isDollying) return;
    const sx = this.gridW / 10;
    const sz = this.gridD / 10;
    const span = Math.max(sx, sz);
    const t = this.controls.target;
    t.x = Math.max(-3.0 * sx, Math.min(3.0 * sx, t.x));
    t.y = Math.max(0.40, Math.min(2.20, t.y));
    t.z = Math.max(-3.0 * sz, Math.min(3.0 * sz, t.z));
    // Full 360° camera orbit around the lab interior with cutaway walls
    this.camera.position.x = Math.max(-9.2 * sx, Math.min(9.2 * sx, this.camera.position.x));
    this.camera.position.y = Math.max(1.10, Math.min(6.2 * span, this.camera.position.y));
    this.camera.position.z = Math.max(-9.2 * sz, Math.min(9.2 * sz, this.camera.position.z));
  }

  isViewModified() {
    if (!this.controls || this.cinematic?.isDollying) return false;
    const zoomDiff = Math.abs(this.zoom - 1) > 0.05;
    const targetDiff = this.controls.target.distanceTo(DEFAULT_TARGET) > 0.12;
    const angleDiff = this.camera.position.distanceTo(DEFAULT_CAM_POS) > 0.35;
    return zoomDiff || targetDiff || angleDiff;
  }

  setBloomEnabled(enabled) {
    this.bloomEnabled = Boolean(enabled);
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

    const rg = ctx.createRadialGradient(w * 0.50, h * 0.48, w * 0.04, w * 0.50, h * 0.48, w * 0.56);
    rg.addColorStop(0, 'rgba(53, 66, 87, 0.58)');
    rg.addColorStop(0.55, 'rgba(30, 38, 52, 0.25)');
    rg.addColorStop(1, 'rgba(22, 28, 39, 0.0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);

    this.bgTex.needsUpdate = true;
  }

  _drawWindowSky(topCol, botCol, mode = 'morning') {
    const ctx = this.winSkyCanvas.getContext('2d');
    const w = this.winSkyCanvas.width;
    const h = this.winSkyCanvas.height;
    const s = w / 256;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#' + topCol.getHexString());
    g.addColorStop(1, '#' + botCol.getHexString());
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    if (mode === 'night') {
      ctx.fillStyle = 'rgba(255, 246, 210, 0.92)';
      for (const [sx, sy, sr] of [[42, 46, 2.4], [148, 66, 3.0], [88, 128, 2.0], [198, 102, 2.4], [118, 38, 2.6], [220, 44, 2.0]]) {
        ctx.beginPath();
        ctx.arc(sx * s, sy * s, sr * s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255, 242, 196, 0.94)';
      ctx.beginPath();
      ctx.arc(212 * s, 68 * s, 16 * s, 0, Math.PI * 2);
      ctx.fill();
      // Twilight outdoor pine/tree canopy along lower sill
      ctx.fillStyle = '#1E333E';
      for (const [tx, ty, tr] of [[24, 238, 42], [78, 244, 46], [138, 240, 44], [194, 242, 48], [240, 236, 40]]) {
        ctx.beginPath();
        ctx.arc(tx * s, ty * s, tr * s, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = mode === 'dusk' ? 'rgba(255, 224, 198, 0.72)' : 'rgba(255, 255, 255, 0.84)';
      for (const [cx, cy, r] of [[58, 92, 26], [88, 86, 33], [118, 94, 24], [174, 122, 25], [202, 116, 32], [228, 124, 22]]) {
        ctx.beginPath();
        ctx.arc(cx * s, cy * s, r * s, 0, Math.PI * 2);
        ctx.fill();
      }
      // Cozy Ghibli outdoor foliage hills & leafy treetops visible through the window
      ctx.fillStyle = mode === 'dusk' ? '#567862' : '#6FA37A';
      for (const [tx, ty, tr] of [[24, 242, 44], [76, 248, 48], [134, 242, 42], [190, 246, 50], [238, 238, 42]]) {
        ctx.beginPath();
        ctx.arc(tx * s, ty * s, tr * s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = mode === 'dusk' ? '#6D8F74' : '#88BA8E';
      for (const [tx, ty, tr] of [[48, 232, 28], [108, 234, 30], [166, 230, 32], [220, 232, 28]]) {
        ctx.beginPath();
        ctx.arc(tx * s, ty * s, tr * s, 0, Math.PI * 2);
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

    const floorPatch = new T.Mesh(new T.PlaneGeometry(5.4, 3.6), this.sunbeamMat);
    floorPatch.rotation.x = -Math.PI / 2;
    floorPatch.rotation.z = -0.18;
    floorPatch.position.set(-1.95, 0.014, 0.35);

    const rayPlane = new T.Mesh(new T.PlaneGeometry(4.8, 1.85), this.sunbeamMat);
    rayPlane.position.set(-3.1, 1.12, 0.2);
    rayPlane.rotation.y = Math.PI * 0.08;
    rayPlane.rotation.z = -0.56;

    group.add(floorPatch, rayPlane);
    return group;
  }

  _buildDustMotes() {
    const count = 34;
    const positions = new Float32Array(count * 3);
    const meta = [];
    for (let i = 0; i < count; i++) {
      const bx = -4.3 + Math.random() * 4.6;
      const by = 0.45 + Math.random() * 1.9;
      const bz = -1.8 + Math.random() * 3.6;
      positions[i * 3] = bx;
      positions[i * 3 + 1] = by;
      positions[i * 3 + 2] = bz;
      meta.push({ bx, by, bz, phase: Math.random() * Math.PI * 2, speed: 0.35 + Math.random() * 0.45 });
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(positions, 3));
    const mat = new T.PointsMaterial({
      map: createMoteSpriteTexture(),
      size: 0.08,
      transparent: true,
      opacity: 0.22,
      blending: T.AdditiveBlending,
      depthWrite: false,
      color: '#FFF4D0'
    });
    const points = new T.Points(geo, mat);
    points.visible = !this.reducedMotion;
    return { points, geo, mat, meta };
  }

  _rebuildBeakerBubbles() {
    this.ambientBubbles = [];
    for (let i = 0; i < this.ambientBubbleMesh.count; i++) this.ambientBubbleMesh.setMatrixAt(i, ZERO_MAT);
    this.ambientBubbleMesh.instanceMatrix.needsUpdate = true;
  }

  syncLabGameplay({ experiments = [], apparatus = [], materials = {}, catalogById = null, onBenchBadgeClick = null, isVisiting = false } = {}) {
    this.benchSims?.sync(this.placedEntries, experiments, onBenchBadgeClick, { isVisiting });
    this.cupboardDisplay?.sync(this.placedEntries, catalogById, apparatus, materials);
  }

  _buildSchoolLabAccents() {
    const grp = new T.Group();
    grp.name = 'StyleAccents_school_lab';

    // 1. Wide vibrant emerald chalkboard with HKDSE chemistry chalk notes & diagrams
    const cbCanvas = document.createElement('canvas');
    cbCanvas.width = 1024;
    cbCanvas.height = 448;
    const c = cbCanvas.getContext('2d');
    const bg = c.createLinearGradient(0, 0, 1024, 448);
    bg.addColorStop(0, '#1F5E4B');
    bg.addColorStop(1, '#194B3C');
    c.fillStyle = bg;
    c.fillRect(0, 0, 1024, 448);
    c.fillStyle = 'rgba(255,255,255,0.04)';
    for (let i = 0; i < 6; i++) {
      c.beginPath();
      c.ellipse(180 + i * 140, 220 + (i % 2) * 40, 110, 80, 0.2, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = '#FFFFFF';
    c.font = 'bold 40px Georgia, serif';
    c.fillText('HKDSE Chemistry Lab · Explore & Discover!', 44, 68);
    c.strokeStyle = 'rgba(253,224,71,0.75)';
    c.lineWidth = 3;
    c.beginPath(); c.moveTo(44, 88); c.lineTo(740, 88); c.stroke();

    c.font = 'bold 28px ui-monospace, Menlo, monospace';
    c.fillStyle = '#FDE047';
    c.fillText('Today: Acid–Base Titration & Energetic Redox', 44, 144);
    c.fillStyle = '#F0FDF4';
    c.font = '26px ui-monospace, Menlo, monospace';
    c.fillText('HCl(aq) + NaOH(aq) → NaCl(aq) + H₂O(l)', 44, 206);
    c.fillText('n = m / M = C × V (dm³)', 44, 260);
    c.fillText('pH = −log₁₀[H⁺(aq)]', 44, 314);
    c.fillStyle = '#86EFAC';
    c.fillText('Stay curious · Ask questions · Have fun!', 44, 388);

    c.strokeStyle = 'rgba(255,255,255,0.85)';
    c.lineWidth = 4;
    c.beginPath(); c.moveTo(800, 165); c.lineTo(800, 305); c.lineTo(920, 305); c.lineTo(920, 165); c.stroke();
    c.fillStyle = 'rgba(56,189,248,0.38)';
    c.fillRect(804, 232, 112, 69);
    c.fillStyle = '#FDE047';
    c.font = 'bold 22px sans-serif';
    c.fillText('0.10 M', 824, 276);

    const cbTex = new T.CanvasTexture(cbCanvas);
    cbTex.colorSpace = T.SRGBColorSpace;
    const frameMat = new T.MeshStandardMaterial({ color: '#B87B44', roughness: 0.48, metalness: 0.04 });
    const boardMat = new T.MeshStandardMaterial({ map: cbTex, roughness: 0.82, metalness: 0.0 });
    const board = new T.Mesh(new T.BoxGeometry(4.2, 1.55, 0.08), frameMat);
    board.position.set(0, 1.95, -4.86);
    board.castShadow = true;
    const face = new T.Mesh(new T.PlaneGeometry(3.98, 1.34), boardMat);
    face.position.set(0, 1.95, -4.815);
    const chalkTray = new T.Mesh(new T.BoxGeometry(4.28, 0.07, 0.16), frameMat);
    chalkTray.position.set(0, 1.15, -4.78);
    grp.add(board, face, chalkTray);

    // Colorful chalk sticks on tray
    for (const [cx, col] of [[-1.4, '#FFFFFF'], [-1.15, '#FDE047'], [-0.9, '#FCA5A5'], [-0.65, '#93C5FD']]) {
      const chalk = new T.Mesh(new T.CylinderGeometry(0.018, 0.018, 0.12, 8), new T.MeshStandardMaterial({ color: col, roughness: 0.9 }));
      chalk.rotation.z = Math.PI / 2;
      chalk.position.set(cx, 1.2, -4.74);
      grp.add(chalk);
    }

    // 2. Lab Safety Rules Poster on back-right wall
    const spCanvas = document.createElement('canvas');
    spCanvas.width = 512;
    spCanvas.height = 640;
    const s = spCanvas.getContext('2d');
    s.fillStyle = '#FFFFFF';
    s.fillRect(0, 0, 512, 640);
    s.fillStyle = '#16A34A';
    s.fillRect(0, 0, 512, 112);
    s.fillStyle = '#FFFFFF';
    s.font = 'bold 42px system-ui, sans-serif';
    s.fillText('LAB SAFETY', 124, 72);
    s.font = 'bold 28px system-ui, sans-serif';
    const rules = ['1. Safety Goggles On', '2. No Food or Drinks', '3. Clean Up Spills', '4. Wash Glassware', '5. Eye-Wash Station'];
    rules.forEach((rTxt, idx) => {
      s.fillStyle = idx % 2 === 0 ? '#ECFDF5' : '#FFFFFF';
      s.fillRect(28, 148 + idx * 88, 456, 70);
      s.fillStyle = '#14532D';
      s.fillText(rTxt, 52, 193 + idx * 88);
    });
    const spTex = new T.CanvasTexture(spCanvas);
    spTex.colorSpace = T.SRGBColorSpace;
    const posterFrame = new T.Mesh(new T.BoxGeometry(1.15, 1.44, 0.06), frameMat);
    posterFrame.position.set(3.25, 1.92, -4.87);
    const posterFace = new T.Mesh(new T.PlaneGeometry(1.03, 1.32), new T.MeshStandardMaterial({ map: spTex, roughness: 0.68 }));
    posterFace.position.set(3.25, 1.92, -4.835);
    grp.add(posterFrame, posterFace);

    // 3. Emergency Eye-Wash & Green Cross sign above right wash bay
    const ewMat = new T.MeshStandardMaterial({ color: '#16A34A', roughness: 0.4 });
    const ewSign = new T.Mesh(new T.BoxGeometry(0.66, 0.66, 0.05), ewMat);
    ewSign.position.set(4.3, 2.35, -4.87);
    const whiteMat = new T.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.4 });
    const crossH = new T.Mesh(new T.BoxGeometry(0.42, 0.14, 0.02), whiteMat);
    crossH.position.set(4.3, 2.35, -4.84);
    const crossV = new T.Mesh(new T.BoxGeometry(0.14, 0.42, 0.02), whiteMat);
    crossV.position.set(4.3, 2.35, -4.84);
    grp.add(ewSign, crossH, crossV);

    // 4. Non-blocking slim wall-wash LED accent strips along back chalkboard & upper cornice (no overhead bars!)
    const ledHousingMat = new T.MeshStandardMaterial({ color: '#F1F5F9', metalness: 0.35, roughness: 0.3 });
    const ledGlowMat = new T.MeshStandardMaterial({ color: '#FFFDF5', emissive: '#FEF3C7', emissiveIntensity: 1.0, roughness: 0.2 });
    const boardLedBar = new T.Mesh(new T.BoxGeometry(4.1, 0.06, 0.12), ledHousingMat);
    boardLedBar.position.set(0, 3.04, -4.82);
    const boardLedStrip = new T.Mesh(new T.BoxGeometry(3.9, 0.03, 0.08), ledGlowMat);
    boardLedStrip.position.set(0, 3.005, -4.81);
    grp.add(boardLedBar, boardLedStrip);

    // 4b. Large sunlit school classroom windows on the left wall + golden sunbeam floor patch
    const winCanvas = document.createElement('canvas');
    winCanvas.width = 256;
    winCanvas.height = 256;
    const wc = winCanvas.getContext('2d');
    const skyG = wc.createLinearGradient(0, 0, 0, 256);
    skyG.addColorStop(0, '#7DD3FC');
    skyG.addColorStop(0.55, '#BAE6FD');
    skyG.addColorStop(1, '#FEF9C3');
    wc.fillStyle = skyG;
    wc.fillRect(0, 0, 256, 256);
    wc.fillStyle = 'rgba(255,255,255,0.65)';
    wc.beginPath(); wc.arc(195, 58, 32, 0, Math.PI * 2); wc.fill();
    wc.beginPath(); wc.ellipse(85, 92, 48, 22, 0, 0, Math.PI * 2); wc.fill();
    const winTex = new T.CanvasTexture(winCanvas);
    winTex.colorSpace = T.SRGBColorSpace;
    const winPaneMat = new T.MeshStandardMaterial({
      map: winTex,
      emissive: '#FFFBEB',
      emissiveMap: winTex,
      emissiveIntensity: 0.48,
      roughness: 0.15
    });
    const winFrameMat = new T.MeshStandardMaterial({ color: '#FAF8F5', roughness: 0.42 });
    const sillMat = new T.MeshStandardMaterial({ color: '#C58D56', roughness: 0.52 });

    for (const wz of [-2.1, -0.1, 1.9]) {
      const wFrame = new T.Mesh(new T.BoxGeometry(0.08, 1.65, 1.55), winFrameMat);
      wFrame.position.set(-4.88, 2.02, wz);
      const wPane = new T.Mesh(new T.PlaneGeometry(1.38, 1.48), winPaneMat);
      wPane.rotation.y = Math.PI / 2;
      wPane.position.set(-4.835, 2.02, wz);
      const mullionV = new T.Mesh(new T.BoxGeometry(0.05, 1.48, 0.05), winFrameMat);
      mullionV.position.set(-4.83, 2.02, wz);
      const mullionH = new T.Mesh(new T.BoxGeometry(0.05, 0.05, 1.42), winFrameMat);
      mullionH.position.set(-4.83, 2.02, wz);
      const sill = new T.Mesh(new T.BoxGeometry(0.24, 0.07, 1.68), sillMat);
      sill.position.set(-4.81, 1.18, wz);
      grp.add(wFrame, wPane, mullionV, mullionH, sill);
    }

    // Cheerful window-sill potted plants on left windows
    const potMat = new T.MeshStandardMaterial({ color: '#D97757', roughness: 0.65 });
    const leafMat = new T.MeshStandardMaterial({ color: '#22C55E', roughness: 0.55 });
    for (const pz of [-2.1, 1.9]) {
      const pot = new T.Mesh(new T.CylinderGeometry(0.09, 0.07, 0.14, 12), potMat);
      pot.position.set(-4.78, 1.28, pz);
      const leaves = new T.Mesh(new T.DodecahedronGeometry(0.13, 0), leafMat);
      leaves.position.set(-4.78, 1.42, pz);
      grp.add(pot, leaves);
    }

    // Soft warm sunlight floor patches & gentle diagonal sunbeams
    const sunPatchMat = new T.MeshBasicMaterial({
      color: '#FEF3C7',
      transparent: true,
      opacity: 0.14,
      depthWrite: false
    });
    for (const sz of [-2.1, -0.1, 1.9]) {
      const patch = new T.Mesh(new T.PlaneGeometry(2.2, 1.25), sunPatchMat);
      patch.rotation.x = -Math.PI / 2;
      patch.position.set(-2.95, 0.012, sz);
      grp.add(patch);
    }

    // 5. Mounted warm oak reagent bottle shelf on left-back upper wall
    const shelfPlank = new T.Mesh(new T.BoxGeometry(2.0, 0.07, 0.28), frameMat);
    shelfPlank.position.set(-3.35, 1.88, -4.74);
    grp.add(shelfPlank);
    const bottleColors = ['#38BDF8', '#FBBF24', '#34D399', '#A78BFA', '#F87171', '#60A5FA'];
    bottleColors.forEach((col, i) => {
      const bMat = new T.MeshStandardMaterial({ color: col, roughness: 0.2, metalness: 0.05, transparent: true, opacity: 0.88 });
      const bMesh = new T.Mesh(new T.CylinderGeometry(0.065, 0.065, 0.22 + (i % 2) * 0.05, 12), bMat);
      bMesh.position.set(-4.1 + i * 0.30, 2.04, -4.74);
      const cap = new T.Mesh(new T.CylinderGeometry(0.036, 0.036, 0.05, 10), new T.MeshStandardMaterial({ color: '#334155', roughness: 0.5 }));
      cap.position.set(-4.1 + i * 0.30, 2.18 + (i % 2) * 0.05, -4.74);
      grp.add(bMesh, cap);
    });

    // 6. Safety Shower / Eyewash Column (back-right safety zone)
    const pipeMat = new T.MeshStandardMaterial({ color: '#16A34A', metalness: 0.35, roughness: 0.38 });
    const brassMat = new T.MeshStandardMaterial({ color: '#D97706', metalness: 0.78, roughness: 0.26 });
    const showerCol = new T.Mesh(new T.CylinderGeometry(0.04, 0.04, 2.55, 12), pipeMat);
    showerCol.position.set(4.55, 1.275, -4.65);
    const showerArm = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.42, 10), pipeMat);
    showerArm.rotation.x = Math.PI / 2;
    showerArm.position.set(4.55, 2.48, -4.45);
    const showerHead = new T.Mesh(new T.ConeGeometry(0.14, 0.14, 16), brassMat);
    showerHead.position.set(4.55, 2.38, -4.25);
    const eyewashBowl = new T.Mesh(new T.CylinderGeometry(0.16, 0.11, 0.09, 16), new T.MeshStandardMaterial({ color: '#E2E8F0', metalness: 0.7, roughness: 0.25 }));
    eyewashBowl.position.set(4.55, 1.02, -4.45);
    grp.add(showerCol, showerArm, showerHead, eyewashBowl);

    // Fire extinguisher box tucked cleanly on back-left wall
    const feCabinet = new T.Mesh(new T.BoxGeometry(0.34, 0.72, 0.08), new T.MeshStandardMaterial({ color: '#DC2626', roughness: 0.38, metalness: 0.25 }));
    feCabinet.position.set(-4.52, 1.35, -4.86);
    const feGlass = new T.Mesh(new T.BoxGeometry(0.22, 0.46, 0.09), new T.MeshStandardMaterial({ color: '#FEF2F2', transparent: true, opacity: 0.55, roughness: 0.15 }));
    feGlass.position.set(-4.52, 1.38, -4.85);
    grp.add(feCabinet, feGlass);

    // Fume hood exhaust duct tucked cleanly flush against back-left corner
    const duct = new T.Mesh(new T.CylinderGeometry(0.16, 0.16, 1.5, 14), ledHousingMat);
    duct.position.set(-4.72, 2.85, -4.25);
    grp.add(duct);

    // Long School Chemistry Benches with Integrated Ceramic Sinks, Gooseneck Faucets & Reagent Racks
    const benchWoodMat = new T.MeshStandardMaterial({ color: '#B47B44', roughness: 0.48 });
    const benchTopMat = new T.MeshStandardMaterial({ color: '#1E293B', roughness: 0.28, metalness: 0.12 });
    const sinkCeramicMat = new T.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.18 });
    const chromeMat = new T.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.18, metalness: 0.85 });
    const bottleCols = ['#38BDF8', '#10B981', '#F59E0B', '#F43F5E'];

    for (const side of [-1, 1]) {
      const bx = side * 4.35;
      const bGroup = new T.Group();
      bGroup.position.set(bx, 0, -0.65);

      // Long bench cabinet + chemical-resistant epoxy top
      const cabinet = new T.Mesh(new T.BoxGeometry(0.86, 0.78, 3.35), benchWoodMat);
      cabinet.position.set(0, 0.39, 0);
      cabinet.castShadow = true;
      cabinet.receiveShadow = true;
      const top = new T.Mesh(new T.BoxGeometry(0.94, 0.06, 3.44), benchTopMat);
      top.position.set(0, 0.81, 0);
      top.castShadow = true;
      bGroup.add(cabinet, top);

      // 2 Integrated Ceramic Sinks + Metallic Gooseneck Faucets per long bench
      for (const sz of [-0.95, 0.95]) {
        const basin = new T.Mesh(new T.BoxGeometry(0.42, 0.08, 0.46), sinkCeramicMat);
        basin.position.set(0, 0.835, sz);
        const basinInner = new T.Mesh(new T.BoxGeometry(0.32, 0.05, 0.36), new T.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.25 }));
        basinInner.position.set(0, 0.855, sz);
        const tapStem = new T.Mesh(new T.CylinderGeometry(0.018, 0.022, 0.24, 10), chromeMat);
        tapStem.position.set(side * 0.22, 0.96, sz);
        const tapNeck = new T.Mesh(new T.TorusGeometry(0.075, 0.015, 8, 16, Math.PI), chromeMat);
        tapNeck.rotation.y = side > 0 ? 0 : Math.PI;
        tapNeck.position.set(side * 0.145, 1.07, sz);
        bGroup.add(basin, basinInner, tapStem, tapNeck);
      }

      // Upper Reagent Rack + Colorful Chemical Bottles
      const rackPost1 = new T.Mesh(new T.CylinderGeometry(0.022, 0.022, 0.46, 8), chromeMat);
      rackPost1.position.set(0, 1.05, -0.45);
      const rackPost2 = new T.Mesh(new T.CylinderGeometry(0.022, 0.022, 0.46, 8), chromeMat);
      rackPost2.position.set(0, 1.05, 0.45);
      const shelf = new T.Mesh(new T.BoxGeometry(0.28, 0.035, 1.1), benchWoodMat);
      shelf.position.set(0, 1.24, 0);
      bGroup.add(rackPost1, rackPost2, shelf);

      bottleCols.forEach((bCol, bi) => {
        const bottle = new T.Mesh(
          new T.CylinderGeometry(0.035, 0.04, 0.14, 10),
          new T.MeshStandardMaterial({ color: bCol, roughness: 0.2, transparent: true, opacity: 0.86 })
        );
        bottle.position.set(0, 1.33, -0.34 + bi * 0.22);
        bGroup.add(bottle);
      });

      grp.add(bGroup);
    }

    grp.visible = false;
    return grp;
  }

  _buildExtraStudentStyleAccents(styleId) {
    const grp = new T.Group();
    grp.name = `StyleAccents_${styleId}`;
    const makeMat = (color, opts = {}) => new T.MeshStandardMaterial({ color, roughness: opts.roughness ?? 0.5, metalness: opts.metalness ?? 0.1, ...opts });

    if (styleId === 'gold_vault') {
      const gold = makeMat('#F59E0B', { metalness: 0.85, roughness: 0.22 });
      const emerald = makeMat('#064E3B', { roughness: 0.55 });
      const amberGlow = makeMat('#FDE047', { emissive: '#F59E0B', emissiveIntensity: 0.85, roughness: 0.2 });
      const arch = new T.Mesh(new T.TorusGeometry(1.55, 0.09, 12, 32, Math.PI), gold);
      arch.position.set(0, 1.55, -4.85);
      grp.add(arch);
      for (const x of [-1.55, 1.55]) {
        const col = new T.Mesh(new T.CylinderGeometry(0.09, 0.10, 1.55, 12), emerald);
        col.position.set(x, 0.775, -4.85);
        const orb = new T.Mesh(new T.SphereGeometry(0.15, 14, 10), amberGlow);
        orb.position.set(x, 1.72, -4.85);
        grp.add(col, orb);
      }
      // Coffered golden ceiling ribs
      for (const z of [-2.4, 0.0, 2.4]) {
        const beam = new T.Mesh(new T.BoxGeometry(9.6, 0.12, 0.18), gold);
        beam.position.set(0, 3.38, z);
        grp.add(beam);
      }
    } else if (styleId === 'copper_earth') {
      const copper = makeMat('#C86D44', { metalness: 0.78, roughness: 0.28 });
      const zinc = makeMat('#94A3B8', { metalness: 0.65, roughness: 0.35 });
      const coil = new T.Mesh(new T.TorusKnotGeometry(0.42, 0.045, 48, 8, 2, 3), copper);
      coil.position.set(-2.4, 2.05, -4.82);
      const rack = new T.Mesh(new T.BoxGeometry(2.6, 0.09, 0.24), zinc);
      rack.position.set(2.2, 1.75, -4.78);
      grp.add(coil, rack);
      for (const [bx, col] of [[1.4, '#34D399'], [2.0, '#F59E0B'], [2.6, '#38BDF8']]) {
        const jar = new T.Mesh(new T.CylinderGeometry(0.09, 0.09, 0.26, 12), makeMat(col, { transparent: true, opacity: 0.85 }));
        jar.position.set(bx, 1.92, -4.78);
        grp.add(jar);
      }
      for (const x of [-3.0, 0, 3.0]) {
        const truss = new T.Mesh(new T.BoxGeometry(0.14, 0.16, 9.4), copper);
        truss.position.set(x, 3.36, 0);
        grp.add(truss);
      }
    } else if (styleId === 'nordic_glass') {
      const birch = makeMat('#DFD2BC', { roughness: 0.62 });
      const glass = makeMat('#DCEEFF', { roughness: 0.12, transparent: true, opacity: 0.35 });
      for (const x of [-3.2, -1.2, 1.2, 3.2]) {
        const mullion = new T.Mesh(new T.BoxGeometry(0.12, 3.1, 0.12), birch);
        mullion.position.set(x, 1.55, -4.88);
        grp.add(mullion);
      }
      const pane = new T.Mesh(new T.PlaneGeometry(7.2, 2.3), glass);
      pane.position.set(0, 1.85, -4.92);
      const skylight = new T.Mesh(new T.BoxGeometry(4.8, 0.06, 2.8), glass);
      skylight.position.set(0, 3.42, -0.4);
      grp.add(pane, skylight);
    } else if (styleId === 'kyoto_zen') {
      const cedar = makeMat('#8B5E3C', { roughness: 0.68 });
      const paper = makeMat('#FAF3E3', { emissive: '#FFE8BA', emissiveIntensity: 0.22, roughness: 0.85 });
      for (const x of [-2.4, 2.4]) {
        const frame = new T.Mesh(new T.BoxGeometry(1.8, 2.3, 0.07), cedar);
        frame.position.set(x, 1.65, -4.88);
        const shoji = new T.Mesh(new T.PlaneGeometry(1.62, 2.12), paper);
        shoji.position.set(x, 1.65, -4.835);
        grp.add(frame, shoji);
      }
      for (const z of [-3.0, -1.0, 1.0, 3.0]) {
        const slat = new T.Mesh(new T.BoxGeometry(9.2, 0.07, 0.09), cedar);
        slat.position.set(0, 3.38, z);
        grp.add(slat);
      }
      const lantern = new T.Mesh(new T.SphereGeometry(0.24, 16, 12), makeMat('#FFF3D1', { emissive: '#FFCC66', emissiveIntensity: 0.75 }));
      lantern.position.set(0, 2.95, -2.5);
      grp.add(lantern);
    } else if (styleId === 'cyber_quantum') {
      const neon = makeMat('#38BDF8', { emissive: '#0EA5E9', emissiveIntensity: 1.6, roughness: 0.2 });
      const mag = makeMat('#EC4899', { emissive: '#EC4899', emissiveIntensity: 1.2, roughness: 0.2 });
      const slate = makeMat('#1E293B', { metalness: 0.55, roughness: 0.35 });
      for (const [i, x] of [[-2.2, 0], [0, 1], [2.2, 2]].map((v, idx) => [idx, v[0]])) {
        const hex = new T.Mesh(new T.TorusGeometry(0.58, 0.045, 8, 6), i === 1 ? mag : neon);
        hex.position.set(x, 1.95, -4.84);
        grp.add(hex);
      }
      const gantry = new T.Mesh(new T.BoxGeometry(6.8, 0.12, 0.28), slate);
      gantry.position.set(0, 3.25, -2.2);
      const strip = new T.Mesh(new T.BoxGeometry(6.4, 0.04, 0.08), neon);
      strip.position.set(0, 3.18, -2.2);
      grp.add(gantry, strip);
    } else if (styleId === 'art_deco') {
      const gold = makeMat('#D4AF37', { metalness: 0.88, roughness: 0.24 });
      const emerald = makeMat('#1F4E42', { roughness: 0.6 });
      for (const x of [-3.6, -1.6, 1.6, 3.6]) {
        const pilaster = new T.Mesh(new T.BoxGeometry(0.24, 3.1, 0.14), emerald);
        pilaster.position.set(x, 1.55, -4.86);
        const cap = new T.Mesh(new T.BoxGeometry(0.32, 0.16, 0.18), gold);
        cap.position.set(x, 3.06, -4.85);
        grp.add(pilaster, cap);
      }
      const sun = new T.Mesh(new T.TorusGeometry(0.72, 0.055, 10, 24), gold);
      sun.position.set(0, 2.05, -4.84);
      const crown = new T.Mesh(new T.TorusGeometry(1.1, 0.04, 8, 24, Math.PI), gold);
      crown.position.set(0, 2.05, -4.84);
      grp.add(sun, crown);
    } else if (styleId === 'steampunk_brass') {
      const copper = makeMat('#C8734A', { metalness: 0.85, roughness: 0.28 });
      const brass = makeMat('#D4A338', { metalness: 0.86, roughness: 0.25 });
      const pipe = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 8.2, 12), copper);
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(0, 2.75, -4.78);
      grp.add(pipe);
      for (const x of [-2.0, 2.0]) {
        const gauge = new T.Mesh(new T.CylinderGeometry(0.26, 0.26, 0.08, 18), brass);
        gauge.rotation.x = Math.PI / 2;
        gauge.position.set(x, 2.25, -4.82);
        const gear = new T.Mesh(new T.TorusGeometry(0.36, 0.04, 6, 12), copper);
        gear.position.set(x, 2.25, -4.85);
        grp.add(gauge, gear);
      }
    } else if (styleId === 'crystal_cavern') {
      const crystal = makeMat('#A78BFA', { emissive: '#7C3AED', emissiveIntensity: 0.55, roughness: 0.15, metalness: 0.15 });
      for (const [x, h] of [[-3.4, 0.95], [-2.9, 1.35], [3.1, 1.2], [3.5, 0.88]]) {
        const shard = new T.Mesh(new T.ConeGeometry(0.22, h, 6), crystal);
        shard.position.set(x, h * 0.5, -4.65);
        grp.add(shard);
      }
      for (const [cx, cz] of [[-2.4, -2.0], [2.4, -1.8], [0, -3.2]]) {
        const stal = new T.Mesh(new T.ConeGeometry(0.16, 0.65, 6), crystal);
        stal.rotation.x = Math.PI;
        stal.position.set(cx, 3.15, cz);
        grp.add(stal);
      }
    } else if (styleId === 'paris_atelier') {
      const gold = makeMat('#D8B57C', { metalness: 0.72, roughness: 0.3 });
      const mirror = makeMat('#E2EEF8', { metalness: 0.9, roughness: 0.08 });
      const frame = new T.Mesh(new T.BoxGeometry(2.2, 2.3, 0.07), gold);
      frame.position.set(0, 1.85, -4.88);
      const glass = new T.Mesh(new T.PlaneGeometry(1.96, 2.06), mirror);
      glass.position.set(0, 1.85, -4.835);
      const chand = new T.Mesh(new T.TorusGeometry(0.55, 0.04, 8, 24), gold);
      chand.rotation.x = Math.PI / 2;
      chand.position.set(0, 3.15, -1.6);
      grp.add(frame, glass, chand);
    } else if (styleId === 'aurora_ice') {
      const ice = makeMat('#BAE6FD', { emissive: '#22D3EE', emissiveIntensity: 0.45, transparent: true, opacity: 0.72, roughness: 0.15 });
      const ribbon = new T.Mesh(new T.TorusGeometry(2.4, 0.09, 10, 32, Math.PI), ice);
      ribbon.position.set(0, 1.4, -4.84);
      const rib2 = new T.Mesh(new T.TorusGeometry(1.6, 0.06, 8, 28, Math.PI), ice);
      rib2.position.set(0, 1.4, -4.82);
      grp.add(ribbon, rib2);
    }

    grp.visible = false;
    return grp;
  }

  _registerShellMaterials(root) {
    this.shellMaterials = { wall: [], floor: [], trim: [], plinth: [], wood: [], sky: [], led: [], pt: [], cork: [], rug: [] };
    this.styleAccentGroups = new Map();
    this.backdropClusters = new Map();
    this.wallGroups = { front: [], back: [], left: [], right: [], ceiling: [] };
    this.rugMesh = null;
    this.rugDefaultPos = null;
    this.loungeMesh = null;
    const shadowCastNames = new Set([
      'LeftWall', 'WindowSill', 'WindowHead', 'WindowTransom',
      'CeilingBeamMain', 'CeilingFrieze', 'HangingPlantBeam',
      'SillPot', 'SillPotRim', 'SillFlask1', 'SillFlask2', 'FallbackWallX'
    ]);

    root.updateMatrixWorld(true);
    const seenMats = new Set();

    root.traverse((o) => {
      if (o.name?.startsWith('StyleAccents_')) {
        const key = o.name.slice('StyleAccents_'.length);
        if (STARTER_STYLE_IDS.includes(key)) {
          this.styleAccentGroups.set(key, o);
        }
      }
      if (!o.isMesh) return;
      const n = o.name || '';
      if (n === 'FrontWall') this.wallGroups.front.push(o);
      else if (n === 'BackWall' || n === 'BackCrownTrim' || n === 'BackBaseboard') this.wallGroups.back.push(o);
      else if (n === 'LeftWall' || n === 'LeftCrownTrim' || n === 'LeftBaseboard' || n === 'FallbackWallX' || n.startsWith('Window')) this.wallGroups.left.push(o);
      else if (n === 'RightWall' || n === 'RightCrownTrim' || n === 'RightBaseboard' || n.startsWith('Door') || n === 'ExitBeacon' || n === 'ExitThreshold') this.wallGroups.right.push(o);
      else if (n === 'LabCeiling') this.wallGroups.ceiling.push(o);
      if (o.name === 'CozyRug') {
        this.rugMesh = o;
        this.rugDefaultPos = { x: o.position.x, y: o.position.y, z: o.position.z };
      }
      if (o.name === 'LoungeMat') { this.loungeMesh = o; o.visible = false; }
      o.receiveShadow = true;
      o.castShadow =
        shadowCastNames.has(o.name) ||
        o.name.startsWith('WindowMullion') ||
        o.name.startsWith('BeamRafter') ||
        o.name.startsWith('ClassicBeam') ||
        o.name.startsWith('CoastalLouver');

      for (const mat of [o.material].flat()) {
        if (seenMats.has(mat)) continue;
        seenMats.add(mat);
        if (o.name === 'LoungeMat') {
          mat.map = this.loungeMatTex;
          mat.color.set('#ffffff');
          mat.roughness = 0.92;
          mat.envMapIntensity = 0.25;
          mat.needsUpdate = true;
          continue;
        }
        if (mat.name === 'mat_wall') {
          this.shellMaterials.wall.push(mat);
          mat.map = this.wallPlasterTex;
          if (mat.aoMap) mat.aoMapIntensity = 0.36;
          mat.roughness = 0.90;
          mat.metalness = 0.0;
          mat.envMapIntensity = 0.18;
          mat.needsUpdate = true;
        } else if (mat.name === 'mat_floor') {
          if (o.geometry?.attributes?.position && o.geometry?.attributes?.uv && !o.geometry.userData?.planarFloorUvFixed) {
            const pos = o.geometry.attributes.position;
            const norm = o.geometry.attributes.normal;
            const uv = o.geometry.attributes.uv;
            const ox = o.position.x || 0;
            const oz = o.position.z || 0;
            for (let i = 0; i < pos.count; i++) {
              const ny = norm ? norm.getY(i) : 1;
              if (ny > 0.5) {
                const wx = pos.getX(i) + ox;
                const wz = pos.getZ(i) + oz;
                uv.setXY(i, (wx + 5.0) / 10.0, (wz + 5.0) / 10.0);
              }
            }
            uv.needsUpdate = true;
            o.geometry.userData.planarFloorUvFixed = true;
          }
          this.shellMaterials.floor.push(mat);
          mat.map = this.woodFloorTex.map;
          mat.bumpMap = this.woodFloorTex.bumpMap;
          mat.bumpScale = 0.006;
          mat.roughnessMap = this.woodFloorTex.roughnessMap;
          mat.roughness = 0.62;
          mat.envMapIntensity = 0.38;
          if (mat.aoMap) mat.aoMapIntensity = 0.36;
          mat.needsUpdate = true;
        } else if (mat.name === 'mat_rug') {
          this.shellMaterials.rug.push(mat);
          mat.map = this.rugTex;
          mat.color.set('#ffffff');
          mat.roughness = 0.94;
          mat.envMapIntensity = 0.20;
          if (mat.aoMap) mat.aoMapIntensity = 0.28;
          mat.needsUpdate = true;
        } else if (mat.name === 'mat_pt_board') {
          this.shellMaterials.pt.push(mat);
          mat.map = this.ptBoardTex;
          mat.color.set('#ffffff');
          mat.roughness = 0.72;
          mat.envMapIntensity = 0.28;
          if (mat.aoMap) mat.aoMapIntensity = 0.30;
          mat.needsUpdate = true;
        } else if (mat.name === 'mat_cork_board') {
          this.shellMaterials.cork.push(mat);
          mat.map = this.corkBoardTex;
          mat.color.set('#ffffff');
          mat.roughness = 0.86;
          mat.envMapIntensity = 0.25;
          if (mat.aoMap) mat.aoMapIntensity = 0.30;
          mat.needsUpdate = true;
        } else if (mat.name === 'mat_trim') {
          this.shellMaterials.trim.push(mat);
          mat.roughness = 0.58;
          mat.envMapIntensity = 0.42;
          if (mat.aoMap) mat.aoMapIntensity = 0.36;
        } else if (mat.name === 'mat_plinth') {
          this.shellMaterials.plinth.push(mat);
          mat.roughness = 0.64;
          mat.envMapIntensity = 0.35;
          if (mat.aoMap) mat.aoMapIntensity = 0.36;
        } else if (mat.name === 'mat_wood') {
          this.shellMaterials.wood.push(mat);
          mat.roughness = 0.58;
          mat.envMapIntensity = 0.42;
          if (mat.aoMap) mat.aoMapIntensity = 0.36;
        } else if (mat.name === 'mat_ceiling') {
          this.shellMaterials.wall.push(mat);
          mat.roughness = 0.92;
          mat.metalness = 0.0;
          mat.envMapIntensity = 0.16;
          if (mat.aoMap) mat.aoMapIntensity = 0.32;
        } else if (mat.name === 'mat_brass') {
          mat.metalness = 0.85;
          mat.roughness = 0.28;
          mat.envMapIntensity = 1.25;
        } else if (mat.name === 'mat_steel') {
          mat.metalness = 0.80;
          mat.roughness = 0.30;
          mat.envMapIntensity = 1.15;
        } else if (mat.name === 'mat_window_sky') {
          this.shellMaterials.sky.push(mat);
          mat.map = this.winSkyTex;
          mat.emissiveMap = this.winSkyTex;
          mat.needsUpdate = true;
        } else if (mat.name === 'mat_obs_chart') {
          mat.map = this.obsChartTex;
          mat.emissiveMap = this.obsChartTex;
          mat.emissive.set('#ffffff');
          mat.emissiveIntensity = 0.72;
          mat.color.set('#ffffff');
          mat.roughness = 0.35;
          mat.needsUpdate = true;
        } else if (mat.name === 'mat_aquarium') {
          mat.map = this.aquariumTex;
          mat.emissiveMap = this.aquariumTex;
          mat.emissive.set('#ffffff');
          mat.emissiveIntensity = 0.65;
          mat.color.set('#ffffff');
          mat.roughness = 0.20;
          mat.needsUpdate = true;
        } else if (mat.name === 'mat_led') {
          this.shellMaterials.led.push(mat);
          mat.emissiveIntensity = 0.62;
          mat.needsUpdate = true;
        } else if (mat.name === 'mat_exit') {
          mat.metalness = 0.82;
          mat.roughness = 0.30;
          mat.envMapIntensity = 1.15;
          mat.emissiveIntensity = 0.0;
          mat.needsUpdate = true;
        }
      }
    });

    // 1. Register discrete default decor props (carpet/posters/shelves/display cases/tank/monitor/chart)
    //    as individually movable props. Fixed architecture (walls, floor, ceiling, window, door, beams,
    //    wainscoting, arches, shiplap, pilasters) stays 100% fixed and joins wallGroups for cutaway.
    this.movableShellProps = new Map();
    const ceilingNameRe = /(Ceiling|Beam|Hepa|Duct|DomeRib|Louver|Rafter|HangRod|HangPot|HangFoliage|Chain|Lantern|Armillary|Troffer|CoveLight)/i;
    const PROP_DEFS_BY_STYLE = {
      classic: [
        { id: 'periodic_poster', label: 'Periodic Table Poster', match: /^(PeriodicBoard|PeriodicFrame|ClassicChalkRail)$/ },
        { id: 'cork_board', label: 'Bulletin Board', match: /^(CorkBoard|CorkFrame)$/ }
      ],
      apothecary: [
        { id: 'apoth_shelf_left', label: 'Left Apothecary Shelf', match: /^Apoth(BackB|CrownB|ShB|SideB|BottleB|StopB)_-2\.9/ },
        { id: 'apoth_shelf_right', label: 'Right Apothecary Shelf', match: /^Apoth(BackB|CrownB|ShB|SideB|BottleB|StopB)_2\.9/ },
        { id: 'apoth_cabinet', label: 'Apothecary Display Case', match: /^Apoth(CaseBack|CaseSide|Crown$|Shelf|Jar|Cap)/ }
      ],
      cleanroom: [
        { id: 'clean_monitor', label: 'Lab Monitor Panel', match: /^(CleanMonitorFrame|CleanMonitorScreen)$/ }
      ],
      greenhouse: [
        { id: 'herb_shelf', label: 'Herbarium Shelf', match: /^Herb(BackPanel|Pillar|Shelf|Jar|Liq|Pot|Leaf)/ },
        { id: 'botan_shelf', label: 'Botanical Plant Rack', match: /^Botan(Shelf|Pot|Leaf)/ }
      ],
      marine: [
        { id: 'marine_tank', label: 'Electrolysis Tank', match: /^(MarineTank|MarineElectrode)/ },
        { id: 'marine_shelf', label: 'Specimen Shelf', match: /^(MarineSpecimenShelf|GlassFloat)/ }
      ],
      observatory: [
        { id: 'obs_chart', label: 'Star Chart Panel', match: /^(ObsAlcoveFrame|ObsChartGlow|ObsOrbitRing)$/ }
      ]
    };

    const childBox = new T.Box3();
    const childCenter = new T.Vector3();

    const registerPropGroup = (id, label, styleKey, objects, parentContainer, isDirectRug = false) => {
      if (isDirectRug && objects[0]) {
        const rugObj = objects[0];
        const mList = [];
        rugObj.traverse((m) => { if (m.isMesh) mList.push(m); });
        this.movableShellProps.set(id, {
          id,
          label,
          styleKey,
          pivot: rugObj,
          defaultPos: { x: rugObj.position.x, y: rugObj.position.y, z: rugObj.position.z },
          meshes: mList,
          size: { x: 2.6, y: 0.08, z: 2.0 },
          radius: 1.5,
          height: 0.1,
          cutByWall: false,
          isDirectRug: true
        });
        return;
      }

      if (!objects.length) return;
      const combinedBox = new T.Box3();
      for (const ch of objects) {
        childBox.setFromObject(ch);
        if (!childBox.isEmpty()) combinedBox.union(childBox);
      }
      if (combinedBox.isEmpty()) return;
      const center = new T.Vector3();
      const size = new T.Vector3();
      combinedBox.getCenter(center);
      combinedBox.getSize(size);
      const localCenter = parentContainer.worldToLocal(center.clone());
      const cx = localCenter.x;
      const cz = localCenter.z;

      const pivot = new T.Group();
      pivot.name = `MovableProp_${id}`;
      pivot.position.set(cx, 0, cz);
      const meshes = [];
      for (const ch of objects) {
        parentContainer.remove(ch);
        ch.position.x -= cx;
        ch.position.z -= cz;
        pivot.add(ch);
        ch.traverse((m) => { if (m.isMesh) meshes.push(m); });
      }
      parentContainer.add(pivot);

      this.movableShellProps.set(id, {
        id,
        label,
        styleKey,
        pivot,
        defaultPos: { x: cx, y: 0, z: cz },
        meshes,
        size: { x: Math.max(0.6, size.x), y: Math.max(0.6, size.y), z: Math.max(0.4, size.z) },
        radius: Math.max(0.65, Math.min(2.8, Math.hypot(size.x, size.z) * 0.42)),
        height: Math.max(0.8, size.y),
        cutByWall: false,
        isDirectRug: false
      });
    };

    if (this.rugMesh) {
      registerPropGroup('rug', 'Area Carpet', 'all', [this.rugMesh], this.rugMesh.parent || root, true);
    }

    for (const [key, grp] of this.styleAccentGroups) {
      const defs = PROP_DEFS_BY_STYLE[key] || [];
      const buckets = new Map(defs.map((d) => [d.id, []]));

      for (const ch of [...grp.children]) {
        const nm = ch.name || '';
        const matchedDef = defs.find((d) => d.match.test(nm));
        if (matchedDef) {
          buckets.get(matchedDef.id).push(ch);
          continue;
        }
        // Unmatched child is fixed architectural detail — keep non-movable & bucket for 360° cutaway
        childBox.setFromObject(ch);
        if (childBox.isEmpty()) continue;
        childBox.getCenter(childCenter);
        const lc = grp.worldToLocal(childCenter.clone());
        if (childBox.min.y > 2.35 || (ceilingNameRe.test(nm) && lc.y > 2.2)) {
          this.wallGroups.ceiling.push(ch);
          ch.visible = false;
        } else if (lc.z < -3.0) {
          this.wallGroups.back.push(ch);
        } else if (lc.x < -3.0) {
          this.wallGroups.left.push(ch);
        } else if (lc.x > 3.0) {
          this.wallGroups.right.push(ch);
        }
      }

      for (const def of defs) {
        const list = buckets.get(def.id);
        if (list && list.length > 0) {
          registerPropGroup(def.id, def.label, key, list, grp, false);
        }
      }
    }

    setGlassQuality(root, this.qualityMode === 'high');
    this.setShellStyle(this.currentShellStyle);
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

    const plinth = new T.Mesh(new T.BoxGeometry(10.60, 0.54, 10.60), plinthMat);
    plinth.position.set(0, -0.31, 0);
    const floor = new T.Mesh(new T.BoxGeometry(10.04, 0.04, 10.04), floorMat);
    floor.position.set(0, -0.02, 0);
    const wallZ = new T.Mesh(new T.BoxGeometry(10.52, 3.16, 0.26), wallMat);
    wallZ.position.set(-0.12, 1.58, -5.14);
    const wallX = new T.Mesh(new T.BoxGeometry(0.26, 3.16, 10.28), wallMat);
    wallX.name = 'FallbackWallX';
    wallX.position.set(-5.14, 1.58, -0.01);
    const skirtZ = new T.Mesh(new T.BoxGeometry(10.26, 0.18, 0.06), trimMat);
    skirtZ.position.set(-0.12, 0.09, -4.99);
    const skirtX = new T.Mesh(new T.BoxGeometry(0.06, 0.18, 10.26), trimMat);
    skirtX.position.set(-4.99, 0.09, -0.12);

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
      const schoolGrp = this._buildSchoolLabAccents();
      this.roomGroup.add(schoolGrp);
      const extraStyles = ['gold_vault', 'copper_earth', 'nordic_glass', 'kyoto_zen', 'cyber_quantum', 'art_deco', 'steampunk_brass', 'crystal_cavern', 'paris_atelier', 'aurora_ice'];
      const extraGroups = extraStyles.map((sid) => {
        const g = this._buildExtraStudentStyleAccents(sid);
        this.roomGroup.add(g);
        return [sid, g];
      });
      this._registerShellMaterials(shell);
      this.styleAccentGroups.set('school_lab', schoolGrp);
      for (const [sid, g] of extraGroups) {
        this.styleAccentGroups.set(sid, g);
      }
      this.setTheme(this.currentTheme);
      this.applyLightingMode(this.lightMode, true);
    } catch (err) {
      console.warn('Shell fallback used:', err.message);
    }
  }

  setShellStyle(shellStyle = {}) {
    const dims = getRoomDimensions(shellStyle);
    const wallFin = resolveWallFinish(shellStyle);
    const floorFin = resolveFloorFinish(shellStyle);
    const rugFin = resolveRugFinish(shellStyle);
    const next = {
      starterStyle: STARTER_STYLE_IDS.includes(shellStyle?.starterStyle) ? shellStyle.starterStyle : 'classic',
      wallStyle: shellStyle?.wallStyle || 'cream_plaster',
      wallColor: shellStyle?.wallColor ?? null,
      floorStyle: shellStyle?.floorStyle || 'warm_oak',
      floorColor: shellStyle?.floorColor ?? null,
      wallArt: shellStyle?.wallArt || 'periodic_classic',
      rugStyle: shellStyle?.rugStyle || 'sage_oval',
      rugColor: shellStyle?.rugColor ?? null,
      backdropPose: null,
      rugPose: shellStyle?.rugPose || null,
      propPoses: shellStyle?.propPoses && typeof shellStyle.propPoses === 'object' ? shellStyle.propPoses : {},
      roomSize: dims.sizeId,
      roomShape: dims.shapeId
    };
    const sizeChanged = this.gridW !== dims.gridW || this.gridD !== dims.gridD;
    this.gridW = dims.gridW;
    this.gridD = dims.gridD;
    this.roomShape = dims.shapeId;
    this.roomGroup.scale.set(this.gridW / 10, 1, this.gridD / 10);
    if (this.bayArchitectureGroup) {
      this.bayArchitectureGroup.visible = this.roomShape === 'bay';
      this._positionBayArchitecture();
    }
    if (this.controls) {
      const spanScale = Math.max(this.gridW, this.gridD) / 10;
      this.controls.maxDistance = Math.min(26.0, 23.0 * spanScale);
      if (sizeChanged) {
        const defaultPos = DEFAULT_CAM_POS.clone().multiply(new T.Vector3(this.gridW / 10, Math.max(1, spanScale * 0.96), this.gridD / 10));
        this.camera.position.copy(defaultPos);
        this.controls.update();
      }
    }
    this.currentShellStyle = next;

    for (const [key, grp] of this.styleAccentGroups || []) {
      grp.visible = key === next.starterStyle;
    }

    // Apply per-prop saved positions (or restore default position for fixed-style props)
    for (const [id, prop] of this.movableShellProps || []) {
      if (prop.isDirectRug) continue;
      const pose = next.propPoses?.[id];
      if (pose && Number.isFinite(pose.x) && Number.isFinite(pose.z)) {
        const lx = (pose.x / this.gridW - 0.5) * 10;
        const lz = (pose.z / this.gridD - 0.5) * 10;
        prop.pivot.position.set(lx, prop.defaultPos.y || 0, lz);
        prop.pivot.rotation.y = (-(pose.rotation || 0) * Math.PI) / 180;
      } else {
        prop.pivot.position.set(prop.defaultPos.x, prop.defaultPos.y || 0, prop.defaultPos.z);
        prop.pivot.rotation.y = 0;
      }
    }

    const wallKey = `${wallFin.design}::${wallFin.hex}`;
    let wallTex = this.styleTexCache.wall.get(wallKey);
    if (!wallTex) {
      wallTex = createWallStyleTexture(wallFin.design, wallFin.hex, 1024);
      this.styleTexCache.wall.set(wallKey, wallTex);
    }
    for (const m of this.shellMaterials.wall) {
      m.map = wallTex;
      if (!this.currentTheme || this.currentTheme === 'default') m.color.set('#ffffff');
      m.needsUpdate = true;
    }

    const floorKey = `${floorFin.design}::${floorFin.hex}`;
    let floorTex = this.styleTexCache.floor.get(floorKey);
    if (!floorTex) {
      floorTex = createFloorStyleTextures(floorFin.design, floorFin.hex, this.floorTexSize, this.maxAniso);
      this.styleTexCache.floor.set(floorKey, floorTex);
    }
    for (const m of this.shellMaterials.floor) {
      m.map = floorTex.map;
      m.bumpMap = floorTex.bumpMap;
      m.roughnessMap = floorTex.roughnessMap;
      if (floorTex.map?.repeat) {
        floorTex.map.repeat.set(this.gridW / 10, this.gridD / 10);
        floorTex.bumpMap?.repeat?.set(this.gridW / 10, this.gridD / 10);
        floorTex.roughnessMap?.repeat?.set(this.gridW / 10, this.gridD / 10);
      }
      if (!this.currentTheme || this.currentTheme === 'default') m.color.set('#ffffff');
      m.needsUpdate = true;
    }

    let artTex = this.styleTexCache.art.get(next.wallArt);
    if (!artTex) {
      artTex = createWallArtTexture(next.wallArt);
      this.styleTexCache.art.set(next.wallArt, artTex);
    }
    for (const m of this.shellMaterials.pt) {
      m.map = artTex;
      m.needsUpdate = true;
    }

    if (this.rugMesh) {
      if (rugFin.design === 'none') {
        this.rugMesh.visible = false;
      } else {
        this.rugMesh.visible = true;
        const rPose = next.propPoses?.rug || next.rugPose;
        if (rPose && Number.isFinite(rPose.x) && Number.isFinite(rPose.z)) {
          const rx = (rPose.x / this.gridW - 0.5) * 10;
          const rz = (rPose.z / this.gridD - 0.5) * 10;
          this.rugMesh.position.set(rx, this.rugDefaultPos?.y ?? this.rugMesh.position.y, rz);
          this.rugMesh.rotation.y = (-(rPose.rotation || 0) * Math.PI) / 180;
        } else if (this.rugDefaultPos) {
          this.rugMesh.position.set(this.rugDefaultPos.x, this.rugDefaultPos.y, this.rugDefaultPos.z);
          this.rugMesh.rotation.y = 0;
        }
        const rugKey = `${rugFin.design}::${rugFin.hex}`;
        let rTex = this.styleTexCache.rug.get(rugKey);
        if (!rTex) {
          rTex = createRugTexture(rugFin.design, rugFin.hex, 512);
          this.styleTexCache.rug.set(rugKey, rTex);
        }
        for (const m of this.shellMaterials.rug) {
          m.map = rTex;
          m.needsUpdate = true;
        }
      }
    }

    const sp = STYLE_TRIM_PALETTES[next.starterStyle] || STYLE_TRIM_PALETTES.classic;
    if (this.currentTheme === 'default' || !this.currentTheme) {
      for (const m of this.shellMaterials.trim) m.color.set(sp.trim);
      for (const m of this.shellMaterials.plinth) m.color.set(sp.plinth);
      for (const m of this.shellMaterials.wood) m.color.set(sp.wood);
    }
  }

  getMovableShellPropsForActiveStyle() {
    const styleKey = this.currentShellStyle?.starterStyle || 'classic';
    const out = [];
    for (const prop of this.movableShellProps?.values() || []) {
      if (prop.styleKey === 'all') {
        if (prop.id === 'rug' && this.currentShellStyle?.rugStyle === 'none') continue;
        out.push(prop);
      } else if (prop.styleKey === styleKey) {
        out.push(prop);
      }
    }
    return out;
  }

  getMovableShellTargets() {
    return this.getMovableShellPropsForActiveStyle().filter((p) => p.pivot.visible && p.isDirectRug);
  }

  getMovableShellProp(propId) {
    return this.movableShellProps?.get(propId) || null;
  }

  showShellPreview(propId, x, z, rotation = 0) {
    this.clearPreview();
    const wx = x - this.gridW / 2;
    const wz = z - this.gridD / 2;
    const grp = new T.Group();
    grp.position.set(wx, 0.03, wz);
    grp.rotation.y = (-rotation * Math.PI) / 180;
    const prop = this.movableShellProps?.get(propId);
    if (propId === 'rug') {
      const disc = new T.Mesh(
        new T.CircleGeometry(1.45, 32),
        new T.MeshBasicMaterial({ color: '#2c8a72', transparent: true, opacity: 0.36, depthWrite: false })
      );
      disc.rotation.x = -Math.PI / 2;
      grp.add(disc);
    } else {
      const sw = Math.max(0.9, Math.min(3.4, prop?.size?.x || 1.8));
      const sd = Math.max(0.5, Math.min(1.8, prop?.size?.z || 0.7));
      const sh = Math.max(0.8, Math.min(2.6, prop?.size?.y || 1.4));
      const pad = new T.Mesh(
        new T.PlaneGeometry(sw + 0.16, sd + 0.16),
        new T.MeshBasicMaterial({ color: '#2c8a72', transparent: true, opacity: 0.36, depthWrite: false })
      );
      pad.rotation.x = -Math.PI / 2;
      const box = new T.Mesh(
        new T.BoxGeometry(sw, sh, sd),
        new T.MeshBasicMaterial({ color: '#2c8a72', wireframe: true, transparent: true, opacity: 0.55 })
      );
      box.position.y = sh * 0.5;
      grp.add(pad, box);
    }
    this.previewGroup.add(grp);
  }

  setTheme(themeVariant) {
    this.currentTheme = themeVariant || 'default';
    const pal = THEMES[this.currentTheme] || THEMES.default;
    for (const m of this.shellMaterials.wall) m.color.set(this.currentTheme === 'default' ? '#ffffff' : pal.wall);
    for (const m of this.shellMaterials.floor) m.color.set(this.currentTheme === 'default' ? '#ffffff' : pal.floor);
    const sp = STYLE_TRIM_PALETTES[this.currentShellStyle?.starterStyle] || STYLE_TRIM_PALETTES.classic;
    for (const m of this.shellMaterials.trim) m.color.set(this.currentTheme === 'default' ? sp.trim : pal.trim);
    for (const m of this.shellMaterials.plinth) m.color.set(this.currentTheme === 'default' ? sp.plinth : pal.plinth);
    for (const m of this.shellMaterials.wood) m.color.set(this.currentTheme === 'default' ? sp.wood : pal.wood);
  }

  applyLightingMode(mode = 'morning', instant = true) {
    this.lightMode = 'morning';
    const sky = '#D8ECFF';
    const ground = '#DFC3A2';
    const hemiInt = 0.92;
    const keyColor = '#FFF0D6';
    const keyInt = 1.10;
    const localColor = '#FFD79E';
    const exposure = 0.92;
    const bgHexes = STUDIO_GRADIENTS.morning;
    const winHexes = WINDOW_SKY_PALETTES.morning;
    const ledColor = new T.Color(LED_COVE_COLORS.morning);
    const beamOpacity = 0.0;

    if (this.dustMotes) {
      this.dustMotes.points.visible = !this.reducedMotion;
    }

    this.currentBgColors = bgHexes.map((c) => new T.Color(c));
    this.currentSkyColors = winHexes.map((c) => new T.Color(c));
    this._drawGradientBg(...this.currentBgColors);
    this._drawWindowSky(this.currentSkyColors[0], this.currentSkyColors[1], 'morning');
    this.hemi.color.set(sky);
    this.hemi.groundColor.set(ground);
    this.hemi.intensity = hemiInt;
    this.dir.color.set(keyColor);
    this.dir.intensity = keyInt;
    this.dir.shadow.radius = 4.5;
    this.dir.shadow.bias = -0.0005;
    if (this.rim) this.rim.intensity = 0.34;
    this.localLight.color.set(localColor);
    this.renderer.toneMappingExposure = exposure;
    if (this.sunbeamMat) {
      this.sunbeamMat.opacity = beamOpacity;
      this.sunbeamGroup.visible = beamOpacity > 0.01;
    }
    for (const m of this.shellMaterials.sky) {
      m.color.set('#ffffff');
      m.emissive?.set('#ffffff');
      m.emissiveIntensity = 0.72;
    }
    for (const m of this.shellMaterials.led) {
      m.color.copy(ledColor);
      m.emissive?.copy(ledColor);
    }
    this.lightTransition = null;
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = Math.max(1, this.canvas.clientHeight || window.innerHeight);
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, this.qualityMode === 'eco' ? 1.5 : 2);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(w, h, false);
    this.composer?.setPixelRatio(this.pixelRatio);
    this.composer?.setSize(w, h);
    this.bloomPass?.setSize(w, h);

    const aspect = w / h;
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 0.85 ? 52 : aspect < 1.35 ? 46 : 43;
    this.camera.updateProjectionMatrix();
    this.controls?.update();
  }

  setZoom(nextZoom) {
    this.zoom = Math.max(0.85, Math.min(2.8, nextZoom));
    const tgt = this.controls?.target || DEFAULT_TARGET;
    const dir = this.camera.position.clone().sub(tgt);
    if (dir.lengthSq() < 1e-4) dir.copy(DEFAULT_CAM_POS).sub(DEFAULT_TARGET);
    dir.normalize();
    const targetDist = Math.max(2.6, Math.min(10.6, DEFAULT_CAM_DIST / this.zoom));
    this.camera.position.copy(tgt).addScaledVector(dir, targetDist);
    this._clampTarget();
    this.camera.updateProjectionMatrix();
    this.controls?.update();
    this.onViewChanged?.(this.isViewModified());
    return this.zoom;
  }

  resetView() {
    this.zoom = 1;
    this.camera.position.copy(DEFAULT_CAM_POS);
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

  setWallPreview(spec = null) {
    if (!spec || !spec.wallFace) {
      if (this.wallPreviewMesh) this.wallPreviewMesh.visible = false;
      return;
    }
    if (!this.wallPreviewMesh) {
      const grp = new T.Group();
      const geo = new T.PlaneGeometry(1, 1);
      const mat = new T.MeshBasicMaterial({
        color: '#22c55e',
        transparent: true,
        opacity: 0.34,
        side: T.FrontSide,
        depthWrite: false
      });
      const fill = new T.Mesh(geo, mat);
      const borderGeo = new T.EdgesGeometry(geo);
      const borderMat = new T.LineBasicMaterial({ color: '#16a34a' });
      const border = new T.LineSegments(borderGeo, borderMat);
      border.position.z = 0.004;
      grp.add(fill, border);
      grp.renderOrder = 5;
      this.wallPreviewFill = fill;
      this.wallPreviewBorder = border;
      this.wallPreviewMesh = grp;
      this.scene.add(this.wallPreviewMesh);
    }
    const span = Math.max(0.7, Math.min(3.5, Number(spec.span || 1.1)));
    const h = Math.max(0.5, Math.min(1.6, Number(spec.height || 0.82)));
    const valid = spec.valid !== false;
    this.wallPreviewMesh.scale.set(span, h, 1);
    this.wallPreviewFill.material.color.set(valid ? '#22c55e' : '#ef4444');
    this.wallPreviewBorder.material.color.set(valid ? '#15803d' : '#b91c1c');
    const halfW = this.gridW / 2;
    const halfD = this.gridD / 2;
    if (spec.wallFace === 'left') {
      this.wallPreviewMesh.position.set(-halfW + 0.05, spec.wallY, spec.wallU - halfD);
      this.wallPreviewMesh.rotation.set(0, Math.PI / 2, 0);
    } else if (spec.wallFace === 'right') {
      this.wallPreviewMesh.position.set(halfW - 0.05, spec.wallY, spec.wallU - halfD);
      this.wallPreviewMesh.rotation.set(0, -Math.PI / 2, 0);
    } else if (spec.wallFace === 'front') {
      this.wallPreviewMesh.position.set(spec.wallU - halfW, spec.wallY, halfD - 0.05);
      this.wallPreviewMesh.rotation.set(0, Math.PI, 0);
    } else {
      this.wallPreviewMesh.position.set(spec.wallU - halfW, spec.wallY, -halfD + 0.05);
      this.wallPreviewMesh.rotation.set(0, 0, 0);
    }
    this.wallPreviewMesh.visible = true;
  }

  async setPlacements(placements, catalogById) {
    this.cinematic?.reset();
    for (const entry of this.placedEntries) {
      this.furnitureGroup.remove(entry.root);
      disposeInstanceMaterials(entry.root);
    }
    this.placedEntries = [];

    const halfW = this.gridW / 2;
    const halfD = this.gridD / 2;
    const placementById = new Map(placements.map((p) => [p.id, p]));
    const loaded = await Promise.all(
      placements.map(async (p) => {
        const item = catalogById.get(p.item_id);
        if (!item) return null;
        const variant = item.variants.find((v) => v.variant_id === p.variant_id) || item.variants[0];
        const baseOverrides = variant?.variantMaterialOverrides ? { ...variant.variantMaterialOverrides } : {};
        const finishDef = p.customFinish ? SHOP_SPECIAL_FINISHES_BY_ID.get(p.customFinish) : null;
        if (finishDef) {
          baseOverrides.mat_primary = {
            ...(baseOverrides.mat_primary || {}),
            color: finishDef.color,
            metalness: finishDef.metalness,
            roughness: finishDef.roughness
          };
          baseOverrides.mat_accent = {
            ...(baseOverrides.mat_accent || {}),
            color: finishDef.accent,
            metalness: finishDef.metalness,
            roughness: finishDef.roughness
          };
        }
        const obj = buildModernBenchOrStool(p.item_id, baseOverrides) || (await model(item, baseOverrides));
        setGlassQuality(obj, this.qualityMode === 'high');
        if (p.item_id === 'cupboard') {
          styleCupboardShowcase(obj, p.variant_id);
        }
        attachWallItemArt(obj, p.item_id, p.variant_id, baseOverrides);

        if (p.layer === 'wall') {
          if (p.wallFace && typeof p.wallU === 'number' && typeof p.wallY === 'number') {
            if (p.wallFace === 'left') {
              obj.position.set(-halfW + 0.08, p.wallY, p.wallU - halfD);
              obj.rotation.y = Math.PI / 2;
            } else if (p.wallFace === 'right') {
              obj.position.set(halfW - 0.08, p.wallY, p.wallU - halfD);
              obj.rotation.y = -Math.PI / 2;
            } else if (p.wallFace === 'front') {
              obj.position.set(p.wallU - halfW, p.wallY, halfD - 0.08);
              obj.rotation.y = Math.PI;
            } else {
              obj.position.set(p.wallU - halfW, p.wallY, -halfD + 0.08);
              obj.rotation.y = 0;
            }
          } else {
            const [wx, wy, wz, wry] = WALL_SLOT_TRANSFORMS[p.wallSlot || 'back_left'] || WALL_SLOT_TRANSFORMS.back_left;
            obj.position.set(wx * (this.gridW / 10), wy, wz * (this.gridD / 10));
            obj.rotation.y = wry;
          }
        } else if (p.layer === 'surface' && p.hostId === 'windowsill') {
          const siblings = placements.filter((x) => x.layer === 'surface' && x.hostId === 'windowsill');
          const idx = Math.max(0, siblings.findIndex((x) => x.id === p.id));
          obj.position.set(-halfW + 0.24, SURFACE_HEIGHTS.windowsill, -2.1 + idx * 2.0);
          obj.rotation.y = Math.PI / 2;
        } else if (p.layer === 'surface' && p.hostId !== undefined) {
          const host = placementById.get(p.hostId);
          if (host) {
            const hx = host.x + host.w / 2 - halfW;
            const hz = host.z + host.d / 2 - halfD;
            const CABINET_TIERS = {
              cupboard: [0.92, 1.38, 1.88, 1.88],
              display_cabinet: [0.88, 1.35, 1.84, 1.84],
              wall_bookcase: [0.76, 1.24, 1.72, 1.72],
              shelf: [0.84, 1.22, 1.57, 1.57],
              cabinet: [0.86, 1.24, 1.61, 1.61]
            };
            const is2LenCab = Math.max(host.w || 1, host.d || 1) >= 2 && (
              Boolean(CABINET_TIERS[host.item_id]) ||
              host.item_id.startsWith('furn_cabinet_') ||
              host.item_id.startsWith('furn_shelf_') ||
              host.item_id.startsWith('furn_vitrine_')
            );
            const siblings = placements.filter((x) => x.layer === 'surface' && x.hostId === p.hostId);
            const idx = Math.max(0, siblings.findIndex((x) => x.id === p.id));
            const slotIdx = Number.isInteger(p.surfaceSlot) ? p.surfaceSlot : idx;
            let hy = SURFACE_HEIGHTS[host.item_id] ?? 0.80;
            let spread = siblings.length <= 1 ? 0 : ((idx % 2) - 0.5) * 0.44;
            if (is2LenCab) {
              const tiers4 = [0.60, 1.02, 1.44, 1.86];
              const tierIdx = Math.min(tiers4.length - 1, Math.floor(slotIdx / 2));
              const sideIdx = slotIdx % 2;
              hy = tiers4[tierIdx];
              spread = (sideIdx - 0.5) * 0.72;
            } else if (CABINET_TIERS[host.item_id]) {
              const tiers = CABINET_TIERS[host.item_id];
              hy = tiers[Math.min(slotIdx, tiers.length - 1)];
            }
            const alongX = host.w >= host.d;
            obj.position.set(hx + (alongX ? spread : 0), hy, hz + (alongX ? 0 : spread));
            obj.rotation.y = (-p.rotation * Math.PI) / 180;
          } else {
            obj.rotation.y = (-p.rotation * Math.PI) / 180;
            obj.position.set(p.x + p.w / 2 - halfW, 0, p.z + p.d / 2 - halfD);
          }
        } else {
          obj.rotation.y = (-p.rotation * Math.PI) / 180;
          obj.position.set(p.x + p.w / 2 - halfW, 0, p.z + p.d / 2 - halfD);
        }

        obj.userData.placement = p;
        obj.userData.item = item;

        const meshes = [];
        let flameMesh = null;
        obj.traverse((o) => {
          if (!o.isMesh || o.userData?.isContactShadow) return;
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
        if (!p.layer || p.layer === 'floor') {
          const shadowPlane = new T.Mesh(this.contactShadowGeo, this.contactShadowMat);
          shadowPlane.userData.isContactShadow = true;
          shadowPlane.rotation.x = -Math.PI / 2;
          const isSwapped = p.rotation === 90 || p.rotation === 270;
          const baseW = isSwapped ? p.d : p.w;
          const baseD = isSwapped ? p.w : p.d;
          shadowPlane.scale.set(baseW * 0.94, baseD * 0.94, 1);
          shadowPlane.position.set(0, 0.009, 0);
          obj.add(shadowPlane);
        }
        let aquarium = null;
        if (item.item_id === 'decor_goldfish_tank') {
          const fishes = [];
          const bubbles = [];
          obj.traverse((child) => {
            if (/^fish_[1-3]$/.test(child.name)) {
              fishes.push({ node: child, base: child.position.clone(), idx: fishes.length });
            } else if (/^bubble_[1-4]$/.test(child.name)) {
              bubbles.push({ node: child, base: child.position.clone(), idx: bubbles.length });
            }
          });
          if (fishes.length > 0 || bubbles.length > 0) {
            aquarium = { fishes, bubbles };
          }
        }
        this._applyPropPowerState(obj, item.item_id, p.powerOn !== false);
        return { placement: p, item, root: obj, meshes, flameMesh, aquarium, fade: 0 };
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

  _applyPropPowerState(obj, itemId, powerOn) {
    if (!obj) return;
    obj.traverse((child) => {
      if (child.name === 'WallArtOverlay') {
        child.userData.powerOn = powerOn;
        if (child.material) {
          if (child.userData.baseEmissive === undefined) {
            child.userData.baseEmissive = child.material.emissiveIntensity ?? 0.55;
          }
          child.material.emissiveIntensity = powerOn ? child.userData.baseEmissive : 0.04;
        }
        return;
      }
      if (!child.isMesh || !child.material) return;
      for (const m of [child.material].flat()) {
        const mn = (m.name || '').toLowerCase();
        if (mn.includes('mat_liquid') || mn.includes('emissive') || (m.emissiveIntensity || 0) > 0) {
          if (m.userData.baseEmissiveIntensity === undefined) {
            m.userData.baseEmissiveIntensity = m.emissiveIntensity ?? 0.45;
          }
          if (m.userData.baseEmissiveHex === undefined && m.emissive) {
            m.userData.baseEmissiveHex = m.emissive.getHex();
          }
          if (powerOn) {
            if (m.emissive && m.userData.baseEmissiveHex !== undefined) {
              m.emissive.setHex(m.userData.baseEmissiveHex);
            }
            m.emissiveIntensity = m.userData.baseEmissiveIntensity || 0.45;
          } else {
            m.emissiveIntensity = 0;
          }
        }
      }
    });
  }

  setPropPowerState(invId, powerOn) {
    const entry = this.placedEntries.find((e) => e.placement?.id === invId);
    if (!entry) return;
    entry.placement.powerOn = powerOn;
    this._applyPropPowerState(entry.root, entry.item?.item_id, powerOn);
  }

  triggerPropToyAction(invId) {
    const entry = this.placedEntries.find((e) => e.placement?.id === invId);
    if (!entry?.root) return null;
    const itemId = entry.item?.item_id || '';
    if (!this._toyAnims) this._toyAnims = [];
    const basePos = entry.root.position.clone();
    const baseRotY = entry.root.rotation.y;
    const baseScale = entry.root.scale.clone();

    // Remove any existing animation on this same entry so it restarts cleanly
    this._toyAnims = this._toyAnims.filter((a) => a.entry !== entry);

    let fxMesh = null;
    if (itemId === 'furn_arcade_basketball') {
      const geo = new T.SphereGeometry(0.08, 12, 10);
      const mat = new T.MeshStandardMaterial({ color: '#F97316', roughness: 0.45 });
      fxMesh = new T.Mesh(geo, mat);
      fxMesh.position.set(basePos.x, basePos.y + 0.82, basePos.z);
      this.scene.add(fxMesh);
      this._applyPropPowerState(entry.root, itemId, true);
    } else if (itemId === 'furn_espresso_station') {
      const geo = new T.SphereGeometry(0.05, 8, 8);
      const mat = new T.MeshStandardMaterial({ color: '#F8FAFC', transparent: true, opacity: 0.65 });
      fxMesh = new T.Mesh(geo, mat);
      fxMesh.position.set(basePos.x, basePos.y + 0.35, basePos.z);
      this.scene.add(fxMesh);
    } else if (itemId === 'furn_cinema_projector') {
      const nextPower = entry.placement?.powerOn === false;
      this.setPropPowerState(invId, nextPower);
    } else if (itemId === 'furn_vinyl_turntable' || itemId === 'furn_dj_turntable_booth') {
      const nextPower = entry.placement?.powerOn === false;
      this.setPropPowerState(invId, nextPower);
    } else if (itemId === 'furn_rocket_launch_pad') {
      const geo = new T.SphereGeometry(0.11, 10, 8);
      const mat = new T.MeshStandardMaterial({ color: '#F97316', emissive: '#F97316', emissiveIntensity: 1.8, transparent: true, opacity: 0.85 });
      fxMesh = new T.Mesh(geo, mat);
      fxMesh.position.set(basePos.x, basePos.y + 0.14, basePos.z);
      this.scene.add(fxMesh);
    } else if (itemId === 'furn_alchemy_cauldron' || itemId === 'furn_popcorn_cart') {
      const col = itemId === 'furn_alchemy_cauldron' ? '#A855F7' : '#FEF08A';
      const geo = new T.SphereGeometry(0.06, 8, 8);
      const mat = new T.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.2, transparent: true, opacity: 0.8 });
      fxMesh = new T.Mesh(geo, mat);
      fxMesh.position.set(basePos.x, basePos.y + 0.72, basePos.z);
      this.scene.add(fxMesh);
    }

    this._toyAnims.push({
      entry,
      itemId,
      basePos,
      baseRotY,
      baseScale,
      fxMesh,
      elapsed: 0,
      duration: 0.9
    });
    return itemId;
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
    const origin = worldPos ? worldPos.clone() : new T.Vector3(0, 0.5, 0);
    const count = this.qualityMode === 'eco' ? 12 : 22;

    for (let i = 0; i < count; i++) {
      if (this.burstParticles.length >= this.burstMesh.count) {
        this.burstParticles.shift();
      }
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 0.8 + Math.random() * 1.4;
      this.burstParticles.push({
        x: origin.x,
        y: origin.y + 0.95,
        z: origin.z,
        vx: Math.cos(ang) * spd,
        vy: 1.9 + Math.random() * 1.6,
        vz: Math.sin(ang) * spd,
        life: 0,
        maxLife: 0.9 + Math.random() * 0.35,
        color: new T.Color(i % 3 === 0 ? '#FFD464' : colorHex)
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
    if (!enabled) {
      this.clearPreview();
      this.setWallPreview(null);
      this.setSelectionIndicator(null);
    }
    if (this.controls) {
      this.controls.enableRotate = !enabled;
      this.controls.enablePan = !enabled;
    }
  }

  setSelectionIndicator(worldPos, height = 1.4, radius = 0.65) {
    if (!this.selectionPointerGroup) return;
    if (!worldPos) {
      this.selectionPointerGroup.visible = false;
      return;
    }
    const wx = worldPos.x ?? 0;
    const wz = worldPos.z ?? 0;
    this.selectionPointerGroup.visible = true;
    this.selectionPointerGroup.position.set(wx, 0, wz);
    this.selectionPointerBaseY = Math.max(0.75, height) + 0.55;
    this.selectionArrow.position.set(0, this.selectionPointerBaseY, 0);
    const scale = Math.max(0.7, Math.min(2.6, radius / 0.56));
    this.selectionRing.scale.setScalar(scale);
  }

  showMoveTargetDot(x, z, valid = true, w = 1, d = 1, rotation = 0, extra = {}) {
    this.clearPreview();
    const wx = x - this.gridW / 2 + (extra?.dx || 0);
    const wz = z - this.gridD / 2 + (extra?.dz || 0);
    const wy = extra?.layer === 'surface' ? (extra.surfaceY ?? 0.82) + 0.015 : 0.036;
    const col = valid ? '#10B981' : '#EF4444';
    const isSwapped = rotation === 90 || rotation === 270;
    const baseW = isSwapped ? d : w;
    const baseD = isSwapped ? w : d;
    const grp = new T.Group();
    grp.position.set(wx, wy, wz);
    const padGeo = new T.PlaneGeometry(Math.max(0.42, baseW - 0.06), Math.max(0.42, baseD - 0.06));
    const pad = new T.Mesh(
      padGeo,
      new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.34, side: T.DoubleSide, depthWrite: false })
    );
    pad.rotation.x = -Math.PI / 2;
    const border = new T.LineSegments(
      new T.EdgesGeometry(padGeo),
      new T.LineBasicMaterial({ color: col, transparent: true, opacity: 0.95 })
    );
    border.rotation.x = -Math.PI / 2;
    border.position.y = 0.002;
    const dot = new T.Mesh(
      new T.CircleGeometry(0.11, 20),
      new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, side: T.DoubleSide, depthWrite: false })
    );
    dot.rotation.x = -Math.PI / 2;
    dot.position.y = 0.003;
    grp.add(pad, border, dot);
    this.previewGroup.add(grp);
  }

  clearPreview() {
    while (this.previewGroup.children.length > 0) {
      const child = this.previewGroup.children.pop();
      disposeInstanceMaterials(child);
    }
  }

  async showPreview(item, variantId, x, z, rotation, w, d, valid, extra = {}) {
    this.clearPreview();
    if (!item) return;
    const variant = item.variants.find((v) => v.variant_id === variantId) || item.variants[0];
    const obj = buildModernBenchOrStool(item.item_id, variant?.variantMaterialOverrides || {}) || (await model(item, variant?.variantMaterialOverrides || {}));
    const py = extra?.layer === 'surface' ? (extra.surfaceY ?? 0.80) : 0.02;
    obj.rotation.y = (-rotation * Math.PI) / 180;
    obj.position.set(x + w / 2 - this.gridW / 2 + (extra?.dx || 0), py, z + d / 2 - this.gridD / 2 + (extra?.dz || 0));
    obj.traverse((o) => {
      if (!o.isMesh) return;
      for (const mat of [o.material].flat()) {
        mat.transparent = true;
        mat.opacity = 0.68;
        mat.depthWrite = false;
        if (!valid && mat.color) mat.color.set('#d94b3d');
      }
    });
    const isSwapped = rotation === 90 || rotation === 270;
    const baseW = isSwapped ? d : w;
    const baseD = isSwapped ? w : d;
    const col = valid ? '#10B981' : '#EF4444';
    const padGeo = new T.PlaneGeometry(Math.max(0.42, baseW - 0.06), Math.max(0.42, baseD - 0.06));
    const pad = new T.Mesh(
      padGeo,
      new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.42, side: T.DoubleSide, depthWrite: false })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(0, 0.01, 0);
    const border = new T.LineSegments(
      new T.EdgesGeometry(padGeo),
      new T.LineBasicMaterial({ color: col, transparent: true, opacity: 0.95 })
    );
    border.rotation.x = -Math.PI / 2;
    border.position.set(0, 0.012, 0);
    obj.add(pad, border);
    this.previewGroup.add(obj);
  }

  setShowAll(showAll) {
    this.showAll = showAll;
  }

  setSelectedTile(x, z) {
    this.selectedTile = x === null ? null : { x, z };
  }

  toggleFurnitureLight(entry) {
    if (!entry?.placement) return false;
    const id = entry.placement.id;
    const nextOn = !this.toggledGlowIds.has(id);
    if (nextOn) this.toggledGlowIds.add(id);
    else this.toggledGlowIds.delete(id);

    for (const m of entry.meshes || []) {
      if (m.origEmissive > 0 || m.mat?.name === 'mat_liquid' || entry.item?.item_id === 'lamp') {
        m.mat.emissiveIntensity = nextOn ? Math.max(1.4, (m.origEmissive || 0.4) * 1.9) : m.origEmissive;
        if (nextOn && m.origEmissive === 0 && m.mat?.emissive) {
          m.mat.emissive.set('#FFD479');
        }
      }
    }
    if (nextOn) {
      const p = entry.root.position;
      this.localLight.color.set(entry.item?.item_id === 'lamp' ? '#FFE29A' : '#6FF7DF');
      this.localLight.position.set(p.x, p.y + 1.0, p.z);
      this.localLight.intensity = 1.65;
      this.localLight.visible = true;
    } else if (this.toggledGlowIds.size === 0) {
      this.localLight.intensity = 1.1;
      this.localLight.visible = false;
    }
    return nextOn;
  }

  _updateCutawayWalls() {
    if (!this.wallGroups || !this.controls) return;
    const dx = this.camera.position.x - this.controls.target.x;
    const dz = this.camera.position.z - this.controls.target.z;
    const hideFront = dz > 0.3;
    const hideBack = dz < -this.gridD * 0.30;
    const hideLeft = dx < -this.gridW * 0.30;
    const hideRight = dx > this.gridW * 0.30;
    this.cutawayState = { hideFront, hideBack, hideLeft, hideRight };
    for (const o of this.wallGroups.front) o.visible = !hideFront;
    for (const o of this.wallGroups.back) o.visible = !hideBack;
    for (const o of this.wallGroups.left) o.visible = !hideLeft;
    for (const o of this.wallGroups.right) o.visible = !hideRight;
    for (const o of this.wallGroups.ceiling) o.visible = false;

    if (this.bayArchitectureGroup?.userData?.cornerGroups && this.bayArchitectureGroup.visible) {
      for (const c of this.bayArchitectureGroup.userData.cornerGroups) {
        const { sx, sz } = c.userData;
        const hidden =
          (sx < 0 && hideLeft) ||
          (sx > 0 && hideRight) ||
          (sz < 0 && hideBack) ||
          (sz > 0 && hideFront);
        c.visible = !hidden;
      }
    }

    const halfW = this.gridW / 2;
    const halfD = this.gridD / 2;
    const wp = new T.Vector3();
    for (const prop of this.getMovableShellPropsForActiveStyle()) {
      if (prop.isDirectRug) continue;
      prop.pivot.getWorldPosition(wp);
      const onBack = wp.z < -halfD + 1.4;
      const onFront = wp.z > halfD - 1.4;
      const onLeft = wp.x < -halfW + 1.4;
      const onRight = wp.x > halfW - 1.4;
      prop.cutByWall =
        (onBack && hideBack) ||
        (onFront && hideFront) ||
        (onLeft && hideLeft) ||
        (onRight && hideRight);
      if (prop.cutByWall) prop.pivot.visible = false;
    }
  }

  update(dt) {
    this._updateCutawayWalls();
    if (!this.isUserDragging && !this.editMode && !this.cinematic?.isActive && this.controls && this.actors?.[0]) {
      const p = this.actors[0].group.position;
      const maxX = Math.max(0.5, this.gridW / 2 - 1.2);
      const maxZ = Math.max(0.5, this.gridD / 2 - 1.2);
      const desiredX = Math.max(-maxX, Math.min(maxX, p.x * 0.65));
      const desiredZ = Math.max(-maxZ, Math.min(maxZ, p.z * 0.65 - 0.35));
      const lerpAmt = Math.min(1, dt * 3.8);
      const nextTx = this.controls.target.x + (desiredX - this.controls.target.x) * lerpAmt;
      const nextTz = this.controls.target.z + (desiredZ - this.controls.target.z) * lerpAmt;
      const dx = nextTx - this.controls.target.x;
      const dz = nextTz - this.controls.target.z;
      if (Math.abs(dx) > 1e-4 || Math.abs(dz) > 1e-4) {
        this.controls.target.x = nextTx;
        this.controls.target.z = nextTz;
        this.camera.position.x += dx;
        this.camera.position.z += dz;
        this.controls.update();
      }
    }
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

      // InstancedMesh update for ambient bubbles
      for (let i = 0; i < this.ambientBubbleMesh.count; i++) {
        if (i < this.ambientBubbles.length) {
          const b = this.ambientBubbles[i];
          b.t = (b.t + dt * b.speed) % 1;
          tmpObj.position.set(
            b.ox + Math.sin(b.t * Math.PI * 3) * 0.025,
            b.oy + b.t * 0.34,
            b.oz
          );
          tmpObj.rotation.set(0, 0, 0);
          tmpObj.scale.setScalar(0.6 + 0.5 * Math.sin(b.t * Math.PI));
          tmpObj.updateMatrix();
          this.ambientBubbleMesh.setMatrixAt(i, tmpObj.matrix);
          this.ambientBubbleMesh.setColorAt(i, b.color);
        } else {
          this.ambientBubbleMesh.setMatrixAt(i, ZERO_MAT);
        }
      }
      this.ambientBubbleMesh.instanceMatrix.needsUpdate = true;
      if (this.ambientBubbleMesh.instanceColor) this.ambientBubbleMesh.instanceColor.needsUpdate = true;

      if (this.previewGroup.children.length > 0) {
        const pulse = 1 + 0.025 * Math.sin(this.animClock * 5.2);
        this.previewGroup.children.forEach((child, idx) => {
          if (idx === 1) child.scale.setScalar(pulse);
        });
      }

      if (this._toyAnims && this._toyAnims.length > 0) {
        const nextAnims = [];
        for (const a of this._toyAnims) {
          a.elapsed += dt;
          const t = Math.min(1, a.elapsed / a.duration);
          const root = a.entry?.root;
          if (!root || t >= 1) {
            if (root) {
              root.position.copy(a.basePos);
              root.rotation.y = a.baseRotY;
              root.scale.copy(a.baseScale);
            }
            if (a.fxMesh) {
              this.scene.remove(a.fxMesh);
              a.fxMesh.geometry?.dispose();
              a.fxMesh.material?.dispose();
            }
            continue;
          }
          const env = Math.sin(t * Math.PI);
          if (a.itemId === 'furn_arcade_basketball') {
            root.position.y = a.basePos.y + Math.abs(Math.sin(t * Math.PI * 3)) * 0.04 * (1 - t);
            root.scale.set(a.baseScale.x * (1 + env * 0.04), a.baseScale.y * (1 - env * 0.03), a.baseScale.z * (1 + env * 0.04));
            if (a.fxMesh) {
              const arc = Math.sin(t * Math.PI);
              a.fxMesh.position.set(a.basePos.x, a.basePos.y + 0.85 + arc * 0.72, a.basePos.z + (t - 0.5) * 0.25);
            }
          } else if (a.itemId === 'furn_claw_machine' || a.itemId === 'furn_gachapon_machine') {
            root.rotation.y = a.baseRotY + Math.sin(t * Math.PI * 6) * 0.07 * (1 - t);
            root.position.y = a.basePos.y + Math.abs(Math.sin(t * Math.PI * 2)) * 0.03;
          } else if (a.itemId === 'furn_soda_vending_machine' || a.itemId === 'furn_espresso_station') {
            root.position.x = a.basePos.x + Math.sin(t * Math.PI * 10) * 0.015 * (1 - t);
            if (a.fxMesh) {
              a.fxMesh.position.y = a.basePos.y + 0.36 + t * 0.48;
              a.fxMesh.scale.setScalar(0.8 + t * 1.4);
              a.fxMesh.material.opacity = 0.65 * (1 - t);
            }
          } else if (a.itemId === 'furn_rocket_launch_pad') {
            root.position.y = a.basePos.y + Math.sin(t * Math.PI) * 0.22;
            root.position.x = a.basePos.x + Math.sin(t * Math.PI * 12) * 0.014 * (1 - t);
            if (a.fxMesh) {
              a.fxMesh.scale.setScalar(1.0 + Math.sin(t * Math.PI) * 1.6);
              a.fxMesh.material.opacity = 0.85 * (1 - t);
            }
          } else if (a.itemId === 'furn_alchemy_cauldron' || a.itemId === 'furn_popcorn_cart') {
            root.position.y = a.basePos.y + Math.abs(Math.sin(t * Math.PI * 4)) * 0.035 * (1 - t);
            if (a.fxMesh) {
              a.fxMesh.position.y = a.basePos.y + 0.72 + t * 0.55;
              a.fxMesh.material.opacity = 0.85 * (1 - t);
            }
          } else if (a.itemId === 'furn_holo_orrery_table' || a.itemId === 'furn_ufo_abduction_lamp' || a.itemId === 'furn_robot_helper_bot') {
            root.rotation.y = a.baseRotY + Math.sin(t * Math.PI * 2) * 0.35;
            root.position.y = a.basePos.y + Math.sin(t * Math.PI) * 0.06;
          } else if (a.itemId === 'furn_retro_pinball' || a.itemId === 'furn_upright_piano' || a.itemId === 'furn_dj_turntable_booth' || a.itemId === 'furn_brass_telescope') {
            root.scale.set(a.baseScale.x * (1 + env * 0.06), a.baseScale.y * (1 - env * 0.03), a.baseScale.z * (1 + env * 0.06));
          } else {
            root.scale.set(a.baseScale.x * (1 + env * 0.06), a.baseScale.y * (1 + env * 0.06), a.baseScale.z * (1 + env * 0.06));
          }
          nextAnims.push(a);
        }
        this._toyAnims = nextAnims;
      }

      if (this.selectionPointerGroup?.visible && this.selectionArrow) {
        this.selectionArrow.position.y = this.selectionPointerBaseY + Math.sin(this.animClock * 4.5) * 0.12;
        this.selectionArrow.rotation.y += dt * 1.4;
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

    // InstancedMesh update for celebration bursts
    for (let i = this.burstParticles.length - 1; i >= 0; i--) {
      const p = this.burstParticles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.burstParticles.splice(i, 1);
        continue;
      }
      p.vy -= 4.2 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.05, p.y + p.vy * dt);
      p.z += p.vz * dt;
    }
    for (let i = 0; i < this.burstMesh.count; i++) {
      if (i < this.burstParticles.length) {
        const p = this.burstParticles[i];
        tmpObj.position.set(p.x, p.y, p.z);
        tmpObj.rotation.set(0, 0, 0);
        tmpObj.scale.setScalar(Math.max(0, 1 - 0.55 * (p.life / p.maxLife)));
        tmpObj.updateMatrix();
        this.burstMesh.setMatrixAt(i, tmpObj.matrix);
        this.burstMesh.setColorAt(i, p.color);
      } else {
        this.burstMesh.setMatrixAt(i, ZERO_MAT);
      }
    }
    this.burstMesh.instanceMatrix.needsUpdate = true;
    if (this.burstMesh.instanceColor) this.burstMesh.instanceColor.needsUpdate = true;

    this.cinematic?.update(dt);
    this.benchSims?.update(dt);
    updateWallArtAnimations(this.scene, dt);
    const aqT = performance.now() * 0.001;
    for (const entry of this.placedEntries) {
      if (!entry.aquarium) continue;
      for (const f of entry.aquarium.fishes) {
        const phase = aqT * (0.95 + f.idx * 0.25) + f.idx * 2.1;
        const nx = Math.sin(phase) * 0.34;
        const nz = Math.sin(phase * 2.0) * 0.09;
        const dx = Math.cos(phase) * 0.34;
        const dz = Math.cos(phase * 2.0) * 0.18;
        f.node.position.set(nx, f.base.y + Math.sin(phase * 1.7) * 0.028, nz);
        f.node.rotation.y = Math.atan2(-dz, dx) + Math.sin(aqT * 8 + f.idx) * 0.12;
      }
      for (const b of entry.aquarium.bubbles) {
        const cycle = (aqT * 0.35 + b.idx * 0.27) % 1;
        b.node.position.y = b.base.y - 0.08 + cycle * 0.28;
      }
    }
    if (!this.cinematic?.isDollying) {
      this.controls?.update();
      this._clampTarget();
    }
    this._updateOcclusionFading(dt);

    if (this.bloomEnabled && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  pickWallPoint(clientX, clientY) {
    if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return null;
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const ndc = new T.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const gw = this.gridW || 10;
    const gd = this.gridD || 10;
    const hw = gw / 2;
    const hd = gd / 2;
    const planes = [
      { face: 'back', plane: new T.Plane(new T.Vector3(0, 0, 1), hd), len: gw },
      { face: 'left', plane: new T.Plane(new T.Vector3(1, 0, 0), hw), len: gd },
      { face: 'right', plane: new T.Vector3(-1, 0, 0), len: gd }
    ];
    planes[2] = { face: 'right', plane: new T.Plane(new T.Vector3(-1, 0, 0), hw), len: gd };
    planes.push({ face: 'front', plane: new T.Plane(new T.Vector3(0, 0, -1), hd), len: gw });
    let best = null;
    let bestDist = Infinity;
    const pt = new T.Vector3();
    for (const entry of planes) {
      const { hideFront = false, hideBack = false, hideLeft = false, hideRight = false } = this.cutawayState || {};
      if ((entry.face === 'back' && hideBack) || (entry.face === 'front' && hideFront) || (entry.face === 'left' && hideLeft) || (entry.face === 'right' && hideRight)) continue;
      if (this.raycaster.ray.direction.dot(entry.plane.normal) >= -0.05) continue;
      if (!this.raycaster.ray.intersectPlane(entry.plane, pt)) continue;
      if (pt.y < 0.65 || pt.y > 3.60) continue;
      const u = (entry.face === 'back' || entry.face === 'front') ? pt.x + hw : pt.z + hd;
      if (u < 0.2 || u > entry.len - 0.2) continue;
      const d = this.raycaster.ray.origin.distanceTo(pt);
      if (d < 1.5) continue;
      if (d < bestDist) {
        bestDist = d;
        best = {
          wallFace: entry.face,
          wallU: Math.round(Math.max(0.5, Math.min(entry.len - 0.5, u)) * 20) / 20,
          wallY: Math.round(Math.max(0.70, Math.min(3.55, pt.y)) * 20) / 20
        };
      }
    }
    return best;
  }

  _updateOcclusionFading() {
    // Zero transparency/ghosting when walking near items.
    // Simply skip (hide) wall-side or dead-end items that block the current camera orbit angle.
    const camPos = this.camera.position;
    const targetPos = this.controls?.target || DEFAULT_TARGET;
    const camToTarget = targetPos.clone().sub(camPos);
    const distToTarget = Math.max(0.5, camToTarget.length());
    const rayDir = camToTarget.clone().divideScalar(distToTarget);
    const { hideFront = false, hideBack = false, hideLeft = false, hideRight = false } = this.cutawayState || {};
    const halfW = this.gridW / 2;
    const halfD = this.gridD / 2;

    const toObj = new T.Vector3();
    for (const entry of this.placedEntries) {
      let skip = false;
      if (!this.showAll) {
        const p = entry.placement || {};
        if (p.layer === 'wall') {
          if (p.wallFace) {
            if (p.wallFace === 'back' && hideBack) skip = true;
            else if (p.wallFace === 'front' && hideFront) skip = true;
            else if (p.wallFace === 'left' && hideLeft) skip = true;
            else if (p.wallFace === 'right' && hideRight) skip = true;
          } else {
            const slot = p.wallSlot || 'back_left';
            if ((slot === 'back_left' || slot === 'back_right') && hideBack) skip = true;
            else if (slot === 'left_front' && hideLeft) skip = true;
          }
        } else {
          const w = p.w || 1;
          const d = p.d || 1;
          const h = entry.item?.heightTier === 'H' ? 1.75 : entry.item?.heightTier === 'M' ? 1.05 : 0.65;
          const rad = Math.max(0.45, Math.hypot(w, d) * 0.45);
          const wx = entry.root.position.x;
          const wz = entry.root.position.z;
          toObj.set(wx, entry.root.position.y + h * 0.5, wz).sub(camPos);
          const camDist = toObj.length();
          const proj = toObj.dot(rayDir);

          const onCutWall =
            (wx < -halfW + 1.25 && hideLeft) ||
            (wx > halfW - 1.25 && hideRight) ||
            (wz < -halfD + 1.25 && hideBack) ||
            (wz > halfD - 1.25 && hideFront);

          if (onCutWall && proj < distToTarget - 0.4) {
            skip = true;
          } else if (camDist < rad + 1.55 && proj > -0.25 && proj < distToTarget * 0.45) {
            skip = true;
          }
        }
      }

      entry.root.visible = !skip;
      entry.isOccluded = skip;
      entry.fade = 0;

      // Always keep placed item materials at their original crisp solid opacity
      for (const m of entry.meshes) {
        if (m.mat.opacity !== m.origOpacity) m.mat.opacity = m.origOpacity;
        if (m.mat.transparent !== m.origTransparent) m.mat.transparent = m.origTransparent;
        if (m.mat.depthWrite !== m.origDepthWrite) m.mat.depthWrite = m.origDepthWrite;
      }
    }

    // Apply the same clean solid skip (zero ghost transparency) to active movable default props
    const wpProp = new T.Vector3();
    for (const prop of this.getMovableShellPropsForActiveStyle()) {
      if (prop.isDirectRug) continue;
      let skipP = false;
      if (!this.showAll) {
        if (prop.cutByWall) {
          skipP = true;
        } else {
          prop.pivot.getWorldPosition(wpProp);
          wpProp.y += prop.height * 0.45;
          toObj.copy(wpProp).sub(camPos);
          const camDist = toObj.length();
          const proj = toObj.dot(rayDir);
          if (camDist < prop.radius + 1.45 && proj > -0.25 && proj < distToTarget * 0.45) {
            skipP = true;
          }
        }
      }
      prop.pivot.visible = !skipP;
    }
  }
}
