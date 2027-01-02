import './styles.css';
import { api, setCsrfToken } from './api.js';
import { chemCoinIcon, dockIcon, energyLogoIcon, homeColorIcon, svgIcon } from './icons.js';
import { startGameTour } from './tour.js';
import { LabRoom } from './room.js';
import { ANIMAL_SKINS, ANIMAL_SKIN_BY_ID, TOP_TIER_ANIMAL_SKINS } from '../../config/animalSkins.js';
import { renderAnimal3DThumb } from './animalSkins.js';
import { mountStarIntroCinema } from './introCinema.js';
import { LabAvatar } from './avatar.js';
import { RoomInput } from './input.js';
import { MovementController } from './joystick.js';
import { DrawerController, el } from './drawer.js';
import {
  openBasicPracticeDrawer,
  openBenchAssistDrawer,
  openIncomingChallengeDrawer,
  openQuestionHistoryDrawer,
  openStudyDrawer,
  openVisitChallengeDrawer
} from './study.js';
import { ShopPreviewStage } from './preview.js';
import {
  makeFacialFeatureSvg,
  makeProceduralItemThumbSvg,
  makeRoomFinishPreviewSvg,
  makeStarterStylePreviewSvg,
  makeSurfaceSwatchSvg
} from './finishPreview.js';
import { sound } from './sound.js';
import { getPlacementObb, obbBounds, obbIntersects, pointInsideObb } from './pathing.js';
import { STARTER_LABS, STARTER_LABS_BY_ID } from '../../config/starterLabs.js';
import {
  APPARATUS_IDS,
  BENCH_ITEM_IDS,
  BROW_STYLE_CHOICES,
  COAT_COLOR_CHOICES,
  COAT_STYLE_CHOICES,
  DECOR_ITEM_IDS,
  EAR_STYLE_CHOICES,
  EXPERIMENTS,
  EXPERIMENTS_BY_ID,
  EXTRA_BENCH_TIERS,
  EYE_STYLE_CHOICES,
  FLOOR_COLOR_CHOICES,
  FLOOR_DESIGN_CHOICES,
  FLOOR_STYLE_CHOICES,
  FREE_CLAIM_LIMIT,
  FUTURE_APPARATUS_IDS,
  FUTURE_APPARATUS_NOTES,
  GENDER_CHOICES,
  GREET_REWARD,
  getBenchSlotCount,
  isBenchItem,
  isStoolItem,
  isTapItem,
  normalizeWearSlot,
  HAIR_COLOR_CHOICES,
  HAIR_STYLE_CHOICES,
  LIMITED_GIFT_ITEM_SET,
  MALE_HAIR_STYLE_IDS,
  MOUTH_STYLE_CHOICES,
  NOSE_STYLE_CHOICES,
  POWERABLE_ITEM_IDS,
  RAW_MATERIALS,
  RAW_MATERIALS_BY_ID,
  ROOM_SHAPE_OPTIONS,
  ROOM_SIZE_TIERS,
  RUG_COLOR_CHOICES,
  RUG_DESIGN_CHOICES,
  RUG_STYLE_CHOICES,
  SHOP_APPARATUS_IDS,
  SHOP_BENCH_TAP_IDS,
  SHOP_COLOR_PACKS,
  SHOP_FLOOR_DESIGNS,
  SHOP_SPECIAL_FINISHES,
  SHOP_SPECIAL_FINISHES_BY_ID,
  SHOP_WALL_DESIGNS,
  SKIN_COLOR_CHOICES,
  STYLE_PACKAGE_SWITCH_PRICE,
  TAP_WASH_SPECS,
  WALL_COLOR_CHOICES,
  WALL_DECOR_ITEM_IDS,
  WALL_DESIGN_CHOICES,
  WALL_STYLE_CHOICES,
  getMaxBenchesForLevel,
  getRoomDimensions,
  isWashableApparatus,
  resolveFloorFinish,
  resolveRugFinish,
  resolveWallFinish
} from '../../config/gameRules.js';

const POWERABLE_ITEM_SET = new Set(POWERABLE_ITEM_IDS);

const appEl = document.getElementById('app');
appEl.innerHTML = `
  <div id="scene-wrap"><canvas id="scene-canvas"></canvas></div>
  <div id="nameplate-layer"></div>
  <div id="hud-root"></div>
  <div id="proximity-root"></div>
  <div id="drawer-root"></div>
  <div id="toast" class="toast" hidden></div>
  <div id="login-root"></div>
`;

const hudRoot = document.getElementById('hud-root');
const proximityRoot = document.getElementById('proximity-root');
const drawerRoot = document.getElementById('drawer-root');
const toastEl = document.getElementById('toast');
const loginRoot = document.getElementById('login-root');
const canvas = document.getElementById('scene-canvas');

const state = {
  boot: null,
  catalog: [],
  catalogById: new Map(),
  inventory: [],
  lab: null,
  labState: null,
  visiting: null, // { visitId, host, lab, liked }
  editMode: false,
  editDraft: null, // { theme_id, placements }
  editUndoStack: [],
  selectedInvToPlace: null,
  placeRotation: 0,
  selectedPlacedId: null,
  selectedShellObject: null, // 'backdrop' | 'rug' | null
  showAll: false,
  qualityPref: 'auto',
  qualityMode: 'high',
  skipMotion: typeof localStorage !== 'undefined' && localStorage.getItem('chemlab_skip_fx') === '1',
  lightMode: 'morning',
  manualLightOverride: false,
  zoomed: false,
  room: null,
  playerAvatar: null,
  hostAvatar: null,
  hostLiveTarget: null,
  movement: null,
  activePrompt: null,
  lastPromptKey: '',
  hintIndex: 0,
  needsRespawn: true,
  combo: 0,
  autoSaving: false,
  autoSaveQueue: Promise.resolve(),
  carryingBusy: false
};

const SHOP_APPARATUS_SET = new Set(SHOP_APPARATUS_IDS);
const SHOP_BENCH_TAP_SET = new Set(SHOP_BENCH_TAP_IDS);
const FUTURE_APPARATUS_SET = new Set(FUTURE_APPARATUS_IDS);

function makeChemicalPreviewSvg(mat = {}) {
  const id = typeof mat === 'string' ? '' : (mat?.id || '');
  const colorHex = (typeof mat === 'string' ? mat : mat?.color) || '#67E8F9';
  let art = '';
  if (id === 'mat_distilled') {
    art = `<path d="M56 26 Q72 22 76 12 Q82 14 78 24 Q72 32 56 32 Z" fill="#94A3B8"/>
      <rect x="38" y="18" width="24" height="14" rx="3" fill="#0284C7"/>
      <path d="M30 34 Q30 30 38 30 L62 30 Q70 30 70 34 L70 84 Q70 90 62 90 L38 90 Q30 90 30 84 Z" fill="#E0F2FE" stroke="#0284C7" stroke-width="2.5"/>
      <path d="M32 54 Q44 49 52 54 T68 54 L68 83 Q68 88 62 88 L38 88 Q32 88 32 83 Z" fill="#38BDF8"/>
      <text x="50" y="76" text-anchor="middle" font-size="13" font-weight="800" fill="#082F49" font-family="system-ui">H₂O</text>
      <circle cx="80" cy="36" r="3" fill="#38BDF8"/><circle cx="85" cy="46" r="2.2" fill="#7DD3FC"/>`;
  } else if (id === 'mat_indicator') {
    art = `<rect x="20" y="20" width="12" height="68" rx="3" fill="url(#phGrad)" stroke="#475569" stroke-width="1.8"/>
      <defs><linearGradient id="phGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#EF4444"/><stop offset="28%" stop-color="#F59E0B"/><stop offset="52%" stop-color="#10B981"/><stop offset="76%" stop-color="#3B82F6"/><stop offset="100%" stop-color="#7C3AED"/></linearGradient></defs>
      <rect x="54" y="12" width="16" height="14" rx="4" fill="#334155"/>
      <rect x="58" y="26" width="8" height="10" fill="#CBD5E1"/>
      <path d="M44 44 Q44 36 54 36 L70 36 Q80 36 80 44 L80 82 Q80 88 72 88 L52 88 Q44 88 44 82 Z" fill="#F5F3FF" stroke="#6D28D9" stroke-width="2.4"/>
      <path d="M47 58 L77 58 L77 81 Q77 86 72 86 L52 86 Q47 86 47 81 Z" fill="#A78BFA"/>
      <circle cx="62" cy="70" r="6" fill="#7C3AED" opacity="0.5"/>`;
  } else if (id === 'mat_salt_mix') {
    art = `<rect x="12" y="42" width="24" height="44" rx="5" fill="#FEF3C7" stroke="#B45309" stroke-width="2"/>
      <rect x="15" y="34" width="18" height="9" rx="2" fill="#78350F"/>
      <polygon points="16,70 24,58 32,70 32,84 16,84" fill="#FBBF24"/>
      <rect x="38" y="32" width="26" height="54" rx="5" fill="#E0F2FE" stroke="#0369A1" stroke-width="2.2"/>
      <rect x="42" y="24" width="18" height="9" rx="2" fill="#0C4A6E"/>
      <polygon points="42,66 51,50 60,66 60,83 42,83" fill="#0EA5E9"/>
      <rect x="66" y="44" width="22" height="42" rx="5" fill="#F3E8FF" stroke="#7E22CE" stroke-width="2"/>
      <rect x="69" y="36" width="16" height="9" rx="2" fill="#581C87"/>
      <polygon points="70,71 77,60 84,71 84,84 70,84" fill="#C084FC"/>
      <path d="M51 10 L53 16 L59 18 L53 20 L51 26 L49 20 L43 18 L49 16 Z" fill="#F59E0B"/>`;
  } else if (id === 'mat_carbonate') {
    art = `<rect x="26" y="16" width="48" height="14" rx="4" fill="#64748B"/>
      <rect x="22" y="28" width="56" height="60" rx="10" fill="#F8FAFC" stroke="#475569" stroke-width="2.4"/>
      <polygon points="30,82 36,68 48,70 46,84" fill="#E2E8F0" stroke="#94A3B8" stroke-width="1.5"/>
      <polygon points="46,83 54,66 68,72 64,84" fill="#CBD5E1" stroke="#64748B" stroke-width="1.5"/>
      <polygon points="36,66 44,54 56,58 52,69" fill="#F1F5F9" stroke="#94A3B8" stroke-width="1.5"/>
      <path d="M58 46 Q68 38 66 50 Q64 58 72 52" fill="none" stroke="#475569" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="42" cy="40" r="3" fill="#94A3B8"/><circle cx="52" cy="44" r="2" fill="#94A3B8"/>`;
  } else if (id === 'mat_acid_base') {
    art = `<rect x="19" y="18" width="16" height="12" rx="2" fill="#BE123C"/>
      <path d="M12 42 Q12 32 22 32 L32 32 Q42 32 42 42 L42 82 Q42 88 35 88 L19 88 Q12 88 12 82 Z" fill="#FFF1F2" stroke="#BE123C" stroke-width="2.2"/>
      <rect x="14" y="54" width="26" height="31" rx="4" fill="#FB7185"/>
      <text x="27" y="74" text-anchor="middle" font-size="10.5" font-weight="800" fill="#fff" font-family="system-ui">HCl</text>
      <rect x="65" y="18" width="16" height="12" rx="2" fill="#1D4ED8"/>
      <path d="M58 42 Q58 32 68 32 L78 32 Q88 32 88 42 L88 82 Q88 88 81 88 L65 88 Q58 88 58 82 Z" fill="#EFF6FF" stroke="#1D4ED8" stroke-width="2.2"/>
      <rect x="60" y="54" width="26" height="31" rx="4" fill="#60A5FA"/>
      <text x="73" y="74" text-anchor="middle" font-size="8.5" font-weight="800" fill="#fff" font-family="system-ui">NaOH</text>`;
  } else if (id === 'mat_precipitate') {
    art = `<rect x="18" y="16" width="16" height="10" rx="2" fill="#78350F"/>
      <path d="M12 36 Q12 28 22 28 L30 28 Q40 28 40 36 L40 82 Q40 88 34 88 L18 88 Q12 88 12 82 Z" fill="#D97706" stroke="#78350F" stroke-width="2.2"/>
      <rect x="16" y="46" width="20" height="22" rx="2" fill="#FEF3C7"/>
      <text x="26" y="61" text-anchor="middle" font-size="8" font-weight="800" fill="#78350F" font-family="system-ui">Ag⁺</text>
      <path d="M50 38 H86 L82 82 Q81 88 75 88 H61 Q55 88 54 82 Z" fill="#F0F9FF" stroke="#475569" stroke-width="2.2"/>
      <rect x="54" y="54" width="28" height="31" rx="3" fill="#BAE6FD" opacity="0.65"/>
      <ellipse cx="68" cy="78" rx="11" ry="6" fill="#FFFFFF" stroke="#94A3B8" stroke-width="1"/>
      <circle cx="62" cy="68" r="3" fill="#fff"/><circle cx="72" cy="64" r="2.5" fill="#fff"/><circle cx="66" cy="60" r="2" fill="#fff"/>`;
  } else if (id === 'mat_oxidizer') {
    art = `<path d="M36 18 H48 L48 34 L62 78 Q64 86 55 86 H29 Q20 86 22 78 L36 34 Z" fill="#FAF5FF" stroke="#6B21A8" stroke-width="2.4"/>
      <path d="M30 56 H54 L59 78 Q60 84 53 84 H31 Q24 84 25 78 Z" fill="#9333EA"/>
      <circle cx="40" cy="68" r="3" fill="#E9D5FF"/><circle cx="48" cy="76" r="2.2" fill="#E9D5FF"/>
      <rect x="68" y="34" width="18" height="52" rx="4" fill="#ECFDF5" stroke="#047857" stroke-width="2"/>
      <rect x="70" y="26" width="14" height="9" rx="2" fill="#065F46"/>
      <rect x="70" y="56" width="14" height="28" rx="2" fill="#34D399"/>`;
  } else if (id === 'mat_organic') {
    art = `<rect x="38" y="12" width="24" height="12" rx="3" fill="#9A3412"/>
      <path d="M24 38 Q24 28 36 28 L64 28 Q76 28 76 38 L76 82 Q76 88 68 88 L32 88 Q24 88 24 82 Z" fill="#FDBA74" stroke="#9A3412" stroke-width="2.4"/>
      <rect x="28" y="50" width="44" height="32" rx="4" fill="#EA580C" opacity="0.65"/>
      <polygon points="50,36 66,54 50,72 34,54" fill="#FEF3C7" stroke="#DC2626" stroke-width="2.2"/>
      <path d="M50 43 Q56 50 53 58 Q50 61 47 58 Q44 51 50 43 Z" fill="#EF4444"/>`;
  } else if (id === 'mat_catalyst') {
    art = `<path d="M40 10 H60 L62 24 H38 Z" fill="#7F1D1D"/>
      <path d="M26 36 Q26 26 38 26 L62 26 Q74 26 74 36 L74 82 Q74 88 66 88 L34 88 Q26 88 26 82 Z" fill="#FEE2E2" stroke="#991B1B" stroke-width="2.5"/>
      <rect x="29" y="52" width="42" height="33" rx="4" fill="#EF4444"/>
      <polygon points="50,38 66,54 50,70 34,54" fill="#FFFFFF" stroke="#991B1B" stroke-width="2"/>
      <text x="50" y="59" text-anchor="middle" font-size="14" font-weight="900" fill="#991B1B" font-family="system-ui">!</text>
      <path d="M42 18 Q36 10 42 4" fill="none" stroke="#94A3B8" stroke-width="2" stroke-linecap="round"/>
      <path d="M58 18 Q64 10 58 4" fill="none" stroke="#94A3B8" stroke-width="2" stroke-linecap="round"/>`;
  } else {
    art = `<rect x="38" y="10" width="24" height="10" rx="3" fill="#5A3A29"/>
      <rect x="40" y="20" width="20" height="14" fill="#E8F4FA" stroke="#8FB0C4" stroke-width="2"/>
      <path d="M26 42 Q26 32 40 32 L60 32 Q74 32 74 42 L74 82 Q74 90 66 90 L34 90 Q26 90 26 82 Z" fill="#F2FAFE" stroke="#8FB0C4" stroke-width="2.5"/>
      <path d="M30 56 L70 56 L70 81 Q70 86 64 86 L36 86 Q30 86 30 81 Z" fill="${colorHex}"/>
      <rect x="36" y="42" width="6" height="36" rx="3" fill="rgba(255,255,255,0.55)"/>`;
  }
  return `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${art}</svg>`)}`;
}

function makeReagentBottleSvg(colorHex = '#67E8F9') {
  return makeChemicalPreviewSvg({ color: colorHex });
}

function makeFloorplanSvg(gridW, gridD, shapeId = 'square') {
  const maxDim = 16;
  const s = 74 / maxDim;
  const w = gridW * s;
  const h = gridD * s;
  const x = (120 - w) / 2;
  const y = (86 - h) / 2;
  const c = shapeId === 'bay' ? 12 : 3;
  const path = shapeId === 'bay'
    ? `M${x + c},${y} L${x + w - c},${y} L${x + w},${y + c} L${x + w},${y + h - c} L${x + w - c},${y + h} L${x + c},${y + h} L${x},${y + h - c} L${x},${y + c} Z`
    : `M${x},${y} L${x + w},${y} L${x + w},${y + h} L${x},${y + h} Z`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 86"><path d="${path}" fill="#cfe9df" stroke="#2c7a66" stroke-width="2.5"/><rect x="${x + w * 0.25}" y="${y + h * 0.22}" width="${w * 0.28}" height="${h * 0.14}" rx="2" fill="#a87447"/><circle cx="${x + w - 7}" cy="${y + h - 7}" r="3.2" fill="#f59e0b"/><text x="60" y="83" text-anchor="middle" font-size="9" font-family="system-ui" font-weight="700" fill="#24303c">${gridW}×${gridD} m</text></svg>`)}`;
}

const triggerCelebration = (color = '#41EECE') => {
  state.room?.spawnCelebrationBurst(state.playerAvatar?.group.position, color);
};

const makeSkipFxBtn = () =>
  el('button', {
    class: `tab-btn ${state.skipMotion ? 'active' : ''}`,
    style: 'min-height:34px;padding:4px 10px;font-size:12px;',
    title: 'Toggle 3D camera dolly & reaction FX speed',
    onClick: (e) => {
      state.skipMotion = !state.skipMotion;
      try {
        localStorage.setItem('chemlab_skip_fx', state.skipMotion ? '1' : '0');
      } catch {}
      state.room?.cinematic?.setSkipMotion(state.skipMotion);
      e.currentTarget.replaceChildren(
        svgIcon(state.skipMotion ? 'zap' : 'video', 14),
        state.skipMotion ? ' Fast' : ' FX On'
      );
      e.currentTarget.classList.toggle('active', state.skipMotion);
    }
  }, [svgIcon(state.skipMotion ? 'zap' : 'video', 14), state.skipMotion ? ' Fast' : ' FX On']);

const drawer = new DrawerController(
  drawerRoot,
  toastEl,
  () => {
    updateHud();
  },
  () => {
    syncControlsVisibility();
  }
);
const showToast = (msg, ms) => drawer.showToast(msg, ms);

const SURFACE_HOST_ITEMS = new Set([
  'bench', 'bench_extra', 'bench_compact_island', 'bench_modern_glass', 'bench_pro_executive',
  'bench_oak_double', 'bench_steel_island', 'bench_quantum_holo', 'bench_royal_marble',
  'furniture_computer_desk', 'furniture_display_stage',
  'furn_steel_trolley', 'furn_corner_vitrine', 'furn_reading_table', 'furn_storage_locker',
  'furn_notebook_shelf', 'furn_vinyl_console', 'furn_crystal_stage', 'furn_emerald_gem_vitrine',
  'titrate', 'f09', 'shelf', 'cabinet', 'cupboard', 'hood', 'f08', 'display_cabinet',
  'side_table', 'coffee_table', 'wall_bookcase', 'corner_console'
]);
const CABINET_MULTI_SURFACE_ITEMS = new Set([
  'cupboard', 'display_cabinet', 'wall_bookcase', 'shelf', 'cabinet',
  'furn_corner_vitrine', 'furn_notebook_shelf', 'furn_emerald_gem_vitrine'
]);
const isSurfaceHostItem = (id) => Boolean(id && (
  SURFACE_HOST_ITEMS.has(id) ||
  isBenchItem(id) ||
  id.startsWith('furn_table_') ||
  id.startsWith('furn_cabinet_') ||
  id.startsWith('furn_shelf_') ||
  id.startsWith('furn_vitrine_') ||
  id.startsWith('furn_pedestal_')
));
const isCabinetMultiSurface = (id) => Boolean(id && (
  CABINET_MULTI_SURFACE_ITEMS.has(id) ||
  id.startsWith('furn_cabinet_') ||
  id.startsWith('furn_shelf_') ||
  id.startsWith('furn_vitrine_')
));
const getCabinetMaxSurface = (host) => {
  if (!host) return 3;
  if (isCabinetMultiSurface(host.item_id)) {
    return Math.max(host.w || 1, host.d || 1) >= 2 ? 8 : 4;
  }
  return 3;
};
const getSurfaceSlotPreviewExtra = (host, slotIdx = 0) => {
  if (!host) return { layer: 'floor', surfaceY: 0 };
  if (host.item_id === 'windowsill') return { layer: 'surface', surfaceY: SURFACE_HEIGHTS.windowsill || 1.1 };
  const is2LenCab = Math.max(host.w || 1, host.d || 1) >= 2 && isCabinetMultiSurface(host.item_id);
  const alongX = (host.w || 1) >= (host.d || 1);
  if (is2LenCab) {
    const tiers4 = [0.60, 1.02, 1.44, 1.86];
    const tierIdx = Math.min(tiers4.length - 1, Math.floor(slotIdx / 2));
    const sideIdx = slotIdx % 2;
    const spread = (sideIdx - 0.5) * 0.72;
    return { layer: 'surface', surfaceY: tiers4[tierIdx], dx: alongX ? spread : 0, dz: alongX ? 0 : spread };
  }
  const CABINET_TIERS = {
    cupboard: [0.92, 1.38, 1.88, 1.88],
    display_cabinet: [0.88, 1.35, 1.84, 1.84],
    wall_bookcase: [0.76, 1.24, 1.72, 1.72],
    shelf: [0.84, 1.22, 1.57, 1.57],
    cabinet: [0.86, 1.24, 1.61, 1.61]
  };
  const tiers = CABINET_TIERS[host.item_id];
  const sy = tiers ? tiers[Math.min(slotIdx, tiers.length - 1)] : (SURFACE_HEIGHTS[host.item_id] ?? 0.80);
  const spread = ((slotIdx % 2) - 0.5) * 0.44;
  return { layer: 'surface', surfaceY: sy, dx: alongX ? spread : 0, dz: alongX ? 0 : spread };
};

function is1x1BenchBusy(host) {
  if (!host) return false;
  if ((host.w || 1) !== 1 || (host.d || 1) !== 1) return false;
  const exps = state.labState?.experiments || [];
  return exps.some((e) => e.status === 'running' && e.benchId === host.id);
}
const SURFACE_ONLY_ITEMS = new Set([
  'f03', 'glass_crystal_set', 'glass_gold_burette', 'digital_balance', 'magnetic_stirrer',
  'smart_spectrometer', 'gift_test_tube', 'gift_stationery', 'lim_crystal_flask', 'lim_brass_scope',
  'lamp_desk_brass', 'lamp_crystal_orb', 'furniture_desktop_set',
  'inst_bino_microscope', 'inst_water_bath', 'inst_mini_centrifuge', 'inst_ph_meter',
  'inst_spiral_condenser', 'inst_diamond_flasks', 'inst_brass_balance',
  'inst_raman_laser', 'inst_gold_alchemist_tower', 'inst_cryo_plasma_core',
  'furn_banker_lamp', 'furn_orrery_lamp', 'furn_terrarium_jar', 'furn_sakura_bonsai',
  'furn_mushroom_nightlight', 'furn_maglev_globe',
  'furn_espresso_station', 'furn_lucky_cat_maneki', 'furn_test_tube_vase',
  'furn_flask_aquarium', 'furn_beaker_pour_over', 'furn_decor_globe_vintage',
  'furn_plant_camellia_bonsai',
  'furn_alien_terrarium_pod', 'furn_shaved_ice_machine', 'furn_daruma_tower',
  'furn_mini_torii_garden', 'furn_crystal_ball_stand', 'furn_dragon_egg_nest'
]);
const WALL_ONLY_ITEMS = new Set(WALL_DECOR_ITEM_IDS);
const WALL_DECOR_ITEM_SET = new Set(WALL_DECOR_ITEM_IDS);
const isWallOnlyItem = (id) => Boolean(id && (WALL_ONLY_ITEMS.has(id) || (id.startsWith('wall_') && id !== 'wall_bookcase')));
const FLOOR_ONLY_ITEMS = new Set([
  'stool', 'stool_swivel_modern', 'stool_hex_lounge', 'stool_macaron_mint', 'stool_ergo_tall', 'stool_velvet_bar',
  'f01', 'sofa', 'decor_plush_chair', 'furn_beanbag_lounge',
  'bench', 'bench_extra', 'bench_compact_island', 'bench_modern_glass', 'bench_pro_executive',
  'bench_oak_double', 'bench_steel_island', 'bench_quantum_holo', 'bench_royal_marble', 'titrate',
  'cupboard', 'shelf', 'cabinet', 'f08', 'f09', 'tap', 'sink', 'hood', 'display_cabinet',
  'tap_copper_single', 'tap_matte_black', 'tap_marble_twin', 'tap_astral_fountain',
  'furn_steel_trolley', 'furn_corner_vitrine', 'furn_reading_table', 'furn_storage_locker',
  'furn_notebook_shelf', 'furn_vinyl_console', 'furn_coral_aquarium', 'furn_crystal_stage',
  'side_table', 'coffee_table', 'wall_bookcase', 'corner_console', 'lamp_pendant_stand', 'furn_cloud_lamp',
  'furn_soda_vending_machine', 'furn_arcade_basketball', 'furn_claw_machine', 'furn_vinyl_turntable',
  'furn_cinema_projector', 'furn_gachapon_machine', 'furn_mini_fridge_retro', 'furn_carrom_board_table',
  'furn_magazine_rack', 'furn_mic_stand_stage', 'furn_guitar_amp_stand', 'furn_hk_red_a_lamp',
  'furn_hk_postbox_vintage', 'furn_skateboard_rack', 'furn_dna_helix_lamp',
  'furn_rocket_launch_pad', 'furn_brass_telescope', 'furn_ufo_abduction_lamp',
  'furn_holo_orrery_table', 'furn_upright_piano', 'furn_dj_turntable_booth',
  'furn_retro_pinball', 'furn_popcorn_cart', 'furn_alchemy_cauldron',
  'furn_robot_helper_bot', 'furn_satellite_dish_mini', 'furn_cryo_specimen_tube',
  'furn_meteorite_display', 'furn_astronaut_statue', 'furn_ramen_stall_cart',
  'furn_hk_fishball_cart', 'furn_floating_spellbooks', 'furn_treasure_chest_gold',
  'furn_pool_billiard_table', 'furn_drum_kit_stage', 'furn_boxing_punch_bag',
  'furn_cat_tree_tower', 'furn_camping_tent_cozy', 'furn_glass_greenhouse',
  'furn_ice_cream_cart', 'furn_galaxy_portal_arch', 'furn_crystal_grand_piano',
  'furn_celestial_armillary'
]);
const isFloorOnlyItem = (id) => Boolean(id && (
  FLOOR_ONLY_ITEMS.has(id) ||
  isBenchItem(id) ||
  isTapItem(id) ||
  isStoolItem(id) ||
  id.startsWith('furn_cabinet_') ||
  id.startsWith('furn_shelf_') ||
  id.startsWith('furn_vitrine_') ||
  id.startsWith('furn_table_') ||
  id.startsWith('furn_chair_') ||
  id.startsWith('furn_pedestal_') ||
  id === 'furn_diamond_geode_pedestal' ||
  id === 'furn_ruby_chandelier_lamp' ||
  id === 'furn_emerald_gem_vitrine' ||
  id === 'furn_lamp_brass_arc' ||
  id === 'furn_lamp_paper_lantern'
));
const SURFACE_HEIGHTS = {
  bench: 0.80,
  bench_extra: 0.80,
  titrate: 0.21,
  f09: 0.82,
  sink: 0.83,
  shelf: 1.57,
  cabinet: 1.61
};
const WALL_SLOT_CHOICES = [
  ['back_left', 'Back Wall Left'],
  ['back_right', 'Back Wall Right'],
  ['left_front', 'Left Wall Front']
];
const WALL_ART_CHOICES = [
  ['periodic_classic', 'Periodic Table'],
  ['neon_molecules', 'Neon Molecules'],
  ['botanical_lab', 'Green Chem'],
  ['dse_formulas', 'DSE Formulas']
];
const DECOR_ITEM_SET = new Set(DECOR_ITEM_IDS);
const ROOM_PRESETS = [
  {
    id: 'cozy_wood',
    name: 'Cozy Wood',
    light: 'morning',
    shell_style: {
      wallStyle: 'cream_plaster',
      floorStyle: 'warm_oak',
      wallArt: 'periodic_classic',
      rugStyle: 'sage_oval'
    }
  },
  {
    id: 'mint_clean',
    name: 'Mint Clean',
    light: 'morning',
    shell_style: {
      wallStyle: 'mint_tile',
      floorStyle: 'checkered_tile',
      wallArt: 'botanical_lab',
      rugStyle: 'sky_cloud'
    }
  },
  {
    id: 'night_glow',
    name: 'Indigo Studio',
    light: 'morning',
    shell_style: {
      wallStyle: 'starry_navy',
      floorStyle: 'terrazzo',
      wallArt: 'neon_molecules',
      rugStyle: 'peach_woven'
    }
  }
];

function getItemThumbUrl(item, variantId) {
  if (!item) return '';
  if (item.kind === 'theme') {
    const v = item.variants?.[0]?.variant_id;
    const cols =
      v === 't1_1' ? ['#EEF5EA', '#8DAE8A']
        : v === 't2_1' ? ['#E5F3F7', '#6D9BB0']
          : ['#31406E', '#75F2DD'];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="18" fill="${cols[0]}"/><rect x="14" y="68" width="92" height="36" rx="10" fill="${cols[1]}"/><circle cx="88" cy="36" r="14" fill="${cols[1]}" opacity="0.8"/></svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }
  if (item.kind === 'skill') {
    const specs = {
      skill_fast_2h: { tag: '+2H', title: 'SPEED', bg1: '#0EA5E9', bg2: '#0369A1', icon: 'M66 24 L42 60 H60 L54 88 L82 48 H62 Z' },
      skill_fast_5h: { tag: '+5H', title: 'TURBO', bg1: '#10B981', bg2: '#047857', icon: 'M66 24 L42 60 H60 L54 88 L82 48 H62 Z' },
      skill_fast_10h: { tag: '+10H', title: 'SUPER', bg1: '#F59E0B', bg2: '#B45309', icon: 'M66 24 L42 60 H60 L54 88 L82 48 H62 Z' },
      skill_assist_energy: { tag: '+2', title: 'ENERGY', bg1: '#06B6D4', bg2: '#1D4ED8', icon: 'M46 30 H74 L70 74 C69 82 51 82 50 74 Z M74 42 H82 C86 42 86 58 80 58 H72' },
      skill_double_reward: { tag: 'x2', title: 'BOOST', bg1: '#A855F7', bg2: '#6D28D9', icon: 'M60 24 L68 44 L88 46 L72 60 L76 80 L60 70 L44 80 L48 60 L32 46 L52 44 Z' }
    };
    const s = specs[item.item_id] || specs.skill_fast_2h;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${s.bg1}"/><stop offset="100%" stop-color="${s.bg2}"/></linearGradient></defs><rect x="6" y="4" width="108" height="112" rx="16" fill="url(#g)" stroke="#FDE68A" stroke-width="4"/><rect x="14" y="12" width="92" height="72" rx="10" fill="rgba(255,255,255,0.18)"/><path d="${s.icon}" fill="#FFFBEB" stroke="#1E293B" stroke-width="3" stroke-linejoin="round"/><rect x="14" y="88" width="92" height="20" rx="8" fill="#0F172A"/><text x="38" y="102" text-anchor="middle" font-family="system-ui" font-size="10" font-weight="800" fill="#CBD5E1">${s.title}</text><text x="84" y="102" text-anchor="middle" font-family="system-ui" font-size="12" font-weight="900" fill="#FDE68A">${s.tag}</text></svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }
  const vid = variantId || item.variants?.[0]?.variant_id || '';
  if (!item.glbUrl) {
    return makeProceduralItemThumbSvg(item, vid);
  }
  const vObj = (item.variants || []).find((v) => v.variant_id === vid) || item.variants?.[0];
  if (vObj?.thumbUrl) {
    return vObj.thumbUrl.includes('?') ? vObj.thumbUrl : `${vObj.thumbUrl}?v=42`;
  }
  return `/assets/thumbnails/${encodeURIComponent(item.item_id)}_${encodeURIComponent(vid)}.png?v=42`;
}

const ENTRANCE_OBB = getPlacementObb({ x: 9, z: 9, w: 1, d: 1, rotation: 0 });
const roundStep = (v) => Math.round(v * 50) / 50;

// Client-side continuous 2D OBB validator matching server rules for instant non-grid feedback
function validateDraftPlacement(draftPlacements, candidate) {
  const item = state.catalogById.get(candidate.item_id);
  if (!item) return false;
  const layer = candidate.layer || 'floor';
  const { gridW, gridD } = getRoomDimensions(state.editDraft?.shell_style || state.lab?.shell_style || {});
  const entranceObb = getPlacementObb({ x: gridW - 1, z: gridD - 1, w: 1, d: 1, rotation: 0 });

  if (layer === 'surface') {
    if (item.heightTier === 'H' || item.footprint[0] !== 1 || item.footprint[1] !== 1 || FLOOR_ONLY_ITEMS.has(item.item_id)) return false;
    if (candidate.hostId === 'windowsill') {
      const count = draftPlacements.filter(
        (p) => p.id !== candidate.id && p.layer === 'surface' && p.hostId === 'windowsill'
      ).length;
      return count < 3;
    }
    const host = draftPlacements.find(
      (p) => p.id === candidate.hostId && (p.layer || 'floor') === 'floor' && SURFACE_HOST_ITEMS.has(p.item_id)
    );
    if (!host || !isSurfaceHostItem(host.item_id) || is1x1BenchBusy(host)) return false;
    const count = draftPlacements.filter(
      (p) => p.id !== candidate.id && p.layer === 'surface' && p.hostId === host.id
    ).length;
    const maxItems = getCabinetMaxSurface(host);
    return count < maxItems;
  }

  if (layer === 'wall') {
    if (!isWallOnlyItem(item.item_id)) return false;
    const face = candidate.wallFace;
    const u = candidate.wallU;
    const y = candidate.wallY;
    if (!['back', 'left', 'right', 'front'].includes(face) || typeof u !== 'number' || typeof y !== 'number') return false;
    const wallLen = (face === 'back' || face === 'front') ? gridW : gridD;
    const span = Math.max(0.7, (item.footprint?.[0] || 1) * 0.85);
    const halfU = span * 0.5;
    const halfY = 0.41;
    if (u < halfU || u > wallLen - halfU || y < 0.70 || y > 3.55) return false;
    return !draftPlacements.some((p) => {
      if (p.id === candidate.id || p.layer !== 'wall') return false;
      const pFace = p.wallFace || (p.wallSlot === 'left_front' ? 'left' : 'back');
      if (pFace !== face) return false;
      const pItem = state.catalogById.get(p.item_id);
      const pSpan = Math.max(0.7, (pItem?.footprint?.[0] || p.w || 1) * 0.85);
      const pu = typeof p.wallU === 'number' ? p.wallU : (p.wallSlot === 'back_right' ? 7.4 : p.wallSlot === 'left_front' ? 7.4 : 2.6);
      const py = typeof p.wallY === 'number' ? p.wallY : 1.95;
      return Math.abs(u - pu) < halfU + pSpan * 0.5 - 0.04 && Math.abs(y - py) < halfY + 0.41 - 0.04;
    });
  }

  if (SURFACE_ONLY_ITEMS.has(item.item_id) || isWallOnlyItem(item.item_id)) return false;

  const candObb = getPlacementObb(candidate);
  const bounds = obbBounds(candObb);
  if (bounds.minX < 0 || bounds.maxX > gridW || bounds.minZ < 0 || bounds.maxZ > gridD) return false;
  if (obbIntersects(candObb, entranceObb)) return false;

  const placedObbs = [candObb];
  for (const p of draftPlacements) {
    if (p.id === candidate.id || (p.layer && p.layer !== 'floor')) continue;
    const obb = getPlacementObb(p);
    if (obbIntersects(candObb, obb)) return false;
    placedObbs.push(obb);
  }

  const blockedCells = new Set();
  for (let gz = 0; gz < gridD; gz++) {
    for (let gx = 0; gx < gridW; gx++) {
      const cx = gx + 0.5;
      const cz = gz + 0.5;
      for (const obb of placedObbs) {
        if (pointInsideObb(cx, cz, obb, 0.02)) {
          blockedCells.add(`${gx},${gz}`);
          break;
        }
      }
    }
  }
  const entKey = `${gridW - 1},${gridD - 1}`;
  if (blockedCells.has(entKey)) return false;
  const visited = new Set([entKey]);
  const q = [[gridW - 1, gridD - 1]];
  while (q.length > 0) {
    const [cx, cz] = q.shift();
    for (const [nx, nz] of [[cx + 1, cz], [cx - 1, cz], [cx, cz + 1], [cx, cz - 1]]) {
      if (nx < 0 || nx >= gridW || nz < 0 || nz >= gridD) continue;
      const k = `${nx},${nz}`;
      if (blockedCells.has(k) || visited.has(k)) continue;
      visited.add(k);
      q.push([nx, nz]);
    }
  }
  return visited.size >= 6;
}

function buildPlacementCandidate(inv, item, x, z, rotation, draftPlacements, clientX = null, clientY = null) {
  if (isWallOnlyItem(item.item_id)) {
    const hit = (clientX !== null && clientY !== null) ? state.room?.pickWallPoint?.(clientX, clientY) : null;
    const { gridW } = getRoomDimensions(state.editDraft?.shell_style || state.lab?.shell_style || {});
    const wallFace = hit?.wallFace || 'back';
    const wallU = hit?.wallU ?? Math.round((gridW * 0.5) * 20) / 20;
    const wallY = hit?.wallY ?? 1.95;
    const rot = wallFace === 'left' ? 90 : wallFace === 'right' ? 270 : wallFace === 'front' ? 180 : 0;
    return {
      candidate: {
        id: inv.id,
        item_id: inv.item_id,
        variant_id: inv.variant_id,
        x: 0,
        z: 0,
        rotation: rot,
        w: item.footprint[0],
        d: item.footprint[1],
        layer: 'wall',
        wallFace,
        wallU,
        wallY
      },
      host: null
    };
  }
  if (!isFloorOnlyItem(item.item_id) && item.footprint[0] === 1 && item.footprint[1] === 1 && item.heightTier !== 'H') {
    if (SURFACE_ONLY_ITEMS.has(item.item_id) && x < 1.15 && z >= 1.0 && z <= 7.5) {
      const count = draftPlacements.filter(
        (p) => p.id !== inv.id && p.layer === 'surface' && p.hostId === 'windowsill'
      ).length;
      if (count < 3) {
        return {
          candidate: {
            id: inv.id,
            item_id: inv.item_id,
            variant_id: inv.variant_id,
            x: 0.35,
            z: roundStep(1.5 + count * 2.0),
            rotation: 90,
            w: 1,
            d: 1,
            layer: 'surface',
            hostId: 'windowsill'
          },
          host: { item_id: 'windowsill' }
        };
      }
    }
    const host = draftPlacements.find(
      (p) =>
        p.id !== inv.id &&
        (p.layer || 'floor') === 'floor' &&
        isSurfaceHostItem(p.item_id) &&
        pointInsideObb(x, z, getPlacementObb(p), 0.12)
    );
    if (host && !is1x1BenchBusy(host)) {
      const siblings = draftPlacements.filter(
        (p) => p.id !== inv.id && p.layer === 'surface' && p.hostId === host.id
      );
      const maxItems = getCabinetMaxSurface(host);
      if (siblings.length < maxItems) {
        const usedSlots = new Set(siblings.map((s, idx) => (Number.isInteger(s.surfaceSlot) ? s.surfaceSlot : idx)));
        const freeSlots = [];
        for (let s = 0; s < maxItems; s++) {
          if (!usedSlots.has(s)) freeSlots.push(s);
        }
        let chosenSlot = freeSlots[0] ?? siblings.length;
        if (freeSlots.length > 1) {
          const alongX = (host.w || 1) >= (host.d || 1);
          const hx = host.x + (host.w || 1) / 2;
          const hz = host.z + (host.d || 1) / 2;
          const wantRight = alongX ? x >= hx : z >= hz;
          const preferred = freeSlots.find((s) => (s % 2 === 1) === wantRight);
          if (preferred !== undefined) chosenSlot = preferred;
        }
        return {
          candidate: {
            id: inv.id,
            item_id: inv.item_id,
            variant_id: inv.variant_id,
            x: host.x,
            z: host.z,
            rotation,
            w: 1,
            d: 1,
            layer: 'surface',
            hostId: host.id,
            surfaceSlot: chosenSlot
          },
          host
        };
      }
    }
  }
  const { gridW, gridD } = getRoomDimensions(state.editDraft?.shell_style || state.lab?.shell_style || {});
  const rotated90 = rotation === 90 || rotation === 270;
  const w = rotated90 ? item.footprint[1] : item.footprint[0];
  const d = rotated90 ? item.footprint[0] : item.footprint[1];
  const cx = Math.max(0, Math.min(gridW - w, roundStep(x - w / 2)));
  const cz = Math.max(0, Math.min(gridD - d, roundStep(z - d / 2)));
  return {
    candidate: {
      id: inv.id,
      item_id: inv.item_id,
      variant_id: inv.variant_id,
      x: cx,
      z: cz,
      rotation,
      w,
      d,
      layer: 'floor'
    },
    host: null
  };
}

const AVATAR_STRING_KEYS = new Set([
  'gender', 'skinColor', 'hairStyle', 'hairColor', 'coatStyle', 'coatColor',
  'eyeStyle', 'browStyle', 'earStyle', 'mouthStyle', 'noseStyle',
  'animalSkin', 'animalTone', 'nameColor'
]);

function avatarIdsToVariantMap(avatarIdsObj) {
  const out = {};
  for (const [slot, val] of Object.entries(avatarIdsObj || {})) {
    if (AVATAR_STRING_KEYS.has(slot)) {
      if (typeof val === 'string' && val) out[slot] = val;
      continue;
    }
    const inv = state.inventory.find((i) => i.id === val);
    if (inv) out[slot] = inv.variant_id;
  }
  return out;
}

async function refreshScene({ respawn = false } = {}) {
  if (!state.room) return;
  const activeLab = state.visiting ? state.visiting.lab : state.editMode ? state.editDraft : state.lab;
  if (!activeLab) return;

  let themeVariant = null;
  if (state.visiting) {
    themeVariant = state.visiting.lab.theme;
  } else if (activeLab.theme_id) {
    const inv = state.inventory.find((i) => i.id === activeLab.theme_id);
    themeVariant = inv?.variant_id || null;
  }
  const shellStyle = state.visiting ? state.visiting.lab.shell_style : activeLab.shell_style;
  state.room.setShellStyle(shellStyle || {});
  state.room.setTheme(themeVariant);
  if (!state.manualLightOverride) {
    const defaultLight =
      themeVariant === 't3_1' ? 'night' : themeVariant === 't2_1' ? 'dusk' : 'morning';
    if (state.lightMode !== defaultLight) {
      state.lightMode = defaultLight;
      state.room.applyLightingMode(defaultLight, false);
      updateHud();
    }
  }

  const placements = activeLab.placements || [];
  await state.room.setPlacements(placements, state.catalogById);

  if (state.visiting) {
    state.room.syncLabGameplay({
      experiments: state.visiting.lab.experiments || [],
      apparatus: state.visiting.lab.apparatus || [],
      materials: state.visiting.lab.materials || {},
      catalogById: state.catalogById,
      onBenchBadgeClick: (exp) => triggerVisitBenchAssist(exp),
      isVisiting: true
    });
  } else {
    state.room.syncLabGameplay({
      experiments: state.labState?.experiments || [],
      apparatus: state.labState?.apparatus || [],
      materials: state.labState?.materials || {},
      catalogById: state.catalogById,
      onBenchBadgeClick: (exp) => openBenchExperimentDrawer(exp.bench_inv_id)
    });
    state.room.benchSims?.syncDirtyBenchIndicator(state.labState, state.room.placedEntries, {
      onCarryClick: (benchEntry) => carryDirtyApparatusToSink(null, benchEntry)
    });
    const hasWashing = (state.labState?.apparatus || []).some((a) => a.state === 'washing');
    if (hasWashing) {
      const tapEntry = state.room.placedEntries.find((e) => isWashStationItem(e.item?.item_id));
      if (tapEntry) state.room.cinematic?.playWaterRinseFx(tapEntry, 12);
    }
  }

  const dims = getRoomDimensions(shellStyle || {});
  const bootMe = state.boot.me;
  const myWearables = avatarIdsToVariantMap(state.lab.avatar);
  if (!myWearables.nameColor && bootMe?.avatar?.nameColor) {
    myWearables.nameColor = bootMe.avatar.nameColor;
  }
  await state.playerAvatar.load(bootMe.display_name, myWearables, state.catalogById);
  if (respawn || state.needsRespawn) {
    state.playerAvatar.updatePlacements(placements, dims.gridW, dims.gridD);
    state.playerAvatar.spawnSafe(placements, state.visiting ? [0.9, 1.4] : [0.0, 1.35]);
    state.needsRespawn = false;
  } else {
    state.playerAvatar.updatePlacements(placements, dims.gridW, dims.gridD);
  }

  if (state.visiting) {
    if (!state.hostAvatar) {
      state.hostAvatar = new LabAvatar(state.room, { mode: 'npc', isHost: true });
    }
    const hostLevel = state.visiting.host.level ?? (state.visiting.host.role === 'teacher' ? 50 : 1);
    await state.hostAvatar.load(
      `${state.visiting.host.display_name} · Lv.${hostLevel}`,
      state.visiting.host.avatar,
      state.catalogById
    );
    state.hostAvatar.spawnSafe(placements);
    state.room.setActors([state.playerAvatar, state.hostAvatar]);
    syncHostActionPointer();
  } else {
    state.hostLiveTarget = null;
    if (state.hostAvatar) {
      state.hostAvatar.destroy();
      state.hostAvatar = null;
    }
    state.room.setActors([state.playerAvatar]);
  }
  syncSelectionIndicator();
}

function syncSelectionIndicator() {
  if (!state.room) return;
  if (!state.editMode) {
    state.room.setSelectionIndicator(null);
    return;
  }
  if (state.selectedPlacedId) {
    const entry = state.room.placedEntries.find((e) => e.placement?.id === state.selectedPlacedId);
    if (entry) {
      const p = entry.placement || {};
      const h = entry.item?.heightTier === 'H' ? 2.0 : entry.item?.heightTier === 'M' ? 1.15 : 0.78;
      const rad = Math.max(0.55, Math.hypot(p.w || 1, p.d || 1) * 0.45);
      state.room.setSelectionIndicator(entry.root.position, h, rad);
      return;
    }
  }
  if (state.selectedShellObject) {
    const prop = state.room.getMovableShellProp?.(state.selectedShellObject);
    if (prop && prop.pivot) {
      const wp = prop.pivot.position.clone();
      if (prop.pivot.parent) prop.pivot.parent.localToWorld(wp);
      state.room.setSelectionIndicator(wp, prop.height || 1.2, prop.radius || 0.9);
      return;
    }
  }
  state.room.setSelectionIndicator(null);
}

async function refreshUserData() {
  const prevLevel = state.lastKnownLevel ?? state.boot?.me?.level ?? null;
  const [boot, invRes, labRes, labStateRes] = await Promise.all([
    api.bootstrap(),
    api.getInventory(),
    api.getLab(),
    api.getLabState().catch(() => null)
  ]);
  state.boot = boot;
  state.inventory = invRes.items;
  state.lab = labRes;
  if (labStateRes) state.labState = labStateRes;
  const newLevel = boot?.me?.level || 1;
  state.lastKnownLevel = newLevel;
  if (prevLevel !== null && newLevel > prevLevel) {
    sound.playLevelUp();
    triggerCelebration('#FFD166');
    setTimeout(() => openLevelUpModal(prevLevel, newLevel), 320);
  }
  updateHud();
  if (!state.visiting && !state.editMode) {
    await refreshScene();
    if (boot?.me?.pendingGoldenGift && !boot?.me?.must_change && (boot?.me?.onboarding_step ?? 0) >= 3 && !state.goldenGiftAutoShown) {
      state.goldenGiftAutoShown = true;
      setTimeout(() => openGoldenGiftModal(), 450);
    }
  }
}

function openLevelUpModal(prevLevel, newLevel) {
  if (document.querySelector('.levelup-overlay')) return;
  const close = () => ov.remove();
  const unlockedItems = (state.boot?.catalog || []).filter(
    (i) => i.min_level > prevLevel && i.min_level <= newLevel && !i.is_free && i.kind !== 'starter'
  );
  const unlockedExps = (state.boot?.experiments || EXPERIMENTS).filter(
    (e) => e.min_level > prevLevel && e.min_level <= newLevel
  );
  const benchMilestones = [2, 5, 10, 20].filter((lv) => lv > prevLevel && lv <= newLevel);

  const listWrap = el('div', { style: 'display:flex;flex-direction:column;gap:8px;max-height:42dvh;overflow-y:auto;width:100%;' });
  for (const bLv of benchMilestones) {
    listWrap.appendChild(
      el('div', { class: 'row', style: 'padding:8px 10px;border-radius:12px;background:#ECFDF5;border:1.5px solid #10B981;' }, [
        el('strong', { text: `New Lab Bench Slot Unlocked (Lv.${bLv})!` }),
        el('span', { class: 'badge', text: 'Shop · Benches' })
      ])
    );
  }
  for (const exp of unlockedExps) {
    listWrap.appendChild(
      el('div', { class: 'row', style: 'padding:8px 10px;border-radius:12px;background:#FEF3C7;border:1.5px solid #F59E0B;' }, [
        el('strong', { text: `New Experiment: ${exp.name}` }),
        el('span', { class: 'badge amber', text: `${exp.tier}` })
      ])
    );
  }
  for (const item of unlockedItems.slice(0, 8)) {
    const thumb = itemThumbUrl(item, item.variants?.[0]?.variant_id);
    listWrap.appendChild(
      el('div', { class: 'row', style: 'padding:6px 10px;border-radius:12px;background:#fff;border:1px solid var(--border);gap:10px;' }, [
        el('img', { src: thumb, alt: item.name, style: 'width:40px;height:40px;object-fit:contain;border-radius:8px;background:#F5EFE1;' }),
        el('div', { style: 'flex:1;min-width:0;' }, [
          el('strong', { text: item.name, style: 'font-size:13px;display:block;' }),
          el('span', { class: 'muted', style: 'font-size:11.5px;', text: item.kind === 'skill' ? 'Skill Card' : 'Shop Unlock' })
        ]),
        el('span', { class: 'badge amber', style: 'display:inline-flex;align-items:center;gap:3px;' }, [chemCoinIcon(12), String(item.price)])
      ])
    );
  }
  if (listWrap.children.length === 0) {
    listWrap.appendChild(el('p', { class: 'muted', style: 'text-align:center;margin:4px 0;', text: 'New higher-reward challenges & shop styles await!' }));
  }

  const ov = el('div', { class: 'daily-gift-overlay levelup-overlay', onClick: close }, [
    el('div', { class: 'daily-gift-card levelup-card', style: 'width:min(380px,94vw);', onClick: (e) => e.stopPropagation() }, [
      el('div', { class: 'daily-gift-kicker', style: 'background:rgba(16,185,129,0.16);color:#047857;' }, [
        svgIcon('sparkles', 15),
        el('span', { text: `LEVEL UP! · Lv.${prevLevel} → Lv.${newLevel}` })
      ]),
      el('h3', { style: 'margin:2px 0;font-size:20px;', text: `Welcome to Level ${newLevel}!` }),
      listWrap,
      el('div', { class: 'row', style: 'width:100%;gap:8px;margin-top:4px;' }, [
        el('button', {
          class: 'btn primary',
          style: 'flex:1;min-height:42px;',
          text: 'Explore Shop',
          onClick: () => {
            close();
            openShopDrawer('decor');
          }
        }),
        el('button', {
          class: 'btn',
          style: 'min-height:42px;padding:0 16px;',
          text: 'Close',
          onClick: close
        })
      ])
    ])
  ]);
  document.body.appendChild(ov);
}

function syncControlsVisibility() {
  const canWalk = Boolean(
    state.boot &&
      !state.boot.me?.must_change &&
      !state.editMode &&
      !drawer.currentName &&
      loginRoot.children.length === 0
  );
  state.movement?.setVisible(canWalk);
  if (!canWalk) {
    proximityRoot.innerHTML = '';
    state.activePrompt = null;
    state.lastPromptKey = '';
  }
  syncTeacherChatSidebar();
}

function fmtRelativeAgo(epochSec) {
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - Number(epochSec || 0));
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

let activeNotifPopover = null;
function closeNotificationsPopover() {
  if (activeNotifPopover) {
    activeNotifPopover.remove();
    activeNotifPopover = null;
  }
}

async function toggleNotificationsPopover() {
  if (activeNotifPopover) {
    closeNotificationsPopover();
    return;
  }
  const pop = el('div', { class: 'notif-popover', role: 'dialog', 'aria-label': 'Notifications' }, [
    el('div', { class: 'notif-popover-head' }, [
      el('span', { class: 'icon-label' }, [svgIcon('bell', 15), ' Notifications']),
      el('button', {
        class: 'btn',
        style: 'min-height:26px;padding:2px 8px;font-size:11px;',
        text: 'Close',
        onClick: () => closeNotificationsPopover()
      })
    ]),
    el('div', { class: 'notif-popover-list' }, [
      el('div', { class: 'muted', style: 'padding:12px;font-size:12px;text-align:center;', text: 'Loading activity…' })
    ])
  ]);
  document.body.appendChild(pop);
  activeNotifPopover = pop;

  const onOutside = (ev) => {
    if (!activeNotifPopover) return;
    if (activeNotifPopover.contains(ev.target) || ev.target.closest?.('[data-notif-btn="1"]')) return;
    closeNotificationsPopover();
    document.removeEventListener('pointerdown', onOutside);
  };
  setTimeout(() => document.addEventListener('pointerdown', onOutside), 0);

  try {
    const res = await api.getNotifications();
    const listEl = pop.querySelector('.notif-popover-list');
    if (!listEl) return;
    listEl.innerHTML = '';
    const items = res.items || [];
    if (items.length === 0) {
      listEl.appendChild(el('div', { class: 'muted', style: 'padding:16px 10px;font-size:12px;text-align:center;', text: 'No classmate or teacher activity yet.' }));
    } else {
      const seenAt = Number(res.seenAt || 0);
      for (const it of items) {
        const isUnread = Number(it.at || 0) > seenAt;
        const iconName = it.kind === 'assist' ? 'beaker' : it.kind === 'challenge' ? 'sparkles' : it.kind === 'note' ? 'edit' : 'users';
        listEl.appendChild(
          el('button', {
            class: `notif-item ${isUnread ? 'unread' : ''}`,
            onClick: () => {
              sound.playClick();
              closeNotificationsPopover();
              if (it.action === 'challenges') openVisitsDrawer('challenges');
              else if (it.action === 'notes') openVisitsDrawer('notes');
              else openVisitsDrawer('log');
            }
          }, [
            el('span', { class: `notif-item-icon ${it.kind || ''}` }, [svgIcon(iconName, 14)]),
            el('div', { class: 'notif-item-body' }, [
              el('span', { class: 'notif-item-text', text: it.text }),
              el('span', { class: 'notif-item-time', text: fmtRelativeAgo(it.at) })
            ])
          ])
        );
      }
    }
    if ((state.boot?.me?.unreadNotificationsCount || 0) > 0 || (res.unreadCount || 0) > 0) {
      await api.markNotificationsRead().catch(() => {});
      if (state.boot?.me) state.boot.me.unreadNotificationsCount = 0;
      const badge = document.querySelector('[data-notif-btn="1"] .nav-alert-badge');
      if (badge) badge.remove();
    }
  } catch (err) {
    const listEl = pop.querySelector('.notif-popover-list');
    if (listEl) {
      listEl.innerHTML = '';
      listEl.appendChild(el('div', { class: 'muted', style: 'padding:12px;font-size:12px;text-align:center;', text: err.message || 'Failed to load notifications.' }));
    }
  }
}

function syncHostActionPointer() {
  if (!state.hostAvatar) return;
  if (!state.visiting) {
    state.hostAvatar.setActionPointer(null);
    return;
  }
  const v = state.visiting;
  const isTeacher = v.host.role === 'teacher';
  if (!v.greetedToday) {
    state.hostAvatar.setActionPointer({
      label: isTeacher ? 'Greet Teacher' : 'Cheer Classmate',
      variant: isTeacher ? 'teacher' : 'cheer',
      onClick: async () => {
        try {
          const res = await api.greetHost(v.visitId);
          v.greetedToday = true;
          sound.playWave();
          state.playerAvatar?.triggerWave();
          state.hostAvatar?.triggerWave();
          state.hostAvatar?.say('Nice to see you!', 3200);
          triggerCelebration('#38BDF8');
          showToast(`Cheered ${res.hostName}! +${res.exp} EXP · +${res.mol ?? 2} Coins`);
          await refreshUserData();
          updateHud();
          syncHostActionPointer();
        } catch (err) {
          showToast(err.message);
        }
      }
    });
  } else if (isTeacher) {
    const cd = state.boot?.me?.teacherChallengeNextSec || 0;
    if (cd <= 0) {
      state.hostAvatar.setActionPointer({
        label: 'Challenge Teacher',
        variant: 'teacher',
        onClick: () => {
          sound.playClick();
          openVisitChallengeDrawer({
            drawer,
            visitId: v.visitId,
            hostName: v.host.display_name,
            refreshUser: refreshUserData,
            showToast,
            onCelebration: triggerCelebration,
            state
          });
        }
      });
    } else {
      state.hostAvatar.setActionPointer(null);
    }
  } else if (!v.challengedOwnerToday) {
    state.hostAvatar.setActionPointer({
      label: 'Leave Challenge',
      variant: 'challenge',
      onClick: async () => {
        try {
          const res = await api.challengeOwner(v.visitId);
          v.challengedOwnerToday = true;
          sound.playPop();
          state.hostAvatar?.say('Challenge accepted! I will try it soon!', 3200);
          showToast(`Left a ${res.unit} challenge for ${res.recipientName}!`);
          syncHostActionPointer();
          updateHud();
        } catch (err) {
          showToast(err.message);
        }
      }
    });
  } else {
    state.hostAvatar.setActionPointer(null);
  }
}

let teacherBoardPollTimer = null;
let teacherBoardCollapsed = typeof window !== 'undefined' && window.innerWidth < 768;

function unmountTeacherChatSidebar() {
  if (teacherBoardPollTimer) {
    clearInterval(teacherBoardPollTimer);
    teacherBoardPollTimer = null;
  }
  document.querySelector('.teacher-chat-sidebar')?.remove();
}

function syncTeacherChatSidebar() {
  const inTeacherLab =
    Boolean(state.boot?.me && !state.boot.me.must_change) &&
    (state.visiting?.host?.role === 'teacher' || (!state.visiting && state.boot?.me?.role === 'teacher'));
  if (!inTeacherLab || state.editMode || Boolean(drawer.currentName)) {
    unmountTeacherChatSidebar();
    return;
  }

  let sidebar = document.querySelector('.teacher-chat-sidebar');
  if (sidebar) sidebar.classList.toggle('above-dock', !state.visiting);
  if (!sidebar) {
    sidebar = el('aside', { class: `teacher-chat-sidebar ${teacherBoardCollapsed ? 'collapsed' : ''} ${!state.visiting ? 'above-dock' : ''}`, 'aria-label': 'Teacher Lab Public Board' });
    const head = el('div', { class: 'teacher-chat-head' }, [
      el('strong', { text: 'Class Noticeboard & Chat' }),
      el('button', {
        type: 'button',
        class: 'btn',
        style: 'min-height:24px;padding:1px 8px;font-size:11px;',
        text: teacherBoardCollapsed ? 'Open' : 'Hide',
        onClick: () => {
          teacherBoardCollapsed = !teacherBoardCollapsed;
          sidebar.classList.toggle('collapsed', teacherBoardCollapsed);
          const btn = head.querySelector('button');
          if (btn) btn.textContent = teacherBoardCollapsed ? 'Open' : 'Hide';
        }
      })
    ]);
    const list = el('div', { class: 'teacher-chat-list' }, [
      el('div', { class: 'muted', style: 'font-size:11.5px;padding:8px;', text: 'Loading board…' })
    ]);
    const input = el('input', {
      type: 'text',
      class: 'teacher-chat-input',
      maxlength: 200,
      placeholder: 'Say hi or post a message…'
    });
    const sendBtn = el('button', {
      type: 'button',
      class: 'btn primary',
      style: 'min-height:30px;padding:2px 10px;font-size:11.5px;',
      text: 'Send'
    });
    const doSend = async () => {
      const txt = input.value.trim();
      if (!txt) return;
      sendBtn.disabled = true;
      try {
        await api.postTeacherBoard(txt, 'chat');
        input.value = '';
        sound.playPop();
        await refreshBoard();
      } catch (err) {
        showToast(err.message);
      } finally {
        sendBtn.disabled = false;
      }
    };
    sendBtn.addEventListener('click', doSend);
    input.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') doSend();
    });
    const form = el('div', { class: 'teacher-chat-form' }, [input, sendBtn]);
    sidebar.append(head, list, form);
    document.body.appendChild(sidebar);

    const refreshBoard = async () => {
      if (!document.body.contains(sidebar)) return;
      try {
        const res = await api.getTeacherBoard();
        const msgs = res.messages || [];
        list.innerHTML = '';
        if (msgs.length === 0) {
          list.appendChild(el('div', { class: 'muted', style: 'font-size:11.5px;padding:8px;', text: 'No messages yet. Start the conversation!' }));
          return;
        }
        const isTeacherUser = state.boot?.me?.role === 'teacher';
        const myId = state.boot?.me?.id;
        for (const m of msgs) {
          const isAward = m.kind === 'award';
          const isTeacherMsg = m.author_role === 'teacher';
          const canDel = isTeacherUser || (myId && m.author_id === myId);
          list.appendChild(
            el('div', { class: `teacher-chat-msg ${isAward ? 'award' : isTeacherMsg ? 'teacher' : ''}` }, [
              el('div', { class: 'teacher-chat-msg-head' }, [
                el('strong', {
                  text: isAward ? 'Daily Award' : m.author_name,
                  style: !isAward && m.author_name_color ? `color:${m.author_name_color};` : ''
                }),
                el('span', { class: 'muted', style: 'font-size:10px;', text: fmtRelativeAgo(m.created_at) }),
                canDel
                  ? el('button', {
                      type: 'button',
                      class: 'teacher-chat-del',
                      title: 'Delete',
                      text: '×',
                      onClick: async () => {
                        try {
                          await api.deleteTeacherBoard(m.id);
                          await refreshBoard();
                        } catch (err) {
                          showToast(err.message);
                        }
                      }
                    })
                  : null
              ]),
              el('div', { class: 'teacher-chat-msg-body', text: m.body })
            ])
          );
        }
      } catch {
        // ignore transient poll errors
      }
    };
    refreshBoard();
    if (teacherBoardPollTimer) clearInterval(teacherBoardPollTimer);
    teacherBoardPollTimer = setInterval(refreshBoard, 5000);
  }
}

function openBonusGiftModal(gift) {
  if (!gift) return;
  document.querySelector('.bonus-gift-overlay')?.remove();
  const close = () => ov.remove();
  let claiming = false;
  const claimBtn = el('button', {
    class: 'btn primary',
    style: 'min-height:42px;width:100%;font-weight:900;background:linear-gradient(135deg,#10b981,#059669);',
    text: 'Claim Green Gift Now!'
  });
  const ov = el('div', { class: 'bonus-gift-overlay', onClick: close }, [
    el('div', { class: 'bonus-gift-card', onClick: (e) => e.stopPropagation() }, [
      el('div', { class: 'bonus-gift-icon-ring' }, [svgIcon('gift', 30)]),
      el('div', { class: 'badge green', text: '30% Lucky Assist Bonus!' }),
      el('strong', { style: 'font-size:18px;color:#064e3b;', text: `Green Gift Box · ${gift.title || 'Bonus Lab Gift'}` }),
      el('div', { style: 'font-weight:900;font-size:15px;color:#047857;', text: gift.rewardLabel }),
      el('p', { style: 'margin:0;font-size:13px;color:#065f46;', text: gift.message }),
      claimBtn,
      el('button', {
        class: 'btn',
        style: 'width:100%;',
        text: 'Claim Later in Quests',
        onClick: () => {
          close();
          refreshUserData();
          showToast('Saved Green Gift Box to Quests!');
        }
      })
    ])
  ]);
  claimBtn.addEventListener('click', async () => {
    if (claiming) return;
    claiming = true;
    claimBtn.disabled = true;
    claimBtn.textContent = 'Claiming…';
    try {
      const res = await api.claimBonusGift(gift.id);
      sound.playGiftOpen(true);
      triggerCelebration('#10B981');
      close();
      await refreshUserData();
      const royalUnlock = handleRoyalSkinUnlock(res);
      showToast(royalUnlock
        ? `👑 ROYAL SKIN UNLOCKED! ${royalUnlock.skinName} — ${royalUnlock.toneName}!`
        : `Claimed Green Gift: ${res.rewardLabel}!`, royalUnlock ? 5200 : undefined);
    } catch (err) {
      claiming = false;
      claimBtn.disabled = false;
      claimBtn.textContent = 'Claim Green Gift Now!';
      showToast(err.message);
    }
  });
  document.body.appendChild(ov);
}

function openGoldenGiftModal() {
  const g = state.boot?.me?.pendingGoldenGift;
  if (!g) return;
  if (document.querySelector('.bonus-gift-overlay')) return;
  const close = () => ov.remove();
  let claiming = false;
  const btn = el('button', {
    class: 'btn amber',
    style: 'min-height:42px;width:100%;font-weight:900;',
    text: 'Open Golden Star Gift!'
  });
  const ov = el('div', { class: 'bonus-gift-overlay', onClick: close }, [
    el('div', { class: 'bonus-gift-card golden', onClick: (e) => e.stopPropagation() }, [
      el('div', { class: 'bonus-gift-icon-ring' }, [svgIcon('gift', 30)]),
      el('div', { class: 'badge amber', text: `Daily Most-Assisted Winner (${g.day})` }),
      el('strong', { style: 'font-size:18px;color:#78350f;', text: 'Golden Star Gift Box' }),
      el('p', { class: 'muted', style: 'margin:0;font-size:13px;color:#92400e;', text: `Congratulations! You received ${g.assistCount} classmate assists! Higher chance (35%) for Limited gear + bonus CHEM Coins!` }),
      btn,
      el('button', { class: 'btn', style: 'width:100%;', text: 'Claim Later in Quests', onClick: close })
    ])
  ]);
  btn.addEventListener('click', async () => {
    if (claiming) return;
    claiming = true;
    btn.disabled = true;
    btn.textContent = 'Opening…';
    try {
      const res = await api.claimGoldenGift(g.id);
      sound.playGiftOpen(true);
      triggerCelebration('#FBBF24');
      close();
      await refreshUserData();
      const royalUnlock = handleRoyalSkinUnlock(res);
      const extra = res.specialReward ? ` + Limited ${res.specialReward.name}!` : '';
      const royalExtra = royalUnlock ? ` 👑 + ROYAL ${royalUnlock.skinName} (${royalUnlock.toneName})!` : '';
      showToast(`Golden Gift: +${res.coins} CHEM Coins · +${res.exp} EXP${extra}${royalExtra}`, royalUnlock ? 5500 : undefined);
    } catch (err) {
      claiming = false;
      btn.disabled = false;
      btn.textContent = 'Open Golden Star Gift!';
      showToast(err.message);
    }
  });
  document.body.appendChild(ov);
}

function openAssistEnergyDrawer() {
  const render = () => {
    const me = state.boot.me;
    const energy = me.assistEnergy ?? 4;
    const max = me.assistEnergyMax ?? 4;
    const nextSec = me.assistEnergyNextSec ?? 0;
    const cost = Math.max(1, Math.min(3, Math.ceil((nextSec || 1800) / 600)));
    const hasDrink = (state.inventory || []).some((inv) => inv.item_id === 'skill_assist_energy');
    drawer.open('assist_energy', 'Assist Energy', (body) => {
      body.appendChild(
        el('div', { class: 'card', style: 'background:linear-gradient(135deg,#E0F2FE,#F0F9FF);border-color:#38BDF8;gap:8px;text-align:center;' }, [
          el('div', { style: 'display:flex;justify-content:center;align-items:center;gap:8px;font-size:22px;font-weight:900;color:#0369A1;' }, [
            energyLogoIcon(28),
            `${energy} / ${max}`
          ]),
          el('div', { class: 'badge', style: 'align-self:center;background:#BAE6FD;color:#0C4A6E;', text: nextSec > 0 ? `+1 Energy in ${fmtDuration(nextSec)}` : 'Energy Full (+1 every 30m)' }),
          el('p', { class: 'muted', style: 'margin:0;font-size:12.5px;', text: 'Assist classmates with bench experiments to earn XP & CHEM coins. Refill rate: 1 coin per 10 mins remaining.' }),
          energy < max
            ? el('button', {
                class: 'btn primary',
                style: 'display:inline-flex;align-items:center;justify-content:center;gap:5px;',
                onClick: async () => {
                  try {
                    const r = await api.refillAssistEnergy();
                    sound.playPurchase();
                    showToast(`+1 Assist Energy (${r.energy}/${r.max}) for ${r.cost} coins!`);
                    await refreshUserData();
                    render();
                  } catch (err) {
                    showToast(err.message);
                  }
                }
              }, ['Refill +1 Energy (', chemCoinIcon(13), String(cost), ')'])
            : null,
          hasDrink
            ? el('button', {
                class: 'btn amber',
                text: 'Use Assist Energy Drink (+2)',
                onClick: async () => {
                  try {
                    const r = await api.useSkillCard('skill_assist_energy');
                    sound.playCorrect(2);
                    showToast(`Used Assist Energy Drink! (${r.assistEnergy}/${r.max})`);
                    await refreshUserData();
                    render();
                  } catch (err) {
                    showToast(err.message);
                  }
                }
              })
            : null
        ])
      );
    });
  };
  render();
}

function updateHud() {
  hudRoot.innerHTML = '';
  if (!state.boot || state.boot.me?.must_change) {
    document.body?.classList?.remove('visiting-mode');
    syncControlsVisibility();
    return;
  }
  document.body?.classList?.toggle('visiting-mode', Boolean(state.visiting));

  const me = state.boot.me;
  const lvTable = state.boot.levels || [0];
  const curLvMin = lvTable[Math.max(0, me.level - 1)] ?? 0;
  const nextLvMin = lvTable[me.level] ?? curLvMin;
  const expPct =
    nextLvMin > curLvMin
      ? Math.max(0, Math.min(100, Math.round(((me.exp - curLvMin) / (nextLvMin - curLvMin)) * 100)))
      : 100;
  const vs = state.labState?.visitorSummary || me.visitorSummary || { totalVisits: 0, totalAssists: 0, activeSetupAssists: 0 };
  const activeExps = state.labState?.experiments || [];
  const readyCount = activeExps.filter((e) => e.isReady).length;
  const totalBenches = state.labState?.benchLimits?.placedBenches ?? 1;

  const dayText =
    state.boot.days === 0
      ? 'DSE Chemistry · Exam Day!'
      : state.boot.days < 0
        ? 'DSE Chemistry · Complete'
        : `DSE Chemistry · ${state.boot.days}d left`;

  const expInto = Math.max(0, me.exp - curLvMin);
  const expNeed = Math.max(0, nextLvMin - curLvMin);
  const expLabel = expNeed > 0 ? `${expInto}/${expNeed} XP` : 'MAX';
  const pendingChallenges = state.labState?.pendingChallengesCount || 0;
  const topStack = el('div', { class: 'hud-top-stack' });
  const topBar = el('div', { class: 'hud-top' }, [
    el('div', { class: 'hud-pill', 'data-tour': 'hud-pill' }, [
      el('strong', { class: 'mobile-hide', text: dayText }),
      el('div', { class: 'hud-stats' }, [
        el('span', { class: 'badge', 'data-tour': 'hud-level', title: `EXP ${me.exp}${nextLvMin > curLvMin ? ` / ${nextLvMin}` : ' (Max)'}` }, [
          `Lv.${me.level}`,
          el('span', { class: 'exp-mini-bar' }, [
            el('span', { class: 'exp-mini-fill', style: `width:${expPct}%` })
          ]),
          el('span', { style: 'font-size:11px;font-weight:700;opacity:0.86;', text: expLabel })
        ]),
        el('span', { class: 'badge amber chem-coin-inline', 'data-tour': 'hud-coins', title: 'CHEM coins' }, [chemCoinIcon(16), String(me.tokens)]),
        el('button', {
          class: 'badge hud-pill-btn energy-hud-pill',
          'data-tour': 'hud-energy',
          title: 'Assist Energy (+1 every 30m)',
          onClick: () => {
            sound.playClick();
            openAssistEnergyDrawer();
          }
        }, [energyLogoIcon(17), `${me.assistEnergy ?? 4}/${me.assistEnergyMax ?? 4}${me.assistEnergyNextSec > 0 ? ` · ${fmtDuration(me.assistEnergyNextSec)}` : ''}`]),
        el('button', {
          class: 'badge hud-pill-btn mobile-hide',
          title: 'View who visited your lab and assisted your setups',
          onClick: () => {
            sound.playClick();
            openVisitsDrawer('log');
          }
        }, [svgIcon('users', 13), ` ${vs.totalVisits}v · ${vs.totalAssists}a`]),
        pendingChallenges > 0
          ? el('button', {
              class: 'badge amber hud-pill-btn mobile-hide',
              title: 'Accept incoming classmate challenges!',
              onClick: () => {
                sound.playClick();
                openVisitsDrawer('challenges');
              }
            }, [svgIcon('award', 13), ` ${pendingChallenges} Challenge${pendingChallenges > 1 ? 's' : ''}`])
          : null,
        activeExps.length > 0
          ? el('button', {
              class: `badge hud-pill-btn ${readyCount > 0 ? 'amber' : ''}`,
              title: 'Inspect active bench experiment',
              onClick: () => {
                const target = activeExps.find((e) => e.isReady) || activeExps[0];
                openBenchExperimentDrawer(target.bench_inv_id);
              }
            }, [svgIcon(readyCount > 0 ? 'sparkles' : 'clock', 13), readyCount > 0 ? ` ${readyCount} Ready!` : ` ${activeExps.length}/${totalBenches}`])
          : null,
        me.role !== 'teacher' && !me.checkedInToday
          ? el('button', {
              class: 'badge amber hud-pill-btn',
              title: 'Open your Daily Check-In Gift Box!',
              onClick: () => {
                sound.playClick();
                openDailyGiftModal();
              }
            }, [svgIcon('gift', 13), ' Gift'])
          : null,
        me.streakCount > 0 ? el('span', { class: 'badge amber' }, [svgIcon('flame', 14), `${me.streakCount}d`]) : null,
        me.pendingGoldenGift
          ? el('button', {
              class: 'badge golden-gift-btn',
              title: 'Claim your Daily Most-Assisted Golden Gift Box!',
              onClick: () => {
                sound.playClick();
                openGoldenGiftModal();
              }
            }, [svgIcon('award', 13), ' Golden Gift'])
          : null
      ])
    ]),
    el('div', { class: 'hud-actions' }, [
      el('button', {
        class: `icon-btn mobile-hide ${state.qualityMode === 'high' ? 'active' : ''}`,
        title: `Graphics quality (${state.qualityPref} → ${state.qualityMode})`,
        onClick: () => {
          sound.playClick();
          const order = ['auto', 'high', 'eco'];
          const next = order[(order.indexOf(state.qualityPref) + 1) % order.length];
          const res = state.room?.setQualityPref(next);
          if (res) {
            state.qualityPref = res.pref;
            state.qualityMode = res.mode;
          }
          showToast(`Graphics: ${state.qualityPref.toUpperCase()} (${state.qualityMode})`);
          updateHud();
        }
      }, [
        svgIcon(state.qualityPref === 'auto' ? 'zap' : state.qualityPref === 'high' ? 'sparkles' : 'leaf', 15),
        state.qualityPref === 'auto' ? ' Auto' : state.qualityPref === 'high' ? ' High' : ' Eco'
      ]),
      el('button', {
        class: 'icon-btn',
        title: sound.isMuted() ? 'Unmute Sound Effects' : 'Mute Sound Effects',
        'aria-label': sound.isMuted() ? 'Unmute Sound Effects' : 'Mute Sound Effects',
        onClick: () => {
          sound.toggleMute();
          updateHud();
        }
      }, [svgIcon(sound.isMuted() ? 'volume-off' : 'volume-on', 16)]),
      state.zoomed
        ? el('button', {
            class: 'icon-btn mobile-hide',
            text: '1×',
            title: 'Reset camera zoom',
            onClick: () => {
              sound.playClick();
              state.room?.resetView();
              state.zoomed = false;
              updateHud();
            }
          })
        : null,
      state.boot.me.role === 'teacher'
        ? el('button', {
            class: `btn primary`,
            style: 'min-height:34px;padding:4px 11px;font-size:12.5px;',
            title: 'View all questions & answers',
            onClick: () => {
              sound.playClick();
              openTeacherQuestionBankDrawer();
            }
          }, [svgIcon('flask', 14), ' Q&A'])
        : (state.boot.me.doubleRewardCharges > 0
            ? el('span', { class: 'badge amber', style: 'font-size:11px;', text: `x2 (${state.boot.me.doubleRewardCharges})` })
            : null),
      el('button', {
        class: 'icon-btn',
        'data-notif-btn': '1',
        style: 'position:relative;',
        title: 'Notifications',
        'aria-label': 'Notifications',
        onClick: () => {
          sound.playClick();
          toggleNotificationsPopover();
        }
      }, [
        svgIcon('bell', 16),
        (state.boot.me.unreadNotificationsCount || 0) > 0
          ? el('span', { class: 'nav-alert-badge', text: String(state.boot.me.unreadNotificationsCount) })
          : null
      ]),
      el('button', {
        class: 'icon-btn',
        'data-tour': 'hud-settings',
        style: 'position:relative;',
        title: 'Account Settings',
        'aria-label': 'Account Settings',
        onClick: () => {
          sound.playClick();
          openAccountDrawer();
        }
      }, [
        svgIcon('settings', 16),
        state.boot.me.role === 'teacher' && (state.boot.me.pendingResetCount || 0) > 0
          ? el('span', { class: 'nav-alert-badge', text: String(state.boot.me.pendingResetCount) })
          : null
      ])
    ])
  ]);
  topStack.appendChild(topBar);

  // Contextual top-of-screen "Next Step" hint strip stacked cleanly below .hud-top (never overlaps)
  if (!state.visiting && !state.editMode && !drawer.currentName && loginRoot.children.length === 0) {
    const hints = computeNextStepHints();
    if (hints.length > 0) {
      const idx = Math.abs(state.hintIndex || 0) % hints.length;
      const cur = hints[idx];
      topStack.appendChild(
        el('div', { class: 'hint-strip', role: 'status' }, [
          el('span', { class: 'hint-strip-tag', text: 'Hint' }),
          el('button', {
            class: 'hint-strip-action',
            onClick: () => {
              sound.playClick();
              cur.action?.();
            }
          }, [svgIcon(cur.icon || 'sparkles', 14), el('span', { text: cur.text })]),
          hints.length > 1
            ? el('button', {
                class: 'hint-strip-next',
                title: 'See next suggestion',
                text: `Next (${idx + 1}/${hints.length})`,
                onClick: () => {
                  state.hintIndex = (idx + 1) % hints.length;
                  updateHud();
                }
              })
            : null
        ])
      );
    }
  }
  if (state.visiting) {
    const v = state.visiting;
    const isTeacher = v.host.role === 'teacher';
    const greetExp = isTeacher ? GREET_REWARD.teacherExp : GREET_REWARD.classmateExp;
    const assistExp = v.lab?.experiments?.find(e => e.myAssistPhase === 'extension') || (v.lab?.experiments || []).find((e) => !e.assistedByMe) || null;
    const anyExp = (v.lab?.experiments || [])[0] || null;
    const visitRefillCost = Math.max(1, Math.min(3, Math.ceil((state.boot.me.assistEnergyNextSec || 1800) / 600)));
    const hostLevel = v.host.level ?? (isTeacher ? 50 : 1);
    topStack.appendChild(
      el('div', { class: 'visit-banner visit-hud-bar', 'data-tour': 'visit-top-bar' }, [
        el('div', { class: 'visit-banner-scroll' }, [
          el('span', { class: 'visit-host-chip' }, [
            el('span', {
              class: 'visit-host-chip-name',
              style: v.host.avatar?.nameColor ? `color:${v.host.avatar.nameColor};` : '',
              text: v.host.display_name
            }),
            el('span', {
              class: `visit-lv-pill ${isTeacher ? 'teacher' : ''}`,
              text: `Lv.${hostLevel}`
            })
          ]),
          !isTeacher && (state.boot.me.assistEnergy ?? 4) < (state.boot.me.assistEnergyMax ?? 4)
            ? el('button', {
                class: 'btn',
                style: 'min-height:30px;padding:2px 8px;font-size:11.5px;display:inline-flex;align-items:center;gap:3px;',
                onClick: async () => {
                  try {
                    const r = await api.refillAssistEnergy();
                    sound.playPurchase();
                    showToast(`+1 Assist Energy (${r.energy}/${r.max}) for ${r.cost} coins`);
                    await refreshUserData();
                  } catch (err) {
                    showToast(err.message);
                  }
                }
              }, ['+1 Energy (', chemCoinIcon(12), String(visitRefillCost), ')'])
            : null,
          assistExp
            ? el('button', {
                class: 'btn primary',
                style: 'min-height:34px;padding:4px 12px',
                onClick: () => triggerVisitBenchAssist(assistExp)
              }, [svgIcon('beaker', 15), assistExp.myAssistPhase === 'extension' ? ' Bonus MCQ' : ' Assist'])
            : anyExp
              ? el('span', { class: 'badge', text: 'Assisted' })
              : null,
          el('button', {
            class: `btn ${v.greetedToday ? '' : 'primary'}`,
            style: 'min-height:34px;padding:4px 10px',
            disabled: Boolean(v.greetedToday),
            onClick: async () => {
              try {
                const res = await api.greetHost(v.visitId);
                v.greetedToday = true;
                sound.playWave();
                state.playerAvatar?.triggerWave();
                state.hostAvatar?.triggerWave();
                state.hostAvatar?.say(`Nice to see you!`, 3200);
                triggerCelebration('#38BDF8');
                showToast(`Cheered ${res.hostName}! +${res.exp} EXP · +${res.mol ?? 2} Coins`);
                await refreshUserData();
                updateHud();
              } catch (err) {
                showToast(err.message);
              }
            }
          }, [svgIcon('wave', 15), v.greetedToday ? ' Cheered' : ' Cheer']),
          el('button', {
            class: 'btn',
            style: 'min-height:34px;padding:4px 10px',
            onClick: () => openLeaveNoteModal(v)
          }, [svgIcon('edit', 15), ' Note']),
          isTeacher
            ? el('button', {
                class: `btn ${(state.boot.me.teacherChallengeNextSec || 0) > 0 ? '' : 'amber'}`,
                style: 'min-height:34px;padding:4px 10px',
                text: (state.boot.me.teacherChallengeNextSec || 0) > 0
                  ? `Challenge · ${fmtDuration(state.boot.me.teacherChallengeNextSec)}`
                  : 'Challenge',
                onClick: () => {
                  openVisitChallengeDrawer({
                    drawer,
                    visitId: v.visitId,
                    hostName: v.host.display_name,
                    refreshUser: refreshUserData,
                    showToast,
                    onCelebration: triggerCelebration,
                    state
                  });
                }
              })
            : el('button', {
                class: `btn ${v.challengedOwnerToday ? '' : 'amber'}`,
                style: 'min-height:34px;padding:4px 10px',
                disabled: Boolean(v.challengedOwnerToday),
                text: v.challengedOwnerToday ? 'Sent' : 'Leave Challenge',
                onClick: async () => {
                  try {
                    const res = await api.challengeOwner(v.visitId);
                    v.challengedOwnerToday = true;
                    sound.playPop();
                    state.hostAvatar?.say('Challenge accepted! I will try it soon!', 3200);
                    showToast(`Left a ${res.unit} challenge for ${res.recipientName}!`);
                    updateHud();
                  } catch (err) {
                    showToast(err.message);
                  }
                }
              }),
          el('button', {
            class: `btn mobile-hide ${v.liked ? 'amber' : ''}`,
            style: 'min-height:34px;padding:4px 10px',
            onClick: async () => {
              try {
                const res = await api.likeVisit(v.visitId, !v.liked);
                v.liked = res.liked;
                if (res.liked) {
                  sound.playHeart();
                  state.room?.spawnCelebrationBurst(state.hostAvatar?.group.position, '#F472B6');
                  state.hostAvatar?.triggerWave();
                  state.hostAvatar?.say('Thanks for the like!', 3200);
                } else {
                  sound.playClick();
                }
                updateHud();
              } catch (err) {
                showToast(err.message);
              }
            }
          }, [svgIcon(v.liked ? 'heart-filled' : 'heart', 15), v.liked ? ' Liked' : ' Like'])
        ]),
        el('span', { class: 'visit-banner-divider', 'aria-hidden': 'true' }),
        el('button', {
          class: 'visit-banner-home-btn',
          title: 'Return to Your Lab',
          onClick: async () => {
            sound.playClick();
            state.visiting = null;
            state.needsRespawn = true;
            updateHud();
            await refreshScene({ respawn: true });
          }
        }, [homeColorIcon(18), el('span', { text: 'Home' })])
      ])
    );
  }
  hudRoot.appendChild(topStack);
  syncHostActionPointer();
  syncTeacherChatSidebar();

  if (state.editMode) {
    const selEntry = state.selectedPlacedId
      ? state.room?.placedEntries.find((e) => e.placement?.id === state.selectedPlacedId)
      : null;
    const selItemId = selEntry?.item?.item_id || '';
    const isSeatSelected = ['stool', 'f01', 'sofa', 'decor_plush_chair'].includes(selItemId);
    hudRoot.appendChild(
      el('div', { class: 'edit-toolbar' }, [
        el('button', {
          class: 'btn',
          text: 'Items',
          onClick: openLayoutDrawer
        }),
        el('button', {
          class: 'btn',
          disabled: !state.selectedPlacedId && !state.selectedShellObject,
          text: 'Rotate',
          onClick: async () => {
            state.placeRotation = (state.placeRotation + 15) % 360;
            if (state.selectedShellObject) {
              await rotateSelectedShellObject();
            } else if (state.selectedPlacedId) {
              rotateSelectedPlaced();
            }
            updateHud();
          }
        }),
        isSeatSelected
          ? el('button', {
              class: 'btn primary',
              text: 'Sit',
              onClick: async () => {
                const pos = selEntry.root.position.clone();
                const rotY = selEntry.root.rotation.y;
                state.editMode = false;
                state.editDraft = null;
                state.selectedInvToPlace = null;
                state.selectedPlacedId = null;
                state.selectedShellObject = null;
                state.room.setEditMode(false);
                state.room.setSelectedTile(null);
                updateHud();
                state.playerAvatar?.setSitting(true, [pos.x, pos.z], rotY, selItemId === 'sofa' ? 0.22 : 0.28);
                state.playerAvatar?.say('Sitting at the bench!');
                sound.playPop();
              }
            })
          : null,
        el('button', {
          class: 'btn',
          disabled: !state.selectedPlacedId,
          text: 'Withdraw',
          onClick: removeSelectedPlaced
        }),
        el('button', {
          class: 'btn',
          disabled: state.editUndoStack.length === 0,
          text: 'Undo',
          onClick: undoEdit
        }),
        el('span', {
          class: `auto-save-pill ${state.autoSaving ? 'saving' : ''}`,
          text: state.autoSaving ? 'Saving…' : 'Tap floor'
        }),
        el('button', {
          class: 'icon-btn',
          title: 'Close Decor',
          'aria-label': 'Close Decor',
          onClick: async () => {
            await state.autoSaveQueue;
            state.editMode = false;
            state.editDraft = null;
            state.selectedInvToPlace = null;
            state.selectedPlacedId = null;
            state.selectedShellObject = null;
            state.room.setEditMode(false);
            state.room.setSelectedTile(null);
            updateHud();
            await refreshScene();
          }
        }, [svgIcon('x', 16)])
      ])
    );
  }

  const basicDone = Math.min(1, state.labState?.basicPractice?.countToday ?? state.boot.me.basicCountToday ?? 0);
  const practiceAlerts = pendingChallenges + (basicDone < 1 ? 1 : 0);
  const freeShopAlerts = Math.max(0, 2 - (me.free_items_claimed || 0));
  const questAlerts = (!me.checkedInToday ? 1 : 0) + (me.pendingBonusGifts?.length || 0) + (me.pendingGoldenGift ? 1 : 0);
  const isTeacher = me.role === 'teacher';
  const nav = el('div', { class: 'hud-bottom' }, [
    isTeacher
      ? el('button', {
          class: `nav-btn ${drawer.currentName === 'teacher_stats' ? 'active' : ''}`,
          'data-tour': 'dock-practice',
          onClick: () => openTeacherStatsDrawer()
        }, [
          dockIcon('stats', 24),
          el('span', { text: 'Stats' })
        ])
      : el('button', {
          class: `nav-btn ${drawer.currentName === 'basic_practice' ? 'active' : ''}`,
          'data-tour': 'dock-practice',
          onClick: () =>
            openBasicPracticeDrawer({
              drawer,
              state,
              refreshUser: refreshUserData,
              showToast,
              onCelebration: triggerCelebration
            })
        }, [
          dockIcon('practice', 24),
          el('span', { text: 'Practice' }),
          practiceAlerts > 0 ? el('span', { class: 'nav-badge', text: String(practiceAlerts) }) : null
        ]),
    el('button', {
      class: `nav-btn ${drawer.currentName === 'shop' ? 'active' : ''}`,
      'data-tour': 'dock-shop',
      onClick: () => openShopDrawer('free')
    }, [
      dockIcon('shop', 24),
      el('span', { text: 'Shop' }),
      !isTeacher && freeShopAlerts > 0 ? el('span', { class: 'nav-badge', text: String(freeShopAlerts) }) : null
    ]),
    el('button', {
      class: `nav-btn ${state.editMode ? 'active' : ''}`,
      'data-tour': 'dock-decor',
      onClick: enterEditMode
    }, [dockIcon('decor', 24), el('span', { text: 'My Items' })]),
    !isTeacher
      ? el('button', {
          class: `nav-btn ${drawer.currentName === 'question_history' ? 'active' : ''}`,
          onClick: () => openQuestionHistoryDrawer({ drawer, state, showToast })
        }, [dockIcon('history', 24), el('span', { text: 'History' })])
      : null,
    el('button', {
      class: `nav-btn ${drawer.currentName === 'visits' ? 'active' : ''}`,
      'data-tour': 'dock-visit',
      onClick: () => openVisitsDrawer('peers')
    }, [
      dockIcon('visit', 24),
      el('span', { text: 'Visit' }),
      (state.boot.me.unreadNotesCount || 0) > 0
        ? el('span', { class: 'unread-badge', text: String(state.boot.me.unreadNotesCount) })
        : null
    ]),
    !isTeacher
      ? el('button', {
          class: `nav-btn ${drawer.currentName === 'quests' ? 'active' : ''}`,
          'data-tour': 'dock-quests',
          onClick: () => openQuestsDrawer('quests')
        }, [
          dockIcon('quests', 24),
          el('span', { text: 'Quests' }),
          questAlerts > 0 ? el('span', { class: 'nav-badge', text: String(questAlerts) }) : null
        ])
      : null
  ]);
  hudRoot.appendChild(nav);

  if (!state.editMode && !drawer.currentName && loginRoot.children.length === 0) {
    hudRoot.appendChild(
      el('div', { class: 'emote-bar', 'aria-label': 'Avatar emotes' }, [
        ['wave', 'wave', 'Wave'],
        ['cheer', 'sparkles', 'Cheer'],
        ['eureka', 'flask', 'Eureka!'],
        ['heart', 'heart', 'Cozy Love']
      ].map(([type, iconName, label]) =>
        el('button', {
          class: 'emote-btn',
          title: label,
          'aria-label': label,
          onClick: () => state.playerAvatar?.triggerEmote(type)
        }, [svgIcon(iconName, 18)])
      ))
    );
  }

  syncControlsVisibility();
}

// ---------- Account / Login / Password ----------
let hasPlayedIntroTrailer = false;
let activeIntroCinema = null;

function clearLoginOverlay() {
  if (document.activeElement && typeof document.activeElement.blur === 'function') {
    document.activeElement.blur();
  }
  if (activeIntroCinema) {
    activeIntroCinema.destroy();
    activeIntroCinema = null;
  }
  loginRoot.innerHTML = '';
  window.scrollTo(0, 0);
  requestAnimationFrame(() => state.room?.resize?.());
}

function showLoginOverlay(mode = 'login', prefillUser = '', { forceTrailer = false } = {}) {
  clearLoginOverlay();
  syncControlsVisibility();
  sound.stopLabBgm();
  sound.startTrailerMusic();

  const overlay = el('div', { class: 'login-overlay' });
  const stageHost = el('div', { class: 'intro-cinema-stage' });
  overlay.appendChild(stageHost);
  loginRoot.appendChild(overlay);

  const buildLoginCard = (withEntrance = false) => {
    const card = el('div', {
      class: `login-card-top${withEntrance ? ' login-card-enter' : ''}`
    });

    if (mode === 'login') {
      const userIn = el('input', {
        class: 'input',
        placeholder: 'Username (e.g. s01 or Teacher)',
        value: prefillUser,
        autocomplete: 'username'
      });
      const passIn = el('input', {
        class: 'input',
        type: 'password',
        placeholder: 'Password',
        autocomplete: 'current-password'
      });
      const submitBtn = el('button', {
        class: 'btn primary',
        text: 'Enter Chem Lab',
        onClick: async () => {
          try {
            const res = await api.login(userIn.value.trim(), passIn.value);
            setCsrfToken(res.csrf);
            if (res.mustChange) {
              state.pendingInitialPassword = passIn.value;
              showLoginOverlay('mustChange', userIn.value.trim());
            } else {
              state.pendingInitialPassword = '';
              clearLoginOverlay();
              await initSession();
            }
          } catch (err) {
            showToast(err.message);
          }
        }
      });
      const onEnter = (e) => {
        if (e.key === 'Enter') submitBtn.click();
      };
      userIn.addEventListener('keydown', onEnter);
      passIn.addEventListener('keydown', onEnter);

      const backBtn = el('button', {
        class: 'login-back-btn',
        type: 'button',
        text: 'Back',
        onClick: () => {
          hasPlayedIntroTrailer = true;
          card.remove();
          activeIntroCinema?.showLoginMode(false);
          showTitleStage();
        }
      });

      const forgotBox = el('div', { style: 'display:none;flex-direction:column;gap:8px;margin-top:8px;padding-top:10px;border-top:1px dashed rgba(38,127,104,0.22);' });
      const forgotIdIn = el('input', {
        class: 'input',
        placeholder: 'Enter Student ID (e.g. s01)',
        autocomplete: 'off'
      });
      const sendResetBtn = el('button', {
        class: 'btn',
        type: 'button',
        text: 'Send Reset Alert to Teacher',
        onClick: async () => {
          const uname = (forgotIdIn.value || userIn.value || '').trim();
          if (!uname) {
            showToast('Enter your Student ID first');
            return;
          }
          sendResetBtn.disabled = true;
          try {
            const res = await api.requestPasswordReset(uname);
            showToast(res.message || 'Reset alert sent to teacher');
            forgotBox.style.display = 'none';
          } catch (err) {
            showToast(err.message);
          } finally {
            sendResetBtn.disabled = false;
          }
        }
      });
      forgotBox.append(
        el('div', { class: 'muted', style: 'font-size:12px;', text: 'Forgot your password? Notify your teacher to reset it back to "student".' }),
        el('div', { class: 'login-field-row' }, [forgotIdIn, sendResetBtn])
      );
      const forgotToggle = el('button', {
        class: 'btn',
        type: 'button',
        style: 'align-self:flex-start;min-height:30px;padding:2px 10px;font-size:12px;margin-top:4px;',
        text: 'Forgot Password?',
        onClick: () => {
          const open = forgotBox.style.display === 'none';
          forgotBox.style.display = open ? 'flex' : 'none';
          if (open && !forgotIdIn.value && userIn.value.trim()) forgotIdIn.value = userIn.value.trim();
        }
      });

      card.append(
        el('div', { class: 'login-card-header' }, [
          el('div', {}, [
            el('h2', { class: 'drawer-title', style: 'font-size:18px;', text: 'STAR CHEMLAB · Sign In' }),
            el('p', { class: 'muted', style: 'font-size:12px;margin:2px 0 0;', text: 'HKDSE Chemistry Practice & Personal 3D Lab' })
          ]),
          backBtn
        ]),
        el('div', { class: 'login-field-row' }, [userIn, passIn, submitBtn]),
        forgotToggle,
        forgotBox
      );
    } else if (mode === 'classCode') {
      const codeIn = el('input', {
        class: 'input',
        type: 'password',
        placeholder: 'Enter Class Code',
        autocomplete: 'off'
      });
      const verifyBtn = el('button', {
        class: 'btn primary',
        text: 'Verify Class Code',
        onClick: async () => {
          try {
            await api.submitClassCode(codeIn.value.trim());
            showToast('Class code verified!');
            showLoginOverlay('login', prefillUser);
          } catch (err) {
            showToast(err.message);
          }
        }
      });
      codeIn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') verifyBtn.click();
      });
      card.append(
        el('div', { class: 'login-card-header' }, [
          el('div', {}, [
            el('h2', { class: 'drawer-title', style: 'font-size:18px;', text: 'Enter Class Code' }),
            el('p', { class: 'muted', style: 'font-size:12px;margin:2px 0 0;', text: 'Ask your teacher for the class code (saved for 30 days).' })
          ])
        ]),
        el('div', { class: 'login-field-row' }, [codeIn, verifyBtn])
      );
    } else {
      const newIn = el('input', { class: 'input', type: 'password', placeholder: 'New password (6–12 characters)', maxlength: '12' });
      const confirmIn = el('input', { class: 'input', type: 'password', placeholder: 'Confirm new password (6–12 characters)', maxlength: '12' });
      const submitBtn = el('button', {
        class: 'btn primary',
        text: 'Save Password & Enter Lab',
        onClick: async () => {
          try {
            if (newIn.value !== confirmIn.value) {
              showToast('Passwords do not match');
              return;
            }
            const res = await api.changePassword(state.pendingInitialPassword || '', newIn.value, true);
            state.pendingInitialPassword = '';
            if (res?.autoSignedIn) {
              setCsrfToken(res.csrf || '');
              clearLoginOverlay();
              showToast('Password saved! Welcome to STAR CHEMLAB');
              await initSession();
            } else {
              setCsrfToken('');
              showToast('Password updated — please sign in with your new password');
              showLoginOverlay('login', prefillUser);
            }
          } catch (err) {
            showToast(err.message);
          }
        }
      });
      const onEnter = (e) => {
        if (e.key === 'Enter') submitBtn.click();
      };
      newIn.addEventListener('keydown', onEnter);
      confirmIn.addEventListener('keydown', onEnter);

      card.append(
        el('div', { class: 'login-card-header' }, [
          el('div', {}, [
            el('h2', { class: 'drawer-title', style: 'font-size:18px;', text: 'First Sign-In Password Update' }),
            el('p', { class: 'muted', style: 'font-size:12px;margin:2px 0 0;', text: 'For security, enter your new password (6–12 characters) twice.' })
          ])
        ]),
        el('div', { class: 'login-field-row' }, [newIn, confirmIn, submitBtn])
      );
    }
    return card;
  };

  let skipBtn = null;
  const showTitleStage = () => {
    skipBtn?.remove();
    skipBtn = null;
    if (overlay.querySelector('.title-login-dock') || overlay.querySelector('.login-card-top')) return;
    const replayTitleBtn = el('button', {
      class: 'title-replay-btn',
      type: 'button',
      onClick: () => {
        replayTitleBtn.remove();
        loginDock.remove();
        skipBtn = el('button', {
          class: 'trailer-skip-btn',
          type: 'button',
          text: 'Skip',
          onClick: () => activeIntroCinema?.skipToTitle()
        });
        overlay.appendChild(skipBtn);
        activeIntroCinema?.replay();
      }
    }, [svgIcon('rotate', 13), 'Replay']);

    const loginDock = el('div', { class: 'title-login-dock' }, [
      el('button', {
        class: 'title-login-btn',
        type: 'button',
        text: 'LOGIN',
        onClick: async () => {
          sound.playCorrect?.(1);
          const gate = await api.checkGateStatus();
          if (!gate?.passed) {
            mode = 'classCode';
          }
          activeIntroCinema?.showLoginMode(true);
          replayTitleBtn.remove();
          loginDock.remove();
          overlay.appendChild(buildLoginCard(true));
        }
      })
    ]);
    overlay.append(replayTitleBtn, loginDock);
  };

  const shouldPlayTrailer = mode === 'login' && ((!hasPlayedIntroTrailer && !prefillUser) || forceTrailer);
  activeIntroCinema = mountStarIntroCinema(stageHost, {
    skipIntro: !shouldPlayTrailer,
    onTitleReady: () => {
      hasPlayedIntroTrailer = true;
      showTitleStage();
    }
  });

  if (shouldPlayTrailer) {
    skipBtn = el('button', {
      class: 'trailer-skip-btn',
      type: 'button',
      text: 'Skip',
      onClick: () => activeIntroCinema?.skipToTitle()
    });
    overlay.appendChild(skipBtn);
  } else if (mode === 'mustChange' || prefillUser) {
    activeIntroCinema.showLoginMode(true);
    overlay.appendChild(buildLoginCard(false));
  } else {
    showTitleStage();
  }
}

function getTourActions() {
  return {
    closeDrawer: () => drawer.close(true),
    openShop: () => openShopDrawer('free'),
    openLook: () => {
      if (!state.editDraft && state.lab) state.editDraft = structuredClone(state.lab);
      openLayoutDrawer('wear');
    },
    openPractice: () => {
      if (state.boot?.me?.role === 'teacher') {
        openTeacherStatsDrawer();
      } else {
        openBasicPracticeDrawer({
          drawer,
          state,
          refreshUser: refreshUserData,
          showToast,
          onCelebration: triggerCelebration
        });
      }
    },
    openVisit: () => openVisitsDrawer('peers'),
    enterTeacherLabForTour: async () => {
      const tid = state.boot?.teacherId;
      if (!tid) return;
      if (!state.visiting || state.visiting.host?.id !== tid) {
        await enterVisit(tid);
      }
    },
    openTeacherAssistForTour: async () => {
      const tid = state.boot?.teacherId;
      if (tid && (!state.visiting || state.visiting.host?.id !== tid)) {
        await enterVisit(tid);
      }
      const exps = state.visiting?.lab?.experiments || [];
      const target = exps.find((e) => !e.assistedByMe) || exps[0];
      if (target) {
        await triggerVisitBenchAssist(target);
      }
    },
    exitTourVisitIfNeeded: async () => {
      if (state.visiting) {
        state.visiting = null;
        state.needsRespawn = true;
        updateHud();
        await refreshScene({ respawn: true });
      }
    },
    openQuests: () => openQuestsDrawer('quests')
  };
}

const NAME_COLOR_CHOICES = [
  ['#1F2937', 'Charcoal'],
  ['#0F766E', 'Teal'],
  ['#1D4ED8', 'Cobalt'],
  ['#7C3AED', 'Violet'],
  ['#BE123C', 'Crimson'],
  ['#C2410C', 'Rust'],
  ['#B45309', 'Amber'],
  ['#15803D', 'Emerald'],
  ['#0E7490', 'Cyan'],
  ['#DB2777', 'Rose']
];

function buildNameColorPicker(initialColor, onChange) {
  let active = initialColor || '#1F2937';
  const row = el('div', { class: 'name-color-row' });
  const renderSwatches = () => {
    row.innerHTML = '';
    for (const [hex, label] of NAME_COLOR_CHOICES) {
      row.appendChild(
        el('button', {
          type: 'button',
          class: `name-color-swatch ${active === hex ? 'active' : ''}`,
          style: `background:${hex};`,
          title: label,
          onClick: () => {
            active = hex;
            renderSwatches();
            onChange?.(hex);
          }
        })
      );
    }
  };
  renderSwatches();
  return row;
}

function openAccountDrawer() {
  const me = state.boot.me;
  drawer.open('account', 'Account & Profile', (body) => {
    let selectedNameColor = me.avatar?.nameColor || '#1F2937';
    const nickIn = el('input', {
      class: 'input',
      value: me.display_name,
      maxlength: '48',
      placeholder: 'e.g. Chemist 🧪✨ (1–12 chars)',
      style: `color:${selectedNameColor};font-weight:700;`
    });
    const colorPicker = buildNameColorPicker(selectedNameColor, (hex) => {
      selectedNameColor = hex;
      nickIn.style.color = hex;
    });
    body.appendChild(
      el('div', { class: 'card' }, [
        el('strong', { text: `Account: ${me.username} (${me.role === 'teacher' ? 'Teacher' : 'Student'})` }),
        el('p', { class: 'muted', text: state.boot.milestone }),
        el('label', { text: 'Display Name (1–12 chars · emojis supported)' }),
        nickIn,
        el('label', { text: 'Name Font Colour' }),
        colorPicker,
        el('button', {
          class: 'btn primary',
          text: 'Update Name & Colour',
          onClick: async () => {
            try {
              await api.updateProfile({ display_name: nickIn.value, nameColor: selectedNameColor });
              if (state.boot.me.avatar) state.boot.me.avatar.nameColor = selectedNameColor;
              await refreshUserData();
              await refreshScene();
              showToast('Display name updated');
            } catch (err) {
              showToast(err.message);
            }
          }
        })
      ])
    );

    if (me.role === 'teacher') {
      const reqCard = el('div', { class: 'card', style: 'border-color:#0f766e;background:rgba(240,253,250,0.85);' }, [
        el('strong', { style: 'color:#0f766e;', text: 'Student Password Reset Requests' }),
        el('div', { class: 'muted', style: 'font-size:12px;', text: 'Loading pending requests…' })
      ]);
      body.appendChild(reqCard);
      const loadResetReqs = async () => {
        try {
          const data = await api.getTeacherResetRequests();
          const list = data?.requests || [];
          reqCard.innerHTML = '';
          reqCard.appendChild(el('strong', { style: 'color:#0f766e;', text: `Student Password Reset Requests (${list.length})` }));
          if (!list.length) {
            reqCard.appendChild(el('p', { class: 'muted', style: 'margin:0;font-size:12.5px;', text: 'No pending student password reset requests.' }));
          } else {
            for (const r of list) {
              reqCard.appendChild(
                el('div', { class: 'row', style: 'justify-content:space-between;align-items:center;padding:6px 0;border-top:1px solid rgba(15,118,110,0.12);' }, [
                  el('span', { style: 'font-size:13px;font-weight:700;', text: `${r.display_name || r.username} (${r.username})` }),
                  el('button', {
                    class: 'btn primary',
                    style: 'min-height:30px;padding:4px 10px;font-size:12px;',
                    text: 'Reset to "student"',
                    onClick: async () => {
                      try {
                        await api.resetStudentPassword(r.student_id);
                        showToast(`${r.username} password reset to "student"`);
                        await refreshUserData();
                        await loadResetReqs();
                      } catch (err) {
                        showToast(err.message);
                      }
                    }
                  })
                ])
              );
            }
          }
        } catch {
          // ignore
        }
      };
      loadResetReqs();

      const confirmIn = el('input', {
        class: 'input',
        placeholder: 'Type RESET to confirm',
        autocomplete: 'off'
      });
      body.appendChild(
        el('div', { class: 'card', style: 'border-color:#dc2626;background:rgba(254,226,226,0.55);' }, [
          el('strong', { style: 'color:#991b1b;', text: 'Danger Zone · Reset All Class Data' }),
          el('p', {
            class: 'muted',
            text: 'Clears all student progress, answered questions, experiments, layouts, and visits, then restores fresh s01–s30 accounts (password: student). Your Teacher account stays signed in.'
          }),
          confirmIn,
          el('div', { class: 'row', style: 'gap:8px;flex-wrap:wrap;' }, [
            (() => {
              const resetBtn = el('button', {
                class: 'btn danger',
                text: 'Reset All Data & Restore s01–s30 (Password: student)',
                onClick: async () => {
                  if (confirmIn.value.trim() !== 'RESET') {
                    showToast('Type RESET in the box first');
                    return;
                  }
                  resetBtn.disabled = true;
                  resetBtn.textContent = 'Resetting s01–s30…';
                  try {
                    const res = await api.resetAllData('RESET', 'reseed_clean');
                    confirmIn.value = '';
                    await refreshUserData();
                    showToast(`Reset complete · ${res.seededStudents} fresh accounts (s01–s30, password: student)`);
                  } catch (err) {
                    showToast(err.message);
                  } finally {
                    resetBtn.disabled = false;
                    resetBtn.textContent = 'Reset All Data & Restore s01–s30 (Password: student)';
                  }
                }
              });
              return resetBtn;
            })()
          ])
        ])
      );
    }

    const oldIn = el('input', { class: 'input', type: 'password', placeholder: 'Current password' });
    const newIn = el('input', { class: 'input', type: 'password', placeholder: 'New password (6–12 chars)' });
    body.appendChild(
      el('div', { class: 'card' }, [
        el('strong', { text: 'Change Password' }),
        oldIn,
        newIn,
        el('button', {
          class: 'btn',
          text: 'Update Password',
          onClick: async () => {
            try {
              await api.changePassword(oldIn.value, newIn.value);
              setCsrfToken('');
              drawer.close();
              showLoginOverlay('login', me.username);
            } catch (err) {
              showToast(err.message);
            }
          }
        })
      ])
    );

    body.appendChild(
      el('div', { class: 'card' }, [
        el('strong', { text: 'Audio & Music' }),
        el('div', { class: 'row', style: 'gap:8px;flex-wrap:wrap;' }, [
          el('button', {
            class: `btn ${sound.isMuted() ? '' : 'primary'}`,
            style: 'flex:1;min-width:130px;',
            onClick: () => {
              sound.toggleMute();
              updateHud();
              openAccountDrawer();
            }
          }, [svgIcon(sound.isMuted() ? 'volume-off' : 'volume-on', 15), sound.isMuted() ? ' SFX: Off' : ' SFX: On']),
          el('button', {
            class: `btn ${sound.isBgmMuted() ? '' : 'primary'}`,
            style: 'flex:1;min-width:130px;',
            onClick: () => {
              sound.toggleBgmMute();
              openAccountDrawer();
            }
          }, [svgIcon(sound.isBgmMuted() ? 'volume-off' : 'volume-on', 15), sound.isBgmMuted() ? ' Music: Off' : ' Music: On'])
        ]),
        el('button', {
          class: 'btn',
          style: 'margin-top:4px;',
          onClick: () => {
            sound.playClick();
            drawer.close();
            requestAnimationFrame(() => startGameTour({ username: me.username, role: me.role, force: true, actions: getTourActions() }));
          }
        }, [svgIcon('sparkles', 15), ' Replay Game Tour'])
      ])
    );

    body.appendChild(
      el('button', {
        class: 'btn danger',
        text: 'Sign Out',
        onClick: async () => {
          await api.logout().catch(() => {});
          setCsrfToken('');
          state.visiting = null;
          state.hostAvatar = null;
          drawer.close();
          showLoginOverlay('login');
        }
      })
    );
  });
}

function openTeacherStatsDrawer() {
  let tab = 'students';
  let topicFilter = 'all';
  let searchFilter = '';
  let statsData = null;
  let loadError = '';

  const render = () => {
    const prevScroll = drawerRoot.querySelector('.drawer-body')?.scrollTop || 0;
    drawer.open('teacher_stats', 'Class Analytics & Question Stats', (body) => {
      if (loadError) {
        body.appendChild(el('p', { text: loadError }));
        return;
      }
      if (!statsData) {
        body.appendChild(el('p', { class: 'muted', text: 'Loading student & question analytics…' }));
        return;
      }
      const sum = statsData.summary || {};
      body.appendChild(
        el('div', { class: 'stat-summary-grid' }, [
          el('div', { class: 'stat-box' }, [
            el('div', { class: 'stat-num', text: `${sum.checkedInToday ?? 0}/${sum.totalStudents ?? 0}` }),
            el('div', { class: 'stat-lbl', text: 'Active Today' })
          ]),
          el('div', { class: 'stat-box' }, [
            el('div', { class: 'stat-num', text: String(sum.totalAnswered ?? 0) }),
            el('div', { class: 'stat-lbl', text: 'Questions Done' })
          ]),
          el('div', { class: 'stat-box' }, [
            el('div', { class: 'stat-num', text: sum.avgFirstTryAccuracyPct !== null ? `${sum.avgFirstTryAccuracyPct}%` : '—' }),
            el('div', { class: 'stat-lbl', text: '1st-Try Accuracy' })
          ]),
          el('div', { class: 'stat-box' }, [
            el('div', { class: 'stat-num', text: String(sum.totalAssistsGiven ?? 0) }),
            el('div', { class: 'stat-lbl', text: 'Lab Assists' })
          ])
        ])
      );

      body.appendChild(
        el('div', { class: 'row', style: 'justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;' }, [
          el('div', { class: 'tabs', style: 'margin:0;' }, [
            el('button', { class: `tab-btn ${tab === 'students' ? 'active' : ''}`, text: 'Students', onClick: () => { tab = 'students'; render(); } }),
            el('button', { class: `tab-btn ${tab === 'questions' ? 'active' : ''}`, text: 'Question Weakness', onClick: () => { tab = 'questions'; render(); } }),
            el('button', { class: `tab-btn ${tab === 'topics' ? 'active' : ''}`, text: 'Topic Summary', onClick: () => { tab = 'topics'; render(); } })
          ]),
          el('button', {
            class: 'btn danger',
            style: 'min-height:34px;padding:4px 12px;font-size:12.5px;',
            text: 'Reset Class Data',
            onClick: () => openAccountDrawer()
          })
        ])
      );

      if (tab === 'students') {
        const list = statsData.students || [];
        if (list.length === 0) {
          body.appendChild(el('p', { class: 'muted', text: 'No student accounts found.' }));
          return;
        }
        const wrap = el('div', { class: 'list' });
        for (const s of list) {
          wrap.appendChild(
            el('div', { class: 'card' }, [
              el('div', { class: 'row', style: 'justify-content:space-between;align-items:center;' }, [
                el('strong', { text: `${s.display_name} (${s.username})` }),
                el('span', { class: `badge ${s.checkedInToday ? '' : 'muted'}`, text: `Lv.${s.level} · ${s.checkedInToday ? 'Checked In' : 'Offline'}` })
              ]),
              el('div', { class: 'row', style: 'gap:8px;flex-wrap:wrap;font-size:12px;' }, [
                el('span', { class: 'badge amber', text: `${s.exp} EXP · ${s.tokens} Coins` }),
                el('span', { class: 'badge', text: `Answered: ${s.totalAnswered}` }),
                el('span', { class: 'badge', text: `1st-Try: ${s.accuracyPct !== null ? `${s.accuracyPct}%` : '—'}` }),
                el('span', { class: 'badge', text: `Assists: ${s.assistsGiven}` }),
                el('span', { class: 'badge', text: `Active Exp: ${s.activeExperiments}` })
              ])
            ])
          );
        }
        body.appendChild(wrap);
      } else if (tab === 'topics') {
        const topics = statsData.topicStats || [];
        if (topics.length === 0) {
          body.appendChild(el('p', { class: 'muted', text: 'No answered questions recorded yet.' }));
          return;
        }
        const wrap = el('div', { class: 'list' });
        for (const t of topics) {
          const weak = t.accuracyPct < 60;
          wrap.appendChild(
            el('div', { class: 'card', style: weak ? 'border-color:#dc2626;' : '' }, [
              el('div', { class: 'row', style: 'justify-content:space-between;align-items:center;' }, [
                el('strong', { text: t.topic }),
                el('span', { class: `badge ${weak ? 'danger' : ''}`, text: `${t.accuracyPct}% 1st-try` })
              ]),
              el('span', { class: 'muted', style: 'font-size:12px;', text: `${t.attempts} attempts · ${t.uniqueStudents} students · avg ${t.avgTrials} trials` })
            ])
          );
        }
        body.appendChild(wrap);
      } else {
        const qList = statsData.questionStats || [];
        const allTopics = ['all', ...new Set(qList.map((q) => q.topic).filter(Boolean))];
        const topicSel = el('select', { class: 'input' }, allTopics.map((tp) =>
          el('option', { value: tp, text: tp === 'all' ? 'All Topics' : tp, ...(tp === topicFilter ? { selected: 'selected' } : {}) })
        ));
        topicSel.addEventListener('change', () => { topicFilter = topicSel.value; render(); });
        const searchIn = el('input', { class: 'input', placeholder: 'Search QID or question text…', value: searchFilter });
        searchIn.addEventListener('input', () => { searchFilter = searchIn.value; render(); });
        body.appendChild(el('div', { class: 'row', style: 'gap:8px;' }, [topicSel, searchIn]));

        const qStr = searchFilter.trim().toLowerCase();
        const filtered = qList.filter((q) => {
          if (topicFilter !== 'all' && q.topic !== topicFilter) return false;
          if (qStr && !q.qid.toLowerCase().includes(qStr) && !q.stem.toLowerCase().includes(qStr) && !q.topic.toLowerCase().includes(qStr)) return false;
          return true;
        });
        if (filtered.length === 0) {
          body.appendChild(el('p', { class: 'muted', text: 'No question attempts match your filter yet.' }));
          return;
        }
        const wrap = el('div', { class: 'list' });
        for (const q of filtered) {
          const weak = q.accuracyPct < 60;
          wrap.appendChild(
            el('div', { class: 'card', style: weak ? 'border-color:#dc2626;' : '' }, [
              el('div', { class: 'row', style: 'justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;' }, [
                el('strong', { text: `${q.sourceLabel || q.qid} · ${q.topic}` }),
                el('span', { class: `badge ${weak ? 'danger' : ''}`, text: `${q.accuracyPct}% (${q.firstTryCorrect}/${q.attempts})` })
              ]),
              q.stem ? el('p', { style: 'margin:4px 0;font-size:13px;', text: q.stem }) : null,
              el('span', { class: 'muted', style: 'font-size:12px;', text: `${q.attempts} attempts · ${q.uniqueStudents} students · avg ${q.avgTrials} trials · Ans: ${q.answer || '—'}` })
            ])
          );
        }
        body.appendChild(wrap);
      }
    });
    const nextBody = drawerRoot.querySelector('.drawer-body');
    if (nextBody && prevScroll > 0) {
      nextBody.scrollTop = prevScroll;
      requestAnimationFrame(() => { if (nextBody.isConnected) nextBody.scrollTop = prevScroll; });
    }
  };

  render();
  api.getTeacherStats().then((res) => {
    statsData = res;
    render();
  }).catch((err) => {
    loadError = err.message || 'Failed to load teacher stats';
    render();
  });
}

// ---------- Shop with Live 3D Model Preview ----------
const isWashStationItem = (id) => isTapItem(id);

function computeNextStepHints() {
  const hints = [];
  const me = state.boot?.me;
  const ls = state.labState;
  if (!me || me.role === 'teacher') return hints;

  const pendingChal = ls?.pendingChallengesCount || 0;
  if (pendingChal > 0) {
    hints.push({
      icon: 'award',
      text: `Accept ${pendingChal} incoming challenge${pendingChal > 1 ? 's' : ''} for CHEM coins & EXP!`,
      action: () => openVisitsDrawer('challenges')
    });
  }
  const activeExps = ls?.experiments || [];
  const readyExp = activeExps.find((e) => e.isReady);
  if (readyExp) {
    hints.push({
      icon: 'sparkles',
      text: `Collect ${readyExp.name} (+${readyExp.projected_mol} CHEM coins)!`,
      action: () => openBenchExperimentDrawer(readyExp.bench_inv_id)
    });
  }
  if (!me.checkedInToday) {
    hints.push({
      icon: 'gift',
      text: 'Open your Daily Check-In Gift Box for free CHEM coins & reagents',
      action: () => openQuestsDrawer('quests')
    });
  }
  const dirtyCount = (ls?.apparatus || []).filter((a) => a.state === 'dirty').length;
  if (dirtyCount > 0) {
    hints.push({
      icon: 'droplet',
      text: `Wash ${dirtyCount} dirty apparatus at your Washing Tap`,
      action: () => {
        const tapEntry = state.room?.placedEntries.find((e) => isWashStationItem(e.item?.item_id));
        if (tapEntry) openTapStation(tapEntry);
      }
    });
  }
  const placedBenches = (state.lab?.placements || []).filter(
    (p) => (!p.layer || p.layer === 'floor') && (p.item_id === 'bench' || p.item_id === 'bench_extra')
  );
  const idleBench = placedBenches.find((b) => !activeExps.some((e) => e.bench_inv_id === b.id));
  if (idleBench) {
    hints.push({
      icon: 'beaker',
      text: 'Set up a 12h experiment on your clear bench to earn CHEM coins',
      action: () => openBenchExperimentDrawer(idleBench.id)
    });
  }
  const basicDone = Math.min(1, ls?.basicPractice?.countToday ?? me.basicCountToday ?? 0);
  if (basicDone < 1) {
    hints.push({
      icon: 'flask',
      text: `Do today's daily question (${basicDone}/1) for extra EXP`,
      action: () =>
        openBasicPracticeDrawer({
          drawer,
          state,
          refreshUser: refreshUserData,
          showToast,
          onCelebration: triggerCelebration
        })
    });
  }
  const vq = ls?.visitQuota;
  const ae = me.assistEnergy ?? 4;
  const aeMax = me.assistEnergyMax ?? 4;
  if (ae > 0) {
    hints.push({
      icon: 'users',
      text: `Visit classmates (⚡ ${ae}/${aeMax} Assist Energy) — assist setups & leave challenges`,
      action: () => openVisitsDrawer('peers')
    });
  }
  if (!(vq?.teacherVisitedToday ?? me.teacherVisitedToday)) {
    hints.push({
      icon: 'grad',
      text: 'Visit Chem Teacher’s lab to greet (+15 EXP) & challenge',
      action: () => openVisitsDrawer('peers')
    });
  }
  if ((me.free_items_claimed ?? 0) < FREE_CLAIM_LIMIT) {
    hints.push({
      icon: 'shop',
      text: `Claim free lab items in the Shop (${me.free_items_claimed || 0}/${FREE_CLAIM_LIMIT} claimed)`,
      action: () => openShopDrawer('free')
    });
  } else if (me.tokens >= 8) {
    hints.push({
      icon: 'shop',
      text: `Spend ${me.tokens} CHEM coins on apparatus or stylized lab decor`,
      action: () => openShopDrawer(me.tokens >= 24 ? 'decor' : 'furniture')
    });
  }
  hints.push({
    icon: 'sparkles',
    text: 'Try a new girl hairstyle & lab coat design in Wardrobe',
    action: async () => {
      await enterEditMode();
      openLayoutDrawer('wear');
    }
  });
  return hints;
}

function renderSurfaceFinishControls({ body, curShell, onPatch, presets = null }) {
  const isTeacher = state.boot?.me?.role === 'teacher';
  const unlockedWallSet = new Set([
    'cream_plaster', 'mint_tile', 'vintage_brick', 'wainscot_panel', 'starry_navy',
    ...(isTeacher ? ['school_tile'] : []),
    ...(curShell?.unlockedWallDesigns || [])
  ]);
  const unlockedFloorSet = new Set([
    'warm_oak', 'checkered_tile', 'honey_herringbone', 'beige_stone', 'terrazzo',
    ...(isTeacher ? ['epoxy_lab'] : []),
    ...(curShell?.unlockedFloorDesigns || [])
  ]);
  const unlockedPackSet = new Set(curShell?.unlockedColorPacks || []);

  let pending = {};
  let pendingLight = null;
  let pendingLabel = '';
  const draft = () => ({ ...curShell, ...pending });

  const container = el('div', { class: 'finish-editor' });
  body.appendChild(container);

  const rerender = () => DrawerController.preserveScroll(body, () => {
    container.innerHTML = '';
    const d = draft();
    const wallFin = resolveWallFinish(d);
    const floorFin = resolveFloorFinish(d);
    const rugFin = resolveRugFinish(d);
    const changedKeys = Object.keys(pending);
    const hasPending = changedKeys.length > 0;

    const changedLabels = [];
    if (pending.wallStyle !== undefined || pending.wallColor !== undefined) changedLabels.push('Walls');
    if (pending.floorStyle !== undefined || pending.floorColor !== undefined) changedLabels.push('Flooring');
    if (pending.rugStyle !== undefined || pending.rugColor !== undefined) changedLabels.push('Area Rug');
    if (pending.wallArt !== undefined) changedLabels.push('Wall Poster');

    container.appendChild(
      el('div', { class: 'finish-preview-sticky' }, [
        el('img', {
          class: 'finish-preview-img',
          src: makeRoomFinishPreviewSvg(d),
          alt: 'Lab finish preview'
        }),
        el('div', { class: 'finish-preview-actions' }, [
          el('span', {
            class: 'muted',
            style: 'font-size:11.5px;font-weight:700;',
            text: hasPending ? `Pending: ${changedLabels.join(', ')} (tap Apply Changes below)` : 'Preview only · tap Apply Changes below to save'
          })
        ])
      ])
    );

    if (Array.isArray(presets) && presets.length > 0) {
      container.appendChild(el('strong', { text: 'Quick Palette Presets' }));
      container.appendChild(
        el('div', { class: 'preset-row' }, presets.map((preset) =>
          el('button', {
            class: 'btn',
            text: preset.name,
            onClick: () => {
              pending = { ...pending, ...preset.shell_style };
              pendingLight = preset.light;
              pendingLabel = `Applied "${preset.name}" preset`;
              rerender();
            }
          })
        ))
      );
    }

    container.appendChild(el('strong', { text: 'Walls · Design' }));
    container.appendChild(
      el('div', { class: 'style-chip-grid' }, WALL_DESIGN_CHOICES.filter(([id]) => unlockedWallSet.has(id)).map(([id, label]) =>
        el('button', {
          class: `style-chip ${wallFin.design === id ? 'active' : ''}`,
          text: label,
          onClick: () => {
            pending = { ...pending, wallStyle: id, wallColor: wallFin.colorId };
            pendingLabel = `Wall: ${label}`;
            rerender();
          }
        })
      ))
    );
    container.appendChild(
      el('div', { class: 'color-dot-grid' }, WALL_COLOR_CHOICES.filter((c) => !c[3] || unlockedPackSet.has(c[3])).map(([id, label, hex]) =>
        el('button', {
          class: `color-dot-btn ${wallFin.colorId === id ? 'active' : ''}`,
          style: `background:${hex};`,
          title: label,
          'aria-label': label,
          onClick: () => {
            pending = { ...pending, wallStyle: wallFin.design, wallColor: id };
            pendingLabel = 'Updated wall color';
            rerender();
          }
        })
      ))
    );

    container.appendChild(el('strong', { text: 'Flooring · Design' }));
    container.appendChild(
      el('div', { class: 'style-chip-grid' }, FLOOR_DESIGN_CHOICES.filter(([id]) => unlockedFloorSet.has(id)).map(([id, label]) =>
        el('button', {
          class: `style-chip ${floorFin.design === id ? 'active' : ''}`,
          text: label,
          onClick: () => {
            pending = { ...pending, floorStyle: id, floorColor: floorFin.colorId };
            pendingLabel = `Floor: ${label}`;
            rerender();
          }
        })
      ))
    );
    container.appendChild(
      el('div', { class: 'color-dot-grid' }, FLOOR_COLOR_CHOICES.filter((c) => !c[3] || unlockedPackSet.has(c[3])).map(([id, label, hex]) =>
        el('button', {
          class: `color-dot-btn ${floorFin.colorId === id ? 'active' : ''}`,
          style: `background:${hex};`,
          title: label,
          'aria-label': label,
          onClick: () => {
            pending = { ...pending, floorStyle: floorFin.design, floorColor: id };
            pendingLabel = 'Updated floor color';
            rerender();
          }
        })
      ))
    );

    container.appendChild(el('strong', { text: 'Area Rug · Design' }));
    container.appendChild(
      el('div', { class: 'style-chip-grid' }, RUG_DESIGN_CHOICES.map(([id, label]) =>
        el('button', {
          class: `style-chip ${rugFin.design === id ? 'active' : ''}`,
          text: label,
          onClick: () => {
            pending = { ...pending, rugStyle: id, rugColor: id === 'none' ? null : rugFin.colorId };
            pendingLabel = id === 'none' ? 'Removed rug' : `Rug: ${label}`;
            rerender();
          }
        })
      ))
    );
    if (rugFin.design !== 'none') {
      container.appendChild(
        el('div', { class: 'color-dot-grid' }, RUG_COLOR_CHOICES.filter((c) => !c[3] || unlockedPackSet.has(c[3])).map(([id, label, hex]) =>
          el('button', {
            class: `color-dot-btn ${rugFin.colorId === id ? 'active' : ''}`,
            style: `background:${hex};`,
            title: label,
            'aria-label': label,
            onClick: () => {
              pending = { ...pending, rugStyle: rugFin.design, rugColor: id };
              pendingLabel = 'Updated rug color';
              rerender();
            }
          })
        ))
      );
    }

    container.appendChild(el('strong', { text: 'Wall Poster' }));
    container.appendChild(
      el('div', { class: 'style-chip-grid' }, WALL_ART_CHOICES.map(([id, label]) =>
        el('button', {
          class: `style-chip ${d.wallArt === id ? 'active' : ''}`,
          text: label,
          onClick: () => {
            pending = { ...pending, wallArt: id };
            pendingLabel = `Poster: ${label}`;
            rerender();
          }
        })
      ))
    );
    container.appendChild(
      el('div', { class: 'drawer-sticky-footer' }, [
        el('button', {
          class: 'btn btn-reset-footer',
          disabled: !hasPending,
          text: 'Reset',
          onClick: () => {
            pending = {};
            pendingLight = null;
            pendingLabel = '';
            rerender();
          }
        }),
        el('button', {
          class: `btn btn-save-prominent ${hasPending ? 'is-dirty' : ''}`,
          disabled: !hasPending,
          text: hasPending ? 'Apply Changes' : 'Applied',
          onClick: async () => {
            if (!hasPending) return;
            await onPatch(
              { ...pending },
              pendingLabel || 'Applied new lab finish',
              { light: pendingLight }
            );
          }
        })
      ])
    );
  });

  rerender();
}

function renderWardrobeEditor({ body, render, onStageReady, onControllerReady, showShopTeaser = false }) {
  const savedAvatar = { ...state.lab.avatar };
  let draftAvatar = { ...savedAvatar };
  let subTab = 'appearance'; // 'appearance' | 'wardrobe'
  let stg = null;

  const trackedKeys = [
    'gender', 'skinColor', 'hairStyle', 'hairColor', 'coatStyle', 'coatColor',
    'eyeStyle', 'browStyle', 'earStyle', 'mouthStyle', 'noseStyle',
    'animalSkin', 'animalTone',
    'Head', 'Face', 'Body', 'Back'
  ];
  const isDirty = () =>
    trackedKeys.some((k) => (draftAvatar[k] ?? '') !== (savedAvatar[k] ?? ''));

  const saveLook = async ({ silent = false } = {}) => {
    const res = await api.saveAvatar(state.lab.avatar_rev, draftAvatar);
    Object.assign(savedAvatar, draftAvatar);
    state.lab.avatar = { ...draftAvatar };
    if (state.boot?.me) state.boot.me.avatar = { ...draftAvatar };
    state.lab.avatar_rev = res.avatar_rev;
    await refreshUserData();
    await refreshScene();
    if (!silent) {
      render();
      showToast('Saved new look');
    }
  };
  onControllerReady?.({ isDirty, saveLook });

  const avCanvas = el('canvas');
  body.appendChild(
    el('div', { class: 'avatar-preview-box' }, [
      avCanvas,
      el('span', { class: 'avatar-preview-caption', text: 'Drag to rotate' })
    ])
  );

  const controlsWrap = el('div', { class: 'finish-editor' });
  body.appendChild(controlsWrap);

  const rerender = () => DrawerController.preserveScroll(body, () => {
    controlsWrap.innerHTML = '';
    const isTeacher = state.boot?.me?.role === 'teacher';
    const curGender = isTeacher ? 'male' : 'female';
    const curSkin = draftAvatar.skinColor || 'peach';
    const maleSet = new Set(MALE_HAIR_STYLE_IDS);
    const rawHair = draftAvatar.hairStyle === 'spiky' ? 'ponytail' : draftAvatar.hairStyle;
    const curStyle = isTeacher
      ? (maleSet.has(rawHair) ? rawHair : 'short_classic')
      : (rawHair && !maleSet.has(rawHair) ? rawHair : 'bob');
    const curColor = draftAvatar.hairColor || 'chestnut';
    const curCoatStyle = draftAvatar.coatStyle || 'classic';
    const curCoatColor = draftAvatar.coatColor || 'ivory_mint';
    const curEye = draftAvatar.eyeStyle || 'bright';
    const curBrow = draftAvatar.browStyle || 'soft';
    const curEar = draftAvatar.earStyle || 'classic';
    const curMouth = draftAvatar.mouthStyle || 'smile';
    const curNose = draftAvatar.noseStyle || 'classic';
    const dirty = isDirty();

    controlsWrap.appendChild(
      el('div', { class: 'row', style: 'justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;' }, [
        el('div', { class: 'tabs', style: 'margin:0;' }, [
          el('button', {
            class: `tab-btn ${subTab === 'appearance' ? 'active' : ''}`,
            'data-tour': 'inner-look-appearance',
            text: 'Appearance (Face & Hair)',
            onClick: () => { subTab = 'appearance'; rerender(); }
          }),
          el('button', {
            class: `tab-btn ${subTab === 'wardrobe' ? 'active' : ''}`,
            'data-tour': 'inner-look-wardrobe',
            text: 'Wardrobe (Coat & Outfit)',
            onClick: () => { subTab = 'wardrobe'; rerender(); }
          })
        ])
      ])
    );

    const updateDraft = (patch) => {
      draftAvatar = { ...draftAvatar, ...patch };
      stg?.showAvatar(avatarIdsToVariantMap(draftAvatar), state.catalogById);
      rerender();
    };

    if (subTab === 'appearance') {
      const curAnimalSkin = draftAvatar.animalSkin || 'human';
      const curAnimalTone = String(draftAvatar.animalTone ?? '0');
      const ownedSkins = state.boot?.me?.ownedAnimalSkins || [];

      controlsWrap.appendChild(el('strong', { text: `Character Skin (${1 + ownedSkins.length} Owned)` }));
      const skinGrid = el('div', { class: 'appearance-icon-grid', style: 'grid-template-columns:repeat(auto-fill,minmax(88px,1fr));' }, [
        el('button', {
          class: `appearance-icon-btn ${curAnimalSkin === 'human' ? 'active' : ''}`,
          style: 'flex-direction:column;gap:4px;padding:6px;height:auto;',
          onClick: () => updateDraft({ animalSkin: 'human' })
        }, [
          el('img', { src: renderAnimal3DThumb('human', '0', { isTeacher }), alt: 'Human', style: 'width:46px;height:46px;border-radius:10px;object-fit:cover;' }),
          el('span', { style: 'font-size:11px;font-weight:700;', text: 'Human' })
        ]),
        ...ownedSkins.map((sid) => {
          const spec = ANIMAL_SKIN_BY_ID.get(sid);
          if (!spec) return null;
          const tIdx = curAnimalSkin === sid ? curAnimalTone : '0';
          return el('button', {
            class: `appearance-icon-btn ${curAnimalSkin === sid ? 'active' : ''} ${spec.tier === 'top' ? `top-tier-skin top-tier-${spec.preciousMetal || 'gold'}` : spec.rarity === 'tier2' ? 'tier2-silver-skin' : ''}`,
            style: 'flex-direction:column;gap:4px;padding:6px;height:auto;',
            onClick: () => updateDraft({ animalSkin: sid, animalTone: curAnimalSkin === sid ? curAnimalTone : '0' })
          }, [
            el('img', { src: renderAnimal3DThumb(sid, tIdx), alt: spec.name, style: 'width:46px;height:46px;border-radius:10px;object-fit:cover;' }),
            el('span', { style: 'font-size:11px;font-weight:700;text-align:center;line-height:1.15;', text: spec.name })
          ]);
        })
      ]);
      controlsWrap.appendChild(skinGrid);

      if (showShopTeaser && !isTeacher) {
        const ownedSet = new Set(ownedSkins);
        const preferredOrder = ['dragon', 'dinosaur', 'lion', 'tiger', 'white_gorilla'];
        const lockedIds = [
          ...preferredOrder.filter((id) => !ownedSet.has(id) && ANIMAL_SKIN_BY_ID.has(id)),
          ...ANIMAL_SKINS.map((s) => s.id).filter((id) => !ownedSet.has(id) && !preferredOrder.includes(id))
        ].slice(0, 5);
        if (lockedIds.length > 0) {
          controlsWrap.appendChild(
            el('div', { class: 'shop-skin-teaser-strip' }, [
              el('div', { class: 'shop-skin-teaser-head' }, [
                el('span', { text: 'Unlock More in Shop' }),
                el('span', { class: 'badge amber', text: 'Mystery Skins' })
              ]),
              el('div', { class: 'shop-skin-teaser-row' }, lockedIds.map((sid) => {
                const spec = ANIMAL_SKIN_BY_ID.get(sid);
                const tag = spec?.tier === 'top' ? `Lv.${spec.unlockLevel}` : 'Shop';
                return el('button', {
                  type: 'button',
                  class: 'shop-skin-teaser-card',
                  title: 'Unlockable in Shop',
                  onClick: () => {
                    sound.playPop();
                    showToast('Earn CHEM Coins & Level Up to unlock mystery Animal Skins in the Shop!');
                  }
                }, [
                  el('img', { class: 'shop-skin-teaser-img', src: renderAnimal3DThumb(sid, '0'), alt: 'Mystery Skin' }),
                  el('span', { class: 'shop-skin-teaser-tag', text: tag })
                ]);
              }))
            ])
          );
        }
      }

      if (curAnimalSkin !== 'human') {
        const spec = ANIMAL_SKIN_BY_ID.get(curAnimalSkin);
        if (spec) {
          const hasRoyal =
            state.boot?.me?.role === 'teacher' ||
            (state.boot?.royalAnimalSkins || state.boot?.me?.royalAnimalSkins || []).includes(curAnimalSkin);
          const visibleTones = spec.tones.filter((t) => !t.royal || hasRoyal);
          controlsWrap.appendChild(el('strong', { text: `${spec.name} · Colour Tone (${visibleTones.length})` }));
          controlsWrap.appendChild(
            el('div', { class: 'style-chip-grid' }, visibleTones.map((t) =>
              el('button', {
                class: `style-chip ${t.royal ? 'royal-tone-chip' : ''} ${curAnimalTone === t.id ? 'active' : ''}`,
                style: 'display:inline-flex;align-items:center;gap:6px;',
                onClick: () => updateDraft({ animalTone: t.id })
              }, [
                el('span', { style: `width:14px;height:14px;border-radius:999px;background:${t.base};border:1px solid ${t.royal ? '#B45309' : 'rgba(0,0,0,0.25)'};box-shadow:${t.royal ? '0 0 6px ' + (t.auraColor || '#FBBF24') : 'none'};` }),
                el('span', { text: t.royal ? `👑 ${t.name}` : t.name })
              ])
            ))
          );
        }
      } else {

      controlsWrap.appendChild(el('strong', { text: `Skin Tone (${SKIN_COLOR_CHOICES.length})` }));
      controlsWrap.appendChild(
        el('div', { class: 'color-dot-grid' }, SKIN_COLOR_CHOICES.map(([id, label, hex]) =>
          el('button', {
            class: `color-dot-btn ${curSkin === id ? 'active' : ''}`,
            style: `background:${hex};`,
            title: label,
            'aria-label': label,
            onClick: () => updateDraft({ skinColor: id })
          })
        ))
      );

      const allowedHairs = isTeacher
        ? HAIR_STYLE_CHOICES.filter(([id]) => maleSet.has(id))
        : [['bob', 'Short Hair'], ['long_straight', 'Long Hair']];
      const normalizedCurStyle = !isTeacher && curStyle !== 'bob' && curStyle !== 'long_straight' ? 'bob' : curStyle;

      controlsWrap.appendChild(el('strong', { text: `Hairstyle (${allowedHairs.length})` }));
      controlsWrap.appendChild(
        el('div', { class: 'style-chip-grid' }, allowedHairs.map(([id, label]) =>
          el('button', {
            class: `style-chip ${normalizedCurStyle === id ? 'active' : ''}`,
            text: label,
            onClick: () => updateDraft({ hairStyle: id })
          })
        ))
      );

      controlsWrap.appendChild(el('strong', { text: `Hair Color (${HAIR_COLOR_CHOICES.length})` }));
      controlsWrap.appendChild(
        el('div', { class: 'color-dot-grid' }, HAIR_COLOR_CHOICES.map(([id, label, hex]) =>
          el('button', {
            class: `color-dot-btn ${curColor === id ? 'active' : ''}`,
            style: `background:${hex};`,
            title: label,
            'aria-label': label,
            onClick: () => updateDraft({ hairColor: id })
          })
        ))
      );
      }
    } else {

    controlsWrap.appendChild(el('strong', { text: 'Lab Coat Design (4)' }));
    controlsWrap.appendChild(
      el('div', { class: 'hair-preview-grid compact' }, COAT_STYLE_CHOICES.map(([id, label]) =>
        el('button', {
          class: `hair-preview-card ${curCoatStyle === id ? 'active' : ''}`,
          onClick: () => updateDraft({ coatStyle: id })
        }, [
          el('img', { class: 'hair-preview-img', src: `/assets/previews/coat_${id}.png`, alt: label }),
          el('span', { text: label })
        ])
      ))
    );

    controlsWrap.appendChild(el('strong', { text: `Outfit Palette (${COAT_COLOR_CHOICES.length})` }));
    controlsWrap.appendChild(
      el('div', { class: 'color-dot-grid' }, COAT_COLOR_CHOICES.map((pal) =>
        el('button', {
          class: `color-dot-btn ${curCoatColor === pal.id ? 'active' : ''}`,
          style: `background:linear-gradient(135deg, ${pal.coat} 50%, ${pal.sweater} 50%);`,
          title: pal.name,
          'aria-label': pal.name,
          onClick: () => updateDraft({ coatColor: pal.id })
        })
      ))
    );

    const accSlots = [['Head', 'Headwear'], ['Face', 'Eyewear'], ['Body', 'Lab Coat & Outfit'], ['Back', 'Back & Aura']];
    for (const [slot, label] of accSlots) {
      const owned = state.inventory.filter((inv) => {
        const cat = state.catalogById.get(inv.item_id);
        return cat?.kind === 'wear' && normalizeWearSlot(cat.slot) === slot;
      });
      controlsWrap.appendChild(el('strong', { text: label }));
      if (owned.length === 0) {
        controlsWrap.appendChild(el('p', { class: 'muted', text: `No ${label.toLowerCase()} owned yet — visit the Shop!` }));
        continue;
      }
      const wGrid = el('div', { class: 'grid-cards' });
      for (const inv of owned) {
        const item = state.catalogById.get(inv.item_id);
        const v = item.variants.find((x) => x.variant_id === inv.variant_id);
        const equipped = draftAvatar[slot] === inv.id;
        wGrid.appendChild(
          el('div', { class: `card ${equipped ? 'selected' : ''}` }, [
            el('div', { class: 'item-thumb-wrap' }, [
              el('img', { class: 'item-thumb', src: getItemThumbUrl(item, inv.variant_id), alt: item.name })
            ]),
            el('strong', { text: item.name }),
            el('span', { class: 'muted', text: v?.name || '' }),
            el('button', {
              class: `btn ${equipped ? '' : 'primary'}`,
              text: equipped ? 'Unequip' : 'Equip',
              onClick: async () => {
                const nextDraft = { ...draftAvatar };
                if (equipped) delete nextDraft[slot];
                else nextDraft[slot] = inv.id;
                try {
                  const res = await api.saveAvatar(state.lab.avatar_rev, nextDraft);
                  draftAvatar = nextDraft;
                  Object.assign(savedAvatar, nextDraft);
                  if (equipped) delete savedAvatar[slot];
                  state.lab.avatar = { ...nextDraft };
                  state.lab.avatar_rev = res.avatar_rev;
                  stg?.showAvatar(avatarIdsToVariantMap(draftAvatar), state.catalogById);
                  await refreshUserData();
                  await refreshScene();
                  rerender();
                  showToast(equipped ? `Unequipped ${item.name}` : `Equipped ${item.name}`);
                } catch (err) {
                  showToast(err.message);
                }
              }
            })
          ])
        );
      }
      controlsWrap.appendChild(wGrid);
    }
    }
    controlsWrap.appendChild(
      el('div', { class: 'drawer-sticky-footer' }, [
        el('button', {
          class: 'btn btn-reset-footer',
          disabled: !dirty,
          text: 'Reset',
          onClick: () => {
            draftAvatar = { ...savedAvatar };
            stg?.showAvatar(avatarIdsToVariantMap(draftAvatar), state.catalogById);
            rerender();
          }
        }),
        el('button', {
          class: `btn btn-save-prominent ${dirty ? 'is-dirty' : ''}`,
          disabled: !dirty,
          text: dirty ? 'Save Look' : 'Look Saved',
          onClick: async () => {
            try {
              await saveLook();
            } catch (err) {
              showToast(err.message);
            }
          }
        })
      ])
    );
  });

  rerender();
  requestAnimationFrame(() => {
    if (!avCanvas.isConnected) return;
    stg = new ShopPreviewStage(avCanvas);
    stg.showAvatar(avatarIdsToVariantMap(draftAvatar), state.catalogById);
    onStageReady?.(stg);
  });
}

function mapLegacyShopTab(tab) {
  switch (tab) {
    case 'materials': return ['apparatus', 'materials'];
    case 'taps': return ['apparatus', 'benches_taps'];
    case 'skill': return ['apparatus', 'skills'];
    case 'decor': return ['decoration', 'furniture'];
    case 'theme': return ['decoration', 'wall_floor'];
    case 'lab_style': return ['decoration', 'lab_style'];
    case 'room_size': return ['decoration', 'room_size'];
    case 'room_shape': return ['decoration', 'room_shape'];
    case 'wear': return ['wardrobe', 'wear'];
    case 'animal_skins': return ['wardrobe', 'animal_skins'];
    case 'hair_coat': return ['wardrobe', 'hair_coat'];
    case 'decoration': return ['decoration', 'furniture'];
    case 'wardrobe': return ['wardrobe', 'animal_skins'];
    case 'apparatus': return ['apparatus', 'exp_apparatus'];
    case 'free':
    case 'furniture':
    default: return ['apparatus', 'benches_taps'];
  }
}

function openShopDrawer(initialTab = 'apparatus') {
  let [pillar, subTab] = mapLegacyShopTab(initialTab);
  let previewStage = null;
  let previewItemId = null;
  let previewMatId = RAW_MATERIALS[0]?.id || null;
  const selectedVariantByItem = new Map();

  const PILLAR_SUBTABS = {
    apparatus: [
      ['benches_taps', 'Bench & Stool'],
      ['exp_apparatus', 'Apparatus'],
      ['materials', 'Chemicals'],
      ['skills', 'Function Cards']
    ],
    decoration: [
      ['furniture', 'Furniture & Lamps'],
      ['wall_items', 'Wall Items'],
      ['wall_floor', 'Textures & Colours'],
      ['lab_style', 'Lab Styles'],
      ['floorplan', 'Floorplan']
    ],
    wardrobe: state.boot?.me?.role === 'teacher'
      ? [['wear', 'Accessories']]
      : [
          ['animal_skins', 'Animal Skins'],
          ['wear', 'Accessories']
        ]
  };

  const isVariantOwned = (itemId, variantId) =>
    state.inventory.some((x) => x.item_id === itemId && x.variant_id === variantId);

  const sortShopList = (arr) => {
    const meLv = state.boot?.me?.level || 1;
    const isTeacherUser = state.boot?.me?.role === 'teacher';
    return [...arr].sort((a, b) => {
      const aFree = isTeacherUser || a.is_free || (a.price || 0) === 0 ? 1 : 0;
      const bFree = isTeacherUser || b.is_free || (b.price || 0) === 0 ? 1 : 0;
      if (aFree !== bFree) return bFree - aFree;
      const aLocked = !isTeacherUser && (a.min_level || 1) > meLv ? 1 : 0;
      const bLocked = !isTeacherUser && (b.min_level || 1) > meLv ? 1 : 0;
      if (aLocked !== bLocked) return aLocked - bLocked;
      if (!aLocked) {
        return (a.price || 0) - (b.price || 0) || (a.min_level || 1) - (b.min_level || 1);
      }
      return (a.min_level || 1) - (b.min_level || 1) || (a.price || 0) - (b.price || 0);
    });
  };

  const getTabItems = () => {
    const visible = state.catalog.filter((i) => !i.limitedOnly && !LIMITED_GIFT_ITEM_SET.has(i.item_id));
    if (subTab === 'exp_apparatus') {
      return sortShopList(visible.filter((i) => SHOP_APPARATUS_SET.has(i.item_id)));
    }
    if (subTab === 'benches_taps') {
      return sortShopList(visible.filter((i) => (
        SHOP_BENCH_TAP_SET.has(i.item_id) ||
        isBenchItem(i.item_id) ||
        isStoolItem(i.item_id) ||
        isTapItem(i.item_id)
      )));
    }
    if (subTab === 'skills') {
      return sortShopList(visible.filter((i) => i.kind === 'skill' && !['hint', 'formula', 'unit'].includes(i.item_id)));
    }
    if (subTab === 'furniture') {
      return sortShopList(visible.filter((i) => (
        (DECOR_ITEM_SET.has(i.item_id) || i.item_id.startsWith('furn_')) &&
        !SHOP_APPARATUS_SET.has(i.item_id) &&
        !isWallOnlyItem(i.item_id) &&
        !isBenchItem(i.item_id) &&
        !isStoolItem(i.item_id) &&
        !isTapItem(i.item_id)
      )));
    }
    if (subTab === 'wall_items') return sortShopList(visible.filter((i) => isWallOnlyItem(i.item_id)));
    if (subTab === 'wall_floor') {
      return sortShopList(visible.filter(
        (i) => i.kind === 'theme' && (i.variants || []).some((v) => !isVariantOwned(i.item_id, v.variant_id))
      ));
    }
    if (subTab === 'wear') {
      return sortShopList(visible.filter(
        (i) => i.kind === 'wear' && (i.variants || []).some((v) => !isVariantOwned(i.item_id, v.variant_id))
      ));
    }
    return [];
  };

  const saveShellChangeInstant = async (nextShell, msg) => {
    try {
      const targetPlacements = state.editDraft?.placements || state.lab?.placements || [];
      const res = await api.saveLab({
        revision: state.lab.revision,
        theme_id: null,
        placements: targetPlacements,
        shell_style: nextShell
      });
      state.lab.revision = res.revision;
      state.lab.theme_id = null;
      state.lab.shell_style = res.shell_style || nextShell;
      if (state.editDraft) {
        state.editDraft.theme_id = null;
        state.editDraft.shell_style = structuredClone(state.lab.shell_style);
      }
      await refreshScene();
      render();
      showToast(msg);
    } catch (err) {
      showToast(err.message);
    }
  };

  const performRoomUpgrade = async (type, value, label) => {
    try {
      await state.autoSaveQueue;
      const res = await api.roomUpgrade({ type, value });
      state.lab.revision = res.revision;
      state.lab.shell_style = res.shell_style;
      state.lab.placements = res.placements;
      state.lab.theme_id = res.theme_id ?? null;
      state.boot.me.tokens = res.tokens;
      if (state.editDraft) {
        state.editDraft.shell_style = structuredClone(res.shell_style);
        state.editDraft.placements = structuredClone(res.placements);
        state.editDraft.theme_id = res.theme_id ?? null;
      }
      state.needsRespawn = true;
      await refreshUserData();
      await refreshScene({ respawn: true });
      render();
      showToast(res.price > 0 ? `Applied ${label} (-${res.price} CHEM coins)!` : `Switched to ${label}!`);
    } catch (err) {
      showToast(err.message);
    }
  };

  const render = () => {
    const prevScroll = drawerRoot.querySelector('.drawer-body')?.scrollTop || 0;
    const me = state.boot.me;
    const list = getTabItems();
    for (let idx = 0; idx < list.length; idx++) {
      const it = list[idx];
      if (!selectedVariantByItem.has(it.item_id) && it.variants?.length > 1) {
        const defaultIdx = it.item_id === 'beakers' ? 0 : idx % it.variants.length;
        selectedVariantByItem.set(it.item_id, it.variants[defaultIdx].variant_id);
      }
    }
    if (!previewItemId || !list.some((i) => i.item_id === previewItemId)) {
      previewItemId = list[0]?.item_id || null;
    }
    const previewItem = list.find((i) => i.item_id === previewItemId) || list[0] || null;
    const previewVarId = previewItem ? selectedVariantByItem.get(previewItem.item_id) || previewItem.variants[0]?.variant_id : null;
    const previewVar = previewItem?.variants.find((v) => v.variant_id === previewVarId) || previewItem?.variants[0] || null;

    if (previewStage) {
      previewStage.destroy();
      previewStage = null;
    }

    const isTeacherShop = me.role === 'teacher';
    const priceChildren = (prefix, amount) => (
      isTeacherShop
        ? [el('span', { text: 'FREE · Teacher' })]
        : [prefix, chemCoinIcon(14), String(amount)]
    );

    drawer.open(
      'shop',
      isTeacherShop
        ? el('span', { class: 'icon-label' }, ['Lab Shop · Teacher Free Access'])
        : el('span', { class: 'icon-label' }, ['Lab Shop · ', chemCoinIcon(17), ` ${me.tokens} · Free ${me.free_items_claimed}/${FREE_CLAIM_LIMIT}`]),
      (body) => {
        // Primary 3-Pillar Tabs
        body.appendChild(
          el('div', { class: 'tabs', 'data-tour': 'inner-shop-tabs' }, [
            ['apparatus', 'Apparatus (Experiments)'],
            ['decoration', 'Decoration (Room & Furniture)'],
            ['wardrobe', 'Appearance']
          ].map(([pid, label]) =>
            el('button', {
              class: `tab-btn ${pillar === pid ? 'active' : ''}`,
              text: label,
              onClick: () => {
                pillar = pid;
                subTab = PILLAR_SUBTABS[pid][0][0];
                previewItemId = null;
                render();
              }
            })
          ))
        );

        // Sub-category Pills
        body.appendChild(
          el('div', { class: 'shop-subtabs' }, PILLAR_SUBTABS[pillar].map(([sid, label]) =>
            el('button', {
              class: `tab-btn ${subTab === sid ? 'active' : ''}`,
              style: 'min-height:32px;padding:4px 11px;font-size:12.5px;',
              text: label,
              onClick: () => {
                subTab = sid;
                previewItemId = null;
                render();
              }
            })
          ))
        );

        // ----- Sub-view: Chemicals and Agents -----
        if (subTab === 'materials') {
          const mats = state.labState?.materials || {};
          const pMat = RAW_MATERIALS_BY_ID.get(previewMatId) || RAW_MATERIALS[0];
          const usedIn = (state.boot.experiments || EXPERIMENTS)
            .filter((e) => e.materials && e.materials[pMat.id])
            .slice(0, 4)
            .map((e) => e.name);
          body.appendChild(
            el('div', { class: 'rich-preview-box' }, [
              el('div', { class: 'rich-preview-visual' }, [
                el('img', { src: makeChemicalPreviewSvg(pMat), alt: pMat.name, style: 'width:80px;height:80px;object-fit:contain;' })
              ]),
              el('div', { class: 'rich-preview-info' }, [
                el('strong', { text: `${pMat.name} (${pMat.formula})` }),
                el('span', { class: 'muted', text: `${pMat.desc} In stock: ×${mats[pMat.id] ?? 0}` }),
                usedIn.length > 0
                  ? el('span', { class: 'badge', style: 'align-self:flex-start;', text: `Used in: ${usedIn.join(', ')}` })
                  : null
              ])
            ])
          );
          const mGrid = el('div', { class: 'grid-cards materials-grid' });
          for (const mat of RAW_MATERIALS) {
            const have = mats[mat.id] ?? 0;
            const locked = !isTeacherShop && me.level < mat.min_level;
            mGrid.appendChild(
              el('div', {
                class: `card chem-card ${pMat.id === mat.id ? 'selected' : ''}`,
                style: 'cursor:pointer;',
                onClick: () => { previewMatId = mat.id; render(); }
              }, [
                el('div', { class: 'item-thumb-wrap' }, [
                  el('img', { class: 'item-thumb', src: makeChemicalPreviewSvg(mat), alt: mat.name }),
                  el('span', { class: 'thumb-lv-badge', text: isTeacherShop ? 'FREE' : `Lv.${mat.min_level}` })
                ]),
                el('strong', { class: 'chem-card-title', text: mat.name }),
                el('div', { class: 'chem-meta-row' }, [
                  el('span', { class: 'badge', text: mat.formula }),
                  el('span', { class: `badge ${have > 0 ? '' : 'amber'}`, text: `Stock ×${have}` })
                ]),
                el('span', { class: 'muted chem-desc', text: mat.desc }),
                el('div', { class: 'chem-buy-row' }, [
                  el('button', {
                    class: 'btn amber',
                    disabled: locked || (!isTeacherShop && me.tokens < mat.price),
                    onClick: async (e) => {
                      e.stopPropagation();
                      try {
                        await api.buyMaterial(mat.id, 1);
                        sound.playPurchase();
                        showToast(`Bought 1× ${mat.name}`);
                        await refreshUserData();
                        render();
                      } catch (err) {
                        showToast(err.message);
                      }
                    }
                  }, locked ? `Lv.${mat.min_level}` : priceChildren('Buy ×1 · ', mat.price)),
                  el('button', {
                    class: 'btn',
                    disabled: locked || (!isTeacherShop && me.tokens < mat.price * 5),
                    onClick: async (e) => {
                      e.stopPropagation();
                      try {
                        await api.buyMaterial(mat.id, 5);
                        sound.playPurchase();
                        showToast(`Bought 5× ${mat.name}`);
                        await refreshUserData();
                        render();
                      } catch (err) {
                        showToast(err.message);
                      }
                    }
                  }, isTeacherShop ? 'Free ×5' : priceChildren('×5 · ', mat.price * 5))
                ])
              ])
            );
          }
          body.appendChild(mGrid);
          return;
        }

        // ----- Sub-view: Wardrobe Animal Skins (2 Daily Random + 4 Permanent Top-Tier, 3D Preview) -----
        if (subTab === 'animal_skins') {
          const ownedSet = new Set(me.ownedAnimalSkins || []);
          const dailyIds = me.shopAnimalSkins?.daily || [];
          const topIds = me.shopAnimalSkins?.topTier || TOP_TIER_ANIMAL_SKINS.map((s) => s.id);
          const allSkinIds = [...dailyIds, ...topIds];
          let previewSkinId = allSkinIds[0] || 'white_gorilla';
          let previewToneIdx = '0';

          const pvCanvas = el('canvas', { class: 'preview-canvas' });
          const pvTitle = el('strong', { text: ANIMAL_SKIN_BY_ID.get(previewSkinId)?.name || '3D Skin Preview' });
          const pvMeta = el('span', { class: 'muted', text: 'Tap any skin or tone · Drag 3D model to rotate' });
          body.appendChild(
            el('div', { class: 'preview-box sticky-preview-box' }, [
              pvCanvas,
              el('div', { class: 'preview-meta' }, [pvTitle, pvMeta])
            ])
          );

          const updateSkinPreview = (sid, tIdx = '0') => {
            previewSkinId = sid;
            previewToneIdx = String(tIdx);
            const sp = ANIMAL_SKIN_BY_ID.get(sid);
            const toneObj = sp?.tones?.[Number(tIdx)] || sp?.tones?.[0];
            pvTitle.textContent = sp ? `${sp.name}${toneObj ? ` · ${toneObj.name}` : ''}` : '3D Skin Preview';
            if (previewStage) {
              previewStage.showAvatar(
                avatarIdsToVariantMap({ ...(me.avatar || {}), animalSkin: sid, animalTone: String(tIdx) }),
                state.catalogById
              );
            }
          };

          requestAnimationFrame(() => {
            if (!pvCanvas.isConnected) return;
            previewStage = new ShopPreviewStage(pvCanvas);
            updateSkinPreview(previewSkinId, previewToneIdx);
          });

          const dailyBoughtToday = Boolean(me.shopAnimalSkins?.dailyBoughtToday);
          const renderSkinSection = (heading, ids, badgeText = null, isDailySection = false) => {
            body.appendChild(el('strong', { style: 'margin-top:6px;', text: heading }));
            const sGrid = el('div', { class: 'grid-cards' });
            for (const sid of ids) {
              const spec = ANIMAL_SKIN_BY_ID.get(sid);
              if (!spec) continue;
              const isOwned = ownedSet.has(sid);
              const locked = me.level < spec.min_level;
              const cantAfford = me.tokens < spec.price;
              const dailyLocked = isDailySection && dailyBoughtToday && !isOwned;
              const thumbImg = el('img', { class: 'item-thumb', src: renderAnimal3DThumb(sid, '0'), alt: spec.name });
              const tierCls = spec.tier === 'top' ? `top-tier-skin top-tier-${spec.preciousMetal || 'gold'}` : spec.rarity === 'tier2' ? 'tier2-silver-skin' : '';
              const shopTones = spec.tones.filter((t) => !t.royal);
              sGrid.appendChild(
                el('div', {
                  class: `card ${isOwned ? 'selected' : ''} ${tierCls}`,
                  onClick: () => updateSkinPreview(sid, '0')
                }, [
                  el('div', { class: 'item-thumb-wrap' }, [
                    thumbImg,
                    el('span', { class: 'thumb-lv-badge', text: `Lv.${spec.min_level}` })
                  ]),
                  el('div', { class: 'card-title-row' }, [
                    el('strong', { class: 'card-title', text: spec.name })
                  ]),
                  badgeText
                    ? el('span', {
                        class: `badge ${spec.tier === 'top' ? 'amber' : ''}`,
                        style: 'align-self:center;font-size:10.5px;',
                        text: badgeText
                      })
                    : null,
                  el('div', { class: 'row', style: 'gap:4px;justify-content:center;margin:2px 0;' }, shopTones.map((t, tIdx) =>
                    el('button', {
                      type: 'button',
                      title: t.name,
                      style: `width:16px;height:16px;padding:0;border-radius:999px;background:${t.base};border:1.5px solid rgba(0,0,0,0.28);cursor:pointer;`,
                      onClick: (ev) => {
                        ev.stopPropagation();
                        thumbImg.src = renderAnimal3DThumb(sid, String(tIdx));
                        updateSkinPreview(sid, String(tIdx));
                      }
                    })
                  )),
                  el('button', {
                    class: `btn ${isOwned || dailyLocked ? '' : 'amber'}`,
                    disabled: isOwned || locked || cantAfford || dailyLocked,
                    onClick: async (ev) => {
                      ev.stopPropagation();
                      try {
                        await api.buyAnimalSkin(sid);
                        sound.playPurchase();
                        showToast(`Unlocked ${spec.name} skin! Equip it in My Items -> Look!`);
                        await refreshUserData();
                        render();
                      } catch (err) {
                        showToast(err.message);
                      }
                    }
                  }, isOwned ? 'Owned' : dailyLocked ? 'Next Day 06:00' : locked ? `Needs Lv.${spec.min_level}` : priceChildren('Buy · ', spec.price))
                ])
              );
            }
            body.appendChild(sGrid);
          };

          renderSkinSection(
            dailyBoughtToday ? 'Today’s Special · Purchased Today (Next at 06:00)' : 'Today’s Special (1 purchase/day)',
            dailyIds,
            'Today’s Special',
            true
          );
          renderSkinSection('Precious Skin', topIds, 'Precious Skin', false);
          return;
        }

        // ----- Sub-view: Wardrobe Hair & Coat -----
        if (subTab === 'hair_coat') {
          renderWardrobeEditor({
            body,
            render,
            onStageReady: (stg) => { previewStage = stg; }
          });
          return;
        }

        // ----- Sub-view: Lab Style (Full Packages — Teacher Color-Only Lock + 8 New Student Styles) -----
        if (subTab === 'lab_style') {
          const curShell = state.lab?.shell_style || {};
          const curStyle = curShell.starterStyle || 'classic';
          const alreadyChosen = Boolean(curShell.styleChosen);
          const unlockedStyles = new Set(curShell.unlockedStyles || []);
          if (me.role === 'teacher') {
            body.appendChild(
              el('div', { class: 'card', style: 'background:rgba(210,239,228,0.45);border-color:#267f68;' }, [
                el('strong', { text: 'Teacher School Lab · Colour & Palette Customizer' }),
                el('p', {
                  class: 'muted',
                  text: 'Teacher Lab architecture is fixed as a professional secondary-school chemistry laboratory. You can freely customize wall & floor colours below.'
                })
              ])
            );
            renderSurfaceFinishControls({
              body,
              curShell,
              onPatch: (patch, msg) => saveShellChangeInstant({ ...curShell, ...patch }, msg)
            });
            return;
          }
          body.appendChild(
            el('div', { class: 'row', style: 'justify-content:space-between;align-items:center;gap:10px;' }, [
              el('p', {
                class: 'muted',
                style: 'margin:0;flex:1;',
                text: alreadyChosen
                  ? `Switch between starter presets (${STYLE_PACKAGE_SWITCH_PRICE} CHEM coins) or unlock 8 premium architectural styles!`
                  : 'Pick your first full-package lab architecture for FREE!'
              }),
              el('button', {
                class: 'btn primary',
                text: 'Customize Bench & Cupboard',
                onClick: () => openStarterStyleModal({ firstTime: !alreadyChosen, onApplied: () => render() })
              })
            ])
          );
          const unownedShopStyles = STARTER_LABS.filter((st) => st.shopOnly && !unlockedStyles.has(st.id));
          if (unownedShopStyles.length === 0) {
            body.appendChild(
              el('div', { class: 'card' }, [
                el('strong', { text: 'All Premium Lab Styles Unlocked!' }),
                el('p', { class: 'muted', text: 'Switch between your owned starter & premium styles in Decor -> Styles.' })
              ])
            );
            return;
          }
          const grid = el('div', { class: 'starter-style-grid' });
          for (const st of unownedShopStyles) {
            const isCur = false;
            const needsUnlock = true;
            const itemPrice = st.price || 60;
            const lockedLv = me.level < (st.min_level || 1);
            const cantAfford = itemPrice > 0 && me.tokens < itemPrice;
            grid.appendChild(
              el('div', { class: 'starter-card' }, [
                el('div', { class: 'starter-preview-wrap' }, [
                  el('img', { class: 'starter-preview-img', src: st.previewUrl, alt: st.name }),
                  el('span', { class: 'thumb-lv-badge', text: `Lv.${st.min_level || 1}` })
                ]),
                el('strong', { class: 'starter-title', text: st.name }),
                el('span', { class: 'starter-tagline muted', text: st.tagline }),
                el('div', { class: 'starter-highlights' }, st.highlights.map((h) => el('span', { class: 'badge', text: h }))),
                el('button', {
                  class: 'btn amber',
                  disabled: lockedLv || cantAfford,
                  onClick: () => performRoomUpgrade('style_package', st.id, st.name)
                }, lockedLv ? `Needs Lv.${st.min_level}` : priceChildren('Unlock · ', itemPrice))
              ])
            );
          }
          body.appendChild(grid);
          return;
        }

        // ----- Sub-view: Unified Floorplan Upgrades (Room Size + Room Shape) -----
        if (subTab === 'floorplan' || subTab === 'room_size' || subTab === 'room_shape') {
          const curShell = state.lab?.shell_style || {};
          const activeSize = curShell.roomSize || 'standard';
          const unlockedSizes = new Set(['standard', ...(curShell.unlockedSizes || [])]);
          body.appendChild(el('strong', { text: 'Room Size Expansion' }));
          const sizeGrid = el('div', { class: 'grid-cards materials-grid' });
          for (const tier of ROOM_SIZE_TIERS) {
            const isActive = activeSize === tier.id;
            const unlocked = unlockedSizes.has(tier.id);
            const locked = !isTeacherShop && !unlocked && me.level < tier.min_level;
            const cantAfford = !isTeacherShop && !unlocked && me.tokens < tier.price;
            const { gridW, gridD } = getRoomDimensions({ ...curShell, roomSize: tier.id });
            sizeGrid.appendChild(
              el('div', { class: `card ${isActive ? 'selected' : ''}` }, [
                el('div', { class: 'floorplan-svg-box' }, [
                  el('img', { src: makeFloorplanSvg(gridW, gridD, curShell.roomShape || 'square'), alt: tier.name, style: 'width:120px;height:86px;' }),
                  el('span', { class: 'thumb-lv-badge', text: unlocked ? 'Owned' : `Lv.${tier.min_level}` })
                ]),
                el('strong', { style: 'font-size:14px;line-height:1.25;', text: tier.name }),
                el('span', { class: 'muted', style: 'font-size:12px;', text: tier.desc }),
                el('button', {
                  class: `btn ${isActive ? '' : unlocked ? 'primary' : 'amber'}`,
                  disabled: isActive || locked || cantAfford,
                  onClick: () => performRoomUpgrade('room_size', tier.id, tier.name)
                }, isActive ? 'Active Size' : unlocked ? 'Apply Size' : locked ? `Needs Lv.${tier.min_level}` : priceChildren('Expand · ', tier.price))
              ])
            );
          }
          body.appendChild(sizeGrid);

          const activeShape = curShell.roomShape || 'square';
          const unlockedShapes = new Set(['square', ...(curShell.unlockedShapes || [])]);
          body.appendChild(el('strong', { style: 'margin-top:8px;', text: 'Floorplan Shape' }));
          const shapeGrid = el('div', { class: 'grid-cards' });
          for (const opt of ROOM_SHAPE_OPTIONS) {
            const isActive = activeShape === opt.id;
            const unlocked = unlockedShapes.has(opt.id);
            const locked = !isTeacherShop && !unlocked && me.level < opt.min_level;
            const cantAfford = !isTeacherShop && !unlocked && me.tokens < opt.price;
            const { gridW, gridD } = getRoomDimensions({ ...curShell, roomShape: opt.id });
            shapeGrid.appendChild(
              el('div', { class: `card ${isActive ? 'selected' : ''}` }, [
                el('div', { class: 'floorplan-svg-box' }, [
                  el('img', { src: makeFloorplanSvg(gridW, gridD, opt.id), alt: opt.name, style: 'width:120px;height:86px;' }),
                  el('span', { class: 'thumb-lv-badge', text: unlocked ? 'Owned' : `Lv.${opt.min_level}` })
                ]),
                el('strong', { style: 'font-size:14px;line-height:1.25;', text: opt.name }),
                el('span', { class: 'muted', style: 'font-size:12px;', text: opt.desc }),
                el('button', {
                  class: `btn ${isActive ? '' : unlocked ? 'primary' : 'amber'}`,
                  disabled: isActive || locked || cantAfford,
                  onClick: () => performRoomUpgrade('room_shape', opt.id, opt.name)
                }, isActive ? 'Active Shape' : unlocked ? 'Apply Shape' : locked ? `Needs Lv.${opt.min_level}` : priceChildren('Unlock · ', opt.price))
              ])
            );
          }
          body.appendChild(shapeGrid);
          return;
        }

        // ----- Sub-view: Purchasable Textures, Colour Packs & Free Base Finishes -----
        if (subTab === 'wall_floor') {
          const curShell = state.lab?.shell_style || {
            wallStyle: 'cream_plaster',
            floorStyle: 'warm_oak',
            wallArt: 'periodic_classic',
            rugStyle: 'sage_oval'
          };
          const unlockedWalls = new Set(curShell.unlockedWallDesigns || []);
          const unlockedFloors = new Set(curShell.unlockedFloorDesigns || []);
          const unlockedPacks = new Set(curShell.unlockedColorPacks || []);

          const unownedWalls = SHOP_WALL_DESIGNS.filter((wd) => !unlockedWalls.has(wd.id));
          if (unownedWalls.length > 0) {
            body.appendChild(el('strong', { text: 'New Wall Textures & Patterns' }));
            body.appendChild(el('div', { class: 'grid-cards' }, unownedWalls.map((wd) => {
              const locked = !isTeacherShop && me.level < wd.min_level;
              const cantAfford = !isTeacherShop && me.tokens < wd.price;
              return el('div', { class: 'card' }, [
                el('img', { class: 'finish-swatch-banner', src: makeSurfaceSwatchSvg('wall', wd.id, wd.previewHex), alt: wd.name }),
                el('strong', { style: 'font-size:13.5px;', text: wd.name }),
                el('span', { class: 'muted', style: 'font-size:12px;', text: wd.desc }),
                el('button', {
                  class: 'btn amber',
                  disabled: locked || cantAfford,
                  onClick: () => performRoomUpgrade('wall_design', wd.id, wd.name)
                }, locked ? `Lv.${wd.min_level}` : priceChildren('', wd.price))
              ]);
            })));
          }

          const unownedFloors = SHOP_FLOOR_DESIGNS.filter((fd) => !unlockedFloors.has(fd.id));
          if (unownedFloors.length > 0) {
            body.appendChild(el('strong', { text: 'New Floor Textures & Patterns' }));
            body.appendChild(el('div', { class: 'grid-cards' }, unownedFloors.map((fd) => {
              const locked = !isTeacherShop && me.level < fd.min_level;
              const cantAfford = !isTeacherShop && me.tokens < fd.price;
              return el('div', { class: 'card' }, [
                el('img', { class: 'finish-swatch-banner', src: makeSurfaceSwatchSvg('floor', fd.id, fd.previewHex), alt: fd.name }),
                el('strong', { style: 'font-size:13.5px;', text: fd.name }),
                el('span', { class: 'muted', style: 'font-size:12px;', text: fd.desc }),
                el('button', {
                  class: 'btn amber',
                  disabled: locked || cantAfford,
                  onClick: () => performRoomUpgrade('floor_design', fd.id, fd.name)
                }, locked ? `Lv.${fd.min_level}` : priceChildren('', fd.price))
              ]);
            })));
          }

          const unownedPacks = SHOP_COLOR_PACKS.filter((pk) => !unlockedPacks.has(pk.id));
          if (unownedPacks.length > 0) {
            body.appendChild(el('strong', { text: 'Curated Colour Palettes' }));
            body.appendChild(el('div', { class: 'grid-cards' }, unownedPacks.map((pk) => {
              const locked = !isTeacherShop && me.level < pk.min_level;
              const cantAfford = !isTeacherShop && me.tokens < pk.price;
              return el('div', { class: 'card' }, [
                el('div', { class: 'palette-strip' }, pk.swatches.map((hex) => el('span', { style: `background:${hex};` }))),
                el('strong', { style: 'font-size:13.5px;', text: pk.name }),
                el('span', { class: 'muted', style: 'font-size:12px;', text: pk.desc }),
                el('button', {
                  class: 'btn amber',
                  disabled: locked || cantAfford,
                  onClick: () => performRoomUpgrade('color_pack', pk.id, pk.name)
                }, locked ? `Lv.${pk.min_level}` : priceChildren('', pk.price))
              ]);
            })));
          }

          const unlockedFinishes = new Set(curShell.unlockedFinishes || []);
          const unownedFinishes = SHOP_SPECIAL_FINISHES.filter((fin) => !unlockedFinishes.has(fin.id));
          if (unownedFinishes.length > 0) {
            body.appendChild(el('strong', { text: 'Special Metallic & Premium Finishes (Usable on Any Item)' }));
            body.appendChild(el('div', { class: 'grid-cards' }, unownedFinishes.map((fin) => {
              const locked = !isTeacherShop && me.level < fin.min_level;
              const cantAfford = !isTeacherShop && me.tokens < fin.price;
              return el('div', { class: 'card' }, [
                el('div', {
                  class: 'finish-swatch-banner',
                  style: `height:44px;border-radius:8px;background:linear-gradient(135deg, ${fin.color} 0%, ${fin.accent} 55%, ${fin.color} 100%);border:1px solid rgba(0,0,0,0.15);`
                }),
                el('strong', { style: 'font-size:13.5px;', text: fin.name }),
                el('span', { class: 'muted', style: 'font-size:12px;', text: fin.desc }),
                el('button', {
                  class: 'btn amber',
                  disabled: locked || cantAfford,
                  onClick: () => performRoomUpgrade('special_finish', fin.id, fin.name)
                }, locked ? `Lv.${fin.min_level}` : priceChildren('Unlock · ', fin.price))
              ]);
            })));
          }

          if (unownedWalls.length === 0 && unownedFloors.length === 0 && unownedPacks.length === 0 && unownedFinishes.length === 0 && list.length === 0) {
            body.appendChild(
              el('div', { class: 'card' }, [
                el('strong', { text: 'All Textures, Palettes & Finishes Owned!' }),
                el('p', { class: 'muted', text: 'Apply and mix your owned wall/floor textures and colours in Decor -> Styles.' })
              ])
            );
          } else if (list.length > 0) {
            body.appendChild(el('strong', { text: 'Color Theme Packs' }));
          }
        }

        // ----- Default Grid View (Apparatus, Benches & Taps, Skills, Furniture, Themes, Accessories) -----
        if (previewItem && previewItem.glbUrl) {
          const previewCanvas = el('canvas', { class: 'shop-preview-canvas' });
          const expsUsing = (state.boot.experiments || EXPERIMENTS)
            .filter((e) => (e.apparatus || []).includes(previewItem.item_id))
            .map((e) => e.name);
          const futureNote = FUTURE_APPARATUS_NOTES[previewItem.item_id];
          body.appendChild(
            el('div', { class: 'shop-preview-box' }, [
              previewCanvas,
              el('div', { class: 'shop-preview-meta' }, [
                el('strong', { text: previewItem.name }),
                el('span', {
                  class: 'badge',
                  text: futureNote
                    ? futureNote
                    : expsUsing.length > 0
                      ? `Used in: ${expsUsing.slice(0, 3).join(', ')}${expsUsing.length > 3 ? ` +${expsUsing.length - 3}` : ''}`
                      : previewItem.kind === 'wear'
                        ? `Slot: ${previewItem.slot}`
                        : isWashableApparatus(previewItem.item_id) || !SHOP_APPARATUS_SET.has(previewItem.item_id)
                          ? 'Drag to rotate'
                          : 'No washing required'
                })
              ])
            ])
          );
          requestAnimationFrame(() => {
            if (!previewCanvas.isConnected) return;
            previewStage = new ShopPreviewStage(previewCanvas);
            previewStage.showItem(previewItem, previewVar);
          });
        } else if (previewItem) {
          body.appendChild(
            el('div', { class: 'rich-preview-box' }, [
              el('div', { class: 'rich-preview-visual' }, [
                el('img', {
                  src: getItemThumbUrl(previewItem, previewVar?.variant_id),
                  alt: previewItem.name,
                  style: 'width:76px;height:76px;border-radius:12px;'
                })
              ]),
              el('div', { class: 'rich-preview-info' }, [
                el('strong', { text: previewItem.name }),
                el('span', {
                  class: 'muted',
                  text: previewItem.kind === 'theme'
                    ? 'Transforms room walls, flooring, trim, and warm studio atmosphere in one click.'
                    : 'Single-use chemistry boost card usable during main practice questions.'
                }),
                el('span', { class: 'badge amber', style: 'align-self:flex-start;' }, [`Lv.${previewItem.min_level} · `, chemCoinIcon(14), String(previewItem.price)])
              ])
            ])
          );
        }

        const grid = el('div', { class: 'grid-cards' });
        for (const item of list) {
          const curVarId = selectedVariantByItem.get(item.item_id) || item.variants[0]?.variant_id;
          const curVar = item.variants.find((v) => v.variant_id === curVarId) || item.variants[0];
          const isExtraBench = item.item_id === 'bench_extra';
          const ownedExtraCount = isExtraBench
            ? state.inventory.filter((x) => x.item_id === 'bench_extra').length
            : 0;
          const benchTier = isExtraBench ? EXTRA_BENCH_TIERS.find((t) => t.slot === ownedExtraCount + 2) || null : null;
          const effectiveMinLevel = isExtraBench ? (benchTier?.min_level ?? 99) : item.min_level;
          const effectivePrice = isExtraBench ? (benchTier?.price ?? item.price) : item.price;
          const benchMaxed = isExtraBench && !benchTier;

          const locked = !isTeacherShop && me.level < effectiveMinLevel;
          const alreadyOwnedSingle =
            benchMaxed ||
            (item.kind === 'wear' && state.inventory.some((x) => x.item_id === item.item_id && x.variant_id === curVar.variant_id)) ||
            (item.kind === 'theme' && state.inventory.some((x) => x.item_id === item.item_id));
          const alreadyClaimedFreeItem = item.is_free && state.inventory.some((x) => x.item_id === item.item_id && x.source === 'free');
          const canClaimFree = !isTeacherShop && item.is_free && !alreadyClaimedFreeItem && me.free_items_claimed < FREE_CLAIM_LIMIT;
          const cantAfford = !isTeacherShop && !canClaimFree && me.tokens < effectivePrice;

          const swatchRow = el('div', { class: 'swatches' });
          if (item.variants.length > 1) {
            for (const v of item.variants) {
              const hex = v.variantMaterialOverrides?.mat_primary?.color || '#ccc';
              const accent = v.variantMaterialOverrides?.mat_accent?.color || hex;
              swatchRow.appendChild(
                el('button', {
                  class: `swatch ${v.variant_id === curVar.variant_id ? 'active' : ''}`,
                  style: `background:linear-gradient(135deg, ${hex} 60%, ${accent} 60%);`,
                  title: v.name,
                  onClick: (e) => {
                    e.stopPropagation();
                    previewItemId = item.item_id;
                    selectedVariantByItem.set(item.item_id, v.variant_id);
                    render();
                  }
                })
              );
            }
          }

          const expsUsing = (state.boot.experiments || EXPERIMENTS).filter((e) => (e.apparatus || []).includes(item.item_id));
          const isFutureApp = FUTURE_APPARATUS_SET.has(item.item_id);
          const tapPerk = TAP_WASH_SPECS[item.item_id];
          const sizeText = tapPerk
            ? `Wash ${tapPerk.hours}h · ${tapPerk.slots} slots`
            : isExtraBench
              ? `Benches ${1 + ownedExtraCount}/${getMaxBenchesForLevel(me.level)}`
              : isFutureApp
                ? 'Future Experiment Prep'
                : expsUsing.length > 0 && subTab === 'exp_apparatus'
                  ? `${expsUsing.length} exp${expsUsing.length > 1 ? 's' : ''}${isWashableApparatus(item.item_id) ? ' · Washable' : ' · No wash'}`
                  : item.kind === 'wear'
                    ? item.slot
                    : item.kind === 'theme'
                      ? 'Theme'
                      : item.kind === 'skill'
                        ? 'Function Card'
                        : '';

          const ownedTapInv =
            isTapItem(item.item_id) && item.item_id !== 'tap'
              ? state.inventory.find((x) => x.item_id === item.item_id && x.variant_id === curVar.variant_id)
              : null;
          const isTapCurrentlyPlaced =
            Boolean(ownedTapInv && state.lab?.placements?.some((p) => p.id === ownedTapInv.id));

          const equipTapDesign = async (tapInv) => {
            try {
              const nextPlacements = structuredClone(state.lab?.placements || []);
              const curTapIdx = nextPlacements.findIndex((p) => isTapItem(p.item_id) && (!p.layer || p.layer === 'floor'));
              if (curTapIdx >= 0) {
                const curTap = nextPlacements[curTapIdx];
                nextPlacements[curTapIdx] = {
                  id: tapInv.id,
                  item_id: tapInv.item_id,
                  variant_id: tapInv.variant_id,
                  x: curTap.x,
                  z: curTap.z,
                  rotation: curTap.rotation || 0,
                  w: 1,
                  d: 1,
                  layer: 'floor'
                };
              } else {
                nextPlacements.push({
                  id: tapInv.id,
                  item_id: tapInv.item_id,
                  variant_id: tapInv.variant_id,
                  x: 7.4,
                  z: 0.65,
                  rotation: 0,
                  w: 1,
                  d: 1,
                  layer: 'floor'
                });
              }
              const res = await api.saveLab({
                revision: state.lab.revision,
                theme_id: state.lab.theme_id,
                placements: nextPlacements,
                shell_style: state.lab.shell_style || {}
              });
              state.lab.revision = res.revision;
              state.lab.placements = nextPlacements;
              await refreshScene();
              render();
              showToast(`Equipped ${item.name} on your lab washing tap!`);
            } catch (err) {
              showToast(err.message);
            }
          };

          grid.appendChild(
            el(
              'div',
              {
                class: `card ${previewItemId === item.item_id ? 'selected' : ''}`,
                style: 'cursor:pointer;',
                onClick: () => {
                  previewItemId = item.item_id;
                  render();
                }
              },
              [
                el('div', { class: 'item-thumb-wrap' }, [
                  el('img', {
                    class: 'item-thumb',
                    src: getItemThumbUrl(item, curVar?.variant_id),
                    alt: item.name
                  }),
                  el('span', { class: 'thumb-lv-badge', text: benchMaxed ? 'MAX' : isFutureApp ? 'Future' : `Lv.${effectiveMinLevel}` })
                ]),
                el('div', { class: 'card-title-row' }, [
                  el('strong', { class: 'card-title', text: item.name }),
                  item.flagship ? el('span', { class: 'flagship-badge', text: 'Flagship' }) : null
                ]),
                el('span', { class: 'muted', text: sizeText }),
                item.variants.length > 1 ? swatchRow : null,
                ownedTapInv
                  ? el('button', {
                      class: `btn ${isTapCurrentlyPlaced ? '' : 'primary'}`,
                      disabled: isTapCurrentlyPlaced,
                      text: isTapCurrentlyPlaced ? 'Active Tap' : 'Equip on Lab Tap',
                      onClick: async (e) => {
                        e.stopPropagation();
                        await equipTapDesign(ownedTapInv);
                      }
                    })
                  : el('button', {
                      class: `btn ${canClaimFree ? 'primary' : 'amber'}`,
                      disabled: locked || alreadyOwnedSingle || cantAfford,
                      onClick: async (e) => {
                        e.stopPropagation();
                        try {
                          if (canClaimFree) {
                            await api.claimFree(item.item_id, curVar.variant_id);
                            sound.playPurchase();
                            showToast(`Claimed free ${item.name}`);
                          } else {
                            const bought = await api.purchase(item.item_id, curVar.variant_id);
                            sound.playPurchase();
                            showToast(`Purchased ${item.name}`);
                            await refreshUserData();
                            if (isTapItem(item.item_id) && item.item_id !== 'tap' && bought?.id) {
                              await equipTapDesign({ id: bought.id, item_id: item.item_id, variant_id: curVar.variant_id });
                              return;
                            }
                          }
                          await refreshUserData();
                          render();
                        } catch (err) {
                          showToast(err.message);
                        }
                      }
                    }, benchMaxed
                      ? 'Max 5/5 Benches'
                      : locked
                        ? `Needs Lv.${effectiveMinLevel}`
                        : alreadyOwnedSingle
                          ? 'Owned'
                          : canClaimFree
                            ? 'Claim Free'
                            : priceChildren('Buy · ', effectivePrice)),
                (item.item_id === 'skill_assist_energy' || item.item_id === 'skill_double_reward') &&
                (state.inventory || []).some((inv) => inv.item_id === item.item_id)
                  ? el('button', {
                      class: 'btn primary',
                      style: 'margin-top:4px;',
                      text: `Use Card (${(state.inventory || []).filter((inv) => inv.item_id === item.item_id).length})`,
                      onClick: async (e) => {
                        e.stopPropagation();
                        try {
                          const r = await api.useSkillCard(item.item_id);
                          sound.playCorrect(2);
                          showToast(
                            item.item_id === 'skill_assist_energy'
                              ? `Used Assist Energy Drink! Assists: ${r.assistEnergy}/${r.max}`
                              : `Used Reward Booster! Next Q x2 XP & Coins (${r.doubleRewardCharges} active)`
                          );
                          await refreshUserData();
                          render();
                        } catch (err) {
                          showToast(err.message);
                        }
                      }
                    })
                  : null
              ]
            )
          );
        }
        body.appendChild(grid);
      },
      () => {
        if (previewStage) {
          previewStage.destroy();
          previewStage = null;
        }
      }
    );
    const nextBody = drawerRoot.querySelector('.drawer-body');
    if (nextBody && prevScroll > 0) {
      nextBody.scrollTop = prevScroll;
      requestAnimationFrame(() => { if (nextBody.isConnected) nextBody.scrollTop = prevScroll; });
    }
  };
  render();
}

// ---------- Room Edit & Wardrobe ----------
async function enterEditMode() {
  if (state.visiting) {
    state.visiting = null;
  }
  state.editMode = true;
  state.editDraft = {
    theme_id: state.lab.theme_id,
    placements: structuredClone(state.lab.placements),
    shell_style: structuredClone(
      state.lab.shell_style || {
        wallStyle: 'cream_plaster',
        floorStyle: 'warm_oak',
        wallArt: 'periodic_classic',
        rugStyle: 'sage_oval'
      }
    )
  };
  state.editUndoStack = [];
  state.selectedInvToPlace = null;
  state.selectedPlacedId = null;
  state.selectedShellObject = null;
  state.room.setEditMode(true);
  updateHud();
  await refreshScene();
  openLayoutDrawer();
}

function pushUndo() {
  state.editUndoStack.push(structuredClone(state.editDraft));
  if (state.editUndoStack.length > 25) state.editUndoStack.shift();
}

function autoSaveEditDraft(toastMsg = null, explicitSnapshot = null) {
  const snapshot = explicitSnapshot
    ? structuredClone(explicitSnapshot)
    : (state.editDraft ? structuredClone(state.editDraft) : null);
  if (!snapshot) return state.autoSaveQueue;
  state.autoSaving = true;
  updateHud();
  state.autoSaveQueue = state.autoSaveQueue
    .catch(() => {})
    .then(async () => {
      try {
        const res = await api.saveLab({
          revision: state.lab.revision,
          theme_id: snapshot.theme_id,
          placements: snapshot.placements,
          shell_style: snapshot.shell_style
        });
        state.lab.revision = res.revision;
        state.lab.theme_id = snapshot.theme_id;
        state.lab.placements = snapshot.placements;
        state.lab.shell_style = res.shell_style || snapshot.shell_style;
        if (toastMsg) showToast(toastMsg);
      } catch (err) {
        if (err.code === 'REVISION_CONFLICT') {
          try {
            const fresh = await api.getLab();
            state.lab = fresh;
            const retry = await api.saveLab({
              revision: fresh.revision,
              theme_id: snapshot.theme_id,
              placements: snapshot.placements,
              shell_style: snapshot.shell_style
            });
            state.lab.revision = retry.revision;
            state.lab.theme_id = snapshot.theme_id;
            state.lab.placements = snapshot.placements;
            state.lab.shell_style = retry.shell_style || snapshot.shell_style;
            if (toastMsg) showToast(toastMsg);
          } catch (e2) {
            showToast(e2.message);
          }
        } else {
          showToast(err.message);
        }
      } finally {
        state.autoSaving = false;
        updateHud();
      }
    });
  return state.autoSaveQueue;
}

async function undoEdit() {
  const prev = state.editUndoStack.pop();
  if (!prev) return;
  state.editDraft = prev;
  state.selectedPlacedId = null;
  state.room.clearPreview();
  updateHud();
  await refreshScene();
  await autoSaveEditDraft('Undid last change');
}

async function startDirectMovePlacement(placementId, label = 'item') {
  if (!placementId) return;
  if (state.visiting) state.visiting = null;
  state.room?.cinematic?.reset?.();
  state.room?.cinematic?.dollyBack?.();
  drawer.close();
  state.editMode = true;
  state.editDraft = {
    theme_id: state.lab.theme_id,
    placements: structuredClone(state.lab.placements),
    shell_style: structuredClone(state.lab.shell_style || {})
  };
  state.editUndoStack = [];
  state.selectedInvToPlace = null;
  state.selectedShellObject = null;
  state.selectedPlacedId = placementId;
  const target = state.editDraft.placements.find((x) => x.id === placementId);
  state.placeRotation = target?.rotation || 0;
  state.room?.setEditMode(true);
  if (target && (!target.layer || target.layer === 'floor')) {
    state.room?.setSelectedTile(target.x, target.z);
  } else if (target && target.layer === 'wall') {
    const item = state.catalogById.get(target.item_id);
    const { gridW } = getRoomDimensions(state.editDraft.shell_style || {});
    state.room?.setWallPreview({
      wallFace: target.wallFace || 'back',
      wallU: target.wallU ?? gridW * 0.5,
      wallY: target.wallY ?? 1.95,
      span: Math.max(0.7, (item?.footprint?.[0] || 1) * 0.85),
      height: 0.82,
      valid: true
    });
  }
  updateHud();
  await refreshScene();
  showToast(`Moving ${label} — tap anywhere on the floor to place, or click Rotate!`);
}

async function rotateSelectedShellObject() {
  const propId = state.selectedShellObject;
  if (!propId || !state.editDraft) return;
  const curShell = state.editDraft.shell_style || {};
  const { gridW, gridD } = getRoomDimensions(curShell);
  const prop = state.room?.getMovableShellProp?.(propId);
  const prevPoses = curShell.propPoses && typeof curShell.propPoses === 'object' ? { ...curShell.propPoses } : {};
  const prevPose = prevPoses[propId] || (propId === 'rug' ? curShell.rugPose : null);
  const defX = prop ? (prop.defaultPos.x / 10 + 0.5) * gridW : gridW / 2;
  const defZ = prop ? (prop.defaultPos.z / 10 + 0.5) * gridD : gridD * 0.5;
  const nextPose = {
    x: roundStep(Math.max(0.6, Math.min(gridW - 0.6, prevPose?.x ?? defX))),
    z: roundStep(Math.max(0.6, Math.min(gridD - 0.6, prevPose?.z ?? defZ))),
    rotation: state.placeRotation
  };
  prevPoses[propId] = nextPose;
  pushUndo();
  state.editDraft.shell_style = {
    ...curShell,
    propPoses: prevPoses,
    ...(propId === 'rug' ? { rugPose: nextPose } : {})
  };
  await refreshScene();
  await autoSaveEditDraft(`Rotated ${prop?.label || propId} to ${state.placeRotation}°`);
}

async function rotateSelectedPlaced() {
  const p = state.editDraft?.placements.find((x) => x.id === state.selectedPlacedId);
  if (!p) return;
  const item = state.catalogById.get(p.item_id);
  const nextRot = (p.rotation + 15) % 360;
  const rotated90 = nextRot === 90 || nextRot === 270;
  const w = rotated90 ? item.footprint[1] : item.footprint[0];
  const d = rotated90 ? item.footprint[0] : item.footprint[1];
  const candidate = { ...p, rotation: nextRot, w, d };
  if (!validateDraftPlacement(state.editDraft.placements, candidate)) {
    showToast('Cannot rotate here — would overlap or go out of bounds');
    return;
  }
  pushUndo();
  Object.assign(p, candidate);
  await refreshScene();
  await autoSaveEditDraft(`Rotated ${item?.name || ''} to ${nextRot}°`);
}

async function removeSelectedPlaced() {
  if (!state.selectedPlacedId) return;
  const idx = state.editDraft.placements.findIndex((x) => x.id === state.selectedPlacedId);
  if (idx === -1) return;
  const target = state.editDraft.placements[idx];
  const remainingTaps = state.editDraft.placements.filter((p) => p.id !== target.id && isTapItem(p.item_id));
  if (target.item_id === 'bench' || target.item_id === 'cupboard' || (isTapItem(target.item_id) && remainingTaps.length === 0)) {
    showToast('Your lab always keeps a Bench, Cupboard, and Washing Tap — move or upgrade it instead!');
    return;
  }
  const removedId = target.id;
  const candidateList = state.editDraft.placements.filter(
    (p, i) => i !== idx && !(p.layer === 'surface' && p.hostId === removedId)
  );
  if (candidateList.length > 0 && !validateDraftPlacement(candidateList, candidateList[0])) {
    showToast('Cannot remove item');
    return;
  }
  pushUndo();
  state.editDraft.placements = candidateList;
  state.selectedPlacedId = null;
  state.room.setSelectedTile(null);
  updateHud();
  await refreshScene();
  await autoSaveEditDraft(`Stored ${state.catalogById.get(target.item_id)?.name || 'item'}`);
}

async function saveLabLayout() {
  try {
    const res = await api.saveLab({
      revision: state.lab.revision,
      theme_id: state.editDraft.theme_id,
      placements: state.editDraft.placements,
      shell_style: state.editDraft.shell_style
    });
    state.editMode = false;
    state.editDraft = null;
    state.selectedInvToPlace = null;
    state.selectedPlacedId = null;
    state.room.setEditMode(false);
    state.room.setSelectedTile(null);
    await refreshUserData();
    showToast(`Layout saved (rev #${res.revision})`);
  } catch (err) {
    showToast(err.message);
  }
}

function buildStarterRepositionedPlacements(basePlacements, styleObj) {
  const next = structuredClone(basePlacements || []);
  const moveCore = (predicate, pose, baseW, baseD) => {
    const obj = next.find(predicate);
    if (!obj || !pose) return;
    const rot = pose.rotation || 0;
    const rot90 = rot === 90 || rot === 270;
    const candidate = {
      ...obj,
      x: pose.x,
      z: pose.z,
      rotation: rot,
      w: rot90 ? baseD : baseW,
      d: rot90 ? baseW : baseD
    };
    if (validateDraftPlacement(next, candidate)) {
      Object.assign(obj, candidate);
      for (const surf of next) {
        if (surf.layer === 'surface' && surf.hostId === obj.id) {
          surf.x = candidate.x;
          surf.z = candidate.z;
        }
      }
    }
  };
  moveCore((p) => p.item_id === 'bench' && (!p.layer || p.layer === 'floor'), styleObj?.benchPose, 2, 1);
  moveCore((p) => isTapItem(p.item_id) && (!p.layer || p.layer === 'floor'), styleObj?.tapPose, 1, 1);
  moveCore((p) => p.item_id === 'cupboard' && (!p.layer || p.layer === 'floor'), styleObj?.cupboardPose, 2, 1);
  return next;
}

function openOnboardingWizard(startStep = 0) {
  let step = Math.max(0, Math.min(2, Number(startStep) || 0));
  const me = state.boot.me;
  const isTeacher = me.role === 'teacher';
  let draftName = me.display_name || '';
  let previewStage = null;

  const destroyPreview = () => {
    if (previewStage) {
      previewStage.destroy();
      previewStage = null;
    }
  };

  const renderWizard = () => {
    destroyPreview();
    drawer.open('onboarding', 'Welcome to STAR CHEMLAB', (body) => {
      body.appendChild(
        el('div', { class: 'onboarding-steps' }, [
          ['1. Name', 0],
          ['2. Appearance', 1],
          ['3. Lab Design', 2]
        ].map(([label, idx]) =>
          el('span', {
            class: `onboarding-step-pill ${step === idx ? 'active' : idx < step ? 'done' : ''}`,
            text: label
          })
        ))
      );

      if (step === 0) {
        let draftNameColor = me.avatar?.nameColor || '#1F2937';
        const nameIn = el('input', {
          class: 'input',
          value: draftName,
          maxlength: '48',
          placeholder: 'e.g. Chemist 🧪✨ (1–12 chars)',
          style: `color:${draftNameColor};font-weight:700;`
        });
        const colorPicker = buildNameColorPicker(draftNameColor, (hex) => {
          draftNameColor = hex;
          nameIn.style.color = hex;
        });
        body.appendChild(
          el('div', { class: 'card', style: 'gap:10px;' }, [
            el('strong', { text: 'Step 1 · Choose Your Character Name & Colour' }),
            el('p', { class: 'muted', text: isTeacher ? 'Set your Teacher display name & colour shown to students.' : 'Pick a nickname (emojis supported!) and font colour shown above your character.' }),
            nameIn,
            el('label', { text: 'Name Font Colour' }),
            colorPicker,
            el('div', { class: 'row', style: 'justify-content:flex-end;' }, [
              el('button', {
                class: 'btn primary',
                text: 'Next: Appearance',
                onClick: async () => {
                  try {
                    const res = await api.updateProfile({ display_name: nameIn.value, nameColor: draftNameColor, onboarding_step: 1 });
                    draftName = res.display_name;
                    state.boot.me.display_name = res.display_name;
                    if (state.boot.me.avatar) state.boot.me.avatar.nameColor = draftNameColor;
                    state.boot.me.onboarding_step = 1;
                    step = 1;
                    updateHud();
                    await refreshScene();
                    renderWizard();
                  } catch (err) {
                    showToast(err.message);
                  }
                }
              })
            ])
          ])
        );
        return;
      }

      if (step === 1) {
        let wardrobeCtrl = null;
        body.appendChild(
          el('div', { class: 'card', style: 'gap:8px;' }, [
            el('strong', { text: 'Step 2 · Customize Your Appearance' }),
            el('p', { class: 'muted', text: 'Choose face features, hairstyle, and lab coat, then tap Next to save & continue.' })
          ])
        );
        renderWardrobeEditor({
          body,
          render: () => {},
          showShopTeaser: !isTeacher,
          onStageReady: (stg) => { previewStage = stg; },
          onControllerReady: (ctrl) => { wardrobeCtrl = ctrl; }
        });
        body.appendChild(
          el('div', { class: 'row', style: 'justify-content:space-between;margin-top:8px;' }, [
            el('button', {
              class: 'btn',
              text: 'Back',
              onClick: async () => {
                if (wardrobeCtrl?.isDirty()) {
                  await wardrobeCtrl.saveLook({ silent: true }).catch(() => {});
                }
                await api.updateProfile({ onboarding_step: 0 }).catch(() => {});
                state.boot.me.onboarding_step = 0;
                step = 0;
                renderWizard();
              }
            }),
            el('button', {
              class: 'btn primary',
              text: 'Next: Lab Design',
              onClick: async () => {
                try {
                  if (wardrobeCtrl?.isDirty()) {
                    await wardrobeCtrl.saveLook({ silent: true });
                  }
                  await api.updateProfile({ onboarding_step: 2 }).catch(() => {});
                  state.boot.me.onboarding_step = 2;
                  step = 2;
                  renderWizard();
                } catch (err) {
                  showToast(err.message);
                }
              }
            })
          ])
        );
        return;
      }

      // Step 2: Lab Design (Teacher = Colour/Palette only; Student = Starter Style + Bench/Cupboard)
      if (isTeacher) {
        const curShell = state.lab?.shell_style || {};
        body.appendChild(
          el('div', { class: 'card', style: 'gap:8px;background:rgba(210,239,228,0.4);border-color:#267f68;' }, [
            el('strong', { text: 'Step 3 · Teacher School Lab Colours' }),
            el('p', { class: 'muted', text: 'Your professional School Laboratory structure is ready! Customize wall and floor colours if you wish, then enter your lab.' })
          ])
        );
        renderSurfaceFinishControls({
          body,
          curShell,
          onPatch: async (patch, msg) => {
            const res = await api.saveLab({
              revision: state.lab.revision,
              theme_id: null,
              placements: state.lab.placements,
              shell_style: { ...curShell, ...patch, starterStyle: 'school_lab', styleChosen: true }
            });
            state.lab.revision = res.revision;
            state.lab.shell_style = res.shell_style;
            await refreshScene({ respawn: true });
            showToast(msg || 'Updated Teacher Lab colours');
          }
        });
        body.appendChild(
          el('div', { class: 'row', style: 'justify-content:space-between;margin-top:8px;' }, [
            el('button', {
              class: 'btn',
              text: 'Back',
              onClick: async () => {
                await api.updateProfile({ onboarding_step: 1 }).catch(() => {});
                state.boot.me.onboarding_step = 1;
                step = 1;
                renderWizard();
              }
            }),
            el('button', {
              class: 'btn primary',
              text: 'Finish & Enter Lab',
              onClick: async () => {
                await api.updateProfile({ onboarding_step: 3 });
                state.boot.me.onboarding_step = 3;
                drawer.close(true);
                updateHud();
                showToast('Welcome to your School Chemistry Lab!');
                requestAnimationFrame(() => {
                  startGameTour({
                    username: state.boot?.me?.username,
                    role: state.boot?.me?.role,
                    actions: getTourActions(),
                    onFinish: () => maybeAutoPopDailyGift()
                  });
                });
              }
            })
          ])
        );
        return;
      }

      if (step === 2) {
      // Student Step 2: 8 Starter Styles + Bench & Cupboard
      const starterList = STARTER_LABS.filter((s) => !s.shopOnly);
      let selectedId = state.lab?.shell_style?.starterStyle || starterList[0].id;
      if (!starterList.some((s) => s.id === selectedId)) selectedId = starterList[0].id;
      let selectedBenchVar = state.lab?.placements?.find((p) => p.item_id === 'bench')?.variant_id || 'bench_1';
      let selectedStoolVar = state.lab?.placements?.find((p) => p.item_id === 'stool')?.variant_id || 'stool_1';
      let selectedCupVar = state.lab?.placements?.find((p) => p.item_id === 'cupboard')?.variant_id || 'cupboard_1';
      const benchItem = state.catalogById.get('bench');
      const stoolItem = state.catalogById.get('stool');
      const cupItem = state.catalogById.get('cupboard');
      const benchToStool = { bench_1: 'stool_1', bench_2: 'stool_2', bench_3: 'stool_3', bench_4: 'stool_4', bench_5: 'stool_4' };

      const step2Wrap = el('div', { class: 'finish-editor' });
      body.appendChild(step2Wrap);
      const renderStep2 = () => DrawerController.preserveScroll(body, () => {
        step2Wrap.innerHTML = '';
        step2Wrap.appendChild(el('strong', { text: `Step 3 · Choose Your Starting Lab Design (${starterList.length} Free Presets)` }));
        const grid = el('div', { class: 'starter-style-grid' });
        for (const st of starterList) {
          grid.appendChild(
            el('div', {
              class: `starter-card ${selectedId === st.id ? 'selected' : ''}`,
              onClick: () => { selectedId = st.id; renderStep2(); }
            }, [
              el('div', { class: 'starter-preview-wrap' }, [
                el('img', { class: 'starter-preview-img', src: st.previewUrl, alt: st.name }),
                selectedId === st.id ? el('span', { class: 'starter-selected-pill' }, [svgIcon('check', 12), ' Selected']) : null
              ]),
              el('strong', { class: 'starter-title', text: st.name }),
              el('span', { class: 'starter-tagline muted', text: st.tagline })
            ])
          );
        }
        step2Wrap.appendChild(grid);
        if (benchItem?.variants?.length) {
          step2Wrap.appendChild(el('strong', { text: 'Starter Lab Bench Style' }));
          step2Wrap.appendChild(el('div', { class: 'starter-var-grid' }, benchItem.variants.map((v) =>
            el('button', {
              class: `starter-var-card ${selectedBenchVar === v.variant_id ? 'active' : ''}`,
              onClick: () => {
                selectedBenchVar = v.variant_id;
                selectedStoolVar = benchToStool[v.variant_id] || 'stool_1';
                renderStep2();
              }
            }, [
              el('img', { class: 'starter-var-img', src: getItemThumbUrl(benchItem, v.variant_id), alt: v.name }),
              el('span', { class: 'starter-var-name', text: v.name })
            ])
          )));
        }
        if (stoolItem?.variants?.length) {
          step2Wrap.appendChild(el('strong', { text: 'Starter Lab Stool Style' }));
          step2Wrap.appendChild(el('div', { class: 'starter-var-grid' }, stoolItem.variants.map((v) =>
            el('button', {
              class: `starter-var-card ${selectedStoolVar === v.variant_id ? 'active' : ''}`,
              onClick: () => { selectedStoolVar = v.variant_id; renderStep2(); }
            }, [
              el('img', { class: 'starter-var-img', src: getItemThumbUrl(stoolItem, v.variant_id), alt: v.name }),
              el('span', { class: 'starter-var-name', text: v.name })
            ])
          )));
        }
        if (cupItem?.variants?.length) {
          step2Wrap.appendChild(el('strong', { text: 'Starter Apparatus Cupboard Style' }));
          step2Wrap.appendChild(el('div', { class: 'starter-var-grid' }, cupItem.variants.map((v) =>
            el('button', {
              class: `starter-var-card ${selectedCupVar === v.variant_id ? 'active' : ''}`,
              onClick: () => { selectedCupVar = v.variant_id; renderStep2(); }
            }, [
              el('img', { class: 'starter-var-img', src: getItemThumbUrl(cupItem, v.variant_id), alt: v.name }),
              el('span', { class: 'starter-var-name', text: v.name })
            ])
          )));
        }
        step2Wrap.appendChild(
          el('div', { class: 'row', style: 'justify-content:space-between;margin-top:8px;' }, [
            el('button', {
              class: 'btn',
              text: 'Back',
              onClick: async () => {
                await api.updateProfile({ onboarding_step: 1 }).catch(() => {});
                state.boot.me.onboarding_step = 1;
                step = 1;
                renderWizard();
              }
            }),
            el('button', {
              class: 'btn primary',
              text: 'Next: Materials & Colours',
              onClick: async () => {
                try {
                  const res = await api.roomUpgrade({
                    type: 'style_package',
                    value: selectedId,
                    benchVariantId: selectedBenchVar,
                    stoolVariantId: selectedStoolVar,
                    cupboardVariantId: selectedCupVar
                  });
                  state.lab.revision = res.revision;
                  state.lab.shell_style = res.shell_style;
                  state.lab.placements = res.placements;
                  await refreshScene({ respawn: true });
                  step = 3;
                  renderWizard();
                } catch (err) {
                  showToast(err.message);
                }
              }
            })
          ])
        );
      });
      renderStep2();
      return;
      }

      // Student Step 3 (Screen 4): Basic Materials, Colours & Instant Sticky Preview
      let draftShell = { ...(state.lab?.shell_style || {}) };
      let roomStage = null;
      const previewCardSlot = el('div', { class: 'finish-preview-sticky' });
      const step3Wrap = el('div', { class: 'finish-editor' });
      body.appendChild(previewCardSlot);
      body.appendChild(step3Wrap);

      const syncRoomPv = () => {
        previewCardSlot.innerHTML = '';
        previewCardSlot.appendChild(
          el('div', { class: 'finish-preview-card' }, [
            el('img', { src: makeRoomFinishPreviewSvg(draftShell), class: 'finish-preview-img', alt: 'Lab Finish Preview' }),
            el('div', { class: 'finish-preview-info' }, [
              el('strong', { text: 'Live Lab Preview' }),
              el('span', { class: 'muted', text: 'Tap any material or colour below — tap Enter My ChemLab! when ready.' })
            ])
          ])
        );
      };
      syncRoomPv();

      const renderStep3 = () => DrawerController.preserveScroll(body, () => {
        step3Wrap.innerHTML = '';
        const wallFin = resolveWallFinish(draftShell);
        const floorFin = resolveFloorFinish(draftShell);
        const rugFin = resolveRugFinish(draftShell);
        const unlockedWallSet = new Set(['smooth_plaster', 'ceramic_tile', 'brick', 'wainscot', 'starry', ...(draftShell.unlockedWallDesigns || [])]);
        const unlockedFloorSet = new Set(['wood_plank', 'checkered_tile', 'herringbone', 'terrazzo', 'slate_stone', ...(draftShell.unlockedFloorDesigns || [])]);

        step3Wrap.appendChild(el('strong', { text: 'Wall Material & Colour' }));
        step3Wrap.appendChild(
          el('div', { class: 'style-chip-grid' }, WALL_DESIGN_CHOICES.filter(([id]) => unlockedWallSet.has(id)).map(([id, label]) =>
            el('button', {
              class: `style-chip ${wallFin.design === id ? 'active' : ''}`,
              text: label,
              onClick: () => { draftShell = { ...draftShell, wallStyle: id }; syncRoomPv(); renderStep3(); }
            })
          ))
        );
        step3Wrap.appendChild(
          el('div', { class: 'color-dot-grid' }, WALL_COLOR_CHOICES.slice(0, 10).map(([id, label, hex]) =>
            el('button', {
              class: `color-dot-btn ${wallFin.colorId === id ? 'active' : ''}`,
              style: `background:${hex};`,
              title: label,
              onClick: () => { draftShell = { ...draftShell, wallColor: id }; syncRoomPv(); renderStep3(); }
            })
          ))
        );

        step3Wrap.appendChild(el('strong', { text: 'Floor Material & Colour' }));
        step3Wrap.appendChild(
          el('div', { class: 'style-chip-grid' }, FLOOR_DESIGN_CHOICES.filter(([id]) => unlockedFloorSet.has(id)).map(([id, label]) =>
            el('button', {
              class: `style-chip ${floorFin.design === id ? 'active' : ''}`,
              text: label,
              onClick: () => { draftShell = { ...draftShell, floorStyle: id }; syncRoomPv(); renderStep3(); }
            })
          ))
        );
        step3Wrap.appendChild(
          el('div', { class: 'color-dot-grid' }, FLOOR_COLOR_CHOICES.slice(0, 8).map(([id, label, hex]) =>
            el('button', {
              class: `color-dot-btn ${floorFin.colorId === id ? 'active' : ''}`,
              style: `background:${hex};`,
              title: label,
              onClick: () => { draftShell = { ...draftShell, floorColor: id }; syncRoomPv(); renderStep3(); }
            })
          ))
        );

        step3Wrap.appendChild(el('strong', { text: 'Area Rug Style & Colour' }));
        step3Wrap.appendChild(
          el('div', { class: 'style-chip-grid' }, RUG_DESIGN_CHOICES.map(([id, label]) =>
            el('button', {
              class: `style-chip ${rugFin.design === id ? 'active' : ''}`,
              text: label,
              onClick: () => {
                draftShell = { ...draftShell, rugStyle: id, rugColor: id === 'none' ? null : rugFin.colorId };
                syncRoomPv();
                renderStep3();
              }
            })
          ))
        );
        step3Wrap.appendChild(
          el('div', { class: 'color-dot-grid' }, RUG_COLOR_CHOICES.map(([id, label, hex]) =>
            el('button', {
              class: `color-dot-btn ${rugFin.design !== 'none' && rugFin.colorId === id ? 'active' : ''}`,
              style: `background:${hex};`,
              title: label,
              onClick: () => {
                draftShell = { ...draftShell, rugStyle: rugFin.design === 'none' ? 'sage_oval' : rugFin.design, rugColor: id };
                syncRoomPv();
                renderStep3();
              }
            })
          ))
        );

        step3Wrap.appendChild(
          el('div', { class: 'drawer-sticky-footer' }, [
            el('button', {
              class: 'btn btn-reset-footer',
              text: 'Back',
              onClick: () => {
                roomStage?.destroy();
                step = 2;
                renderWizard();
              }
            }),
            el('button', {
              class: 'btn btn-save-prominent is-dirty',
              text: 'Enter My ChemLab!',
              onClick: async () => {
                try {
                  const res = await api.saveLab({
                    revision: state.lab.revision,
                    theme_id: null,
                    placements: state.lab.placements,
                    shell_style: { ...draftShell, styleChosen: true }
                  });
                  state.lab.revision = res.revision;
                  state.lab.shell_style = res.shell_style;
                  await api.updateProfile({ onboarding_step: 3 });
                  state.boot.me.onboarding_step = 3;
                  roomStage?.destroy();
                  drawer.close(true);
                  await refreshUserData();
                  await refreshScene({ respawn: true });
                  updateHud();
                  showToast('Lab setup complete! Have fun!');
                  requestAnimationFrame(() => {
                    startGameTour({
                      username: state.boot?.me?.username,
                      role: state.boot?.me?.role,
                      actions: getTourActions(),
                      onFinish: () => maybeAutoPopDailyGift()
                    });
                  });
                } catch (err) {
                  showToast(err.message);
                }
              }
            })
          ])
        );
      });

      renderStep3();
    }, destroyPreview, { fullscreen: true, lockClose: true });
  };

  renderWizard();
}

function openLeaveNoteModal(visit) {
  if (!visit) return;
  drawer.open('leave_note', `Leave Lab Note for ${visit.host.display_name}`, (body) => {
    const ta = el('textarea', {
      class: 'textarea',
      maxlength: '120',
      placeholder: 'Write a friendly chemistry note (max 120 characters)…'
    });
    const counter = el('span', { class: 'muted', style: 'font-size:12px;', text: '0 / 120' });
    ta.addEventListener('input', () => {
      counter.textContent = `${ta.value.length} / 120`;
    });
    body.append(
      el('p', { class: 'muted', text: 'Your note will appear on the lab owner’s Guestbook board.' }),
      ta,
      el('div', { class: 'row', style: 'justify-content:space-between;align-items:center;' }, [
        counter,
        el('button', {
          class: 'btn primary',
          text: 'Post Note',
          onClick: async () => {
            try {
              await api.leaveLabNote(visit.visitId, ta.value);
              drawer.close();
              showToast(`Left a note in ${visit.host.display_name}'s lab!`);
            } catch (err) {
              showToast(err.message);
            }
          }
        })
      ])
    );
  });
}

function openStarterStyleModal({ firstTime = false, onApplied = null } = {}) {
  const curId = (state.editMode ? state.editDraft?.shell_style?.starterStyle : state.lab?.shell_style?.starterStyle) || 'classic';
  const curBenchVar = state.lab?.placements?.find((p) => p.item_id === 'bench')?.variant_id || 'bench_1';
  const curStoolVar = state.lab?.placements?.find((p) => p.item_id === 'stool')?.variant_id || 'stool_1';
  const curCupVar = state.lab?.placements?.find((p) => p.item_id === 'cupboard')?.variant_id || 'cupboard_1';
  let selectedId = curId;
  let selectedBenchVar = curBenchVar;
  let selectedStoolVar = curStoolVar;
  let selectedCupVar = curCupVar;
  const benchToStool = { bench_1: 'stool_1', bench_2: 'stool_2', bench_3: 'stool_3', bench_4: 'stool_4', bench_5: 'stool_4' };

  const alreadyChosen = Boolean(state.lab?.shell_style?.styleChosen);
  const benchItem = state.catalogById.get('bench');
  const stoolItem = state.catalogById.get('stool');
  const cupItem = state.catalogById.get('cupboard');

  const applyChoice = async (styleObj) => {
    try {
      await state.autoSaveQueue;
      const res = await api.roomUpgrade({
        type: 'style_package',
        value: styleObj.id,
        benchVariantId: selectedBenchVar,
        stoolVariantId: selectedStoolVar,
        cupboardVariantId: selectedCupVar
      });
      state.lab.revision = res.revision;
      state.lab.theme_id = res.theme_id ?? null;
      state.lab.shell_style = res.shell_style;
      state.lab.placements = res.placements;
      state.boot.me.tokens = res.tokens;
      if (state.editDraft) {
        state.editDraft.theme_id = res.theme_id ?? null;
        state.editDraft.shell_style = structuredClone(res.shell_style);
        state.editDraft.placements = structuredClone(res.placements);
      }
      state.needsRespawn = true;
      drawer.close();
      await refreshUserData();
      await refreshScene({ respawn: true });
      updateHud();
      onApplied?.();
      showToast(
        res.price > 0
          ? `Switched to ${styleObj.name} (-${res.price} CHEM coins)!`
          : `Welcome to your ${styleObj.name}!`
      );
    } catch (err) {
      showToast(err.message);
    }
  };

  const renderModal = () => {
    const selectedStyleObj =
      selectedId === 'school_lab' && state.boot?.me?.role === 'teacher'
        ? { id: 'school_lab', name: 'Authentic School Laboratory' }
        : (STARTER_LABS_BY_ID.get(selectedId) || STARTER_LABS[0]);
    drawer.open(
      'starter_styles',
      el('span', { class: 'icon-label' }, [
        svgIcon('sparkles', 18),
        firstTime ? ' Set Up Your Starting Chemistry Lab' : ' 6 Lab Architectural Styles & Starter Furniture'
      ]),
      (body) => {
        body.appendChild(
          el('p', {
            class: 'muted',
            text: '1. Choose your lab architecture  ·  2. Pick your first Lab Bench style  ·  3. Pick your Apparatus Cupboard style. Everything can be moved and customized later!'
          })
        );
        body.appendChild(el('strong', { text: 'Step 1 · Lab Architecture (6 Full Presets)' }));
        if (state.boot?.me?.role === 'teacher') {
          body.appendChild(
            el('div', { class: 'card', style: 'background:rgba(210,239,228,0.45);border-color:#267f68;' }, [
              el('div', { class: 'row', style: 'justify-content:space-between;align-items:center;gap:10px;' }, [
                el('div', {}, [
                  el('strong', { text: 'Teacher Exclusive · Authentic School Laboratory (12×12)' }),
                  el('div', { class: 'muted', text: 'Green chalkboard, fluorescent ceiling lights, safety posters, reagent shelf — still fully decoratable.' })
                ]),
                el('button', {
                  class: `btn ${selectedId === 'school_lab' ? 'primary' : ''}`,
                  text: selectedId === 'school_lab' ? 'Selected' : 'Use School Lab',
                  onClick: () => {
                    selectedId = 'school_lab';
                    renderModal();
                  }
                })
              ])
            ])
          );
        }
        const grid = el('div', { class: 'starter-style-grid' });
        for (const st of STARTER_LABS.filter((s) => !s.shopOnly)) {
          const isSelected = selectedId === st.id;
          grid.appendChild(
            el('div', {
              class: `starter-card ${isSelected ? 'selected' : ''}`,
              onClick: () => {
                selectedId = st.id;
                renderModal();
              }
            }, [
              el('div', { class: 'starter-preview-wrap' }, [
                el('img', { class: 'starter-preview-img', src: st.previewUrl, alt: st.name }),
                isSelected ? el('span', { class: 'starter-selected-pill' }, [svgIcon('check', 12), ' Selected']) : null
              ]),
              el('strong', { class: 'starter-title', text: st.name }),
              el('span', { class: 'starter-tagline muted', text: st.tagline }),
              el('div', { class: 'starter-highlights' }, st.highlights.map((h) => el('span', { class: 'badge', text: h })))
            ])
          );
        }
        body.appendChild(grid);

        if (benchItem?.variants?.length > 1) {
          body.appendChild(el('strong', { style: 'margin-top:6px;', text: 'Step 2 · First Lab Bench Style' }));
          body.appendChild(el('div', { class: 'starter-var-grid' }, benchItem.variants.map((v) =>
            el('button', {
              class: `starter-var-card ${selectedBenchVar === v.variant_id ? 'active' : ''}`,
              onClick: () => {
                selectedBenchVar = v.variant_id;
                selectedStoolVar = benchToStool[v.variant_id] || 'stool_1';
                renderModal();
              }
            }, [
              el('img', { class: 'starter-var-img', src: getItemThumbUrl(benchItem, v.variant_id), alt: v.name }),
              el('span', { class: 'starter-var-name', text: v.name })
            ])
          )));
        }

        if (stoolItem?.variants?.length > 1) {
          body.appendChild(el('strong', { style: 'margin-top:6px;', text: 'Step 2b · Matching Lab Stool Style' }));
          body.appendChild(el('div', { class: 'starter-var-grid' }, stoolItem.variants.map((v) =>
            el('button', {
              class: `starter-var-card ${selectedStoolVar === v.variant_id ? 'active' : ''}`,
              onClick: () => { selectedStoolVar = v.variant_id; renderModal(); }
            }, [
              el('img', { class: 'starter-var-img', src: getItemThumbUrl(stoolItem, v.variant_id), alt: v.name }),
              el('span', { class: 'starter-var-name', text: v.name })
            ])
          )));
        }

        if (cupItem?.variants?.length > 1) {
          body.appendChild(el('strong', { style: 'margin-top:6px;', text: 'Step 3 · Apparatus Cupboard Style' }));
          body.appendChild(el('div', { class: 'starter-var-grid' }, cupItem.variants.map((v) =>
            el('button', {
              class: `starter-var-card ${selectedCupVar === v.variant_id ? 'active' : ''}`,
              onClick: () => { selectedCupVar = v.variant_id; renderModal(); }
            }, [
              el('img', { class: 'starter-var-img', src: getItemThumbUrl(cupItem, v.variant_id), alt: v.name }),
              el('span', { class: 'starter-var-name', text: v.name })
            ])
          )));
        }

        const isSameStyle = curId === selectedStyleObj.id && alreadyChosen;
        const selBenchObj = benchItem?.variants?.find((v) => v.variant_id === selectedBenchVar) || benchItem?.variants?.[0];
        const selCupObj = cupItem?.variants?.find((v) => v.variant_id === selectedCupVar) || cupItem?.variants?.[0];
        body.appendChild(
          el('div', { class: 'starter-selection-preview' }, [
            selectedStyleObj.previewUrl
              ? el('img', { src: selectedStyleObj.previewUrl, alt: selectedStyleObj.name })
              : null,
            el('div', { class: 'finish-preview-actions' }, [
              el('strong', { text: selectedStyleObj.name }),
              el('div', { class: 'starter-selection-thumbs' }, [
                selBenchObj
                  ? el('div', { class: 'row', style: 'gap:6px;' }, [
                      el('img', { src: getItemThumbUrl(benchItem, selBenchObj.variant_id), alt: selBenchObj.name }),
                      el('span', { class: 'muted', style: 'font-size:12px;', text: `Bench: ${selBenchObj.name}` })
                    ])
                  : null,
                selCupObj
                  ? el('div', { class: 'row', style: 'gap:6px;' }, [
                      el('img', { src: getItemThumbUrl(cupItem, selCupObj.variant_id), alt: selCupObj.name }),
                      el('span', { class: 'muted', style: 'font-size:12px;', text: `Cupboard: ${selCupObj.name}` })
                    ])
                  : null
              ]),
              el('span', { class: 'muted', style: 'font-size:12px;', text: 'Nothing changes in your lab until you tap the button below.' })
            ])
          ])
        );
        body.appendChild(
          el('div', { class: 'row', style: 'margin-top:8px;justify-content:flex-end;' }, [
            el('button', {
              class: 'btn primary',
              style: 'min-height:46px;padding:10px 24px;font-size:15px;',
              onClick: () => applyChoice(selectedStyleObj)
            }, firstTime
              ? [`Enter ${selectedStyleObj.name} (Free)`]
              : isSameStyle
                ? ['Update Bench & Cupboard (Free)']
                : [`Switch to ${selectedStyleObj.name} · `, chemCoinIcon(15), String(STYLE_PACKAGE_SWITCH_PRICE)])
          ])
        );
      },
      null,
      { fullscreen: true }
    );
  };
  renderModal();
}

function openLayoutDrawer(initialTab = 'place') {
  let tab = initialTab || 'place';
  let placeFilter = 'all'; // 'all' | 'bench_stool' | 'apparatus' | 'furniture' | 'wall'
  let previewInvId = null;
  let avatarPreviewStage = null;
  const destroyAvatarPreview = () => {
    if (avatarPreviewStage) {
      avatarPreviewStage.destroy();
      avatarPreviewStage = null;
    }
  };
  const render = () => {
    const prevScroll = drawerRoot.querySelector('.drawer-body')?.scrollTop || 0;
    destroyAvatarPreview();
    drawer.open('layout', 'My Items & Appearance', (body) => {
      body.appendChild(
        el('div', { class: 'tabs decor-tabs-one-row' }, [
          el('button', { class: `tab-btn ${tab === 'place' ? 'active' : ''}`, text: 'Inventory', onClick: () => { tab = 'place'; previewInvId = null; render(); } }),
          el('button', { class: `tab-btn ${tab === 'placed' ? 'active' : ''}`, text: 'Placed', onClick: () => { tab = 'placed'; previewInvId = null; render(); } }),
          el('button', { class: `tab-btn ${tab === 'theme' ? 'active' : ''}`, text: 'Styles', onClick: () => { tab = 'theme'; render(); } }),
          el('button', { class: `tab-btn ${tab === 'wear' ? 'active' : ''}`, text: 'Look', onClick: () => { tab = 'wear'; render(); } })
        ])
      );

      if (tab === 'place') {
        const placedSet = new Set(state.editDraft.placements.map((p) => p.id));
        const usedWallSlots = new Set(
          state.editDraft.placements.filter((p) => p.layer === 'wall').map((p) => p.wallSlot)
        );
        const freeWallSlot = WALL_SLOT_CHOICES.find(([id]) => !usedWallSlots.has(id))?.[0] || null;
        const appStatusByItem = new Map();
        for (const a of (state.labState?.apparatus || [])) {
          if (!appStatusByItem.has(a.item_id)) appStatusByItem.set(a.item_id, []);
          appStatusByItem.get(a.item_id).push(a.state);
        }
        const getInvCategory = (item) => {
          const id = item.item_id;
          if (isBenchItem(id) || id === 'stool' || id === 'f01' || id === 'stool_swivel_modern' || id === 'stool_hex_lounge') return 'bench_stool';
          if (APPARATUS_IDS.includes(id) || SHOP_APPARATUS_SET.has(id)) return 'apparatus';
          if (WALL_ONLY_ITEMS.has(id)) return 'wall';
          return 'furniture';
        };
        const CAT_RANK = { bench_stool: 0, apparatus: 1, furniture: 2, wall: 3 };
        const availableAll = state.inventory
          .filter((inv) => {
            const item = state.catalogById.get(inv.item_id);
            return item && (item.kind === 'starter' || item.kind === 'furniture') && !placedSet.has(inv.id);
          })
          .sort((a, b) => {
            const ia = state.catalogById.get(a.item_id);
            const ib = state.catalogById.get(b.item_id);
            return (CAT_RANK[getInvCategory(ia)] ?? 9) - (CAT_RANK[getInvCategory(ib)] ?? 9) || a.id - b.id;
          });
        const available = placeFilter === 'all'
          ? availableAll
          : availableAll.filter((inv) => getInvCategory(state.catalogById.get(inv.item_id)) === placeFilter);

        body.appendChild(
          el('div', { class: 'tabs', style: 'margin-bottom:8px;flex-wrap:wrap;' }, [
            ['all', 'All'],
            ['bench_stool', 'Bench & Stool'],
            ['apparatus', 'Apparatus'],
            ['furniture', 'Furniture'],
            ['wall', 'Wall Art']
          ].map(([fid, flabel]) =>
            el('button', {
              class: `tab-btn ${placeFilter === fid ? 'active' : ''}`,
              style: 'min-height:30px;padding:3px 10px;font-size:12px;',
              text: flabel,
              onClick: () => { placeFilter = fid; previewInvId = null; render(); }
            })
          ))
        );

        if (available.length === 0) {
          body.appendChild(el('p', { class: 'muted', text: availableAll.length === 0 ? 'No unplaced furniture in storage. Visit the Shop to claim free items or buy new stylized decor!' : 'No items in this category.' }));
        } else {
          const pvInv = available.find((x) => x.id === previewInvId) || available[0];
          const pvItem = pvInv ? state.catalogById.get(pvInv.item_id) : null;
          const pvVar = pvItem?.variants.find((x) => x.variant_id === pvInv?.variant_id) || pvItem?.variants[0];
          if (pvItem && pvItem.glbUrl) {
            const pvCanvas = el('canvas', { class: 'shop-preview-canvas' });
            body.appendChild(
              el('div', { class: 'shop-preview-box' }, [
                pvCanvas,
                el('div', { class: 'shop-preview-meta' }, [
                  el('strong', { text: `${pvItem.name} — ${pvVar?.name || ''}` }),
                  el('span', { class: 'badge', text: `${pvItem.footprint[0]}×${pvItem.footprint[1]} · Tier ${pvItem.heightTier} · Drag to rotate` })
                ])
              ])
            );
            requestAnimationFrame(() => {
              if (!pvCanvas.isConnected) return;
              avatarPreviewStage = new ShopPreviewStage(pvCanvas);
              avatarPreviewStage.showItem(pvItem, pvVar);
            });
          }
          body.appendChild(
            el('p', {
              class: 'muted',
              text: 'Tap any card to preview in 3D. Place items freely anywhere on the floor without overlapping — rotate in 15° steps or snap 1×1 props onto benches & shelves.'
            })
          );
          const grid = el('div', { class: 'grid-cards' });
          for (const inv of available) {
            const item = state.catalogById.get(inv.item_id);
            const v = item.variants.find((x) => x.variant_id === inv.variant_id);
            const isWallOnly = WALL_ONLY_ITEMS.has(item.item_id);
            const appStates = appStatusByItem.get(item.item_id) || [];
            const hasCleanApp = appStates.length === 0 || appStates.includes('clean');
            const lockReason = !hasCleanApp
              ? (appStates.includes('in_use') ? 'Used in Experiment' : appStates.includes('washing') ? 'In Cleaning' : 'Needs Washing')
              : null;
            const actionRow = [];
            if (lockReason) {
              actionRow.push(
                el('span', {
                  class: `badge ${lockReason === 'In Cleaning' ? '' : 'amber'}`,
                  style: 'align-self:flex-start;',
                  text: lockReason
                })
              );
            } else if (isWallOnly) {
              actionRow.push(
                el('button', {
                  class: 'btn primary',
                  text: 'Hang on Wall',
                  onClick: (e) => {
                    e.stopPropagation();
                    state.selectedInvToPlace = inv;
                    state.selectedPlacedId = null;
                    drawer.close();
                    const { gridW } = getRoomDimensions(state.editDraft?.shell_style || state.lab?.shell_style || {});
                    state.room?.setWallPreview({
                      wallFace: 'back',
                      wallU: Math.round((gridW * 0.5) * 20) / 20,
                      wallY: 1.95,
                      span: Math.max(0.7, (item.footprint?.[0] || 1) * 0.85),
                      height: 0.82,
                      valid: true
                    });
                    showToast(`Tap any visible wall to hang ${item.name}`);
                  }
                })
              );
            } else {
              actionRow.push(
                el('button', {
                  class: 'btn primary',
                  text: 'Place',
                  onClick: (e) => {
                    e.stopPropagation();
                    state.selectedInvToPlace = inv;
                    state.selectedPlacedId = null;
                    drawer.close();
                    showToast(
                      SURFACE_ONLY_ITEMS.has(item.item_id)
                        ? `Tap a bench, shelf, fume hood, or window sill for ${item.name}`
                        : `Tap a floor tile for ${item.name}`
                    );
                  }
                })
              );
            }
            grid.appendChild(
              el('div', {
                class: `card ${pvInv?.id === inv.id ? 'selected' : ''}`,
                style: 'cursor:pointer;',
                onClick: () => { previewInvId = inv.id; render(); }
              }, [
                el('div', { class: 'item-thumb-wrap' }, [
                  el('img', {
                    class: 'item-thumb',
                    src: getItemThumbUrl(item, inv.variant_id),
                    alt: item.name
                  })
                ]),
                el('strong', { text: item.name }),
                ...actionRow
              ])
            );
          }
          body.appendChild(grid);
        }
      } else if (tab === 'placed') {
        const pvP = state.editDraft.placements.find((x) => x.id === previewInvId) || state.editDraft.placements[0];
        const pvItem = pvP ? state.catalogById.get(pvP.item_id) : null;
        const pvVar = pvItem?.variants.find((x) => x.variant_id === pvP?.variant_id) || pvItem?.variants[0];
        if (pvItem && pvItem.glbUrl) {
          const pvCanvas = el('canvas', { class: 'shop-preview-canvas' });
          body.appendChild(
            el('div', { class: 'shop-preview-box' }, [
              pvCanvas,
              el('div', { class: 'shop-preview-meta' }, [
                el('strong', { text: pvItem.name }),
                el('span', { class: 'badge', text: 'Drag to rotate' })
              ])
            ])
          );
          requestAnimationFrame(() => {
            if (!pvCanvas.isConnected) return;
            avatarPreviewStage = new ShopPreviewStage(pvCanvas);
            avatarPreviewStage.showItem(pvItem, pvVar);
          });
        }
        const grid = el('div', { class: 'grid-cards' });
        const curShellPlaced = state.editDraft.shell_style || {};
        const propPosesMap = curShellPlaced.propPoses && typeof curShellPlaced.propPoses === 'object' ? curShellPlaced.propPoses : {};
        const movableProps = (state.room?.getMovableShellPropsForActiveStyle?.() || []).filter((p) => p.isDirectRug);
        const activeStyleMeta = STARTER_LABS_BY_ID.get(curShellPlaced.starterStyle || 'classic');
        const rugFinPlaced = resolveRugFinish(curShellPlaced);

        for (const prop of movableProps) {
          const savedPose = propPosesMap[prop.id] || (prop.id === 'rug' ? curShellPlaced.rugPose : null);
          const isRug = prop.id === 'rug';
          grid.appendChild(
            el('div', { class: `card ${state.selectedShellObject === prop.id ? 'selected' : ''}` }, [
              isRug
                ? el('div', { class: 'item-thumb-wrap', style: `background:radial-gradient(circle, ${rugFinPlaced.hex} 0%, #eae3d5 72%);border-radius:12px;` }, [
                    svgIcon('decor', 26)
                  ])
                : el('div', { class: 'item-thumb-wrap' }, [
                    el('img', {
                      class: 'item-thumb',
                      src: activeStyleMeta?.previewUrl || '/assets/previews/lab_classic.png',
                      alt: prop.label,
                      style: 'object-fit:cover;border-radius:10px;width:100%;height:100%;'
                    })
                  ]),
              el('strong', { class: 'card-title', text: prop.label }),
              el('span', { class: 'muted', text: savedPose ? 'Custom position' : 'Default lab prop' }),
              el('div', { class: 'row', style: 'gap:6px;width:100%;' }, [
                el('button', {
                  class: 'btn move-prominent',
                  style: 'flex:1;min-height:38px;padding:6px 10px;font-size:12.5px;',
                  onClick: (e) => {
                    e.stopPropagation();
                    state.selectedShellObject = prop.id;
                    state.selectedPlacedId = null;
                    state.selectedInvToPlace = null;
                    state.placeRotation = savedPose?.rotation || 0;
                    state.room.setSelectedTile(null);
                    drawer.close();
                    syncSelectionIndicator();
                    updateHud();
                    showToast(`Selected ${prop.label} — tap anywhere on the floor to move, or Rotate!`);
                  }
                }, [svgIcon('move', 14), ' Move']),
                savedPose
                  ? el('button', {
                      class: 'btn',
                      style: 'min-height:38px;padding:6px 10px;font-size:12.5px;',
                      text: 'Reset',
                      onClick: async (e) => {
                        e.stopPropagation();
                        pushUndo();
                        const nextPoses = { ...propPosesMap };
                        delete nextPoses[prop.id];
                        state.editDraft.shell_style = {
                          ...curShellPlaced,
                          propPoses: nextPoses,
                          ...(isRug ? { rugPose: null } : {})
                        };
                        state.selectedShellObject = null;
                        await refreshScene();
                        await autoSaveEditDraft(`Reset ${prop.label}`);
                        render();
                      }
                    })
                  : null
              ])
            ])
          );
        }
        const unlockedFinishes = (state.editDraft.shell_style?.unlockedFinishes || [])
          .map((fid) => SHOP_SPECIAL_FINISHES_BY_ID.get(fid))
          .filter(Boolean);
        for (const p of state.editDraft.placements) {
          const item = state.catalogById.get(p.item_id);
          const locText = p.layer === 'wall' ? 'Wall-mounted' : p.layer === 'surface' ? 'Tabletop' : '';
          const finishRow = unlockedFinishes.length > 0
            ? el('div', { class: 'swatches', style: 'margin-top:2px;' }, [
                el('button', {
                  class: `swatch ${!p.customFinish ? 'active' : ''}`,
                  style: 'background:#E5DEC9;',
                  title: 'Default Variant',
                  onClick: async (e) => {
                    e.stopPropagation();
                    pushUndo();
                    delete p.customFinish;
                    await refreshScene();
                    await autoSaveEditDraft(`Restored default finish on ${item?.name || p.item_id}`);
                    render();
                  }
                }),
                ...unlockedFinishes.map((fin) =>
                  el('button', {
                    class: `swatch ${p.customFinish === fin.id ? 'active' : ''}`,
                    style: `background:linear-gradient(135deg, ${fin.color} 0%, ${fin.accent} 100%);`,
                    title: `Apply ${fin.name}`,
                    onClick: async (e) => {
                      e.stopPropagation();
                      pushUndo();
                      p.customFinish = fin.id;
                      await refreshScene();
                      await autoSaveEditDraft(`Applied ${fin.name} to ${item?.name || p.item_id}`);
                      render();
                    }
                  })
                )
              ])
            : null;
          grid.appendChild(
            el('div', {
              class: `card ${pvP?.id === p.id ? 'selected' : ''}`,
              style: 'cursor:pointer;',
              onClick: () => { previewInvId = p.id; render(); }
            }, [
              el('div', { class: 'item-thumb-wrap' }, [
                el('img', {
                  class: 'item-thumb',
                  src: getItemThumbUrl(item, p.variant_id),
                  alt: item?.name || p.item_id
                })
              ]),
              el('strong', { text: item?.name || p.item_id }),
              el('span', { class: 'muted', text: locText }),
              finishRow,
              el('button', {
                class: 'btn move-prominent',
                onClick: (e) => {
                  e.stopPropagation();
                  state.selectedPlacedId = p.id;
                  state.selectedInvToPlace = null;
                  state.selectedShellObject = null;
                  state.placeRotation = p.rotation;
                  if (!p.layer || p.layer === 'floor') {
                    state.room.setSelectedTile(p.x, p.z);
                  }
                  drawer.close();
                  syncSelectionIndicator();
                  updateHud();
                  showToast(`Selected ${item?.name} — tap floor to move, Rotate, or Withdraw`);
                }
              }, [svgIcon('move', 14), ' Select & Move'])
            ])
          );
        }
        body.appendChild(grid);
      } else if (tab === 'theme') {
        const curShell = state.editDraft.shell_style || {
          wallStyle: 'cream_plaster',
          floorStyle: 'warm_oak',
          wallArt: 'periodic_classic',
          rugStyle: 'sage_oval'
        };
        const setShellField = async (key, val) => {
          pushUndo();
          state.editDraft.shell_style = { ...curShell, [key]: val };
          state.editDraft.theme_id = null;
          await refreshScene();
          await autoSaveEditDraft('Updated lab finish');
          render();
        };

        if (state.boot?.me?.role !== 'teacher') {
          body.appendChild(
            el('div', { class: 'card', style: 'background:rgba(210,239,228,0.34);' }, [
              el('div', { class: 'row' }, [
                el('div', {}, [
                  el('strong', { text: 'Lab Architecture & Presets' }),
                  el('div', {
                    class: 'muted',
                    text: `Active: ${STARTER_LABS_BY_ID.get(curShell.starterStyle || 'classic')?.name || 'Classic HKDSE School Lab'}`
                  })
                ]),
                el('button', {
                  class: 'btn primary',
                  text: 'Browse Styles',
                  onClick: () => openStarterStyleModal({ firstTime: false, onApplied: () => openLayoutDrawer() })
                })
              ])
            ])
          );
        } else {
          body.appendChild(
            el('div', { class: 'card', style: 'background:rgba(210,239,228,0.34);' }, [
              el('strong', { text: 'Teacher School Lab · Colour & Palette Only' }),
              el('span', { class: 'muted', text: 'Teacher Lab architecture is fixed; customize wall & floor colours below.' })
            ])
          );
        }

        renderSurfaceFinishControls({
          body,
          curShell,
          presets: ROOM_PRESETS,
          onPatch: async (patch, msg, extra) => {
            pushUndo();
            state.editDraft.shell_style = { ...curShell, ...patch };
            state.editDraft.theme_id = null;
            if (extra?.light) {
              state.manualLightOverride = true;
              state.lightMode = extra.light;
              state.room.applyLightingMode?.(extra.light, false);
              updateHud();
            }
            await refreshScene();
            await autoSaveEditDraft(msg || 'Updated lab finish');
            render();
          }
        });

        body.appendChild(
          el('div', { class: 'shop-upgrade-callout' }, [
            el('div', {}, [
              el('strong', { text: 'Want More Wall & Floor Textures or Colour Packs?' }),
              el('div', { class: 'muted', text: 'Unlock Hex Lab Tiles, Chalkboard Panels, Cedar Shiplap, Epoxy Lab Floor, Chevron Parquet, and 3 curated colour palettes in the Shop.' })
            ]),
            el('button', {
              class: 'btn amber',
              onClick: () => {
                drawer.close();
                openShopDrawer('theme');
              }
            }, [svgIcon('shop', 14), ' Buy in Shop'])
          ])
        );

        const themes = state.inventory.filter((inv) => state.catalogById.get(inv.item_id)?.kind === 'theme');
        if (themes.length > 0) {
          body.appendChild(el('strong', { text: 'Owned Color Themes' }));
          const tGrid = el('div', { class: 'grid-cards' });
          for (const t of themes) {
            const item = state.catalogById.get(t.item_id);
            tGrid.appendChild(
              el('div', { class: `card ${state.editDraft.theme_id === t.id ? 'selected' : ''}` }, [
                el('div', { class: 'item-thumb-wrap' }, [
                  el('img', { class: 'item-thumb', src: getItemThumbUrl(item, t.variant_id), alt: item.name })
                ]),
                el('strong', { text: item.name }),
                el('button', {
                  class: `btn ${state.editDraft.theme_id === t.id ? 'primary' : ''}`,
                  text: state.editDraft.theme_id === t.id ? 'Active' : 'Apply Theme',
                  onClick: async () => {
                    pushUndo();
                    state.editDraft.theme_id = t.id;
                    await refreshScene();
                    await autoSaveEditDraft(`Applied ${item.name}`);
                    render();
                  }
                })
              ])
            );
          }
          body.appendChild(tGrid);
        }
      } else if (tab === 'wear') {
        renderWardrobeEditor({
          body,
          render,
          onStageReady: (stg) => { avatarPreviewStage = stg; }
        });
      }
    }, destroyAvatarPreview);
    const nextBody = drawerRoot.querySelector('.drawer-body');
    if (nextBody && prevScroll > 0) {
      nextBody.scrollTop = prevScroll;
      requestAnimationFrame(() => { if (nextBody.isConnected) nextBody.scrollTop = prevScroll; });
    }
  };
  render();
}

function fmtDuration(sec) {
  if (sec <= 0) return 'Ready!';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function triggerVisitBenchAssist(benchExp) {
  if (!state.visiting || !benchExp) return;
  openBenchAssistDrawer({
    drawer,
    visitId: state.visiting.visitId,
    benchExp,
    hostName: state.visiting.host.display_name,
    isTeacherHost: state.visiting.host.role === 'teacher',
    refreshUser: refreshUserData,
    onAssistDone: async (phase = 'done') => {
      if (!benchExp.assistedByMe) benchExp.assist_count = (benchExp.assist_count || 0) + 1;
      benchExp.myAssistPhase = phase;
      benchExp.assistedByMe = true;
      await refreshScene();
    },
    onBonusGift: openBonusGiftModal,
    showToast,
    onCelebration: triggerCelebration,
    state
  });
}

function openCupboardDrawer({ readOnlyHost = null } = {}) {
  let tab = 'apparatus';
  const apparatusList = readOnlyHost ? (readOnlyHost.apparatus || []) : (state.labState?.apparatus || []);
  const materialsMap = readOnlyHost ? (readOnlyHost.materials || {}) : (state.labState?.materials || {});
  const title = readOnlyHost ? `${readOnlyHost.name}'s Apparatus Cupboard` : 'Apparatus & Chemical Cupboard';

  const render = () => {
    drawer.open(
      'cupboard',
      el('span', { class: 'icon-label' }, [svgIcon('cupboard', 18), title]),
      (body) => {
        body.appendChild(
          el('div', { class: 'tabs' }, [
            el('button', {
              class: `tab-btn ${tab === 'apparatus' ? 'active' : ''}`,
              text: `Apparatus (${apparatusList.length})`,
              onClick: () => { tab = 'apparatus'; render(); }
            }),
            el('button', {
              class: `tab-btn ${tab === 'reagents' ? 'active' : ''}`,
              text: 'Chemicals and Agents',
              onClick: () => { tab = 'reagents'; render(); }
            })
          ])
        );

        if (tab === 'apparatus') {
          if (apparatusList.length === 0) {
            body.appendChild(el('p', { class: 'muted', text: 'No apparatus stored yet.' }));
          } else {
            const grid = el('div', { class: 'grid-cards' });
            for (const app of apparatusList) {
              const cat = state.catalogById.get(app.item_id);
              const badgeText =
                app.state === 'clean' ? 'Clean · Ready'
                  : app.state === 'in_use' ? 'In Use on Bench'
                    : app.state === 'dirty' ? 'Dirty · Wash at Tap'
                      : `Washing · ${fmtDuration(app.washRemainingSec || 0)}`;
              const badgeCls =
                app.state === 'clean' ? 'badge' : 'badge amber';
              grid.appendChild(
                el('div', { class: 'card' }, [
                  cat ? el('div', { class: 'item-thumb-wrap' }, [
                    el('img', { class: 'item-thumb', src: getItemThumbUrl(cat), alt: cat.name })
                  ]) : null,
                  el('strong', { text: cat?.name || app.item_id }),
                  el('span', { class: badgeCls, text: badgeText })
                ])
              );
            }
            body.appendChild(grid);
          }
          if (!readOnlyHost) {
            const dirtyCount = apparatusList.filter((a) => a.state === 'dirty').length;
            body.appendChild(
              el('div', { class: 'row', style: 'margin-top:8px;' }, [
                dirtyCount > 0
                  ? el('button', {
                      class: 'btn primary',
                      text: `Wash ${dirtyCount} Dirty at Tap`,
                      onClick: () => {
                        const tapEntry = state.room?.placedEntries.find((e) => isWashStationItem(e.item?.item_id));
                        if (tapEntry) openTapStation(tapEntry);
                      }
                    })
                  : null,
                el('button', {
                  class: 'btn amber',
                  text: 'Buy More Apparatus',
                  onClick: () => openShopDrawer('furniture')
                }),
                (() => {
                  const cupPlacement = (state.lab?.placements || []).find((p) => p.item_id === 'cupboard');
                  return cupPlacement
                    ? el('button', {
                        class: 'btn',
                        text: 'Move Cupboard',
                        onClick: () => startDirectMovePlacement(cupPlacement.id, 'Apparatus Cupboard')
                      })
                    : null;
                })()
              ])
            );
          }
        } else {
          const grid = el('div', { class: 'grid-cards materials-grid' });
          for (const mat of RAW_MATERIALS) {
            const qty = materialsMap[mat.id] ?? 0;
            grid.appendChild(
              el('div', { class: 'card chem-card' }, [
                el('div', { class: 'item-thumb-wrap' }, [
                  el('img', { class: 'item-thumb', src: makeChemicalPreviewSvg(mat), alt: mat.name })
                ]),
                el('strong', { class: 'chem-card-title', text: mat.name }),
                el('div', { class: 'chem-meta-row' }, [
                  el('span', { class: 'badge', text: mat.formula }),
                  el('span', { class: `badge ${qty > 0 ? '' : 'amber'}`, text: `Stock ×${qty}` })
                ])
              ])
            );
          }
          body.appendChild(grid);
          if (!readOnlyHost) {
            const cupPlacement = (state.lab?.placements || []).find((p) => p.item_id === 'cupboard');
            body.appendChild(
              el('div', { class: 'row', style: 'margin-top:8px;' }, [
                el('button', {
                  class: 'btn amber',
                  text: 'Buy Chemicals and Agents',
                  onClick: () => openShopDrawer('materials')
                }),
                cupPlacement
                  ? el('button', {
                      class: 'btn',
                      text: 'Move Cupboard',
                      onClick: () => startDirectMovePlacement(cupPlacement.id, 'Apparatus Cupboard')
                    })
                  : null
              ])
            );
          }
        }
      }
    );
  };
  render();
}

async function carryDirtyApparatusToSink(appIds = null, sourceBenchEntry = null) {
  if (state.carryingBusy) return;
  const ls = state.labState;
  const tapSpec = ls?.tapSpec || { hours: 6, slots: 2 };
  const dirty = (ls?.apparatus || []).filter((a) => a.state === 'dirty');
  const washing = (ls?.apparatus || []).filter((a) => a.state === 'washing');
  const freeSlots = Math.max(0, tapSpec.slots - washing.length);
  if (dirty.length === 0) {
    showToast('All apparatus are clean!');
    return;
  }
  if (freeSlots <= 0) {
    showToast('All washing tap slots are busy — upgrade your tap in Apparatus → Benches & Taps!');
    return;
  }
  const targetIds = (Array.isArray(appIds) && appIds.length > 0 ? appIds : dirty.map((d) => d.id)).slice(0, freeSlots);
  const tapEntry = state.room?.placedEntries.find((e) => isWashStationItem(e.item?.item_id)) || null;
  const benchEntry = sourceBenchEntry || state.room?.placedEntries.find((e) => e.item?.item_id === 'bench' || e.item?.item_id === 'bench_extra') || null;

  state.carryingBusy = true;
  drawer.close();
  state.room?.cinematic?.reset();
  state.room?.cinematic?.dollyBack();

  try {
    if (benchEntry && state.playerAvatar) {
      const bp = benchEntry.root.position;
      state.playerAvatar.say('Picking up dirty glassware...');
      await state.playerAvatar.walkToWorldPoint(bp.x, bp.z + 0.9, { speed: 2.7, stopDist: 0.78 });
      state.playerAvatar.setCarryingApparatus(true, `Carrying ${targetIds.length} dirty item${targetIds.length > 1 ? 's' : ''} to sink...`);
      await new Promise((r) => setTimeout(r, state.skipMotion ? 80 : 280));
    }
    if (tapEntry && state.playerAvatar) {
      const tp = tapEntry.root.position;
      await state.playerAvatar.walkToWorldPoint(tp.x, tp.z + 0.85, { speed: 2.5, stopDist: 0.78 });
      state.playerAvatar.setCarryingApparatus(false, 'Loading sink to wash!');
    }
    await api.startWashing(targetIds);
    if (tapEntry) state.room?.cinematic?.playWaterRinseFx(tapEntry, 5.5);
    sound.playPop();
    showToast(`Carried & started washing ${targetIds.length} apparatus (${tapSpec.hours}h)!`);
    await refreshUserData();
    await refreshScene();
    if (tapEntry) openTapStation(tapEntry);
  } catch (err) {
    state.playerAvatar?.setCarryingApparatus(false);
    showToast(err.message);
  } finally {
    state.carryingBusy = false;
  }
}

function openBenchExperimentDrawer(benchInvId, initialSlot = 0) {
  const cinematic = state.room?.cinematic;
  const benchEntry = state.room?.placedEntries.find((e) => e.placement?.id === benchInvId) || null;
  const slotCount = getBenchSlotCount(benchEntry?.item) || 1;
  let activeSlot = Math.max(0, Math.min(slotCount - 1, Number(initialSlot || 0)));
  let activeTier = 'simple';
  let selectedExpId = null;
  let setupPreviewStage = null;

  const openSpeedupModal = (runningExp) => {
    const cards = [
      { id: 'skill_fast_2h', label: 'Speed Catalyst (+2h)', hours: 2 },
      { id: 'skill_fast_5h', label: 'Turbo Catalyst (+5h)', hours: 5 },
      { id: 'skill_fast_10h', label: 'Super Catalyst (+10h)', hours: 10 }
    ];
    const close = () => ov.remove();
    const ov = el('div', { class: 'daily-gift-overlay', onClick: close }, [
      el('div', { class: 'daily-gift-card', style: 'width:min(380px,94vw);align-items:stretch;', onClick: (e) => e.stopPropagation() }, [
        el('div', { class: 'row' }, [
          el('strong', { class: 'icon-label' }, [svgIcon('zap', 16), ' Use Speed-Up Skill Card']),
          el('button', { class: 'btn', style: 'min-height:30px;padding:2px 10px;', text: 'Close', onClick: close })
        ]),
        ...cards.map((c) => {
          const count = state.inventory.filter((i) => i.item_id === c.id).length;
          return el('div', { class: 'row', style: 'padding:8px 10px;border-radius:12px;border:1px solid var(--border);background:#fff;' }, [
            el('div', {}, [
              el('strong', { text: c.label, style: 'font-size:13px;' }),
              el('div', { class: 'muted', style: 'font-size:11.5px;', text: `Owned: ${count}` })
            ]),
            count > 0
              ? el('button', {
                  class: 'btn primary',
                  style: 'min-height:32px;padding:4px 12px;font-size:12px;',
                  text: `Use (-${c.hours}h)`,
                  onClick: async () => {
                    try {
                      const res = await api.speedupExperiment(runningExp.id, c.id);
                      sound.playLevelUp();
                      close();
                      showToast(res.isReady ? 'Experiment finished! Ready to collect!' : `Sped up by ${c.hours}h!`);
                      await refreshUserData();
                      render();
                    } catch (err) {
                      showToast(err.message);
                    }
                  }
                })
              : el('button', {
                  class: 'btn',
                  style: 'min-height:32px;padding:4px 10px;font-size:12px;',
                  text: 'Buy in Shop',
                  onClick: () => {
                    close();
                    openShopDrawer('skills');
                  }
                })
          ]);
        })
      ])
    ]);
    document.body.appendChild(ov);
  };

  const drawerOpts = {
    wide: true,
    headerExtra: el('div', { class: 'row', style: 'gap:6px;' }, [
      el('button', {
        class: 'btn move-prominent',
        style: 'min-height:34px;padding:4px 12px;font-size:12px;',
        onClick: () => startDirectMovePlacement(benchInvId, 'Lab Bench')
      }, [svgIcon('move', 14), ' Move']),
      el('button', {
        class: 'tab-btn active',
        style: 'min-height:34px;padding:4px 10px;font-size:12px;',
        title: 'Use a Speed-Up Skill Card (+2h / +5h / +10h)',
        onClick: () => {
          const runningExp = (state.labState?.experiments || []).find((e) => e.bench_inv_id === benchInvId && Number(e.slot_idx || 0) === activeSlot) || null;
          if (!runningExp) {
            showToast('Start an experiment first to use a Skill Card');
            return;
          }
          if (runningExp.isReady) {
            showToast('Experiment is already ready to collect!');
            return;
          }
          openSpeedupModal(runningExp);
        }
      }, [svgIcon('zap', 14), ' Fast'])
    ]),
    onExit: () => {
      if (setupPreviewStage) {
        setupPreviewStage.destroy();
        setupPreviewStage = null;
      }
      cinematic?.reset();
      cinematic?.dollyBack();
    }
  };

  const render = () => {
    const me = state.boot.me;
    const ls = state.labState;
    const allExpsRunning = ls?.experiments || [];
    const runningExp = allExpsRunning.find((e) => e.bench_inv_id === benchInvId && Number(e.slot_idx || 0) === activeSlot) || null;
    const apparatusList = ls?.apparatus || [];
    const materialsMap = ls?.materials || {};

    if (setupPreviewStage) {
      setupPreviewStage.destroy();
      setupPreviewStage = null;
    }

    drawer.open(
      'bench_exp',
      runningExp ? `Active Setup · ${runningExp.name}` : 'Experiment Setup Studio',
      (body) => {
        if (slotCount >= 2) {
          body.appendChild(
            el('div', { class: 'tabs', style: 'margin-bottom:8px;' }, [0, 1].map((sIdx) => {
              const sExp = allExpsRunning.find((e) => e.bench_inv_id === benchInvId && Number(e.slot_idx || 0) === sIdx);
              return el('button', {
                class: `tab-btn ${activeSlot === sIdx ? 'active' : ''}`,
                text: sExp ? `Slot ${sIdx + 1} · ${sExp.name}` : `Slot ${sIdx + 1} (Idle)`,
                onClick: () => { activeSlot = sIdx; render(); }
              });
            }))
          );
        }
        if (runningExp) {
          const grid = el('div', { class: 'setup-studio-grid' });
          const left = el('div', { class: 'setup-detail-pane' });
          const simCanvas = el('canvas');
          left.appendChild(
            el('div', { class: 'setup-sim-box' }, [
              simCanvas,
              el('div', { class: 'shop-preview-meta' }, [
                el('strong', { text: runningExp.name }),
                el('span', { class: `badge tier-badge-${runningExp.tier}`, text: runningExp.tier.toUpperCase() })
              ])
            ])
          );
          requestAnimationFrame(() => {
            if (!simCanvas.isConnected) return;
            setupPreviewStage = new ShopPreviewStage(simCanvas);
            setupPreviewStage.showExperimentSim(runningExp.exp_id);
          });
          left.appendChild(el('div', { class: 'muted', style: 'font-size:12.5px;', text: runningExp.equation }));

          const right = el('div', { class: 'setup-detail-pane' }, [
            el('div', { class: 'row' }, [
              el('span', { class: 'badge amber', text: runningExp.isReady ? 'Ready to Collect!' : `${fmtDuration(runningExp.remainingSec)} left` }),
              el('span', { class: 'badge', text: `Bench #${benchInvId}` })
            ]),
            el('div', { class: 'stat-summary-grid' }, [
              el('div', { class: 'stat-box' }, [
                el('div', { class: 'stat-num', style: 'display:inline-flex;align-items:center;justify-content:center;gap:4px;' }, [
                  chemCoinIcon(18),
                  String(runningExp.projected_mol)
                ]),
                el('div', { class: 'stat-lbl', text: runningExp.bonusPct > 0 ? `Base ${runningExp.base_mol} (+${runningExp.bonusPct}%)` : '12h Reward' })
              ]),
              el('div', { class: 'stat-box' }, [
                el('div', { class: 'stat-num', text: `${runningExp.projected_exp}` }),
                el('div', { class: 'stat-lbl', text: 'Projected EXP' })
              ]),
              el('div', { class: 'stat-box' }, [
                el('div', { class: 'stat-num', text: String(runningExp.assist_count || 0) }),
                el('div', { class: 'stat-lbl', text: `Assists (+${runningExp.bonusPct}%)` })
              ])
            ]),
            el('div', { class: 'card' }, [
              (runningExp.assisters || []).length > 0
                ? el('div', { style: 'font-size:13px;' }, [
                    el('strong', { text: 'Assisted by: ' }),
                    runningExp.assisters.map((a) => a.display_name).join(', ')
                  ])
                : el('div', {
                    class: 'muted',
                    style: 'font-size:12.5px;',
                    text: 'Invite classmates to visit & assist this setup for +20% bonus CHEM coins & EXP each (up to +100%)!'
                  })
            ])
          ]);

          const actions = el('div', { class: 'tap-station-actions' });
          if (runningExp.isReady) {
            actions.appendChild(
              el('button', {
                class: 'btn primary',
                onClick: async () => {
                  try {
                    const res = await api.collectExperiment(runningExp.id);
                    sound.playLevelUp();
                    triggerCelebration('#FFD464');
                    if (res.dirtyCount > 0) {
                      state.carryingDirtyPending = true;
                      state.playerAvatar?.setCarryingApparatus(true, 'Walk to Sink & tap to wash!');
                    }
                    showToast(`Collected +${res.mol} CHEM coins & +${res.exp} EXP${res.bonusPct > 0 ? ` (+${res.bonusPct}% assist bonus!)` : ''}!${res.dirtyCount > 0 ? ' Walk to the Sink and tap it to wash!' : ''}`);
                    await refreshUserData();
                    await refreshScene();
                    if (res.dirtyCount > 0) {
                      drawer.close();
                    } else {
                      render();
                    }
                  } catch (err) {
                    showToast(err.message);
                  }
                }
              }, [svgIcon('sparkles', 15), ' Collect +', chemCoinIcon(15), String(runningExp.projected_mol)])
            );
          } else if (ls?.fastForwardEnabled || state.boot?.fastForwardEnabled) {
            actions.appendChild(
              el('button', {
                class: 'btn amber',
                text: 'Fast-Forward 12h (Demo)',
                onClick: async () => {
                  try {
                    await api.devFastForward();
                    showToast('Demo timers fast-forwarded — ready to collect!');
                    await refreshUserData();
                    render();
                  } catch (err) {
                    showToast(err.message);
                  }
                }
              })
            );
          }
          right.appendChild(actions);
          grid.append(left, right);
          body.appendChild(grid);
          return;
        }

        const allExps = state.boot.experiments || EXPERIMENTS;
        const expList = allExps.filter((e) => e.tier === activeTier);
        if (!selectedExpId || !expList.some((e) => e.id === selectedExpId)) {
          selectedExpId = expList[0]?.id || allExps[0]?.id;
        }
        const selectedExp = expList.find((e) => e.id === selectedExpId) || expList[0];

        const dirtyCount = apparatusList.filter((a) => a.state === 'dirty').length;
        if (dirtyCount > 0) {
          body.appendChild(
            el('div', { class: 'card', style: 'background:#fff7ed;border-color:#fdba74;margin-bottom:10px;' }, [
              el('div', { class: 'row' }, [
                el('strong', { text: `${dirtyCount} dirty apparatus sitting on your bench!` }),
                el('button', {
                  class: 'btn amber',
                  text: 'Carry to Sink & Wash',
                  onClick: () => carryDirtyApparatusToSink(null, benchEntry)
                })
              ])
            ])
          );
        }

        const layout = el('div', { class: 'setup-studio-grid' });
        const expHintPill = el('span', { class: 'exp-scroll-hint-pill', style: 'display:none;' }, [
          el('span', { text: 'Scroll' }),
          el('span', { class: 'exp-scroll-hint-arrow', text: '→' })
        ]);
        const leftPane = el('div', { class: 'setup-list-pane' }, [
          el('div', { class: 'row', style: 'justify-content:space-between;align-items:center;gap:6px;' }, [
            el('div', { class: 'tabs' }, [
              ['simple', 'Simple'],
              ['moderate', 'Moderate'],
              ['advanced', 'Advanced']
            ].map(([tId, label]) =>
              el('button', {
                class: `tab-btn ${activeTier === tId ? 'active' : ''}`,
                text: label,
                onClick: () => { activeTier = tId; selectedExpId = null; render(); }
              })
            )),
            expHintPill
          ])
        ]);

        const listCardsWrap = el('div', { class: 'setup-exp-list' });
        for (const exp of expList) {
          const locked = me.level < exp.min_level;
          const allAppOk = exp.apparatus.every((id) => apparatusList.some((a) => a.item_id === id && a.state === 'clean'));
          const allMatOk = Object.entries(exp.materials).every(([id, need]) => (materialsMap[id] ?? 0) >= need);
          const ready = !locked && allAppOk && allMatOk;
          listCardsWrap.appendChild(
            el('button', {
              class: `card setup-exp-card ${selectedExp?.id === exp.id ? 'selected' : ''}`,
              style: 'text-align:left;cursor:pointer;border-width:2px;',
              onClick: () => { selectedExpId = exp.id; render(); }
            }, [
              el('div', { class: 'row' }, [
                el('strong', { text: exp.name }),
                el('span', { class: `badge ${ready ? '' : 'amber'}`, text: locked ? `Lv.${exp.min_level}` : ready ? 'Ready' : 'Short' })
              ]),
              el('span', { class: 'muted', style: 'font-size:12px;display:inline-flex;align-items:center;gap:4px;' }, [
                '+', chemCoinIcon(13), String(exp.rewardMol), ` · +${exp.rewardExp} EXP · 12h`
              ])
            ])
          );
        }
        const scrollLeftBtn = el('button', {
          type: 'button',
          class: 'exp-scroll-arrow left',
          'aria-label': 'Scroll experiments left',
          text: '‹',
          onClick: () => listCardsWrap.scrollBy({ left: -210, behavior: 'smooth' })
        });
        const scrollRightBtn = el('button', {
          type: 'button',
          class: 'exp-scroll-arrow right',
          'aria-label': 'Scroll experiments right',
          text: '›',
          onClick: () => listCardsWrap.scrollBy({ left: 210, behavior: 'smooth' })
        });
        const scrollShell = el('div', { class: 'setup-exp-scroll-shell' }, [
          scrollLeftBtn,
          listCardsWrap,
          scrollRightBtn
        ]);
        const syncExpScrollCue = () => {
          const maxScroll = Math.max(0, listCardsWrap.scrollWidth - listCardsWrap.clientWidth);
          const hasOverflow = maxScroll > 10;
          const canLeft = hasOverflow && listCardsWrap.scrollLeft > 8;
          const canRight = hasOverflow && listCardsWrap.scrollLeft < maxScroll - 8;
          scrollShell.classList.toggle('can-scroll-left', canLeft);
          scrollShell.classList.toggle('can-scroll-right', canRight);
          expHintPill.style.display = canRight ? 'inline-flex' : 'none';
        };
        listCardsWrap.addEventListener('scroll', syncExpScrollCue, { passive: true });
        requestAnimationFrame(syncExpScrollCue);
        leftPane.appendChild(scrollShell);

        const rightPane = el('div', { class: 'setup-detail-pane' });
        if (selectedExp) {
          const locked = me.level < selectedExp.min_level;
          const simCanvas = el('canvas');
          rightPane.appendChild(
            el('div', { class: 'setup-sim-box' }, [
              simCanvas,
              el('div', { class: 'shop-preview-meta' }, [
                el('strong', { text: `${selectedExp.name} — Simple Setup Preview` }),
                el('span', { class: `badge tier-badge-${selectedExp.tier}`, text: 'Live 3D · Drag to rotate' })
              ])
            ])
          );
          requestAnimationFrame(() => {
            if (!simCanvas.isConnected) return;
            setupPreviewStage = new ShopPreviewStage(simCanvas);
            setupPreviewStage.showExperimentSim(selectedExp.id);
          });

          rightPane.appendChild(
            el('div', { class: 'row' }, [
              el('span', { class: 'badge amber', style: 'display:inline-flex;align-items:center;gap:4px;' }, [
                `Lv.${selectedExp.min_level} · +`, chemCoinIcon(13), String(selectedExp.rewardMol), ` · +${selectedExp.rewardExp} EXP · 12h`
              ]),
              el('span', { class: 'muted', style: 'font-size:12.5px;', text: selectedExp.equation })
            ])
          );
          rightPane.appendChild(el('p', { class: 'muted', style: 'margin:0;', text: selectedExp.summary }));

          const appCards = el('div', { class: 'setup-req-grid' });
          let allAppOk = true;
          for (const itemId of selectedExp.apparatus) {
            const cat = state.catalogById.get(itemId);
            const cleanItem = apparatusList.find((a) => a.item_id === itemId && a.state === 'clean');
            const dirtyItem = !cleanItem ? apparatusList.find((a) => a.item_id === itemId && a.state === 'dirty') : null;
            const washItem = !cleanItem && !dirtyItem ? apparatusList.find((a) => a.item_id === itemId && a.state === 'washing') : null;
            const inUseItem = !cleanItem && !dirtyItem && !washItem ? apparatusList.find((a) => a.item_id === itemId && a.state === 'in_use') : null;
            if (!cleanItem) allAppOk = false;
            const statusCls = cleanItem ? 'ok' : dirtyItem ? 'dirty' : 'missing';
            const statusText = cleanItem ? 'Clean · Ready' : dirtyItem ? 'Dirty · Wash!' : washItem ? 'Washing' : inUseItem ? 'In Use' : 'Missing';
            const defaultVarId = cat?.variants?.[0]?.variant_id || '';
            const alreadyClaimedFree = Boolean(cat?.is_free && state.inventory.some((x) => x.item_id === itemId && x.source === 'free'));
            const canClaimFree = Boolean(cat?.is_free && !alreadyClaimedFree && me.free_items_claimed < FREE_CLAIM_LIMIT);
            const appPrice = Number(cat?.price || 0);
            const appLv = Number(cat?.min_level || 1);
            const appLocked = me.level < appLv;
            const appCantAfford = !canClaimFree && me.tokens < appPrice;

            appCards.appendChild(
              el('div', { class: `setup-req-card ${statusCls}` }, [
                el('img', { src: getItemThumbUrl(cat, defaultVarId), alt: cat?.name || itemId }),
                el('strong', { style: 'font-size:12px;', text: cat?.name || itemId }),
                el('span', { class: 'badge', text: statusText }),
                dirtyItem
                  ? el('button', {
                      class: 'tab-btn',
                      style: 'font-size:11px;min-height:26px;padding:2px 8px;',
                      text: 'Carry to Sink',
                      onClick: () => carryDirtyApparatusToSink([dirtyItem.id], benchEntry)
                    })
                  : !cleanItem && !washItem && !inUseItem
                    ? el('button', {
                        class: `btn ${canClaimFree ? 'primary' : 'amber'}`,
                        style: 'font-size:11px;min-height:28px;padding:3px 9px;width:100%;display:inline-flex;align-items:center;justify-content:center;gap:4px;',
                        disabled: appLocked || appCantAfford,
                        onClick: async (ev) => {
                          const btn = ev.currentTarget;
                          btn.classList.add('is-loading');
                          btn.disabled = true;
                          try {
                            if (canClaimFree) {
                              await api.claimFree(itemId, defaultVarId);
                              sound.playPurchase();
                              showToast(`Claimed free ${cat?.name || itemId}!`);
                            } else {
                              await api.purchase(itemId, defaultVarId);
                              sound.playPurchase();
                              showToast(`Purchased ${cat?.name || itemId}!`);
                            }
                            await refreshUserData();
                            render();
                          } catch (err) {
                            btn.classList.remove('is-loading');
                            btn.disabled = false;
                            showToast(err.message);
                          }
                        }
                      }, appLocked
                        ? `Needs Lv.${appLv}`
                        : canClaimFree
                          ? 'Claim Free'
                          : ['Purchase Now · ', chemCoinIcon(12), String(appPrice)])
                    : null
              ])
            );
          }

          const matCards = el('div', { class: 'setup-req-grid' });
          let allMatOk = true;
          for (const [matId, need] of Object.entries(selectedExp.materials)) {
            const matDef = RAW_MATERIALS_BY_ID.get(matId);
            const have = materialsMap[matId] ?? 0;
            const ok = have >= need;
            if (!ok) allMatOk = false;
            const shortQty = Math.max(1, need - have);
            const totalCost = Number(matDef?.price || 0) * shortQty;
            const matLv = Number(matDef?.min_level || 1);
            const matLocked = me.level < matLv;
            const matCantAfford = me.tokens < totalCost;

            matCards.appendChild(
              el('div', { class: `setup-req-card ${ok ? 'ok' : 'missing'}` }, [
                el('img', { src: makeChemicalPreviewSvg(matDef || { color: '#67E8F9' }), alt: matDef?.name || matId }),
                el('strong', { style: 'font-size:12px;', text: matDef?.name || matId }),
                el('span', { class: 'badge', text: `${matDef?.formula || ''} · ${have}/${need}` }),
                !ok
                  ? el('button', {
                      class: 'btn amber',
                      style: 'font-size:11px;min-height:28px;padding:3px 9px;width:100%;display:inline-flex;align-items:center;justify-content:center;gap:4px;',
                      disabled: matLocked || matCantAfford,
                      onClick: async (ev) => {
                        const btn = ev.currentTarget;
                        btn.classList.add('is-loading');
                        btn.disabled = true;
                        try {
                          await api.buyMaterial(matId, shortQty);
                          sound.playPurchase();
                          showToast(`Purchased ${shortQty}× ${matDef?.name || matId}!`);
                          await refreshUserData();
                          render();
                        } catch (err) {
                          btn.classList.remove('is-loading');
                          btn.disabled = false;
                          showToast(err.message);
                        }
                      }
                    }, matLocked
                      ? `Needs Lv.${matLv}`
                      : ['Purchase Now · ', chemCoinIcon(12), String(totalCost)])
                  : null
              ])
            );
          }

          rightPane.appendChild(
            el('div', { class: 'setup-reqs-split' }, [
              el('div', { class: 'setup-reqs-col' }, [
                el('strong', { style: 'font-size:13px;', text: 'Apparatus (reusable · wash after)' }),
                appCards
              ]),
              el('div', { class: 'setup-reqs-col' }, [
                el('strong', { style: 'font-size:13px;', text: 'Chemicals and Agents (consumable)' }),
                matCards
              ])
            ])
          );

          const maxConcurrent = ls?.benchLimits?.maxBenches ?? 1;
          const activeCount = allExpsRunning.length;
          const slotLevelLocked = activeCount >= maxConcurrent;
          const nextTier = EXTRA_BENCH_TIERS.find((t) => t.slot === maxConcurrent + 1);
          const canStart = !locked && !slotLevelLocked && allAppOk && allMatOk;
          if (slotLevelLocked) {
            rightPane.appendChild(
              el('div', { class: 'card', style: 'background:#fffbeb;border-color:#f59e0b;padding:8px 10px;' }, [
                el('strong', { style: 'font-size:12.5px;color:#92400e;', text: `Concurrent Experiment Limit Reached (${activeCount}/${maxConcurrent})` }),
                el('span', { class: 'muted', style: 'font-size:11.5px;', text: `Reach Lv.${nextTier?.min_level || 20} to run more experiments at the same time!` })
              ])
            );
          }
          rightPane.appendChild(
            el('div', { class: 'row', style: 'margin-top:6px;' }, [
              el('button', {
                class: `btn ${canStart ? 'primary' : ''}`,
                style: 'min-width:220px;',
                disabled: !canStart,
                text: slotLevelLocked
                  ? `Reach Lv.${nextTier?.min_level || 20} for More Slots`
                  : locked
                    ? `Requires Lv.${selectedExp.min_level}`
                    : canStart
                      ? `Start 12h Setup · ${selectedExp.name}`
                      : 'Get Missing Apparatus / Chemicals',
                onClick: async () => {
                  try {
                    await api.startExperiment(benchInvId, selectedExp.id, activeSlot);
                    sound.playCorrect(1);
                    triggerCelebration('#38BDF8');
                    showToast(`Started ${selectedExp.name} on your bench! Live 3D simulation running.`);
                    await refreshUserData();
                    await refreshScene();
                    render();
                  } catch (err) {
                    showToast(err.message);
                  }
                }
              })
            ])
          );
        }

        layout.append(leftPane, rightPane);
        body.appendChild(layout);
      },
      () => {
        if (setupPreviewStage) {
          setupPreviewStage.destroy();
          setupPreviewStage = null;
        }
      },
      drawerOpts
    );
  };
  render();
}

async function openTapStation(tapEntry) {
  if (!tapEntry) return;
  const tapItem = tapEntry.item;
  state.room?.cinematic?.dollyToTap(tapEntry);

  const initialDirty = (state.labState?.apparatus || []).filter((a) => a.state === 'dirty');
  if (state.carryingDirtyPending && initialDirty.length > 0) {
    state.carryingDirtyPending = false;
    state.playerAvatar?.setCarryingApparatus(false, 'Loading sink!');
    try {
      const wRes = await api.startWashing(initialDirty.map((d) => d.id));
      state.room?.cinematic?.playWaterRinseFx(tapEntry, 5.5);
      sound.playPop();
      showToast(`Washing ${wRes.activeNow} item(s)${wRes.queued > 0 ? ` + ${wRes.queued} auto-queued` : ''}!`);
      await refreshUserData();
      await refreshScene();
    } catch (err) {
      showToast(err.message);
    }
  }

  const render = () => {
    const ls = state.labState;
    const tapSpec = ls?.tapSpec || { hours: 6, durationSec: 21600, slots: 2, label: tapItem?.name || 'Lab Washing Tap' };
    const apparatus = ls?.apparatus || [];
    const dirty = apparatus.filter((a) => a.state === 'dirty');
    const washing = apparatus.filter((a) => a.state === 'washing');

    if (washing.length > 0) {
      state.room?.cinematic?.playWaterRinseFx(tapEntry, 5.0);
    }

    drawer.open(
      'tap',
      el('span', { class: 'icon-label' }, [svgIcon('droplet', 18), 'Sink Washing Station']),
      (body) => {
        body.appendChild(
          el('div', { class: 'card' }, [
            el('div', { class: 'row' }, [
              el('strong', { text: tapItem?.name || tapSpec.label }),
              el('span', { class: 'badge amber', text: `${tapSpec.hours}h/batch · ${tapSpec.slots} slots · ${washing.length} in sink` })
            ])
          ])
        );

        if (washing.length > 0) {
          body.appendChild(el('strong', { text: 'Washing & Auto-Queue' }));
          washing.forEach((w, idx) => {
            const cat = state.catalogById.get(w.item_id);
            const rem = w.washRemainingSec || 0;
            const isQueued = idx >= tapSpec.slots || rem > tapSpec.durationSec;
            const pct = isQueued ? 8 : Math.max(5, Math.min(100, Math.round((1 - rem / Math.max(1, tapSpec.durationSec)) * 100)));
            body.appendChild(
              el('div', { class: 'card' }, [
                el('div', { class: 'row' }, [
                  el('strong', { text: cat?.name || w.item_id }),
                  el('span', { class: `badge ${isQueued ? '' : 'amber'}`, text: isQueued ? `Queued · ${fmtDuration(rem)}` : fmtDuration(rem) })
                ]),
                el('div', { class: 'wash-bar' }, [
                  el('div', { class: 'wash-bar-fill', style: `width:${pct}%` })
                ])
              ])
            );
          });

          const speedCards = [
            { id: 'skill_fast_2h', label: 'Speed +2h' },
            { id: 'skill_fast_5h', label: 'Turbo +5h' },
            { id: 'skill_fast_10h', label: 'Super +10h' }
          ].filter((sc) => (state.inventory || []).some((inv) => inv.item_id === sc.id));
          if (speedCards.length > 0) {
            body.appendChild(
              el('div', { class: 'row', style: 'gap:6px;flex-wrap:wrap;margin-top:6px;' }, speedCards.map((sc) =>
                el('button', {
                  class: 'btn primary',
                  style: 'min-height:34px;padding:4px 10px;font-size:12px;',
                  text: `⚡ ${sc.label}`,
                  onClick: async () => {
                    try {
                      const r = await api.speedupWashing(sc.id);
                      sound.playCorrect(2);
                      showToast(r.completed > 0 ? `${r.completed} apparatus finished washing!` : 'Washing accelerated!');
                      await refreshUserData();
                      await refreshScene();
                      render();
                    } catch (err) {
                      showToast(err.message);
                    }
                  }
                })
              ))
            );
          }
        }

        body.appendChild(el('strong', { text: `Dirty Apparatus (${dirty.length})` }));
        if (dirty.length === 0) {
          body.appendChild(el('p', { class: 'muted', text: 'All apparatus are clean!' }));
        } else {
          body.appendChild(
            el('button', {
              class: 'btn primary',
              text: `Load All (${dirty.length}) into Sink (${tapSpec.hours}h/batch · excess auto-queues)`,
              onClick: () => carryDirtyApparatusToSink(dirty.map((d) => d.id))
            })
          );
        }

        const actions = el('div', { class: 'tap-station-actions', style: 'margin-top:10px;' }, [
          (washing.length > 0 && (ls?.fastForwardEnabled || state.boot?.fastForwardEnabled))
            ? el('button', {
                class: 'btn amber',
                text: 'Fast-Forward Wash (Demo)',
                onClick: async () => {
                  try {
                    await api.devFastForward();
                    showToast('All washing apparatus are now sparkling clean!');
                    await refreshUserData();
                    render();
                  } catch (err) {
                    showToast(err.message);
                  }
                }
              })
            : null,
          el('button', {
            class: 'btn amber',
            text: 'Upgrade Tap Speed',
            onClick: () => {
              state.room?.cinematic?.dollyBack();
              openShopDrawer('taps');
            }
          }),
          el('button', {
            class: 'btn',
            text: 'Move Tap',
            onClick: async () => {
              state.room?.cinematic?.dollyBack();
              drawer.close();
              await enterEditMode();
              state.selectedPlacedId = tapEntry.placement.id;
              state.selectedInvToPlace = null;
              state.placeRotation = tapEntry.placement.rotation || 0;
              state.room.setSelectedTile(tapEntry.placement.x, tapEntry.placement.z);
              drawer.close();
              updateHud();
              showToast('Tap selected — click anywhere on the floor to move, or Rotate!');
            }
          })
        ]);
        body.appendChild(actions);
      },
      () => {
        state.room?.cinematic?.dollyBack();
      },
      { cinematic: true }
    );
  };
  render();
}

// ---------- Visits & Visitor Log ----------
async function openVisitsDrawer(initialTab = 'peers') {
  let activeTab = initialTab;
  let logLoaded = false;
  let logLoading = false;
  let logError = null;
  let logRows = [];
  let logSummary = null;
  let nextCursor = null;
  let chalLoaded = false;
  let chalLoading = false;
  let chalPending = [];
  let chalDone = [];
  let notesLoaded = false;
  let notesLoading = false;
  let noteRows = [];

  const loadNotes = async () => {
    notesLoading = true;
    render();
    try {
      const res = await api.getMyNotes();
      noteRows = res.notes || [];
      if ((res.unreadCount || 0) > 0) {
        await api.markNotesRead();
        if (state.boot?.me) state.boot.me.unreadNotesCount = 0;
        updateHud();
      }
      notesLoaded = true;
    } catch (err) {
      showToast(err.message);
    } finally {
      notesLoading = false;
      render();
    }
  };

  const loadChallenges = async () => {
    chalLoading = true;
    render();
    try {
      const res = await api.getMyChallenges();
      chalPending = res.pending || [];
      chalDone = res.completed || [];
      if (state.labState) state.labState.pendingChallengesCount = chalPending.length;
      chalLoaded = true;
    } catch (err) {
      showToast(err.message);
    } finally {
      chalLoading = false;
      render();
    }
  };

  const loadLogFirst = async () => {
    logLoading = true;
    logError = null;
    render();
    try {
      const first = await api.getVisitors();
      logRows = [...first.rows];
      logSummary = first.summary || null;
      nextCursor = first.next;
      logLoaded = true;
    } catch (err) {
      logError = err.message;
      showToast(err.message);
    } finally {
      logLoading = false;
      render();
    }
  };

  const render = () => {
    const pCount = state.labState?.pendingChallengesCount || chalPending.length;
    drawer.open('visits', 'Visits & Challenges', (body) => {
      body.appendChild(
        el('div', { class: 'visits-tabs-compact' }, [
          el('button', {
            class: `tab-btn ${activeTab === 'peers' ? 'active' : ''}`,
            text: 'Classmates',
            onClick: () => {
              activeTab = 'peers';
              render();
            }
          }),
          el('button', {
            class: `tab-btn ${activeTab === 'challenges' ? 'active' : ''}`,
            text: pCount > 0 ? `Challenges (${pCount})` : 'Challenges',
            onClick: () => {
              activeTab = 'challenges';
              if (!chalLoaded && !chalLoading) loadChallenges();
              else render();
            }
          }),
          el('button', {
            class: `tab-btn ${activeTab === 'log' ? 'active' : ''}`,
            text: 'Log',
            onClick: () => {
              activeTab = 'log';
              if (!logLoaded && !logLoading) {
                loadLogFirst();
              } else {
                render();
              }
            }
          }),
          el('button', {
            class: `tab-btn ${activeTab === 'notes' ? 'active' : ''}`,
            text: (state.boot.me.unreadNotesCount || 0) > 0 ? `Notes (${state.boot.me.unreadNotesCount})` : 'Notes',
            onClick: () => {
              activeTab = 'notes';
              if (!notesLoaded && !notesLoading) loadNotes();
              else render();
            }
          })
        ])
      );

      if (activeTab === 'notes') {
        if (notesLoading && !notesLoaded) {
          body.appendChild(el('p', { class: 'muted', text: 'Loading lab notes…' }));
          return;
        }
        if (noteRows.length === 0) {
          body.appendChild(el('p', { class: 'muted', text: 'No lab notes yet. When classmates visit your lab, they can leave a note on your guestbook!' }));
          return;
        }
        for (const n of noteRows) {
          body.appendChild(
            el('div', { class: `note-card ${!n.is_read ? 'unread' : ''}` }, [
              el('div', { class: 'row', style: 'justify-content:space-between;' }, [
                el('strong', { text: `${n.author_name}${n.author_role === 'teacher' ? ' (Teacher)' : ''}` }),
                el('button', {
                  class: 'btn',
                  style: 'min-height:28px;padding:2px 8px;font-size:12px;',
                  text: 'Delete',
                  onClick: async () => {
                    try {
                      await api.deleteLabNote(n.id);
                      noteRows = noteRows.filter((x) => x.id !== n.id);
                      render();
                      showToast('Note deleted');
                    } catch (err) {
                      showToast(err.message);
                    }
                  }
                })
              ]),
              el('p', { style: 'margin:0;font-size:13.5px;', text: n.body })
            ])
          );
        }
        return;
      }

      if (activeTab === 'challenges') {
        if (chalLoading && !chalLoaded) {
          body.appendChild(el('p', { class: 'muted', text: 'Loading challenges…' }));
          return;
        }
        if (chalPending.length === 0) {
          body.appendChild(el('p', { class: 'muted', text: 'No pending challenges yet. Visit classmates and send each other chemistry challenges!' }));
        } else {
          body.appendChild(el('strong', { text: `Pending Challenges (${chalPending.length})` }));
          for (const c of chalPending) {
            body.appendChild(
              el('div', { class: 'card' }, [
                el('div', { class: 'row' }, [
                  el('strong', { text: `Challenge from ${c.sender_name}` }),
                  el('span', { class: 'badge amber', text: `${c.unit} · +8 CHEM coins` })
                ]),
                el('button', {
                  class: 'btn primary',
                  text: 'Accept Challenge',
                  onClick: () =>
                    openIncomingChallengeDrawer({
                      drawer,
                      challenge: c,
                      refreshUser: refreshUserData,
                      showToast,
                      onCelebration: triggerCelebration,
                      state,
                      onDone: async () => {
                        await refreshUserData();
                        chalLoaded = false;
                      }
                    })
                })
              ])
            );
          }
        }
        if (chalDone.length > 0) {
          body.appendChild(el('strong', { text: `Completed (${chalDone.length})` }));
          for (const c of chalDone.slice(0, 8)) {
            body.appendChild(
              el('div', { class: 'card' }, [
                el('div', { class: 'row' }, [
                  el('span', { text: `${c.sender_name} · ${c.unit}` }),
                  el('span', { class: 'badge', text: `+${c.coins_awarded} CHEM coins · +${c.exp_awarded} EXP` })
                ])
              ])
            );
          }
        }
        return;
      }

      if (activeTab === 'peers') {
        const members = state.boot.members || [];
        const byId = new Map(members.map((m) => [m.id, m]));
        const energy = state.boot.me.assistEnergy ?? 4;
        const maxEnergy = state.boot.me.assistEnergyMax ?? 4;
        const nextSec = state.boot.me.assistEnergyNextSec ?? 0;
        const refillCost = Math.max(1, Math.min(3, Math.ceil((nextSec || 1800) / 600)));
        const memberAvatarThumb = (member) => {
          const skinId = member?.avatar?.animalSkin || 'human';
          const toneIdx = String(member?.avatar?.animalTone ?? '0');
          const isT = member?.role === 'teacher';
          return el('img', {
            class: `visit-member-thumb ${isT ? 'teacher' : ''}`,
            src: renderAnimal3DThumb(skinId, toneIdx, { isTeacher: isT }),
            alt: member?.display_name || 'Member'
          });
        };
        body.appendChild(
          el('div', { class: 'row', 'data-tour': 'visit-energy-bar', style: 'justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;' }, [
            el('div', { style: 'display:flex;gap:6px;align-items:center;flex-wrap:wrap;' }, [
              el('span', {
                class: 'badge',
                style: 'background:#E0F2FE;color:#0369A1;',
              }, [svgIcon('zap', 13), ` Assist ${energy}/${maxEnergy}${nextSec > 0 ? ` · +1 in ${fmtDuration(nextSec)}` : ' · Full'}`]),
              energy < maxEnergy
                ? el('button', {
                    class: 'btn primary',
                    style: 'min-height:30px;padding:2px 10px;font-size:12px;display:inline-flex;align-items:center;gap:4px;',
                    onClick: async () => {
                      try {
                        const r = await api.refillAssistEnergy();
                        showToast(`+1 Assist Energy (${r.energy}/${r.max}) for ${r.cost} coins`);
                        await refreshUserData();
                        render();
                      } catch (err) {
                        showToast(err.message);
                      }
                    }
                  }, ['Refill +1 (', chemCoinIcon(12), String(refillCost), ')'])
                : null
            ]),
            el('button', {
              class: 'btn',
              style: 'min-height:32px;padding:4px 10px;font-size:12px;',
              text: 'Refresh',
              onClick: async () => {
                try {
                  const res = await api.refreshPeers();
                  state.boot.peers = res.ids;
                  render();
                } catch (err) {
                  showToast(err.message);
                }
              }
            })
          ])
        );

        const teacher = byId.get(state.boot.teacherId);
        if (teacher && teacher.id !== state.boot.me.id) {
          body.appendChild(
            el('div', { class: 'visit-teacher-hero-card', 'data-tour': 'visit-teacher-card' }, [
              el('div', { class: 'row', style: 'justify-content:space-between;align-items:center;gap:10px;' }, [
                el('div', { class: 'visit-member-row', style: 'min-width:0;' }, [
                  memberAvatarThumb(teacher),
                  el('div', { style: 'min-width:0;' }, [
                    el('div', { class: 'row', style: 'gap:6px;align-items:center;flex-wrap:wrap;' }, [
                      el('span', { class: 'visit-faculty-pill' }, [svgIcon('grad', 11), ' Faculty Lab']),
                      el('strong', {
                        style: `font-size:14.5px;${teacher.avatar?.nameColor ? `color:${teacher.avatar.nameColor};` : ''}`,
                        text: teacher.display_name
                      }),
                      el('span', {
                        class: 'visit-lv-pill teacher',
                        text: `Lv.${teacher.level ?? 50}`
                      })
                    ]),
                    el('div', { class: 'muted', style: 'font-size:11.5px;margin-top:2px;', text: 'Assist 1/day · Challenge every 2h' })
                  ])
                ]),
                el('button', {
                  class: 'btn amber',
                  style: 'min-height:36px;padding:6px 14px;font-size:12.5px;font-weight:800;flex-shrink:0;',
                  text: 'Visit Teacher',
                  onClick: () => enterVisit(teacher.id)
                })
              ])
            ])
          );
        }

        const grid = el('div', { class: 'grid-cards' });
        const sortedPeerIds = [...(state.boot.peers || [])].sort((a, b) => {
          const pa = byId.get(a);
          const pb = byId.get(b);
          const tier = (m) => {
            if ((m?.unassistedCount || 0) > 0) return 0;
            if ((m?.activeExpCount || 0) > 0) return 1;
            return 2;
          };
          const ta = tier(pa);
          const tb = tier(pb);
          if (ta !== tb) return ta - tb;
          return (pb?.unassistedCount || 0) - (pa?.unassistedCount || 0);
        });
        for (const pid of sortedPeerIds) {
          const p = byId.get(pid);
          if (!p) continue;
          const hasUnassisted = (p.unassistedCount || 0) > 0;
          const allAssisted = (p.activeExpCount || 0) > 0 && !hasUnassisted;
          grid.appendChild(
            el('div', { class: 'card' }, [
              el('div', { class: 'visit-member-row' }, [
                memberAvatarThumb(p),
                el('div', { class: 'visit-member-info' }, [
                  el('div', { class: 'visit-member-name-row' }, [
                    el('strong', {
                      class: 'visit-member-name',
                      text: p.display_name,
                      style: p.avatar?.nameColor ? `color:${p.avatar.nameColor};` : ''
                    }),
                    el('span', {
                      class: 'visit-lv-pill',
                      text: `Lv.${p.level ?? 1}`
                    })
                  ]),
                  el('span', {
                    class: hasUnassisted ? 'badge visit-badge-needs-assist' : allAssisted ? 'badge green' : 'muted',
                    text: hasUnassisted
                      ? `Need Assistance (${p.unassistedCount})`
                      : allAssisted
                        ? 'Assisted all setup'
                        : 'No Setup'
                  })
                ])
              ]),
              el('button', {
                class: 'btn primary',
                text: 'Visit Lab',
                onClick: () => enterVisit(p.id)
              })
            ])
          );
        }
        body.appendChild(grid);
      } else {
        if (logLoading && !logLoaded) {
          body.appendChild(el('p', { class: 'muted', text: 'Loading visitor log…' }));
          return;
        }
        if (logError && !logLoaded) {
          body.appendChild(el('p', { text: logError }));
          return;
        }
        const sum = logSummary || state.labState?.visitorSummary || state.boot.me.visitorSummary || { totalVisits: 0, todayVisits: 0, totalAssists: 0, activeSetupAssists: 0 };
        body.appendChild(
          el('div', { class: 'stat-summary-grid' }, [
            el('div', { class: 'stat-box' }, [
              el('div', { class: 'stat-num', text: String(sum.totalVisits ?? 0) }),
              el('div', { class: 'stat-lbl', text: 'Total Visitors' })
            ]),
            el('div', { class: 'stat-box' }, [
              el('div', { class: 'stat-num', text: String(sum.todayVisits ?? 0) }),
              el('div', { class: 'stat-lbl', text: 'Visits Today' })
            ]),
            el('div', { class: 'stat-box' }, [
              el('div', { class: 'stat-num', text: String(sum.totalAssists ?? 0) }),
              el('div', { class: 'stat-lbl', text: 'Total Assists' })
            ]),
            el('div', { class: 'stat-box' }, [
              el('div', { class: 'stat-num', text: `+${Math.min(5, sum.activeSetupAssists ?? 0) * 20}%` }),
              el('div', { class: 'stat-lbl', text: 'Active Bonus' })
            ])
          ])
        );
        if (logRows.length === 0) {
          body.appendChild(el('p', { class: 'muted', text: 'No visitors yet. Start a 12h experiment so classmates can visit & assist your bench!' }));
          return;
        }
        for (const r of logRows) {
          const dt = new Date(r.visited_at * 1000).toLocaleString('en-HK', { timeZone: 'Asia/Hong_Kong' });
          body.appendChild(
            el('div', { class: 'card' }, [
              el('div', { class: 'row' }, [
                el('strong', { text: r.display_name }),
                el('span', { class: 'muted', text: dt })
              ]),
              el('div', { class: 'row' }, [
                el('span', { class: 'badge' }, r.liked ? [svgIcon('heart-filled', 13), ' Liked'] : ['Visited']),
                r.assisted_exp_name
                  ? el('span', { class: 'badge amber' }, [svgIcon('sparkles', 13), ` Assisted: ${r.assisted_exp_name} (+20%)`])
                  : r.challenge_done
                    ? el('span', { class: 'badge amber' }, [svgIcon('check', 13), ' Challenge Cleared'])
                    : el('span', { class: 'muted', text: 'No bench assist yet' })
              ])
            ])
          );
        }
        if (nextCursor) {
          body.appendChild(
            el('button', {
              class: 'btn',
              text: 'Load More',
              onClick: async () => {
                try {
                  const more = await api.getVisitors(nextCursor);
                  logRows.push(...more.rows);
                  nextCursor = more.next;
                  render();
                } catch (err) {
                  showToast(err.message);
                }
              }
            })
          );
        }
      }
    });
  };

  if (activeTab === 'log') {
    await loadLogFirst();
  } else if (activeTab === 'challenges') {
    await loadChallenges();
  } else {
    render();
  }
}

async function enterVisit(hostId) {
  try {
    const res = await api.visitHost(hostId);
    state.editMode = false;
    state.room.setEditMode(false);
    state.visiting = {
      visitId: res.id,
      host: res.host,
      lab: res.lab,
      liked: false,
      greetedToday: Boolean(res.greetedToday),
      challengedOwnerToday: Boolean(res.challengedOwnerToday)
    };
    state.needsRespawn = true;
    drawer.close();
    updateHud();
    await refreshScene({ respawn: true });
    sound.playWave();
    state.hostAvatar?.triggerWave();
    state.hostAvatar?.say('Welcome to my lab! Tap me for a challenge!', 4000);
    showToast(`Entered ${res.host.display_name}'s lab — walk around or challenge the host!`);
  } catch (err) {
    showToast(err.message);
  }
}

function openBenchActionPopover(entry) {
  const benchInvId = entry?.placement?.id;
  if (!benchInvId) return;
  document.querySelector('.bench-action-overlay')?.remove();
  const benchName = entry?.item?.name || 'Lab Bench';
  const runningExp = (state.labState?.experiments || []).find((e) => e.bench_inv_id === benchInvId) || null;
  const close = () => ov.remove();

  const ov = el('div', { class: 'bench-action-overlay', onClick: close }, [
    el('div', { class: 'bench-action-card', onClick: (e) => e.stopPropagation() }, [
      el('div', { class: 'bench-action-head' }, [
        el('div', { class: 'bench-action-title-wrap' }, [
          el('strong', { text: benchName }),
          runningExp
            ? el('span', {
                class: `badge ${runningExp.isReady ? 'amber' : ''}`,
                text: runningExp.isReady ? `${runningExp.name} · Ready!` : `${runningExp.name} · ${fmtDuration(runningExp.remainingSec)}`
              })
            : el('span', { class: 'muted', style: 'font-size:12px;', text: 'Idle bench · Ready for setup' })
        ]),
        el('button', {
          type: 'button',
          class: 'icon-btn',
          'aria-label': 'Close',
          onClick: close
        }, [svgIcon('x', 16)])
      ]),
      el('div', { class: 'bench-action-btns' }, [
        el('button', {
          type: 'button',
          class: 'btn primary bench-action-main-btn',
          onClick: () => {
            sound.playClick();
            close();
            openBenchExperimentDrawer(benchInvId);
          }
        }, [
          svgIcon(runningExp?.isReady ? 'sparkles' : 'flask', 17),
          runningExp ? ' Show Experiment' : ' Set Up Experiment'
        ]),
        el('button', {
          type: 'button',
          class: 'btn move-prominent bench-action-move-btn',
          onClick: () => {
            sound.playClick();
            close();
            startDirectMovePlacement(benchInvId, benchName);
          }
        }, [svgIcon('move', 17), ' Move'])
      ])
    ])
  ]);
  document.body.appendChild(ov);
}

function openPowerActionPopover(entry) {
  const invId = entry?.placement?.id;
  if (!invId) return;
  document.querySelector('.bench-action-overlay')?.remove();
  const itemName = entry?.item?.name || 'Electronic Item';
  const itemId = entry?.item?.item_id || '';
  const toySpec = TOY_INTERACTIVE_ITEMS[itemId] || null;
  let isPoweredOn = entry.placement.powerOn !== false;
  const close = () => ov.remove();

  const statusBadge = el('span', {
    class: `badge ${isPoweredOn ? 'amber' : ''}`,
    text: isPoweredOn ? 'Power: ON' : 'Power: OFF'
  });

  const actionBtns = [];
  if (toySpec) {
    actionBtns.push(
      el('button', {
        type: 'button',
        class: 'btn primary bench-action-main-btn',
        onClick: () => {
          triggerToyItemAction(entry);
          close();
        }
      }, [svgIcon('sparkles', 17), ` ${toySpec.label}`])
    );
  }
  actionBtns.push(
    el('button', {
      type: 'button',
      class: `btn ${toySpec ? '' : 'primary bench-action-main-btn'}`,
      onClick: async () => {
        sound.playClick();
        const nextPower = !isPoweredOn;
        isPoweredOn = nextPower;
        state.room?.setPropPowerState(invId, nextPower);
        if (state.lab?.placements) {
          const nextPlacements = structuredClone(state.lab.placements);
          const target = nextPlacements.find((p) => p.id === invId);
          if (target) {
            if (nextPower) delete target.powerOn;
            else target.powerOn = false;
          }
          try {
            const res = await api.saveLab({
              revision: state.lab.revision,
              theme_id: state.lab.theme_id,
              placements: nextPlacements,
              shell_style: state.lab.shell_style || {}
            });
            state.lab.revision = res.revision;
            state.lab.placements = nextPlacements;
          } catch (err) {
            showToast(err.message);
          }
        }
        close();
        showToast(`${itemName} turned ${nextPower ? 'ON' : 'OFF'}`);
      }
    }, [
      svgIcon('zap', 17),
      isPoweredOn ? ' Turn Off' : ' Turn On'
    ]),
    el('button', {
      type: 'button',
      class: 'btn move-prominent bench-action-move-btn',
      onClick: () => {
        sound.playClick();
        close();
        startDirectMovePlacement(invId, itemName);
      }
    }, [svgIcon('move', 17), ' Move'])
  );

  const ov = el('div', { class: 'bench-action-overlay', onClick: close }, [
    el('div', { class: 'bench-action-card', onClick: (e) => e.stopPropagation() }, [
      el('div', { class: 'bench-action-head' }, [
        el('div', { class: 'bench-action-title-wrap' }, [
          el('strong', { text: itemName }),
          statusBadge
        ]),
        el('button', {
          type: 'button',
          class: 'icon-btn',
          'aria-label': 'Close',
          onClick: close
        }, [svgIcon('x', 16)])
      ]),
      el('div', { class: 'bench-action-btns' }, actionBtns)
    ])
  ]);
  document.body.appendChild(ov);
}

const TOY_INTERACTIVE_ITEMS = {
  furn_arcade_basketball: { label: 'Shoot Hoop!', msg: 'Swish! +3 Points!', sfx: () => sound.playArcadeBasketball() },
  furn_claw_machine: { label: 'Play Claw!', msg: 'Grabbing a cute plushie!', sfx: () => sound.playClawMachine() },
  furn_vinyl_turntable: { label: 'Spin Record', msg: 'Playing lo-fi lab beats!', sfx: () => sound.playVinylChime() },
  furn_soda_vending_machine: { label: 'Buy Soda', msg: 'Clink! Ice-cold soda!', sfx: () => sound.playVendingMachine() },
  furn_cinema_projector: { label: 'Toggle Reel', msg: 'Rolling the chemistry reel!', sfx: () => sound.playProjectorClick() },
  furn_gachapon_machine: { label: 'Spin Crank!', msg: 'Pop! A surprise capsule!', sfx: () => sound.playGachapon() },
  furn_espresso_station: { label: 'Brew Espresso', msg: 'Fresh espresso shot ready!', sfx: () => sound.playEspressoSteam() },
  furn_rocket_launch_pad: { label: 'Launch Rocket!', msg: '3..2..1.. Liftoff!', sfx: () => sound.playRocketLaunch() },
  furn_brass_telescope: { label: 'Stargaze', msg: 'Spotted a distant nebula!', sfx: () => sound.playSpaceChime() },
  furn_ufo_abduction_lamp: { label: 'Beam Up!', msg: 'Alien tractor beam engaged!', sfx: () => sound.playUfoWarble() },
  furn_holo_orrery_table: { label: 'Orbit Planets', msg: 'Solar system in motion!', sfx: () => sound.playSpaceChime() },
  furn_upright_piano: { label: 'Play Piano', msg: 'Playing a cheerful melody!', sfx: () => sound.playPianoArpeggio() },
  furn_dj_turntable_booth: { label: 'Drop Beat!', msg: 'DJ remix in the lab!', sfx: () => sound.playDjScratch() },
  furn_retro_pinball: { label: 'Play Pinball!', msg: 'Tilt-free high score!', sfx: () => sound.playPinballBumper() },
  furn_popcorn_cart: { label: 'Pop Corn!', msg: 'Fresh buttery popcorn!', sfx: () => sound.playPopcornPop() },
  furn_alchemy_cauldron: { label: 'Stir Brew!', msg: 'Mystic potion bubbling!', sfx: () => sound.playMagicBubble() },
  furn_robot_helper_bot: { label: 'Beep Boop!', msg: 'Astro Bot ready to assist!', sfx: () => sound.playRobotBeep() }
};

function triggerToyItemAction(entry) {
  const invId = entry?.placement?.id;
  const itemId = entry?.item?.item_id || '';
  const spec = TOY_INTERACTIVE_ITEMS[itemId];
  if (!invId || !spec) return false;
  state.room?.triggerPropToyAction(invId);
  spec.sfx();
  state.playerAvatar?.say(spec.msg);
  showToast(spec.msg);
  return true;
}

function openSimpleMovePopover(entry) {
  const invId = entry?.placement?.id;
  if (!invId) return;
  document.querySelector('.bench-action-overlay')?.remove();
  const itemName = entry?.item?.name || 'Lab Item';
  const itemId = entry?.item?.item_id || '';
  const toySpec = TOY_INTERACTIVE_ITEMS[itemId] || null;
  const close = () => ov.remove();

  const btns = [];
  if (toySpec) {
    btns.push(
      el('button', {
        type: 'button',
        class: 'btn primary bench-action-main-btn',
        onClick: () => {
          triggerToyItemAction(entry);
          close();
        }
      }, [svgIcon('sparkles', 17), ` ${toySpec.label}`])
    );
  }
  btns.push(
    el('button', {
      type: 'button',
      class: 'btn move-prominent bench-action-main-btn',
      onClick: () => {
        sound.playClick();
        close();
        startDirectMovePlacement(invId, itemName);
      }
    }, [svgIcon('move', 17), ' Move']),
    el('button', {
      type: 'button',
      class: 'btn bench-action-move-btn',
      text: 'Cancel',
      onClick: () => {
        sound.playClick();
        close();
      }
    })
  );

  const ov = el('div', { class: 'bench-action-overlay', onClick: close }, [
    el('div', { class: 'bench-action-card', onClick: (e) => e.stopPropagation() }, [
      el('div', { class: 'bench-action-head' }, [
        el('div', { class: 'bench-action-title-wrap' }, [
          el('strong', { text: itemName }),
          el('span', { class: 'muted', style: 'font-size:12px;', text: toySpec ? 'Play or relocate this item' : 'Tap Move to relocate this item' })
        ]),
        el('button', {
          type: 'button',
          class: 'icon-btn',
          'aria-label': 'Close',
          onClick: close
        }, [svgIcon('x', 16)])
      ]),
      el('div', { class: 'bench-action-btns' }, btns)
    ])
  ]);
  document.body.appendChild(ov);
}

function openBenchHub(invId) {
  sound.playClick();
  openBenchExperimentDrawer(invId);
}

// ---------- Daily Check-in, Quests & Teacher Overview ----------

function openImageLightbox(url, caption = '') {
  const overlay = el('div', {
    class: 'mcq-lightbox',
    onClick: () => overlay.remove()
  }, [
    el('div', { class: 'mcq-lightbox-card', onClick: (e) => e.stopPropagation() }, [
      el('div', { class: 'mcq-lightbox-head' }, [
        el('strong', { text: caption || 'Reference Diagram' }),
        el('button', { class: 'btn', style: 'min-height:32px;padding:4px 12px;', text: 'Close', onClick: () => overlay.remove() })
      ]),
      el('img', { class: 'mcq-lightbox-img', src: url, alt: caption || 'Reference diagram' })
    ])
  ]);
  document.body.appendChild(overlay);
}

function makeDailyGiftBoxSvg() {
  const wrap = document.createElement('span');
  wrap.className = 'daily-gift-svg-wrap';
  wrap.innerHTML = `<svg viewBox="0 0 120 120" width="108" height="108" aria-hidden="true">
    <defs>
      <linearGradient id="dgBox" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#2DD4BF"/>
        <stop offset="100%" stop-color="#0D9488"/>
      </linearGradient>
      <linearGradient id="dgLid" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#34D399"/>
        <stop offset="100%" stop-color="#0F766E"/>
      </linearGradient>
      <linearGradient id="dgRib" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#FDE047"/>
        <stop offset="100%" stop-color="#F59E0B"/>
      </linearGradient>
    </defs>
    <ellipse cx="60" cy="108" rx="38" ry="7" fill="rgba(15,23,42,0.14)"/>
    <rect x="24" y="48" width="72" height="54" rx="10" fill="url(#dgBox)"/>
    <rect x="53" y="48" width="14" height="54" fill="url(#dgRib)"/>
    <rect x="18" y="34" width="84" height="20" rx="7" fill="url(#dgLid)"/>
    <rect x="53" y="34" width="14" height="20" fill="url(#dgRib)"/>
    <path d="M60 34 C48 16, 30 22, 40 34 Z" fill="#FBBF24" stroke="#D97706" stroke-width="2"/>
    <path d="M60 34 C72 16, 90 22, 80 34 Z" fill="#FBBF24" stroke="#D97706" stroke-width="2"/>
    <circle cx="60" cy="34" r="6" fill="#F59E0B"/>
    <path d="M22 22 L25 14 L28 22 L36 25 L28 28 L25 36 L22 28 L14 25 Z" fill="#FBBF24"/>
    <circle cx="96" cy="22" r="4.5" fill="#F59E0B"/>
    <circle cx="102" cy="48" r="3" fill="#38BDF8"/>
  </svg>`;
  return wrap;
}

function getTodayHkKey() {
  try {
    return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Hong_Kong' });
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function openDailyGiftModal() {
  const me = state.boot?.me;
  if (!me || me.checkedInToday) return;
  if (document.querySelector('.daily-gift-overlay')) return;

  const todaySlot = Math.max(1, Math.min(5, Number(me.checkinCycleDay || ((Math.max(0, Number(me.streakCount || 0)) % 5) + 1))));
  const close = () => overlay.remove();
  let claiming = false;

  const handleClaim = async () => {
    if (claiming) return;
    claiming = true;
    ctaBtn.disabled = true;
    ctaBtn.textContent = 'Opening…';
    try {
      const res = await api.checkin();
      sound.playGiftOpen(res.giftBox?.rarity === 'limited');
      triggerCelebration(res.giftBox?.rarity === 'limited' ? '#FBBF24' : '#41EECE');
      close();
      await refreshUserData();
      openGiftBoxRevealModal(res);
    } catch (err) {
      claiming = false;
      ctaBtn.disabled = false;
      ctaBtn.textContent = "Open Today's Gift";
      showToast(err.message);
    }
  };

  const heroBtn = el('button', {
    class: 'daily-gift-hero-btn',
    type: 'button',
    title: "Tap to open today's gift",
    onClick: handleClaim
  }, [makeDailyGiftBoxSvg()]);

  const streakStrip = el('div', { class: 'daily-gift-streak-row' }, Array.from({ length: 5 }, (_, i) => {
    const dayNum = i + 1;
    const isPast = dayNum < todaySlot;
    const isToday = dayNum === todaySlot;
    const isDay5 = dayNum === 5;
    return el('div', {
      class: `daily-gift-day ${isPast ? 'done' : ''} ${isToday ? 'today' : ''} ${isDay5 ? 'bonus' : ''}`,
      title: isDay5 ? 'Day 5 Golden Gift Box!' : `Day ${dayNum}`
    }, [
      el('span', { class: 'daily-gift-day-num', text: isDay5 ? 'D5 ★' : `D${dayNum}` }),
      isPast ? svgIcon('check', 14) : svgIcon(isDay5 ? 'sparkles' : 'gift', 14)
    ]);
  }));

  const ctaBtn = el('button', {
    class: 'btn primary daily-gift-cta',
    type: 'button',
    text: "Open Today's Gift",
    onClick: handleClaim
  });

  const overlay = el('div', {
    class: 'daily-gift-overlay',
    onClick: close
  }, [
    el('div', {
      class: 'daily-gift-card',
      onClick: (e) => e.stopPropagation()
    }, [
      el('button', {
        class: 'daily-gift-close',
        type: 'button',
        'aria-label': 'Close',
        onClick: close
      }, [svgIcon('x', 16)]),
      el('div', { class: 'daily-gift-kicker' }, [
        svgIcon('sparkles', 14),
        el('span', { text: todaySlot === 5 ? 'Day 5 · Golden Streak Gift!' : `Day ${todaySlot} of 5 · Daily Gift` })
      ]),
      heroBtn,
      el('div', { class: 'daily-gift-chips' }, [
        el('span', { class: 'badge' }, [chemCoinIcon(14), ' Coins']),
        el('span', { class: 'badge amber' }, [svgIcon('zap', 13), ' +EXP']),
        el('span', { class: 'badge' }, [svgIcon('sparkles', 13), ' 10% Rare'])
      ]),
      streakStrip,
      ctaBtn
    ])
  ]);
  document.body.appendChild(overlay);
}

function maybeAutoPopDailyGift() {
  const me = state.boot?.me;
  if (!me || me.role === 'teacher' || me.must_change || me.checkedInToday) return;
  if (me.onboarding_step !== undefined && me.onboarding_step < 3) return;
  if (state.visiting || state.editMode || drawer.currentName) return;
  const key = `chemlab_gift_prompted_${me.id}_${getTodayHkKey()}`;
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
  } catch {}
  setTimeout(() => {
    if (!state.boot?.me?.checkedInToday && !drawer.currentName && !state.visiting) {
      openDailyGiftModal();
    }
  }, 450);
}

function handleRoyalSkinUnlock(res) {
  const u = res?.royalSkinUnlock || res?.giftBox?.royalSkinUnlock || null;
  if (!u || !u.skinId) return null;
  if (state.boot) {
    if (!Array.isArray(state.boot.royalAnimalSkins)) state.boot.royalAnimalSkins = [];
    if (!state.boot.royalAnimalSkins.includes(u.skinId)) state.boot.royalAnimalSkins.push(u.skinId);
    if (state.boot.me) {
      if (!Array.isArray(state.boot.me.royalAnimalSkins)) state.boot.me.royalAnimalSkins = [];
      if (!state.boot.me.royalAnimalSkins.includes(u.skinId)) state.boot.me.royalAnimalSkins.push(u.skinId);
    }
  }
  return u;
}

function openGiftBoxRevealModal(res) {
  const gb = res?.giftBox || null;
  const royalUnlock = handleRoyalSkinUnlock(res);
  const isLimited = gb?.rarity === 'limited' || Boolean(royalUnlock);
  const itemMeta = gb?.itemId ? state.catalogById.get(gb.itemId) : null;
  const thumbUrl = itemMeta ? getItemThumbUrl(itemMeta, gb.variantId) : null;
  const matParts = Object.entries(res?.materialsGranted || {})
    .map(([id, q]) => `${q}× ${RAW_MATERIALS_BY_ID.get(id)?.name || id}`);

  const close = () => overlay.remove();
  const overlay = el('div', {
    class: 'giftbox-reveal-overlay',
    onClick: close
  }, [
    el('div', {
      class: `giftbox-reveal-card ${isLimited ? 'limited' : ''}`,
      onClick: (e) => e.stopPropagation()
    }, [
      el('div', { class: `giftbox-rarity-pill ${isLimited ? 'limited' : ''}` }, [
        svgIcon(isLimited ? 'sparkles' : 'gift', 14),
        isLimited ? ' Special Limited Edition (10% Drop!)' : ' Daily Check-In Gift Box'
      ]),
      thumbUrl
        ? el('div', { class: 'giftbox-thumb-wrap' }, [
            el('img', { class: 'giftbox-thumb-img', src: thumbUrl, alt: gb?.title || 'Gift item' })
          ])
        : el('div', { class: 'giftbox-icon-wrap' }, [
            gb?.kind === 'coins' ? chemCoinIcon(56) : svgIcon(gb?.kind === 'exp' ? 'zap' : 'gift', 52)
          ]),
      el('h3', { class: 'giftbox-title', text: gb?.title || 'Daily Gift Reward!' }),
      gb?.subtitle ? el('p', { class: 'muted', style: 'margin:0;text-align:center;', text: gb.subtitle }) : null,
      el('div', { class: 'giftbox-streak-summary' }, [
        el('span', { class: 'badge' }, [chemCoinIcon(13), ` +${res?.token || 0} Streak`]),
        el('span', { class: 'badge amber', text: `+${res?.exp || 0} EXP` }),
        res?.gift ? el('span', { class: 'badge', text: '+ Hint Card (Day 7)' }) : null,
        royalUnlock ? el('span', { class: 'badge amber', text: `👑 Royal: ${royalUnlock.skinName} · ${royalUnlock.toneName}` }) : null,
        ...matParts.map((m) => el('span', { class: 'badge', text: m }))
      ]),
      el('button', {
        class: `btn ${isLimited ? 'amber' : 'primary'}`,
        style: 'width:100%;min-height:44px;margin-top:6px;',
        text: isLimited ? 'Awesome! Keep in Lab' : 'Collect Reward',
        onClick: close
      })
    ])
  ]);
  document.body.appendChild(overlay);
}

async function openTeacherQuestionBankDrawer() {
  if (state.boot?.me?.role !== 'teacher') {
    showToast('Teacher account required');
    return;
  }
  let data = null;
  let selectedTopic = '';
  let selectedDifficulty = '';
  let selectedApparatus = '';
  let selectedHintStatus = '';
  let selectedExtStatus = '';
  let filter = 'all_hkdse'; // all_hkdse | 1A | 1B | 2 | concepts
  let query = '';
  let page = 1;
  const PAGE_SIZE = 25;

  const renderLoading = () => {
    drawer.open('qbank', 'Teacher Question & Answer Bank', (body) => {
      body.appendChild(el('p', { class: 'muted', text: 'Loading verified HKDSE & concept questions…' }));
    }, null, { fullscreen: true, questionMode: true, wide: true });
  };

  const render = () => {
    if (!data) {
      renderLoading();
      return;
    }
    const s = data.summary || {};
    const qLower = query.trim().toLowerCase();

    const isConceptOrChallenge = filter === 'concepts' || filter === 'challenges';
    const sectionPool = filter === 'challenges'
      ? (data.challenges || [])
      : filter === 'concepts'
        ? (data.concepts || [])
        : (data.hkdse || []).filter((item) => {
            if (filter === 'all_hkdse') return true;
            if (filter === 'playable') return item.status === 'keyed' || Boolean(item.answer);
            if (filter === 'unkeyed') return item.status === 'unkeyed' || item.status === 'withdrawn';
            return item.source?.paper === filter;
          });

    const topics = new Map();
    if (filter !== 'concepts') {
      for (const { topic } of sectionPool) {
        if (topic) topics.set(topic, (topics.get(topic) || 0) + 1);
      }
    }
    if (!topics.has(selectedTopic)) selectedTopic = '';
    const topicPool = selectedTopic ? sectionPool.filter(item => item.topic === selectedTopic) : sectionPool;
    const levels = ['Basic', 'Moderate', 'Advanced'];
    if (!topics.size) selectedDifficulty = '';
    let pool = selectedDifficulty ? topicPool.filter(item => item.difficulty === selectedDifficulty) : topicPool;
    if (selectedApparatus === 'beaker') pool = pool.filter(item => (item.difficulty || 'Basic') === 'Basic');
    else if (selectedApparatus === 'conical_flask') pool = pool.filter(item => item.difficulty === 'Moderate');
    else if (selectedApparatus === 'volumetric_flask') pool = pool.filter(item => item.difficulty === 'Advanced');
    if (selectedHintStatus === 'has_2') pool = pool.filter(item => (item.hints?.length || 0) >= 2);
    else if (selectedHintStatus === 'missing') pool = pool.filter(item => (item.hints?.length || 0) < 2);
    if (selectedExtStatus === 'has') pool = pool.filter(item => Boolean(item.extension));
    else if (selectedExtStatus === 'missing') pool = pool.filter(item => !item.extension);
    const filtered = qLower
      ? pool.filter((item) => {
          const hay = [
            item.qid,
            item.id,
            item.sourceLabel,
            item.topic,
            item.unit,
            item.stem,
            item.explanation,
            item.context,
            ...(item.statements || []),
            item.assertionReason?.statement1,
            item.assertionReason?.statement2,
            ...Object.values(item.choices || {}),
            ...(item.hints || (item.hint ? [item.hint] : []))
          ].filter(Boolean).join(' ').toLowerCase();
          return hay.includes(qLower);
        })
      : pool;

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (page > totalPages) page = totalPages;
    const startIdx = (page - 1) * PAGE_SIZE;
    const pageItems = filtered.slice(startIdx, startIdx + PAGE_SIZE);

    drawer.open(
      'qbank',
      el('span', { class: 'icon-label' }, [svgIcon('flask', 18), ' Teacher Question & Answer Bank']),
      (body) => {
        const shell = el('div', { class: 'qbank-shell' });
        shell.appendChild(
          el('div', { class: 'row', style: 'flex-wrap:wrap;gap:8px;' }, [
            el('span', { class: 'badge', text: `Total HKDSE: ${s.hkdseTotal || 0}` }),
            el('span', { class: 'badge', text: `Playable: ${s.playableTotal || 0}` }),
            el('span', { class: 'badge', text: `Unkeyed: ${s.unkeyedTotal || 0}` }),
            el('span', { class: 'badge', text: `Paper 1A: ${s.paper1A || 0}` }),
            el('span', { class: 'badge', text: `Paper 1B: ${s.paper1B || 0}` }),
            el('span', { class: 'badge', text: `Paper 2: ${s.paper2 || 0}` }),
            el('span', { class: 'badge amber', text: `Daily & Concept Bank: ${s.conceptTotal || 0}` }),
            el('span', { class: 'badge', text: `Challenges & Basic: ${s.challengeTotal || 0}` })
          ])
        );

        const searchInput = el('input', {
          class: 'input qbank-search',
          type: 'search',
          placeholder: 'Search stem, source (e.g. 2018 1A Q12), unit, hint…',
          value: query
        });
        searchInput.addEventListener('input', (e) => {
          query = e.target.value;
          page = 1;
          render();
          // Restore focus smoothly to the recreated input
          requestAnimationFrame(() => {
            const nextIn = drawerRoot.querySelector('.qbank-search');
            if (nextIn) {
              nextIn.focus();
              nextIn.setSelectionRange(query.length, query.length);
            }
          });
        });

        const filterDefs = [
          ['all_hkdse', `All HKDSE (${s.hkdseTotal || 0})`],
          ['playable', `Playable (${s.playableTotal || 0})`],
          ['1A', `Paper 1A (${s.paper1A || 0})`],
          ['1B', `Paper 1B (${s.paper1B || 0})`],
          ['2', `Paper 2 (${s.paper2 || 0})`],
          ['unkeyed', `Unkeyed / Withdrawn (${(s.unkeyedTotal || 0) + (s.withdrawnTotal || 0)})`],
          ['concepts', `Daily & Concept (${s.conceptTotal || 0})`],
          ['challenges', `Challenges & Basic (${s.challengeTotal || 0})`]
        ];
        shell.appendChild(
          el('div', { class: 'qbank-toolbar' }, [
            el('div', { class: 'qbank-filter-row' }, filterDefs.map(([id, label]) =>
              el('button', {
                class: `tab-btn ${filter === id ? 'active' : ''}`,
                text: label,
                onClick: () => {
                  filter = id;
                  page = 1;
                  render();
                }
              })
            )),
            el('div', { class: 'qbank-select-grid' }, [
              topics.size ? el('select', {
                class: 'input qbank-topic', 'aria-label': 'Main question topic',
                style: 'width:100%',
                onChange: (event) => {
                  selectedTopic = event.target.value;
                  page = 1;
                  render();
                }
              }, [
                el('option', { value: '', text: 'All topics' }),
                ...[...topics.keys()].sort().map(topic => el('option', {
                  value: topic, selected: topic === selectedTopic, text: topic + ' (' + topics.get(topic) + ')'
                }))
              ]) : null,
              topics.size ? el('select', {
                class: 'input qbank-difficulty', 'aria-label': 'Question difficulty',
                style: 'width:100%',
                onChange: (event) => {
                  selectedDifficulty = event.target.value;
                  page = 1;
                  render();
                }
              }, [
                el('option', { value: '', text: 'All levels' }),
                ...levels.map(level => el('option', {
                  value: level, selected: level === selectedDifficulty,
                  text: level + ' (' + topicPool.filter(item => item.difficulty === level).length + ')'
                }))
              ]) : null,
              !isConceptOrChallenge ? el('select', {
                class: 'input', 'aria-label': 'Apparatus difficulty',
                style: 'width:100%',
                onChange: (e) => { selectedApparatus = e.target.value; page = 1; render(); }
              }, [
                el('option', { value: '', text: 'All Apparatus' }),
                el('option', { value: 'beaker', selected: selectedApparatus === 'beaker', text: 'Beaker (Basic)' }),
                el('option', { value: 'conical_flask', selected: selectedApparatus === 'conical_flask', text: 'Conical Flask (Moderate)' }),
                el('option', { value: 'volumetric_flask', selected: selectedApparatus === 'volumetric_flask', text: 'Volumetric Flask (Advanced)' })
              ]) : null,
              !isConceptOrChallenge ? el('select', {
                class: 'input', 'aria-label': 'Hint & follow-up status',
                style: 'width:100%',
                onChange: (e) => {
                  const v = e.target.value;
                  selectedHintStatus = v.startsWith('hint:') ? v.slice(5) : '';
                  selectedExtStatus = v.startsWith('ext:') ? v.slice(4) : '';
                  page = 1;
                  render();
                }
              }, [
                el('option', { value: '', text: 'Hints & Follow-up: All' }),
                el('option', { value: 'hint:has_2', selected: selectedHintStatus === 'has_2', text: 'Has 2 Hints' }),
                el('option', { value: 'ext:has', selected: selectedExtStatus === 'has', text: 'Has Follow-up' })
              ]) : null,
              searchInput
            ])
          ])
        );

        const pagerRow = () =>
          el('div', { class: 'qbank-pager' }, [
            el('span', { class: 'muted', text: `Showing ${filtered.length === 0 ? 0 : startIdx + 1}–${Math.min(startIdx + PAGE_SIZE, filtered.length)} of ${filtered.length}` }),
            el('div', { class: 'row', style: 'gap:8px;' }, [
              el('button', {
                class: 'btn',
                style: 'min-height:34px;padding:4px 12px;',
                disabled: page <= 1,
                text: 'Prev',
                onClick: () => { page -= 1; render(); }
              }),
              el('span', { class: 'badge', text: `Page ${page} / ${totalPages}` }),
              el('button', {
                class: 'btn',
                style: 'min-height:34px;padding:4px 12px;',
                disabled: page >= totalPages,
                text: 'Next',
                onClick: () => { page += 1; render(); }
              })
            ])
          ]);

        shell.appendChild(pagerRow());

        if (pageItems.length === 0) {
          shell.appendChild(el('div', { class: 'card' }, [
            el('p', { class: 'muted', text: 'No questions matched your filter.' })
          ]));
        } else {
          for (let idx = 0; idx < pageItems.length; idx++) {
            const q = pageItems[idx];
            const isConcept = filter === 'concepts';
            const cardChildren = [];

            cardChildren.push(
              el('div', { class: 'mcq-meta-bar' }, [
                el('span', { class: 'badge', text: `#${startIdx + idx + 1}` }),
                isConcept
                  ? el('span', { class: 'mcq-source-pill', text: `${q.unit || 'Concept'} · ${q.pool || 'main'}` })
                  : el('span', { class: 'mcq-source-pill', text: q.sourceLabel || q.paperLabel || q.qid }),
                q.topic ? el('span', { class: 'badge', text: q.topic }) : null,
                q.difficulty ? el('span', { class: 'badge', text: q.difficulty }) : null,
                q.answer
                  ? el('span', { class: 'mcq-verified-pill' }, [svgIcon('check', 13), ` Answer: ${q.answer}`])
                  : el('span', { class: 'badge amber', text: q.status === 'withdrawn' ? 'Withdrawn' : 'Unkeyed (Reference)' }),
                q.reference?.url
                  ? el('button', {
                      class: 'btn',
                      style: 'min-height:28px;padding:2px 10px;font-size:12px;margin-left:auto;',
                      text: q.reference.label || 'Periodic Table',
                      onClick: () => openImageLightbox(q.reference.url, q.reference.label || 'Periodic Table')
                    })
                  : null
              ])
            );

            if (q.context || q.table) {
              const ctx = el('div', { class: 'mcq-context-card' });
              if (q.context) ctx.appendChild(el('p', { class: 'mcq-context-text', text: q.context }));
              if (q.table && Array.isArray(q.table.headers) && Array.isArray(q.table.rows)) {
                ctx.appendChild(
                  el('div', { class: 'mcq-table-wrap' }, [
                    el('table', { class: 'mcq-data-table' }, [
                      el('thead', {}, [el('tr', {}, q.table.headers.map((h) => el('th', { text: String(h) })))]),
                      el('tbody', {}, q.table.rows.map((r) => el('tr', {}, r.map((c) => el('td', { text: String(c) })))))
                    ])
                  ])
                );
              }
              cardChildren.push(ctx);
            }

            const qPages = Array.isArray(q.pages) && q.pages.length > 0
              ? q.pages
              : (Array.isArray(q.figures) ? q.figures.map((url, fIdx) => ({ url, label: `Diagram ${fIdx + 1}` })) : []);
            if (qPages.length > 0) {
              cardChildren.push(
                el('div', { class: 'qbank-fig-strip' }, qPages.map((pg, fIdx) =>
                  el('button', {
                    class: 'qbank-fig-btn',
                    title: 'Click to enlarge diagram',
                    onClick: () => openImageLightbox(pg.url, `${q.sourceLabel || q.qid} · ${pg.label || `Diagram ${fIdx + 1}`}`)
                  }, [
                    el('img', { src: pg.url, alt: pg.label || `Diagram ${fIdx + 1}` })
                  ])
                ))
              );
            }

            cardChildren.push(el('strong', { class: 'mcq-stem-text', text: q.stem }));
            if (filter === 'challenges' && q.explanation) {
              cardChildren.push(el('p', { class: 'muted', style: 'margin:4px 0 0;font-size:12.5px;', text: `Explanation: ${q.explanation}` }));
            }

            if (q.assertionReason) {
              cardChildren.push(
                el('div', { class: 'mcq-ar-grid' }, [
                  el('div', { class: 'mcq-ar-box' }, [
                    el('span', { class: 'mcq-ar-label', text: '1st Statement' }),
                    el('p', { text: q.assertionReason.statement1 })
                  ]),
                  el('div', { class: 'mcq-ar-box' }, [
                    el('span', { class: 'mcq-ar-label', text: '2nd Statement' }),
                    el('p', { text: q.assertionReason.statement2 })
                  ])
                ])
              );
            } else if (Array.isArray(q.statements) && q.statements.length > 0) {
              cardChildren.push(
                el('div', { class: 'mcq-statements-list' }, q.statements.map((st, sIdx) =>
                  el('div', { class: 'mcq-statement-row' }, [
                    el('span', { class: 'mcq-statement-num', text: `(${sIdx + 1})` }),
                    el('span', { text: st })
                  ])
                ))
              );
            }

            if (q.choiceHeading?.url) {
              cardChildren.push(
                el('img', {
                  class: 'mcq-choice-heading-img',
                  src: q.choiceHeading.url,
                  alt: 'Choice column headings'
                })
              );
            }

            const choiceKeys = Object.keys(q.choices || {});
            cardChildren.push(
              el('div', { class: q.choiceHeading ? 'qbank-choices-stack' : 'qbank-choices-grid' }, choiceKeys.map((key) => {
                const isAns = Boolean(q.answer) && key === q.answer;
                const cObj = q.choiceImages?.[key];
                const cFig = cObj?.url || q.choiceFigures?.[key];
                const printedLetter = Boolean(cObj?.printedLetter);
                return el('div', { class: `qbank-choice-row ${isAns ? 'correct' : ''}` }, [
                  printedLetter ? null : el('span', { class: `mcq-choice-pill ${isAns ? 'correct' : ''}`, text: key }),
                  cFig
                    ? el('img', {
                        src: cFig,
                        alt: q.choices[key] || `Choice ${key}`,
                        class: 'qbank-choice-fig',
                        onClick: () => openImageLightbox(cFig, `${q.sourceLabel || q.qid} · Choice ${key}`)
                      })
                    : el('span', { class: 'mcq-choice-text', text: String(q.choices[key] ?? '') }),
                  isAns ? el('span', { class: 'qbank-ans-tag' }, [svgIcon('check', 12), ' Correct']) : null
                ]);
              }))
            );

            const hintsArr = Array.isArray(q.hints) ? q.hints : (q.hint ? [q.hint] : []);
            if (hintsArr.length > 0) {
              cardChildren.push(
                el('div', { class: 'qbank-hints-box' }, [
                  el('strong', { text: `Prepared Hints (${hintsArr.length})` }),
                  ...hintsArr.map((hText, hIdx) =>
                    el('div', { class: 'mcq-hint-item' }, [
                      el('strong', { text: `Hint ${hIdx + 1}: ` }),
                      el('span', { text: String(hText) })
                    ])
                  )
                ])
              );
            }

            if (isConcept && q.concept) {
              cardChildren.push(
                el('div', { class: 'qbank-hints-box', style: 'background:#eff6ff;border-color:#93c5fd;' }, [
                  el('strong', { text: `Concept Check: ${q.concept.stem}` }),
                  el('div', { class: 'muted', text: `Answer: ${q.concept.answer} · ${q.concept.choices?.[q.concept.answer] || ''}` })
                ])
              );
            }
            if (!isConcept && q.extension) {
              cardChildren.push(
                el('div', { class: 'qbank-hints-box', style: 'background:#eff6ff;border-color:#93c5fd;' }, [
                  el('strong', { text: `Follow-up: ${q.extension.stem} (Ans: ${q.extension.answer || '—'})` }),
                  q.extension.reference ? el('div', { class: 'muted', text: `Solution: ${q.extension.reference}` }) : null
                ])
              );
            }
            if (isConcept && q.extension) {
              cardChildren.push(
                el('div', { class: 'qbank-hints-box', style: 'background:#f0fdf4;border-color:#86efac;' }, [
                  el('strong', { text: `Extension Prompt: ${q.extension.stem}` }),
                  Array.isArray(q.extension.keywords)
                    ? el('div', { class: 'muted', text: `Marking keywords: ${q.extension.keywords.join(', ')}` })
                    : null
                ])
              );
            }

            shell.appendChild(el('div', { class: 'qbank-card' }, cardChildren));
          }
        }

        shell.appendChild(pagerRow());
        body.appendChild(shell);
      },
      null,
      { fullscreen: true, questionMode: true, wide: true }
    );
  };

  renderLoading();
  try {
    data = await api.getTeacherQuestionBank();
    render();
  } catch (err) {
    showToast(err.message);
    drawer.close();
  }
}

async function openQuestsDrawer(initialTab = 'quests') {
  const isTeacher = state.boot.me.role === 'teacher';
  let activeTab = initialTab;
  let questsData = null;
  let overviewData = null;

  drawer.open('quests', isTeacher ? 'Daily, Quests & Class Overview' : 'Daily Check-In & Quests', (body) => {
    body.appendChild(el('p', { class: 'muted', text: 'Loading…' }));
  });

  const render = () => {
    const me = state.boot.me;

    drawer.open('quests', isTeacher ? 'Daily, Quests & Class Overview' : 'Daily Check-In & Quests', (body) => {
      if (isTeacher) {
        body.appendChild(
          el('div', { class: 'tabs' }, [
            el('button', {
              class: `tab-btn ${activeTab === 'quests' ? 'active' : ''}`,
              text: 'Daily & Quests',
              onClick: () => {
                activeTab = 'quests';
                render();
              }
            }),
            el('button', {
              class: `tab-btn ${activeTab === 'overview' ? 'active' : ''}`,
              text: 'Class Overview',
              onClick: async () => {
                activeTab = 'overview';
                if (!overviewData) {
                  try {
                    overviewData = await api.getTeacherOverview();
                  } catch (err) {
                    showToast(err.message);
                  }
                }
                render();
              }
            }),
            el('button', {
              class: 'tab-btn',
              onClick: () => openTeacherQuestionBankDrawer()
            }, [svgIcon('flask', 14), ' Question Bank'])
          ])
        );
      }

      if (activeTab === 'overview' && isTeacher) {
        if (!overviewData) {
          body.appendChild(el('p', { class: 'muted', text: 'Loading class overview…' }));
          return;
        }
        const s = overviewData.summary;
        body.appendChild(
          el('div', { class: 'row' }, [
            el('span', { class: 'badge', text: `Students: ${s.totalStudents}` }),
            el('span', { class: 'badge', text: `Checked In Today: ${s.checkedInToday}/${s.totalStudents}` }),
            el('span', { class: 'badge amber', text: `Solved Runs: ${s.totalSolvedRuns}` }),
            el('span', {
              class: 'badge',
              text: `1st-Try Acc: ${s.avgFirstTryAccuracyPct !== null ? `${s.avgFirstTryAccuracyPct}%` : '—'}`
            })
          ])
        );
        const table = el('table', { class: 'overview-table' }, [
          el('thead', {}, [
            el('tr', {}, [
              el('th', { text: 'Student' }),
              el('th', { text: 'Lv' }),
              el('th', { text: 'EXP' }),
              el('th', { text: 'mol' }),
              el('th', { text: 'Check-In' }),
              el('th', { text: 'Solved' }),
              el('th', { text: '1st-Try' })
            ])
          ]),
          el(
            'tbody',
            {},
            overviewData.students.map((st) =>
              el('tr', {}, [
                el('td', { text: `${st.display_name} (${st.username})` }),
                el('td', { text: String(st.level) }),
                el('td', { text: String(st.exp) }),
                el('td', { text: String(st.tokens) }),
                el('td', {}, [
                  st.checkedInToday
                    ? el('span', { class: 'icon-label' }, [svgIcon('check', 14), ` (${st.streak}d)`])
                    : '—'
                ]),
                el('td', { text: String(st.solvedCount) }),
                el('td', {
                  text: st.firstTryTotal > 0 ? `${st.firstTryHits}/${st.firstTryTotal}` : '—'
                })
              ])
            )
          )
        ]);
        body.appendChild(el('div', { class: 'overview-table-wrap' }, [table]));
        return;
      }

      if (me.pendingGoldenGift) {
        body.appendChild(
          el('div', { class: 'card golden-gift-card' }, [
            el('div', { class: 'row', style: 'justify-content:space-between;align-items:center;' }, [
              el('div', {}, [
                el('strong', { text: `Golden Star Gift Box (${me.pendingGoldenGift.day})` }),
                el('div', { class: 'muted', text: `Most-Assisted Reward (${me.pendingGoldenGift.assistCount} assists)` })
              ]),
              el('button', {
                class: 'btn amber',
                text: 'Claim',
                onClick: () => openGoldenGiftModal()
              })
            ])
          ])
        );
      }
      for (const bg of (me.pendingBonusGifts || [])) {
        body.appendChild(
          el('div', { class: 'card', style: 'background:#ECFDF5;border-color:#10B981;' }, [
            el('div', { class: 'row', style: 'justify-content:space-between;align-items:center;' }, [
              el('div', {}, [
                el('strong', { text: `Green Gift Box · ${bg.title}` }),
                el('div', { class: 'muted', text: bg.rewardLabel })
              ]),
              el('button', {
                class: 'btn primary',
                text: 'Claim',
                onClick: () => openBonusGiftModal(bg)
              })
            ])
          ])
        );
      }
      body.appendChild(
        el('div', { class: 'card' }, [
          el('div', { class: 'row' }, [
            el('div', {}, [
              el('strong', { class: 'icon-label' }, [svgIcon('gift', 16), ` Daily Check-In Gift Box (Streak: ${me.streakCount}d)`]),
              el('div', { class: 'muted', text: 'Grants streak CHEM coins, EXP, free reagents, plus a surprise item or +5 EXP/coins — and a 10% chance at a Special Limited-Edition collectible!' })
            ]),
            el('button', {
              class: 'btn primary',
              disabled: me.checkedInToday,
              onClick: async () => {
                try {
                  const res = await api.checkin();
                  sound.playGiftOpen(res.giftBox?.rarity === 'limited');
                  triggerCelebration(res.giftBox?.rarity === 'limited' ? '#FBBF24' : '#41EECE');
                  await refreshUserData();
                  openQuestsDrawer('quests');
                  openGiftBoxRevealModal(res);
                } catch (err) {
                  showToast(err.message);
                }
              }
            }, me.checkedInToday ? [svgIcon('check', 15), ' Claimed Today'] : ['Open Gift Box'])
          ])
        ])
      );

      if (isTeacher) {
        const titleIn = el('input', { class: 'input', placeholder: 'Quest title (e.g. Acids & Bases Week)' });
        const kindSel = el('select', { class: 'select' }, [
          el('option', { value: 'solve', text: 'Questions Solved (solve)' }),
          el('option', { value: 'streak', text: 'Check-In Streak (streak)' }),
          el('option', { value: 'visit', text: 'Host Challenges (visit)' }),
          el('option', { value: 'accuracy', text: 'Unit 1st-Try Accuracy % (accuracy)' })
        ]);
        const unitIn = el('input', { class: 'input', placeholder: 'Unit (required for accuracy, e.g. Acids & Bases)' });
        const targetIn = el('input', { class: 'input', type: 'number', value: '5', placeholder: 'Target' });
        const rewardIn = el('input', { class: 'input', type: 'number', value: '12', placeholder: 'Reward (1-100)' });
        const daysIn = el('input', { class: 'input', type: 'number', value: '7', placeholder: 'Days' });

        body.appendChild(
          el('div', { class: 'card', style: 'background:#fdecd8;' }, [
            el('strong', { class: 'icon-label' }, [svgIcon('grad', 16), ' Teacher: Publish Special Quest']),
            titleIn,
            kindSel,
            unitIn,
            el('div', { class: 'row' }, [targetIn, rewardIn, daysIn]),
            el('button', {
              class: 'btn amber',
              text: 'Publish Quest',
              onClick: async () => {
                try {
                  const nowSec = Math.floor(Date.now() / 1000);
                  const dur = Math.max(1, Number(daysIn.value || 7)) * 86400;
                  await api.createQuest({
                    title: titleIn.value.trim(),
                    kind: kindSel.value,
                    unit: unitIn.value.trim() || null,
                    target: Number(targetIn.value),
                    min_n: kindSel.value === 'accuracy' ? 5 : 1,
                    starts: nowSec,
                    ends: nowSec + dur,
                    claim_until: nowSec + dur + 2 * 86400,
                    reward: Number(rewardIn.value)
                  });
                  showToast('Special quest published');
                  openQuestsDrawer('quests');
                } catch (err) {
                  showToast(err.message);
                }
              }
            })
          ])
        );
      }

      body.appendChild(el('strong', { text: 'Active Quests' }));
      const quests = questsData || [];
      if (quests.length === 0) {
        body.appendChild(el('p', { class: 'muted', text: 'No special quests right now.' }));
      } else {
        for (const q of quests) {
          const progText =
            q.kind === 'accuracy'
              ? `${q.value}/${q.denominator} (target ≥${q.target}%, min ${q.min_n}, claim after end)`
              : `${q.value}/${q.target}`;
          body.appendChild(
            el('div', { class: 'card' }, [
              el('div', { class: 'row' }, [
                el('strong', { text: q.title }),
                el('span', { class: 'badge amber', style: 'display:inline-flex;align-items:center;gap:4px;' }, ['+', chemCoinIcon(13), String(q.reward)])
              ]),
              el('div', { class: 'row' }, [
                el('span', { class: 'muted', text: `Progress: ${progText}` }),
                el('button', {
                  class: 'btn primary',
                  disabled: !q.eligible || q.claimed,
                  onClick: async () => {
                    try {
                      const res = await api.claimQuest(q.id);
                      showToast(`Claimed +${res.token} CHEM coins`);
                      await refreshUserData();
                      openQuestsDrawer('quests');
                    } catch (err) {
                      showToast(err.message);
                    }
                  }
                }, q.claimed ? [svgIcon('check', 15), ' Claimed'] : [q.eligible ? 'Claim' : 'In Progress'])
              ])
            ])
          );
        }
      }
    });
  };

  try {
    const qRes = await api.getQuests();
    questsData = qRes.rows;
    render();
  } catch (err) {
    showToast(err.message);
  }
}

function computeProximityAction() {
  if (!state.boot || state.boot.me?.must_change || state.editMode || drawer.currentName || loginRoot.children.length > 0) {
    return null;
  }
  const pos = state.playerAvatar?.group.position;
  if (!pos) return null;

  if (state.visiting) {
    // Check nearby active experiment bench in visited lab for Assist!
    const vPlacements = state.visiting.lab?.placements || [];
    const vExps = state.visiting.lab?.experiments || [];
    for (const p of vPlacements) {
      if ((p.item_id !== 'bench' && p.item_id !== 'bench_extra') || (p.layer && p.layer !== 'floor')) continue;
      const running = vExps.find((e) => e.bench_inv_id === p.id);
      if (!running) continue;
      const cx = p.x + p.w / 2 - 5;
      const cz = p.z + p.d / 2 - 5;
      if (Math.hypot(pos.x - cx, pos.z - cz) <= 1.75) {
        return {
          key: `assist:${running.id}`,
          icon: 'flask',
          label: state.visiting.host.role === 'teacher'
            ? `Teacher Challenge: ${running.name} (Space)`
            : `Assist ${running.name} (Space)`,
          run: () => triggerVisitBenchAssist(running)
        };
      }
    }
    if (state.hostAvatar) {
      const dist = pos.distanceTo(state.hostAvatar.group.position);
      if (dist <= 1.75) {
        const isTeacherHost = state.visiting.host.role === 'teacher';
        return {
          key: `challenge:${state.visiting.visitId}`,
          icon: 'wave',
          label: isTeacherHost
            ? `Challenge ${state.visiting.host.display_name} (Space)`
            : (state.visiting.challengedOwnerToday
                ? `Cheered ${state.visiting.host.display_name}`
                : `Leave Challenge for ${state.visiting.host.display_name} (Space)`),
          run: async () => {
            state.playerAvatar.triggerWave();
            state.hostAvatar.triggerWave();
            if (isTeacherHost) {
              openVisitChallengeDrawer({
                drawer,
                visitId: state.visiting.visitId,
                hostName: state.visiting.host.display_name,
                refreshUser: refreshUserData,
                showToast,
                onCelebration: triggerCelebration,
                state
              });
            } else if (!state.visiting.challengedOwnerToday) {
              try {
                const res = await api.challengeOwner(state.visiting.visitId);
                state.visiting.challengedOwnerToday = true;
                sound.playPop();
                state.hostAvatar?.say('Challenge accepted! I will try it soon!', 3200);
                showToast(`Left a ${res.unit} challenge for ${res.recipientName}!`);
                updateHud();
              } catch (err) {
                showToast(err.message);
              }
            } else {
              showToast(`Already left a challenge for ${state.visiting.host.display_name} today!`);
            }
          }
        };
      }
    }
    if (pos.x >= 3.35 && pos.z >= 3.35) {
      return {
        key: 'return_home',
        icon: 'door',
        label: 'Return to My Lab (Space)',
        run: async () => {
          state.visiting = null;
          state.needsRespawn = true;
          updateHud();
          await refreshScene({ respawn: true });
        }
      };
    }
    return null;
  }

  // Own lab stations: Bench Experiment, Cupboard, Washing Tap, Basic Practice, Exit Door Visit
  const placements = state.lab?.placements || [];
  let nearestBench = null;
  let nearestDist = Infinity;
  for (const p of placements) {
    if ((p.item_id !== 'bench' && p.item_id !== 'bench_extra') || (p.layer && p.layer !== 'floor')) continue;
    const cx = p.x + p.w / 2 - 5;
    const cz = p.z + p.d / 2 - 5;
    const d = Math.hypot(pos.x - cx, pos.z - cz);
    if (d <= 1.65 && d < nearestDist) {
      nearestDist = d;
      nearestBench = p;
    }
  }
  if (nearestBench) {
    const running = (state.labState?.experiments || []).find((e) => e.bench_inv_id === nearestBench.id);
    return {
      key: `bench:${nearestBench.id}:${running ? (running.isReady ? 'ready' : 'run') : 'idle'}`,
      icon: running?.isReady ? 'sparkles' : 'beaker',
      label: running
        ? running.isReady
          ? `Collect ${running.name} (Space)`
          : `${running.name} · ${fmtDuration(running.remainingSec)} (Space)`
        : 'Set Up Experiment (Space)',
      run: () => openBenchExperimentDrawer(nearestBench.id)
    };
  }

  const cup = placements.find((p) => p.item_id === 'cupboard' && (!p.layer || p.layer === 'floor'));
  if (cup) {
    const cx = cup.x + cup.w / 2 - 5;
    const cz = cup.z + cup.d / 2 - 5;
    if (Math.hypot(pos.x - cx, pos.z - cz) <= 1.65) {
      return {
        key: `cupboard:${cup.id}`,
        icon: 'cupboard',
        label: 'Apparatus Cupboard (Space)',
        run: () => openCupboardDrawer()
      };
    }
  }

  const tap = placements.find((p) => isWashStationItem(p.item_id) && (!p.layer || p.layer === 'floor'));
  if (tap) {
    const cx = tap.x + tap.w / 2 - 5;
    const cz = tap.z + tap.d / 2 - 5;
    if (Math.hypot(pos.x - cx, pos.z - cz) <= 1.45) {
      const dirtyCount = (state.labState?.apparatus || []).filter((a) => a.state === 'dirty').length;
      return {
        key: `tap:${tap.id}:${dirtyCount}`,
        icon: 'droplet',
        label: dirtyCount > 0 ? `Wash ${dirtyCount} Dirty Apparatus (Space)` : 'Washing Tap (Space)',
        run: () => {
          const entry = state.room?.placedEntries.find((e) => e.placement?.id === tap.id);
          if (entry) openTapStation(entry);
        }
      };
    }
  }

  const stool = placements.find((p) => (p.item_id === 'stool' || p.item_id === 'f01') && (!p.layer || p.layer === 'floor'));
  if (stool) {
    const cx = stool.x + stool.w / 2 - 5;
    const cz = stool.z + stool.d / 2 - 5;
    if (Math.hypot(pos.x - cx, pos.z - cz) <= 1.15) {
      return {
        key: `stool:${stool.id}`,
        icon: 'decor',
        label: 'Sit on Bench Stool (Space)',
        run: () => {
          state.playerAvatar?.setSitting(true, [cx, cz], (-stool.rotation * Math.PI) / 180, 0.28);
          state.playerAvatar?.say('Ready for lab notes!');
          sound.playPop();
        }
      };
    }
  }

  if (pos.z <= -3.3 && pos.x >= -1.8 && pos.x <= 1.8) {
    return {
      key: 'study_wall',
      icon: 'flask',
      label: 'Daily Basic Practice (Space)',
      run: () =>
        openBasicPracticeDrawer({
          drawer,
          state,
          refreshUser: refreshUserData,
          showToast,
          onCelebration: triggerCelebration
        })
    };
  }

  if (pos.x >= 3.35 && pos.z >= 3.35) {
    return {
      key: 'exit_visit',
      icon: 'door',
      label: 'Visit Classmates (Space)',
      run: () => openVisitsDrawer('peers')
    };
  }

  return null;
}

function updateProximityPrompt() {
  if (state.visiting) {
    state.activePrompt = null;
    if (state.lastPromptKey !== '') {
      state.lastPromptKey = '';
      proximityRoot.innerHTML = '';
    }
    return;
  }
  const prompt = computeProximityAction();
  state.activePrompt = prompt;
  const nextKey = prompt ? prompt.key : '';
  if (nextKey === state.lastPromptKey) return;
  state.lastPromptKey = nextKey;
  proximityRoot.innerHTML = '';
  if (!prompt) return;
  proximityRoot.appendChild(
    el('button', {
      class: 'proximity-prompt',
      onClick: () => prompt.run()
    }, [prompt.icon ? svgIcon(prompt.icon, 16) : null, prompt.label])
  );
}

// ---------- Init & Animation Loop ----------
async function initSession() {
  const boot = await api.bootstrap();
  state.boot = boot;
  if (boot.me?.must_change) {
    showLoginOverlay('mustChange', boot.me.username);
    return;
  }
  sound.stopTrailerMusic();
  sound.startLabBgm();

  const [catRes, invRes, labRes, labStateRes] = await Promise.all([
    api.getCatalog(),
    api.getInventory(),
    api.getLab(),
    api.getLabState().catch(() => null)
  ]);
  state.catalog = catRes.items;
  state.catalogById = new Map(catRes.items.map((i) => [i.item_id, i]));
  state.inventory = invRes.items;
  state.lab = labRes;
  state.labState = labStateRes;

  if (!state.room) {
    state.room = new LabRoom(canvas, boot.lighting, {
      onViewChanged: (modified) => {
        if (modified !== state.zoomed) {
          state.zoomed = modified;
          updateHud();
        }
      }
    });
    state.qualityPref = state.room.qualityPref;
    state.qualityMode = state.room.qualityMode;
    state.room.cinematic?.setSkipMotion(state.skipMotion);
    await state.room.loadShell();
    state.playerAvatar = new LabAvatar(state.room, { mode: 'player', isHost: false });
    state.room.setActors([state.playerAvatar]);
    state.movement = new MovementController(appEl, {
      onActionPress: () => {
        if (!state.activePrompt) return false;
        state.activePrompt.run();
        return true;
      }
    });

    new RoomInput(state.room, {
      isEditMode: () => state.editMode,
      onZoomFactor: (factor) => {
        const z = state.room.setZoom(state.room.zoom * factor);
        const nextZoomed = Math.abs(z - 1) > 0.04;
        if (nextZoomed !== state.zoomed) {
          state.zoomed = nextZoomed;
          updateHud();
        }
      },
      onActorClick: async (actor) => {
        actor.triggerWave();
        if (state.visiting && actor === state.hostAvatar) {
          state.playerAvatar.triggerWave();
          if (state.visiting.host.role === 'teacher') {
            openVisitChallengeDrawer({
              drawer,
              visitId: state.visiting.visitId,
              hostName: state.visiting.host.display_name,
              refreshUser: refreshUserData,
              showToast,
              onCelebration: triggerCelebration,
              state
            });
          } else if (!state.visiting.challengedOwnerToday) {
            try {
              const res = await api.challengeOwner(state.visiting.visitId);
              state.visiting.challengedOwnerToday = true;
              sound.playPop();
              state.hostAvatar?.say('Challenge accepted! I will try it soon!', 3200);
              showToast(`Left a ${res.unit} challenge for ${res.recipientName}!`);
              updateHud();
            } catch (err) {
              showToast(err.message);
            }
          } else {
            showToast(`Already left a challenge for ${state.visiting.host.display_name} today!`);
          }
        }
      },
      onFurnitureClick: (entry) => {
        const id = entry?.item?.item_id;
        if (!id) return;
        if (isBenchItem(id)) {
          if (state.visiting) {
            const benchExps = (state.visiting.lab?.experiments || []).filter((e) => e.bench_inv_id === entry.placement.id);
            const running = benchExps.find((e) => !e.assistedByMe || e.myAssistPhase === 'extension') || benchExps[0];
            if (running) {
              triggerVisitBenchAssist(running);
            } else {
              showToast(`${state.visiting.host.display_name} hasn't set up an experiment on this bench yet.`);
            }
          } else {
            openBenchActionPopover(entry);
          }
        } else if (id === 'cupboard') {
          if (state.visiting) {
            openCupboardDrawer({
              readOnlyHost: {
                name: state.visiting.host.display_name,
                apparatus: state.visiting.lab?.apparatus || [],
                materials: state.visiting.lab?.materials || {}
              }
            });
          } else {
            openSimpleMovePopover(entry);
          }
        } else if (id === 'titrate') {
          if (state.visiting) {
            if (state.visiting.host.role === 'teacher') {
              openVisitChallengeDrawer({
                drawer,
                visitId: state.visiting.visitId,
                hostName: state.visiting.host.display_name,
                refreshUser: refreshUserData,
                showToast,
                onCelebration: triggerCelebration,
                state
              });
            } else {
              showToast('Tap the bench to assist or use Leave Challenge!');
            }
          } else {
            openSimpleMovePopover(entry);
          }
        } else if (isWashStationItem(id)) {
          if (state.visiting) {
            state.room?.cinematic?.playWaterRinseFx(entry, 2.4);
            sound.playPop();
            state.playerAvatar?.say('Rinsing glassware!');
          } else {
            openTapStation(entry);
          }
        } else if (!state.visiting && POWERABLE_ITEM_SET.has(id)) {
          openPowerActionPopover(entry);
        } else if (state.visiting && TOY_INTERACTIVE_ITEMS[id]) {
          triggerToyItemAction(entry);
        } else if (!state.visiting && entry?.placement?.id) {
          openSimpleMovePopover(entry);
        } else if (isStoolItem(id)) {
          const p = entry.root.position;
          state.playerAvatar?.setSitting(true, [p.x, p.z], entry.root.rotation.y, 0.28);
          state.playerAvatar?.say('Sitting at the bench!');
          sound.playPop();
        } else if (id === 'sofa' || id === 'decor_plush_chair' || id === 'furn_chair_velvet_emerald') {
          const p = entry.root.position;
          const rotY = entry.root.rotation.y;
          const seatOff = 0.08;
          state.playerAvatar?.setSitting(
            true,
            [p.x + Math.sin(rotY) * seatOff, p.z + Math.cos(rotY) * seatOff],
            rotY,
            id === 'sofa' ? 0.22 : 0.28
          );
          state.playerAvatar?.say('Cozy break time!');
          sound.playPop();
        } else if (id === 'lamp' || id === 'f03' || id === 'beakers' || id === 'prism') {
          const on = state.room?.toggleFurnitureLight(entry);
          sound.playClick();
          state.playerAvatar?.say(on ? 'Glow ON' : 'Glow OFF');
        }
      },
      hasActiveSelection: () => Boolean(state.selectedInvToPlace || state.selectedPlacedId || state.selectedShellObject),
      onEditFurnitureClick: (entry) => {
        if (!state.editMode || !entry?.placement) return;
        const p = entry.placement;
        state.selectedPlacedId = p.id;
        state.selectedInvToPlace = null;
        state.selectedShellObject = null;
        state.placeRotation = p.rotation || 0;
        if (!p.layer || p.layer === 'floor') {
          state.room.setSelectedTile(p.x, p.z);
        }
        syncSelectionIndicator();
        updateHud();
        showToast(`Selected ${entry.item?.name || p.item_id} — tap floor to move, Rotate, or Withdraw`);
      },
      onEditShellObjectClick: (propId, label) => {
        if (!state.editMode || !propId) return;
        const curShell = state.editDraft?.shell_style || {};
        const prevPose = curShell.propPoses?.[propId] || (propId === 'rug' ? curShell.rugPose : null);
        state.selectedShellObject = propId;
        state.selectedPlacedId = null;
        state.selectedInvToPlace = null;
        state.placeRotation = prevPose?.rotation || 0;
        state.room.setSelectedTile(null);
        syncSelectionIndicator();
        updateHud();
        showToast(`Selected ${label || propId} — tap floor to move, or Rotate!`);
      },
      onGridHover: async ({ x, z, clientX = null, clientY = null }) => {
        if (!state.editMode) return;
        // Moving an already-placed item or default prop: show a lightweight target ring (no bulky ghost drag)
        if (state.selectedShellObject) {
          state.room.setSelectedTile(x, z);
          state.room.showMoveTargetDot(x, z, true);
          return;
        }
        if (state.selectedPlacedId && !state.selectedInvToPlace) {
          const inv = state.inventory.find((i) => i.id === state.selectedPlacedId);
          if (!inv) return;
          const item = state.catalogById.get(inv.item_id);
          const { candidate, host } = buildPlacementCandidate(inv, item, x, z, state.placeRotation, state.editDraft.placements, clientX, clientY);
          const valid = validateDraftPlacement(state.editDraft.placements, candidate);
          state.room.setSelectedTile(x, z);
          if (candidate.layer === 'wall') {
            state.room.setWallPreview({ ...candidate, span: Math.max(0.7, (item.footprint?.[0] || 1) * 0.85), height: 0.82, valid });
          } else {
            state.room.setWallPreview(null);
            const extra = host ? getSurfaceSlotPreviewExtra(host, candidate.surfaceSlot ?? 0) : { layer: 'floor', surfaceY: 0 };
            state.room.showMoveTargetDot(candidate.x + (candidate.w || 1) / 2, candidate.z + (candidate.d || 1) / 2, valid, candidate.w || 1, candidate.d || 1, candidate.rotation || 0, extra);
          }
          return;
        }
        const inv = state.selectedInvToPlace;
        if (!inv) return;
        const item = state.catalogById.get(inv.item_id);
        const { candidate, host } = buildPlacementCandidate(inv, item, x, z, state.placeRotation, state.editDraft.placements, clientX, clientY);
        const valid = validateDraftPlacement(state.editDraft.placements, candidate);
        state.room.setSelectedTile(x, z);
        if (candidate.layer === 'wall') {
          state.room.clearPreview();
          state.room.setWallPreview({ ...candidate, span: Math.max(0.7, (item.footprint?.[0] || 1) * 0.85), height: 0.82, valid });
          return;
        }
        state.room.setWallPreview(null);
        await state.room.showPreview(
          item,
          inv.variant_id,
          candidate.x,
          candidate.z,
          candidate.rotation,
          candidate.w,
          candidate.d,
          valid,
          host ? getSurfaceSlotPreviewExtra(host, candidate.surfaceSlot ?? 0) : { layer: candidate.layer, surfaceY: 0 }
        );
      },
      onGridTap: async ({ x, z, clientX = null, clientY = null }) => {
        if (!state.editMode) return;
        if (state.selectedShellObject) {
          const propId = state.selectedShellObject;
          const prop = state.room?.getMovableShellProp?.(propId);
          const curShell = state.editDraft.shell_style || {};
          const { gridW, gridD } = getRoomDimensions(curShell);
          const nextPoses = curShell.propPoses && typeof curShell.propPoses === 'object' ? { ...curShell.propPoses } : {};
          const nextPose = {
            x: roundStep(Math.max(0.6, Math.min(gridW - 0.6, x))),
            z: roundStep(Math.max(0.6, Math.min(gridD - 0.6, z))),
            rotation: state.placeRotation
          };
          nextPoses[propId] = nextPose;
          pushUndo();
          state.editDraft.shell_style = {
            ...curShell,
            propPoses: nextPoses,
            ...(propId === 'rug' ? { rugPose: nextPose } : {})
          };
          const snapshotToSave = structuredClone(state.editDraft);
          state.lab.shell_style = structuredClone(snapshotToSave.shell_style);
          state.editMode = false;
          state.editDraft = null;
          state.selectedInvToPlace = null;
          state.selectedPlacedId = null;
          state.selectedShellObject = null;
          state.room.setEditMode(false);
          state.room.setSelectedTile(null);
          state.room.setWallPreview(null);
          updateHud();
          await refreshScene();
          await autoSaveEditDraft(`Moved & saved ${prop?.label || propId}`, snapshotToSave);
          return;
        }
        if (state.selectedInvToPlace || state.selectedPlacedId) {
          const inv = state.selectedInvToPlace ||
            state.inventory.find((i) => i.id === state.selectedPlacedId);
          const item = state.catalogById.get(inv.item_id);
          if (WALL_ONLY_ITEMS.has(item.item_id)) {
            const wallHit = (clientX !== null && clientY !== null) ? state.room?.pickWallPoint?.(clientX, clientY) : null;
            if (!wallHit) {
              showToast('Tap directly on the back, left, or right wall to hang this item');
              return;
            }
          }
          const { candidate } = buildPlacementCandidate(inv, item, x, z, state.placeRotation, state.editDraft.placements, clientX, clientY);
          if (!validateDraftPlacement(state.editDraft.placements, candidate)) {
            if (WALL_ONLY_ITEMS.has(item.item_id)) {
              showToast('Cannot hang here — overlaps another wall item or wall edge');
            } else if (SURFACE_ONLY_ITEMS.has(item.item_id)) {
              showToast('Place glassware & instruments on a bench, shelf, fume hood, or window sill');
            } else if (FLOOR_ONLY_ITEMS.has(item.item_id)) {
              showToast('Chairs & floor furniture must be placed on clear floor');
            } else {
              showToast('Cannot place here — overlaps another item or boundary');
            }
            return;
          }
          pushUndo();
          const idx = state.editDraft.placements.findIndex((p) => p.id === inv.id);
          if (idx >= 0) state.editDraft.placements[idx] = candidate;
          else state.editDraft.placements.push(candidate);
          const snapshotToSave = structuredClone(state.editDraft);
          state.lab.placements = structuredClone(snapshotToSave.placements);
          state.editMode = false;
          state.editDraft = null;
          state.selectedInvToPlace = null;
          state.selectedPlacedId = null;
          state.selectedShellObject = null;
          state.room.setEditMode(false);
          state.room.setSelectedTile(null);
          state.room.setWallPreview(null);
          updateHud();
          await refreshScene();
          await autoSaveEditDraft(`Moved & saved ${item.name}`, snapshotToSave);
          return;
        }
        const hit = state.editDraft.placements.find(
          (p) => (!p.layer || p.layer === 'floor') && pointInsideObb(x, z, getPlacementObb(p), 0.1)
        );
        if (hit) {
          state.selectedPlacedId = hit.id;
          state.placeRotation = hit.rotation;
          state.room.setSelectedTile(hit.x, hit.z);
          updateHud();
          showToast(`Selected ${state.catalogById.get(hit.item_id)?.name}`);
        }
      }
    });

    const resetViewportScroll = () => {
      if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
      state.room?.resize();
    };
    window.addEventListener('resize', resetViewportScroll);
    window.visualViewport?.addEventListener('resize', resetViewportScroll);
    let lastTs = performance.now();
    const remotePeers = new Map();
    let lastPresenceLabId = null;

    if (!window.__chemLabLoopsStarted) {
      window.__chemLabLoopsStarted = true;
      // 2.5s Live Multiplayer Presence Heartbeat
      setInterval(async () => {
        if (!state.boot?.me || state.boot.me.must_change || !state.playerAvatar || !state.room) return;
        const labOwnerId = state.visiting ? state.visiting.host.id : state.boot.me.id;
        if (lastPresenceLabId !== labOwnerId) {
          for (const entry of remotePeers.values()) entry.avatar.destroy();
          remotePeers.clear();
          state.hostLiveTarget = null;
          lastPresenceLabId = labOwnerId;
        }
        try {
          const pos = state.playerAvatar.group.position;
          const yaw = state.playerAvatar.group.rotation.y;
          const res = await api.sendPresenceHeartbeat(labOwnerId, pos.x, pos.z, yaw);
          const visitHostId = state.visiting?.host?.id ?? null;
          const myId = state.boot.me.id;
          const rawPeers = res?.peers || [];
          const hostLivePeer = visitHostId ? rawPeers.find((p) => p.id === visitHostId) : null;
          if (hostLivePeer) {
            state.hostLiveTarget = {
              tx: hostLivePeer.x,
              tz: hostLivePeer.z,
              tyaw: hostLivePeer.yaw || 0,
              liveAt: performance.now()
            };
          } else {
            state.hostLiveTarget = null;
          }
          const peers = rawPeers.filter((p) => p.id !== myId && p.id !== visitHostId);
          const activeIds = new Set(peers.map((p) => p.id));
          for (const [pid, entry] of remotePeers.entries()) {
            if (!activeIds.has(pid)) {
              entry.avatar.destroy();
              remotePeers.delete(pid);
            }
          }
          for (const p of peers) {
            let entry = remotePeers.get(p.id);
            if (!entry) {
              const av = new LabAvatar(state.room, { mode: 'npc', isHost: false });
              await av.load(p.display_name, p.avatar, state.catalogById);
              av.group.position.set(p.x, 0, p.z);
              av.group.rotation.y = p.yaw || 0;
              entry = { avatar: av, tx: p.x, tz: p.z, tyaw: p.yaw || 0 };
              remotePeers.set(p.id, entry);
            } else {
              entry.tx = p.x;
              entry.tz = p.z;
              entry.tyaw = p.yaw || 0;
            }
          }
          state.room.setActors([
            state.playerAvatar,
            state.hostAvatar,
            ...Array.from(remotePeers.values()).map((e) => e.avatar)
          ]);
        } catch {
          // ignore transient network errors
        }
      }, 4000);

      // 2-minute silent background auto-refresh (no screen flash or closing open drawers)
      setInterval(() => {
        if (state.boot?.me && !state.boot.me.must_change && !state.visiting && !state.editMode) {
          refreshUserData().catch(() => {});
        }
      }, 120_000);
    }

    const tick = (ts) => {
      const dt = Math.min(0.1, (ts - lastTs) / 1000);
      lastTs = ts;
      if (state.playerAvatar && state.movement) {
        const mv = state.movement.getVector();
        state.playerAvatar.setMoveInput(mv.x, mv.y);
        state.playerAvatar.update(dt);
      }
      if (state.hostAvatar && state.playerAvatar) {
        if (state.hostLiveTarget && performance.now() - state.hostLiveTarget.liveAt < 10_000) {
          const gp = state.hostAvatar.group.position;
          const dx = state.hostLiveTarget.tx - gp.x;
          const dz = state.hostLiveTarget.tz - gp.z;
          const moving = Math.hypot(dx, dz) > 0.04;
          gp.x += dx * Math.min(1, dt * 6);
          gp.z += dz * Math.min(1, dt * 6);
          state.hostAvatar.group.rotation.y += (state.hostLiveTarget.tyaw - state.hostAvatar.group.rotation.y) * Math.min(1, dt * 6);
          state.hostAvatar.playClip(moving ? 'Walk' : 'Idle');
          state.hostAvatar.setNearbyPlayer(null);
        } else {
          const dist = state.hostAvatar.group.position.distanceTo(state.playerAvatar.group.position);
          state.hostAvatar.setNearbyPlayer(dist <= 1.85 ? state.playerAvatar.group.position : null);
        }
        state.hostAvatar.update(dt);
      }
      for (const entry of remotePeers.values()) {
        const gp = entry.avatar.group.position;
        const dx = entry.tx - gp.x;
        const dz = entry.tz - gp.z;
        const moving = Math.hypot(dx, dz) > 0.04;
        gp.x += dx * Math.min(1, dt * 6);
        gp.z += dz * Math.min(1, dt * 6);
        entry.avatar.group.rotation.y += (entry.tyaw - entry.avatar.group.rotation.y) * Math.min(1, dt * 6);
        entry.avatar.playClip(moving ? 'Walk' : 'Idle');
        entry.avatar.update(dt);
      }
      updateProximityPrompt();
      state.room?.update(dt);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  updateHud();
  await refreshScene({ respawn: state.needsRespawn });
  if (state.boot.me?.onboarding_step !== undefined && state.boot.me.onboarding_step < 3 && !state.visiting && !state.editMode && !drawer.currentName) {
    openOnboardingWizard(state.boot.me.onboarding_step);
  } else if (!state.lab?.shell_style?.styleChosen && !state.visiting && !state.editMode && !drawer.currentName) {
    openStarterStyleModal({ firstTime: true });
  } else {
    maybeAutoPopDailyGift();
  }
}

// Refresh exam countdown & daily state on visibility return and HK midnight
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && state.boot && !state.boot.me?.must_change) {
    refreshUserData().catch(() => {});
  }
});

function scheduleHkMidnightRefresh() {
  const now = new Date();
  const hkTime = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Hong_Kong' }));
  // Target next 06:00:02 HKT daily reset
  const nextReset = new Date(hkTime.getTime());
  nextReset.setHours(6, 0, 2, 0);
  if (nextReset.getTime() <= hkTime.getTime()) {
    nextReset.setDate(nextReset.getDate() + 1);
  }
  const msUntilReset = nextReset.getTime() - hkTime.getTime();
  setTimeout(() => {
    if (state.boot && !state.boot.me?.must_change) {
      refreshUserData().catch(() => {});
    }
    scheduleHkMidnightRefresh();
  }, Math.max(5000, msUntilReset));
}
scheduleHkMidnightRefresh();

// Boot
api
  .bootstrap()
  .then(() => initSession())
  .catch(() => {
    showLoginOverlay('login');
  });
