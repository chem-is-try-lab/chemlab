import './styles.css';
import { api, setCsrfToken } from './api.js';
import { svgIcon } from './icons.js';
import { LabRoom } from './room.js';
import { LabAvatar } from './avatar.js';
import { RoomInput } from './input.js';
import { MovementController } from './joystick.js';
import { DrawerController, el } from './drawer.js';
import { openStudyDrawer, openVisitChallengeDrawer } from './study.js';
import { ShopPreviewStage } from './preview.js';
import { sound } from './sound.js';
import { openVideoTheater } from './videos.js';
import { getPlacementObb, obbBounds, obbIntersects, pointInsideObb } from './pathing.js';
import { STARTER_LABS, STARTER_LABS_BY_ID } from '../../config/starterLabs.js';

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
  visiting: null, // { visitId, host, lab, liked }
  editMode: false,
  editDraft: null, // { theme_id, placements }
  editUndoStack: [],
  selectedInvToPlace: null,
  placeRotation: 0,
  selectedPlacedId: null,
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
  movement: null,
  activePrompt: null,
  lastPromptKey: '',
  needsRespawn: true,
  combo: 0
};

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

const SURFACE_HOST_ITEMS = new Set(['bench', 'titrate', 'f09', 'shelf', 'cabinet', 'sink']);
const SURFACE_HEIGHTS = {
  bench: 0.80,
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
const WALL_STYLE_CHOICES = [
  ['cream_plaster', 'Cream Plaster', '#FAF4E7'],
  ['mint_tile', 'Mint Ceramic', '#D9EFE4'],
  ['vintage_brick', 'Warm Brick', '#DFB89A'],
  ['starry_navy', 'Starry Navy', '#2F3F6B']
];
const FLOOR_STYLE_CHOICES = [
  ['warm_oak', 'Warm Oak', '#D8B382'],
  ['checkered_tile', 'Checkered Tile', '#DCEEE5'],
  ['beige_stone', 'Beige Stone', '#E2D6BE'],
  ['terrazzo', 'Terrazzo', '#F2E8D6']
];
const WALL_ART_CHOICES = [
  ['periodic_classic', 'Periodic Table'],
  ['neon_molecules', 'Neon Molecules'],
  ['botanical_lab', 'Green Chem'],
  ['dse_formulas', 'DSE Formulas']
];
const RUG_STYLE_CHOICES = [
  ['sage_oval', 'Mint Rug'],
  ['peach_woven', 'Peach Rug'],
  ['sky_cloud', 'Cloud Rug'],
  ['none', 'No Rug']
];
const HAIR_STYLE_CHOICES = [
  ['bob', 'Classic Bob'],
  ['spiky', 'Spiky'],
  ['bun', 'Twin Buns'],
  ['wavy', 'Wavy Long']
];
const HAIR_COLOR_CHOICES = [
  ['chestnut', 'Chestnut', '#6E4530'],
  ['espresso', 'Espresso', '#3B2822'],
  ['honey', 'Honey', '#D8A24A'],
  ['matcha', 'Matcha', '#6B9C78'],
  ['berry', 'Berry', '#B96488'],
  ['slate', 'Slate Blue', '#5A6D94']
];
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
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="18" fill="#FFF3D6"/><path d="M62 18 L34 66 H58 L52 102 L86 52 H60 Z" fill="#F59E0B" stroke="#7C2D12" stroke-width="4" stroke-linejoin="round"/></svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }
  const vid = variantId || item.variants?.[0]?.variant_id || '';
  return `/assets/thumbnails/${encodeURIComponent(item.item_id)}_${encodeURIComponent(vid)}.png`;
}

const ENTRANCE_OBB = getPlacementObb({ x: 9, z: 9, w: 1, d: 1, rotation: 0 });
const roundStep = (v) => Math.round(v * 50) / 50;

// Client-side continuous 2D OBB validator matching server rules for instant non-grid feedback
function validateDraftPlacement(draftPlacements, candidate) {
  const item = state.catalogById.get(candidate.item_id);
  if (!item) return false;
  const layer = candidate.layer || 'floor';

  if (layer === 'surface') {
    if (item.heightTier === 'H' || item.footprint[0] !== 1 || item.footprint[1] !== 1) return false;
    const host = draftPlacements.find(
      (p) => p.id === candidate.hostId && (p.layer || 'floor') === 'floor' && SURFACE_HOST_ITEMS.has(p.item_id)
    );
    if (!host) return false;
    const count = draftPlacements.filter(
      (p) => p.id !== candidate.id && p.layer === 'surface' && p.hostId === host.id
    ).length;
    return count < 3;
  }

  if (layer === 'wall') {
    if (!WALL_SLOT_CHOICES.some(([id]) => id === candidate.wallSlot)) return false;
    return !draftPlacements.some(
      (p) => p.id !== candidate.id && p.layer === 'wall' && p.wallSlot === candidate.wallSlot
    );
  }

  const candObb = getPlacementObb(candidate);
  const bounds = obbBounds(candObb);
  if (bounds.minX < 0 || bounds.maxX > 10 || bounds.minZ < 0 || bounds.maxZ > 10) return false;
  if (item.heightTier === 'H' && bounds.minX > 0.45 && bounds.minZ > 0.45 && bounds.maxX < 9.55) return false;
  if (obbIntersects(candObb, ENTRANCE_OBB)) return false;

  const placedObbs = [candObb];
  for (const p of draftPlacements) {
    if (p.id === candidate.id || (p.layer && p.layer !== 'floor')) continue;
    const obb = getPlacementObb(p);
    if (obbIntersects(candObb, obb)) return false;
    placedObbs.push(obb);
  }

  const blockedCells = new Set();
  for (let gz = 0; gz < 10; gz++) {
    for (let gx = 0; gx < 10; gx++) {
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
  if (blockedCells.has('9,9')) return false;
  const visited = new Set(['9,9']);
  const q = [[9, 9]];
  while (q.length > 0) {
    const [cx, cz] = q.shift();
    for (const [nx, nz] of [[cx + 1, cz], [cx - 1, cz], [cx, cz + 1], [cx, cz - 1]]) {
      if (nx < 0 || nx > 9 || nz < 0 || nz > 9) continue;
      const k = `${nx},${nz}`;
      if (blockedCells.has(k) || visited.has(k)) continue;
      visited.add(k);
      q.push([nx, nz]);
    }
  }
  return visited.size >= 6;
}

function buildPlacementCandidate(inv, item, x, z, rotation, draftPlacements) {
  if (item.footprint[0] === 1 && item.footprint[1] === 1 && item.heightTier !== 'H') {
    const host = draftPlacements.find(
      (p) =>
        p.id !== inv.id &&
        (p.layer || 'floor') === 'floor' &&
        SURFACE_HOST_ITEMS.has(p.item_id) &&
        pointInsideObb(x, z, getPlacementObb(p), 0.12)
    );
    if (host) {
      const count = draftPlacements.filter(
        (p) => p.id !== inv.id && p.layer === 'surface' && p.hostId === host.id
      ).length;
      if (count < 3) {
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
            hostId: host.id
          },
          host
        };
      }
    }
  }
  const rotated90 = rotation === 90 || rotation === 270;
  const w = rotated90 ? item.footprint[1] : item.footprint[0];
  const d = rotated90 ? item.footprint[0] : item.footprint[1];
  const cx = Math.max(0, Math.min(10 - w, roundStep(x - w / 2)));
  const cz = Math.max(0, Math.min(10 - d, roundStep(z - d / 2)));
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

function avatarIdsToVariantMap(avatarIdsObj) {
  const out = {};
  for (const [slot, val] of Object.entries(avatarIdsObj || {})) {
    if (slot === 'hairStyle' || slot === 'hairColor') {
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

  const bootMe = state.boot.me;
  const myWearables = avatarIdsToVariantMap(state.lab.avatar);
  await state.playerAvatar.load(bootMe.display_name, myWearables, state.catalogById);
  if (respawn || state.needsRespawn) {
    state.playerAvatar.spawnSafe(placements, state.visiting ? [0.9, 1.4] : [0.0, 1.35]);
    state.needsRespawn = false;
  } else {
    state.playerAvatar.updatePlacements(placements);
  }

  if (state.visiting) {
    if (!state.hostAvatar) {
      state.hostAvatar = new LabAvatar(state.room, { mode: 'npc', isHost: true });
    }
    await state.hostAvatar.load(
      state.visiting.host.display_name,
      state.visiting.host.avatar,
      state.catalogById
    );
    state.hostAvatar.spawnSafe(placements);
    state.room.setActors([state.playerAvatar, state.hostAvatar]);
  } else {
    if (state.hostAvatar) {
      state.hostAvatar.destroy();
      state.hostAvatar = null;
    }
    state.room.setActors([state.playerAvatar]);
  }
}

async function refreshUserData() {
  const [boot, invRes, labRes] = await Promise.all([api.bootstrap(), api.getInventory(), api.getLab()]);
  state.boot = boot;
  state.inventory = invRes.items;
  state.lab = labRes;
  updateHud();
  if (!state.visiting && !state.editMode) {
    await refreshScene();
  }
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
}

function updateHud() {
  hudRoot.innerHTML = '';
  if (!state.boot || state.boot.me?.must_change) {
    syncControlsVisibility();
    return;
  }

  const me = state.boot.me;
  const dayText =
    state.boot.days === 0
      ? 'DSE Chemistry · Exam Day!'
      : state.boot.days < 0
        ? 'DSE Chemistry · Complete'
        : `DSE Chemistry · ${state.boot.days}d left`;

  const topBar = el('div', { class: 'hud-top' }, [
    el('div', { class: 'hud-pill' }, [
      el('strong', { text: dayText }),
      el('div', { class: 'hud-stats' }, [
        el('span', { class: 'badge', text: `Lv.${me.level}` }),
        el('span', { class: 'badge', text: `EXP ${me.exp}` }),
        el('span', { class: 'badge amber' }, [svgIcon('coin', 14), String(me.tokens)]),
        me.streakCount > 0 ? el('span', { class: 'badge amber' }, [svgIcon('flame', 14), `${me.streakCount}d`]) : null
      ])
    ]),
    el('div', { class: 'hud-actions' }, [
      el('button', {
        class: 'icon-btn',
        title: 'Experiment Video Theater',
        onClick: () => {
          sound.playClick();
          openVideoTheater({ drawer, initialId: 'flame_test', showToast });
        }
      }, [svgIcon('video', 15), ' Videos']),
      el('button', {
        class: `icon-btn ${state.showAll ? 'active' : ''}`,
        title: 'Toggle furniture occlusion fade',
        onClick: () => {
          sound.playClick();
          state.showAll = !state.showAll;
          state.room?.setShowAll(state.showAll);
          updateHud();
        }
      }, state.showAll ? [svgIcon('eye', 15), ' Show All'] : [svgIcon('eye', 15), ' X-Ray']),
      el('button', {
        class: `icon-btn ${state.qualityMode === 'high' ? 'active' : ''}`,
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
            class: 'icon-btn',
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
      el('button', {
        class: 'icon-btn',
        title: 'Account Settings',
        'aria-label': 'Account Settings',
        onClick: () => {
          sound.playClick();
          openAccountDrawer();
        }
      }, [svgIcon('settings', 16)])
    ])
  ]);
  hudRoot.appendChild(topBar);

  if (state.visiting) {
    const v = state.visiting;
    hudRoot.appendChild(
      el('div', { class: 'visit-banner' }, [
        el('span', { text: `Visiting: ${v.host.display_name} (tap avatar to challenge)` }),
        el('button', {
          class: `btn ${v.liked ? 'amber' : ''}`,
          style: 'min-height:34px;padding:4px 10px',
          onClick: async () => {
            try {
              const res = await api.likeVisit(v.visitId, !v.liked);
              v.liked = res.liked;
              if (res.liked) {
                sound.playHeart();
                state.room?.spawnCelebrationBurst(state.hostAvatar?.group.position, '#F472B6');
                state.hostAvatar?.triggerWave();
                state.hostAvatar?.say('Thanks for the like! Cozy lab vibes!', 3200);
              } else {
                sound.playClick();
              }
              updateHud();
            } catch (err) {
              showToast(err.message);
            }
          }
        }, [svgIcon(v.liked ? 'heart-filled' : 'heart', 15), v.liked ? ' Liked' : ' Like']),
        el('button', {
          class: 'btn',
          style: 'min-height:34px;padding:4px 10px',
          text: 'Return Home',
          onClick: async () => {
            sound.playClick();
            state.visiting = null;
            state.needsRespawn = true;
            updateHud();
            await refreshScene({ respawn: true });
          }
        })
      ])
    );
  }

  if (state.editMode) {
    hudRoot.appendChild(
      el('div', { class: 'edit-toolbar' }, [
        el('button', {
          class: 'btn',
          text: 'Items & Look',
          onClick: openLayoutDrawer
        }),
        el('button', {
          class: 'btn',
          text: `Rotate ${state.placeRotation}°`,
          onClick: () => {
            state.placeRotation = (state.placeRotation + 15) % 360;
            if (state.selectedPlacedId) {
              rotateSelectedPlaced();
            }
            updateHud();
          }
        }),
        el('button', {
          class: 'btn',
          disabled: !state.selectedPlacedId,
          text: 'Store',
          onClick: removeSelectedPlaced
        }),
        el('button', {
          class: 'btn',
          disabled: state.editUndoStack.length === 0,
          text: 'Undo',
          onClick: undoEdit
        }),
        el('button', {
          class: 'btn primary',
          text: 'Save',
          onClick: saveLabLayout
        }),
        el('button', {
          class: 'btn',
          text: 'Cancel',
          onClick: async () => {
            state.editMode = false;
            state.editDraft = null;
            state.selectedInvToPlace = null;
            state.selectedPlacedId = null;
            state.room.setEditMode(false);
            state.room.setSelectedTile(null);
            updateHud();
            await refreshScene();
          }
        })
      ])
    );
  }

  const nav = el('div', { class: 'hud-bottom' }, [
    el('button', {
      class: `nav-btn ${drawer.currentName === 'study' ? 'active' : ''}`,
      onClick: () =>
        openStudyDrawer({
          drawer,
          state,
          refreshUser: refreshUserData,
          showToast,
          onCelebration: triggerCelebration,
          makeSkipBtn: makeSkipFxBtn
        })
    }, [svgIcon('flask', 16), ' Practice']),
    el('button', {
      class: `nav-btn ${drawer.currentName === 'shop' ? 'active' : ''}`,
      onClick: openShopDrawer
    }, [svgIcon('shop', 16), ' Shop']),
    el('button', {
      class: `nav-btn ${state.editMode ? 'active' : ''}`,
      onClick: enterEditMode
    }, [svgIcon('decor', 16), ' Decor']),
    el('button', {
      class: `nav-btn ${drawer.currentName === 'visits' ? 'active' : ''}`,
      onClick: () => openVisitsDrawer('peers')
    }, [svgIcon('users', 16), ' Visit']),
    el('button', {
      class: `nav-btn ${drawer.currentName === 'quests' ? 'active' : ''}`,
      onClick: openQuestsDrawer
    }, [svgIcon('award', 16), state.boot.me.checkedInToday ? ' Quests' : ' Quests •'])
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
function showLoginOverlay(mode = 'login', prefillUser = '') {
  loginRoot.innerHTML = '';
  syncControlsVisibility();
  const card = el('div', { class: 'drawer-card', style: 'max-width:400px;padding:20px;gap:12px;' });

  if (mode === 'login') {
    const userIn = el('input', { class: 'input', placeholder: 'Username (e.g. student01 or teacher)', value: prefillUser });
    const passIn = el('input', { class: 'input', type: 'password', placeholder: 'Password' });
    const submitBtn = el('button', {
      class: 'btn primary',
      text: 'Enter Chem Lab',
      onClick: async () => {
        try {
          const res = await api.login(userIn.value.trim(), passIn.value);
          setCsrfToken(res.csrf);
          if (res.mustChange) {
            showLoginOverlay('mustChange', userIn.value.trim());
          } else {
            loginRoot.innerHTML = '';
            await initSession();
          }
        } catch (err) {
          showToast(err.message);
        }
      }
    });
    card.append(
      el('h2', { class: 'drawer-title', text: 'Luminous Chem Lab · Sign In' }),
      el('p', { class: 'muted', text: 'HKDSE Chemistry Practice & Personal 3D Lab' }),
      userIn,
      passIn,
      submitBtn
    );
  } else {
    const oldIn = el('input', { class: 'input', type: 'password', placeholder: 'Initial password' });
    const newIn = el('input', { class: 'input', type: 'password', placeholder: 'New password (min 12 characters)' });
    const submitBtn = el('button', {
      class: 'btn primary',
      text: 'Set Password & Sign In Again',
      onClick: async () => {
        try {
          await api.changePassword(oldIn.value, newIn.value);
          setCsrfToken('');
          showToast('Password updated — please sign in with your new password');
          showLoginOverlay('login', prefillUser);
        } catch (err) {
          showToast(err.message);
        }
      }
    });
    card.append(
      el('h2', { class: 'drawer-title', text: 'First Sign-In Password Update' }),
      el('p', { class: 'muted', text: 'For security, you must set a new password of at least 12 characters on first sign-in.' }),
      oldIn,
      newIn,
      submitBtn
    );
  }

  loginRoot.appendChild(el('div', { class: 'login-overlay' }, [card]));
}

function openAccountDrawer() {
  const me = state.boot.me;
  drawer.open('account', 'Account & Profile', (body) => {
    const nickIn = el('input', { class: 'input', value: me.display_name, maxlength: '24' });
    body.appendChild(
      el('div', { class: 'card' }, [
        el('strong', { text: `Account: ${me.username} (${me.role === 'teacher' ? 'Teacher' : 'Student'})` }),
        el('p', { class: 'muted', text: state.boot.milestone }),
        el('label', { text: 'Display Name (1–12 characters)' }),
        nickIn,
        el('button', {
          class: 'btn primary',
          text: 'Update Name',
          onClick: async () => {
            try {
              await api.updateNickname(nickIn.value);
              await refreshUserData();
              showToast('Display name updated');
            } catch (err) {
              showToast(err.message);
            }
          }
        })
      ])
    );

    const oldIn = el('input', { class: 'input', type: 'password', placeholder: 'Current password' });
    const newIn = el('input', { class: 'input', type: 'password', placeholder: 'New password (min 12 chars)' });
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
      el('button', {
        class: 'btn danger',
        text: 'Sign Out',
        onClick: async () => {
          await api.logout().catch(() => {});
          setCsrfToken('');
          drawer.close();
          showLoginOverlay('login');
        }
      })
    );
  });
}

// ---------- Shop with Live 3D Model Preview ----------
const TAP_ITEM_IDS = new Set(['tap', 'tap_brass', 'tap_sensor', 'tap_copper', 'tap_crystal']);
const isTapItem = (id) => TAP_ITEM_IDS.has(id);
const isWashStationItem = (id) => TAP_ITEM_IDS.has(id) || id === 'sink';

function openShopDrawer(initialTab = 'free') {
  let activeTab = initialTab || 'free';
  let previewStage = null;
  let previewItemId = null;
  const selectedVariantByItem = new Map();

  const getTabItems = () =>
    state.catalog.filter((i) => {
      if (activeTab === 'free') return i.is_free;
      if (activeTab === 'taps') return isWashStationItem(i.item_id) && i.item_id !== 'tap';
      if (activeTab === 'furniture') return i.kind === 'furniture' && !i.is_free && !isTapItem(i.item_id);
      return i.kind === activeTab;
    });

  const render = () => {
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

    drawer.open(
      'shop',
      el('span', { class: 'icon-label' }, [svgIcon('shop', 18), `Lab Shop · ${me.tokens} Coins`]),
      (body) => {
        const tabs = [
          ['free', `Free (${me.free_items_claimed}/4)`],
          ['furniture', 'Apparatus & Lab'],
          ['taps', 'Washing Taps'],
          ['wear', 'Wearables'],
          ['theme', 'Themes'],
          ['skill', 'Skill Cards']
        ];
        body.appendChild(
          el('div', { class: 'tabs' }, tabs.map(([id, label]) =>
            el('button', {
              class: `tab-btn ${activeTab === id ? 'active' : ''}`,
              text: label,
              onClick: () => {
                activeTab = id;
                previewItemId = null;
                render();
              }
            })
          ))
        );

        if (previewItem && previewItem.glbUrl) {
          const previewCanvas = el('canvas', { class: 'shop-preview-canvas' });
          const previewBox = el('div', { class: 'shop-preview-box' }, [
            previewCanvas,
            el('div', { class: 'shop-preview-meta' }, [
              el('strong', { text: `${previewItem.name} — ${previewVar?.name || ''}` }),
              el('span', {
                class: 'badge',
                text: previewItem.kind === 'wear'
                  ? `Slot: ${previewItem.slot}`
                  : `${previewItem.footprint[0]}×${previewItem.footprint[1]} · Tier ${previewItem.heightTier}`
              })
            ])
          ]);
          body.appendChild(previewBox);
          requestAnimationFrame(() => {
            if (!previewCanvas.isConnected) return;
            previewStage = new ShopPreviewStage(previewCanvas);
            previewStage.showItem(previewItem, previewVar);
          });
        } else if (previewItem) {
          body.appendChild(
            el('div', { class: 'card', style: 'background:rgba(210,239,228,0.3);' }, [
              el('strong', { text: previewItem.name }),
              el('span', {
                class: 'muted',
                text: previewItem.kind === 'theme'
                  ? 'Changes room walls, flooring, and ambient lighting preset.'
                  : 'Single-use boost card usable during main practice questions.'
              })
            ])
          );
        }

        const grid = el('div', { class: 'grid-cards' });
        for (const item of list) {
          const curVarId = selectedVariantByItem.get(item.item_id) || item.variants[0]?.variant_id;
          const curVar = item.variants.find((v) => v.variant_id === curVarId) || item.variants[0];
          const locked = me.level < item.min_level;
          const alreadyOwnedSingle =
            (item.kind === 'wear' && state.inventory.some((x) => x.item_id === item.item_id && x.variant_id === curVar.variant_id)) ||
            (item.kind === 'theme' && state.inventory.some((x) => x.item_id === item.item_id));
          const cantAfford = !item.is_free && me.tokens < item.price;
          const freeExhausted = item.is_free && me.free_items_claimed >= 4;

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

          const sizeText =
            item.kind === 'furniture'
              ? `${item.footprint[0]}×${item.footprint[1]} · ${item.heightTier}`
              : item.slot || (item.kind === 'theme' ? 'Theme' : 'Skill');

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

          const cardEl = el(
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
                el('span', { class: 'thumb-lv-badge', text: `Lv.${item.min_level}` })
              ]),
              el('div', { class: 'card-title-row' }, [
                el('strong', { class: 'card-title', text: item.name })
              ]),
              el('span', { class: 'muted', text: `${sizeText} · ${curVar?.name || ''}` }),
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
                    class: `btn ${item.is_free ? 'primary' : 'amber'}`,
                    disabled: locked || alreadyOwnedSingle || cantAfford || freeExhausted,
                    text: locked
                      ? `Needs Lv.${item.min_level}`
                      : alreadyOwnedSingle
                        ? 'Owned'
                        : item.is_free
                          ? freeExhausted
                            ? 'Limit 4/4'
                            : 'Claim Free'
                          : `Buy (${item.price} Coins)`,
                    onClick: async (e) => {
                      e.stopPropagation();
                      try {
                        if (item.is_free) {
                          await api.claimFree(item.item_id, curVar.variant_id);
                          showToast(`Claimed ${item.name}`);
                        } else {
                          const bought = await api.purchase(item.item_id, curVar.variant_id);
                          showToast(`Purchased ${item.name} (${curVar.name})`);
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
                  })
            ]
          );
          grid.appendChild(cardEl);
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
  state.room.setEditMode(true);
  updateHud();
  await refreshScene();
  openLayoutDrawer();
}

function pushUndo() {
  state.editUndoStack.push(structuredClone(state.editDraft));
  if (state.editUndoStack.length > 25) state.editUndoStack.shift();
}

async function undoEdit() {
  const prev = state.editUndoStack.pop();
  if (!prev) return;
  state.editDraft = prev;
  state.selectedPlacedId = null;
  state.room.clearPreview();
  updateHud();
  await refreshScene();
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
}

async function removeSelectedPlaced() {
  if (!state.selectedPlacedId) return;
  const idx = state.editDraft.placements.findIndex((x) => x.id === state.selectedPlacedId);
  if (idx === -1) return;
  const target = state.editDraft.placements[idx];
  const remainingTaps = state.editDraft.placements.filter((p) => p.id !== target.id && isTapItem(p.item_id));
  if (target.item_id === 'bench' || (isTapItem(target.item_id) && remainingTaps.length === 0)) {
    showToast('Your lab always keeps a Bench and Washing Tap — move or upgrade it instead!');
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
  return next;
}

function openStarterStyleModal({ firstTime = false, onApplied = null } = {}) {
  const curId = (state.editMode ? state.editDraft?.shell_style?.starterStyle : state.lab?.shell_style?.starterStyle) || 'classic';
  let selectedId = curId;

  const applyChoice = async (styleObj) => {
    const nextShellStyle = {
      ...styleObj.shell_style,
      starterStyle: styleObj.id,
      styleChosen: true
    };
    if (state.editMode && state.editDraft) {
      pushUndo();
      state.editDraft.shell_style = nextShellStyle;
      state.editDraft.theme_id = null;
      state.editDraft.placements = buildStarterRepositionedPlacements(state.editDraft.placements, styleObj);
      await refreshScene({ respawn: true });
      drawer.close();
      onApplied?.();
      showToast(`Applied ${styleObj.name} architecture`);
      return;
    }
    try {
      const nextPlacements = buildStarterRepositionedPlacements(state.lab?.placements || [], styleObj);
      const res = await api.saveLab({
        revision: state.lab.revision,
        theme_id: null,
        placements: nextPlacements,
        shell_style: nextShellStyle
      });
      state.lab.revision = res.revision;
      state.lab.theme_id = null;
      state.lab.placements = nextPlacements;
      state.lab.shell_style = nextShellStyle;
      state.needsRespawn = true;
      drawer.close();
      await refreshScene({ respawn: true });
      updateHud();
      showToast(`Welcome to your ${styleObj.name}!`);
    } catch (err) {
      showToast(err.message);
    }
  };

  const renderModal = () => {
    drawer.open(
      'starter_styles',
      el('span', { class: 'icon-label' }, [
        svgIcon('sparkles', 18),
        firstTime ? ' Choose Your Starting Chemistry Lab' : ' 6 Full Lab Architectural Styles'
      ]),
      (body) => {
        body.appendChild(
          el('p', {
            class: 'muted',
            text: 'Each starter lab features its own architecture, ceiling fixtures, built-in wall facilities, and initial bench setup. You can move or customize anything freely afterward.'
          })
        );
        const grid = el('div', { class: 'starter-style-grid' });
        for (const st of STARTER_LABS) {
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
              el('span', { class: 'muted', text: st.tagline }),
              el('div', { class: 'starter-highlights' }, st.highlights.map((h) => el('span', { class: 'badge', text: h }))),
              el('button', {
                class: `btn ${isSelected ? 'primary' : ''}`,
                text: firstTime ? (isSelected ? 'Enter This Lab' : 'Select Style') : 'Switch Architecture',
                onClick: (e) => {
                  e.stopPropagation();
                  applyChoice(st);
                }
              })
            ])
          );
        }
        body.appendChild(grid);
      }
    );
  };
  renderModal();
}

function openLayoutDrawer() {
  let tab = 'place';
  let avatarPreviewStage = null;
  const destroyAvatarPreview = () => {
    if (avatarPreviewStage) {
      avatarPreviewStage.destroy();
      avatarPreviewStage = null;
    }
  };
  const render = () => {
    destroyAvatarPreview();
    drawer.open('layout', 'Lab Decor & Wardrobe', (body) => {
      body.appendChild(
        el('div', { class: 'tabs' }, [
          el('button', { class: `tab-btn ${tab === 'place' ? 'active' : ''}`, text: 'Inventory', onClick: () => { tab = 'place'; render(); } }),
          el('button', { class: `tab-btn ${tab === 'placed' ? 'active' : ''}`, text: 'Placed List', onClick: () => { tab = 'placed'; render(); } }),
          el('button', { class: `tab-btn ${tab === 'theme' ? 'active' : ''}`, text: 'Styles & Presets', onClick: () => { tab = 'theme'; render(); } }),
          el('button', { class: `tab-btn ${tab === 'wear' ? 'active' : ''}`, text: 'Wardrobe', onClick: () => { tab = 'wear'; render(); } })
        ])
      );

      if (tab === 'place') {
        const placedSet = new Set(state.editDraft.placements.map((p) => p.id));
        const usedWallSlots = new Set(
          state.editDraft.placements.filter((p) => p.layer === 'wall').map((p) => p.wallSlot)
        );
        const freeWallSlot = WALL_SLOT_CHOICES.find(([id]) => !usedWallSlots.has(id))?.[0] || null;
        const available = state.inventory.filter((inv) => {
          const item = state.catalogById.get(inv.item_id);
          return item && (item.kind === 'starter' || item.kind === 'furniture') && !placedSet.has(inv.id);
        });
        if (available.length === 0) {
          body.appendChild(el('p', { class: 'muted', text: 'No unplaced furniture in storage. Visit the Shop to claim free items or buy new gear!' }));
        } else {
          body.appendChild(
            el('p', {
              class: 'muted',
              text: 'Place items freely anywhere on the floor without overlapping — rotate in 15° steps or snap 1×1 props onto benches & shelves.'
            })
          );
          const grid = el('div', { class: 'grid-cards' });
          for (const inv of available) {
            const item = state.catalogById.get(inv.item_id);
            const v = item.variants.find((x) => x.variant_id === inv.variant_id);
            const canWall = Boolean(freeWallSlot && item.footprint[0] === 1 && item.footprint[1] === 1 && item.heightTier !== 'H');
            const actionRow = [
              el('button', {
                class: 'btn primary',
                text: 'Place on Floor / Table',
                onClick: () => {
                  state.selectedInvToPlace = inv;
                  state.selectedPlacedId = null;
                  drawer.close();
                  showToast(`Tap a floor tile or tabletop for ${item.name}`);
                }
              })
            ];
            if (canWall) {
              actionRow.push(
                el('button', {
                  class: 'btn',
                  text: `Hang on Wall`,
                  onClick: async () => {
                    const candidate = {
                      id: inv.id,
                      item_id: inv.item_id,
                      variant_id: inv.variant_id,
                      x: 0,
                      z: 0,
                      rotation: freeWallSlot === 'left_front' ? 90 : 0,
                      w: 1,
                      d: 1,
                      layer: 'wall',
                      wallSlot: freeWallSlot
                    };
                    if (!validateDraftPlacement(state.editDraft.placements, candidate)) {
                      showToast('No free wall slot left');
                      return;
                    }
                    pushUndo();
                    state.editDraft.placements.push(candidate);
                    await refreshScene();
                    render();
                  }
                })
              );
            }
            grid.appendChild(
              el('div', { class: `card ${state.selectedInvToPlace?.id === inv.id ? 'selected' : ''}` }, [
                el('div', { class: 'item-thumb-wrap' }, [
                  el('img', {
                    class: 'item-thumb',
                    src: getItemThumbUrl(item, inv.variant_id),
                    alt: item.name
                  })
                ]),
                el('strong', { text: item.name }),
                el('span', { class: 'muted', text: `${v?.name || ''} · ${item.footprint[0]}×${item.footprint[1]} ${item.heightTier}` }),
                ...actionRow
              ])
            );
          }
          body.appendChild(grid);
        }
      } else if (tab === 'placed') {
        const grid = el('div', { class: 'grid-cards' });
        for (const p of state.editDraft.placements) {
          const item = state.catalogById.get(p.item_id);
          const locText =
            p.layer === 'wall'
              ? `Wall (${p.wallSlot})`
              : p.layer === 'surface'
                ? `Tabletop · Host #${p.hostId}`
                : `Pos (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) · ${p.w}×${p.d} · ${p.rotation}°`;
          grid.appendChild(
            el('div', { class: `card ${state.selectedPlacedId === p.id ? 'selected' : ''}` }, [
              el('div', { class: 'item-thumb-wrap' }, [
                el('img', {
                  class: 'item-thumb',
                  src: getItemThumbUrl(item, p.variant_id),
                  alt: item?.name || p.item_id
                })
              ]),
              el('strong', { text: item?.name || p.item_id }),
              el('span', { class: 'muted', text: locText }),
              el('button', {
                class: 'btn',
                text: 'Select',
                onClick: () => {
                  state.selectedPlacedId = p.id;
                  state.selectedInvToPlace = null;
                  state.placeRotation = p.rotation;
                  if (!p.layer || p.layer === 'floor') {
                    state.room.setSelectedTile(p.x, p.z);
                  }
                  drawer.close();
                  updateHud();
                  showToast(`Selected ${item?.name} — tap floor to move, or Rotate / Store`);
                }
              })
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
          render();
        };

        body.appendChild(
          el('div', { class: 'card', style: 'background:rgba(210,239,228,0.34);' }, [
            el('div', { class: 'row' }, [
              el('div', {}, [
                el('strong', { text: 'Starter Lab Architecture (6 Full Styles)' }),
                el('div', {
                  class: 'muted',
                  text: `Active: ${STARTER_LABS_BY_ID.get(curShell.starterStyle || 'classic')?.name || 'Classic HKDSE School Lab'}`
                })
              ]),
              el('button', {
                class: 'btn primary',
                text: 'Browse 6 Styles',
                onClick: () => openStarterStyleModal({ firstTime: false, onApplied: () => openLayoutDrawer() })
              })
            ])
          ])
        );

        body.appendChild(el('strong', { text: '1-Click Quick Palette Presets' }));
        body.appendChild(
          el('div', { class: 'preset-row' }, ROOM_PRESETS.map((preset) =>
            el('button', {
              class: 'btn',
              text: preset.name,
              onClick: async () => {
                pushUndo();
                state.editDraft.shell_style = { ...preset.shell_style };
                state.editDraft.theme_id = null;
                state.manualLightOverride = true;
                state.lightMode = preset.light;
                state.room.applyLightingMode(preset.light, false);
                updateHud();
                await refreshScene();
                render();
                showToast(`Applied "${preset.name}" preset`);
              }
            })
          ))
        );

        body.appendChild(el('strong', { text: 'Walls' }));
        body.appendChild(
          el('div', { class: 'style-chip-grid' }, WALL_STYLE_CHOICES.map(([id, label, hex]) =>
            el('button', {
              class: `style-chip ${curShell.wallStyle === id ? 'active' : ''}`,
              onClick: () => setShellField('wallStyle', id)
            }, [
              el('span', { class: 'style-swatch-dot', style: `background:${hex};` }),
              el('span', { text: label })
            ])
          ))
        );

        body.appendChild(el('strong', { text: 'Flooring' }));
        body.appendChild(
          el('div', { class: 'style-chip-grid' }, FLOOR_STYLE_CHOICES.map(([id, label, hex]) =>
            el('button', {
              class: `style-chip ${curShell.floorStyle === id ? 'active' : ''}`,
              onClick: () => setShellField('floorStyle', id)
            }, [
              el('span', { class: 'style-swatch-dot', style: `background:${hex};` }),
              el('span', { text: label })
            ])
          ))
        );

        body.appendChild(el('strong', { text: 'Wall Poster' }));
        body.appendChild(
          el('div', { class: 'style-chip-grid' }, WALL_ART_CHOICES.map(([id, label]) =>
            el('button', {
              class: `style-chip ${curShell.wallArt === id ? 'active' : ''}`,
              text: label,
              onClick: () => setShellField('wallArt', id)
            })
          ))
        );

        body.appendChild(el('strong', { text: 'Area Rug' }));
        body.appendChild(
          el('div', { class: 'style-chip-grid' }, RUG_STYLE_CHOICES.map(([id, label]) =>
            el('button', {
              class: `style-chip ${curShell.rugStyle === id ? 'active' : ''}`,
              text: label,
              onClick: () => setShellField('rugStyle', id)
            })
          ))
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
                    render();
                  }
                })
              ])
            );
          }
          body.appendChild(tGrid);
        }
      } else if (tab === 'wear') {
        const draftAvatar = { ...state.lab.avatar };
        const saveDraftAvatar = async (msg) => {
          try {
            const res = await api.saveAvatar(state.lab.avatar_rev, draftAvatar);
            state.lab.avatar = { ...draftAvatar };
            state.lab.avatar_rev = res.avatar_rev;
            await refreshUserData();
            render();
            showToast(msg);
          } catch (err) {
            showToast(err.message);
          }
        };

        const curStyle = draftAvatar.hairStyle || 'bob';
        const curColor = draftAvatar.hairColor || 'chestnut';

        const avCanvas = el('canvas');
        body.appendChild(
          el('div', { class: 'avatar-preview-box' }, [
            avCanvas,
            el('span', { class: 'avatar-preview-caption', text: 'Live 3D Character Preview · Drag to rotate' })
          ])
        );
        requestAnimationFrame(() => {
          if (!avCanvas.isConnected) return;
          avatarPreviewStage = new ShopPreviewStage(avCanvas);
          avatarPreviewStage.showAvatar(avatarIdsToVariantMap(draftAvatar), state.catalogById);
        });

        body.appendChild(el('strong', { text: 'Hairstyle' }));
        body.appendChild(
          el('div', { class: 'hair-preview-grid' }, HAIR_STYLE_CHOICES.map(([id, label]) =>
            el('button', {
              class: `hair-preview-card ${curStyle === id ? 'active' : ''}`,
              onClick: async () => {
                draftAvatar.hairStyle = id;
                await saveDraftAvatar(`Hairstyle: ${label}`);
              }
            }, [
              el('img', {
                class: 'hair-preview-img',
                src: `/assets/previews/hair_${id}.png`,
                alt: label
              }),
              el('span', { text: label })
            ])
          ))
        );

        body.appendChild(el('strong', { text: 'Hair Color' }));
        body.appendChild(
          el('div', { class: 'style-chip-grid' }, HAIR_COLOR_CHOICES.map(([id, label, hex]) =>
            el('button', {
              class: `style-chip ${curColor === id ? 'active' : ''}`,
              onClick: async () => {
                draftAvatar.hairColor = id;
                await saveDraftAvatar(`Hair color: ${label}`);
              }
            }, [
              el('span', { class: 'style-swatch-dot', style: `background:${hex};` }),
              el('span', { text: label })
            ])
          ))
        );

        const slots = [['Head', 'Headwear'], ['Face', 'Eyewear'], ['Body', 'Lab Coat & Outfit'], ['Back', 'Back & Aura']];
        for (const [slot, label] of slots) {
          const owned = state.inventory.filter((inv) => state.catalogById.get(inv.item_id)?.slot === slot);
          body.appendChild(el('strong', { text: label }));
          if (owned.length === 0) {
            body.appendChild(el('p', { class: 'muted', text: `No ${label.toLowerCase()} owned yet — visit the Shop!` }));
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
                    if (equipped) delete draftAvatar[slot];
                    else draftAvatar[slot] = inv.id;
                    await saveDraftAvatar(equipped ? `Unequipped ${item.name}` : `Equipped ${item.name}`);
                  }
                })
              ])
            );
          }
          body.appendChild(wGrid);
        }
      }
    }, destroyAvatarPreview);
  };
  render();
}

function openTapStation(tapEntry) {
  if (!tapEntry) return;
  const tapItem = tapEntry.item;
  state.room?.cinematic?.dollyToTap(tapEntry);
  drawer.open(
    'tap',
    el('span', { class: 'icon-label' }, [svgIcon('flask', 18), 'Apparatus Washing Station']),
    (body) => {
      body.appendChild(el('strong', { text: tapItem?.name || 'Lab Washing Tap' }));
      body.appendChild(
        el('p', {
          class: 'muted',
          text: 'Rinse beakers, conical flasks, and volumetric glassware cleanly between experiments, upgrade your tap design in the Shop, or move it anywhere in your lab.'
        })
      );
      body.appendChild(
        el('div', { class: 'tap-station-actions' }, [
          el('button', {
            class: 'btn primary',
            text: 'Wash Glassware',
            onClick: () => {
              state.room?.cinematic?.playWaterRinseFx(tapEntry, 4.5);
              sound.playPop();
              state.playerAvatar?.say('Sparkling clean apparatus!');
              showToast('Glassware rinsed cleanly under running water!');
            }
          }),
          el('button', {
            class: 'btn amber',
            text: 'Upgrade Tap Style',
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
        ])
      );
    },
    () => {
      state.room?.cinematic?.dollyBack();
    },
    { cinematic: true }
  );
}

// ---------- Visits & Visitor Log ----------
async function openVisitsDrawer(initialTab = 'peers') {
  let activeTab = initialTab;
  let logLoaded = false;
  let logLoading = false;
  let logError = null;
  let logRows = [];
  let nextCursor = null;

  const loadLogFirst = async () => {
    logLoading = true;
    logError = null;
    render();
    try {
      const first = await api.getVisitors();
      logRows = [...first.rows];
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
    drawer.open('visits', 'Visits & Visitor Log', (body) => {
      body.appendChild(
        el('div', { class: 'tabs' }, [
          el('button', {
            class: `tab-btn ${activeTab === 'peers' ? 'active' : ''}`,
            text: 'Classmates',
            onClick: () => {
              activeTab = 'peers';
              render();
            }
          }),
          el('button', {
            class: `tab-btn ${activeTab === 'log' ? 'active' : ''}`,
            text: 'Visitor Log',
            onClick: () => {
              activeTab = 'log';
              if (!logLoaded && !logLoading) {
                loadLogFirst();
              } else {
                render();
              }
            }
          })
        ])
      );

      if (activeTab === 'peers') {
        const members = state.boot.members || [];
        const byId = new Map(members.map((m) => [m.id, m]));
        body.appendChild(
          el('div', { class: 'row' }, [
            el('span', { class: 'muted', text: 'Earn +3 EXP per unique host challenge solved (max 3/day)' }),
            el('button', {
              class: 'btn',
              text: 'Refresh List',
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
            el('div', { class: 'card', style: 'background:#fdecd8;' }, [
              el('div', { class: 'row' }, [
                el('strong', { class: 'icon-label' }, [svgIcon('grad', 16), ` ${teacher.display_name}`]),
                el('button', {
                  class: 'btn amber',
                  text: 'Visit Teacher',
                  onClick: () => enterVisit(teacher.id)
                })
              ])
            ])
          );
        }

        const grid = el('div', { class: 'grid-cards' });
        for (const pid of state.boot.peers || []) {
          const p = byId.get(pid);
          if (!p) continue;
          grid.appendChild(
            el('div', { class: 'card' }, [
              el('strong', { text: p.display_name }),
              el('span', { class: 'muted', text: `${Object.keys(p.avatar || {}).length} wearables equipped` }),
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
        if (logRows.length === 0) {
          body.appendChild(el('p', { class: 'muted', text: 'No visitors yet.' }));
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
                el('span', { class: 'badge' }, r.liked ? [svgIcon('heart-filled', 13), ' Liked'] : ['No like']),
                el('span', { class: 'badge amber' }, r.challenge_done ? [svgIcon('check', 13), ' Challenge Cleared'] : ['No challenge'])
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
      liked: false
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

function openBenchHub(invId) {
  sound.playClick();
  drawer.open('bench_hub', 'Experiment Bench Station', (body) => {
    body.appendChild(
      el('p', {
        class: 'muted',
        text: 'Choose a hands-on 3D chemistry activity at your bench:'
      })
    );
    body.appendChild(
      el('div', { style: 'display:flex;flex-direction:column;gap:10px;' }, [
        el('button', {
          class: 'btn primary',
          onClick: () => openSimulationModal(invId)
        }, [svgIcon('flame', 16), ' Start Flame Test Simulation (Earn Coins & EXP)']),
        el('button', {
          class: 'btn amber',
          onClick: () => openVideoTheater({ drawer, initialId: 'flame_test', showToast })
        }, [svgIcon('video', 16), ' Open Experiment Video Theater (4 Studio Clips)']),
        el('button', {
          class: 'btn',
          onClick: () =>
            openStudyDrawer({
              drawer,
              state,
              refreshUser: refreshUserData,
              showToast,
              onCelebration: triggerCelebration,
              makeSkipBtn: makeSkipFxBtn
            })
        }, [svgIcon('flask', 16), ' Launch Chemistry Practice Run'])
      ])
    );
  });
}

// ---------- Daily Check-in, Simulation, Quests & Teacher Overview ----------
const FLAME_COLOR_HEX = {
  'Golden Yellow': '#FFCC22',
  Lilac: '#C78BFF',
  'Brick Red': '#FF4E2A',
  'Apple Green': '#34D399'
};

async function openSimulationModal(invId) {
  try {
    const sim = await api.startSim(invId);
    const cinematic = state.room?.cinematic;
    const benchEntry =
      state.room?.placedEntries.find((e) => e.placement?.id === invId) ||
      state.room?.placedEntries.find((e) => e.item.item_id === 'bench' || e.item.item_id === 'titrate') ||
      null;

    cinematic?.dollyToBench(benchEntry);
    cinematic?.playFlameTest({ benchEntry, colorHex: '#38B6FF', duration: 30 });

    drawer.open(
      'sim',
      `Flame Test Lab: ${sim.ion}`,
      (body) => {
        body.appendChild(
          el('p', {
            text: `Observe the bench reaction and identify the flame colour produced by ${sim.ion} ions (time limit: ${sim.ttl}s):`
          })
        );
        body.appendChild(
          el('div', { class: 'row' }, [
            el('span', { class: 'muted', text: '3D Lab FX:' }),
            el('button', {
              class: 'tab-btn',
              onClick: () => cinematic?.playFlameTest({ benchEntry, colorHex: '#38B6FF', duration: 4 })
            }, [svgIcon('flame', 14), ' Flame']),
            el('button', {
              class: 'tab-btn',
              onClick: () =>
                cinematic?.playTitration({ benchEntry, fromColor: '#7dd3fc', toColor: '#f472b6', duration: 3.2 })
            }, [svgIcon('flask', 14), ' Titrate']),
            el('button', {
              class: 'tab-btn',
              onClick: () => cinematic?.playEffervescence({ benchEntry, liquidColor: '#6ee7b7', duration: 3.2 })
            }, [svgIcon('bubbles', 14), ' Bubbles']),
            el('button', {
              class: 'tab-btn',
              onClick: () => openVideoTheater({ drawer, initialId: 'flame_test', showToast })
            }, [svgIcon('video', 14), ' Video'])
          ])
        );
        for (const opt of sim.options) {
          body.appendChild(
            el('button', {
              class: 'btn choice-btn',
              text: opt,
              onClick: async () => {
                try {
                  const res = await api.submitSim(sim.id, opt);
                  const expectedHex =
                    sim.ion === 'Na⁺' ? '#FFCC22' : sim.ion === 'K⁺' ? '#C78BFF' : '#FF4E2A';
                  const flareHex = res.passed ? expectedHex : FLAME_COLOR_HEX[opt] || '#FF7955';
                  cinematic?.playFlameTest({ benchEntry, colorHex: flareHex, duration: 4.0 });
                  if (res.passed) {
                    cinematic?.playSuccess({ benchEntry, colorHex: expectedHex, avatar: state.playerAvatar });
                    triggerCelebration(expectedHex);
                  } else {
                    cinematic?.playCurious({ benchEntry, avatar: state.playerAvatar });
                  }
                  if (res.balance) await refreshUserData();
                  body.innerHTML = '';
                  body.appendChild(
                    el('div', { class: 'card' }, [
                      el('strong', { text: res.passed ? 'Correct Flame Colour!' : 'Incorrect Flame Colour' }),
                      el('p', {
                        text: res.passed
                          ? `Earned +${res.token} Coins and +${res.exp} EXP (${res.remaining} remaining today)`
                          : `${res.remaining} remaining today (10-minute cooldown applies)`
                      })
                    ])
                  );
                } catch (err) {
                  showToast(err.message);
                }
              }
            })
          );
        }
      },
      null,
      {
        cinematic: true,
        headerExtra: makeSkipFxBtn(),
        onExit: () => {
          if (state.room) state.room.setBenchFlame(null, 0);
          cinematic?.reset();
          cinematic?.dollyBack();
        }
      }
    );
  } catch (err) {
    showToast(err.message);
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
    const benchPlacement = state.lab.placements.find((p) => p.item_id === 'bench' || p.item_id === 'titrate');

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
            })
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
              el('th', { text: 'Coins' }),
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

      body.appendChild(
        el('div', { class: 'card' }, [
          el('div', { class: 'row' }, [
            el('div', {}, [
              el('strong', { text: `Daily Check-In (Streak: ${me.streakCount} day${me.streakCount === 1 ? '' : 's'})` }),
              el('div', { class: 'muted', text: 'Day 7 bonus grants an extra Concept Hint Card!' })
            ]),
            el('button', {
              class: 'btn primary',
              disabled: me.checkedInToday,
              onClick: async () => {
                try {
                  const res = await api.checkin();
                  showToast(`Checked in! +${res.token} Coins, +${res.exp} EXP${res.gift ? ' + Hint Card!' : ''}`);
                  await refreshUserData();
                  openQuestsDrawer('quests');
                } catch (err) {
                  showToast(err.message);
                }
              }
            }, me.checkedInToday ? [svgIcon('check', 15), ' Checked In'] : ['Check In'])
          ])
        ])
      );

      body.appendChild(
        el('div', { class: 'card' }, [
          el('div', { class: 'row' }, [
            el('div', {}, [
              el('strong', { text: 'Flame Test Simulation' }),
              el('div', { class: 'muted', text: `Successes today: ${me.simCountToday}/3 (10-min cooldown)` })
            ]),
            el('button', {
              class: 'btn amber',
              disabled: !benchPlacement,
              text: benchPlacement ? 'Run Flame Test' : 'Place Bench First',
              onClick: () => openSimulationModal(benchPlacement.id)
            })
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
                el('span', { class: 'badge amber', text: `+${q.reward} Coins` })
              ]),
              el('div', { class: 'row' }, [
                el('span', { class: 'muted', text: `Progress: ${progText}` }),
                el('button', {
                  class: 'btn primary',
                  disabled: !q.eligible || q.claimed,
                  onClick: async () => {
                    try {
                      const res = await api.claimQuest(q.id);
                      showToast(`Claimed +${res.token} Coins`);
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
    if (state.hostAvatar) {
      const dist = pos.distanceTo(state.hostAvatar.group.position);
      if (dist <= 1.75) {
        return {
          key: `challenge:${state.visiting.visitId}`,
          icon: 'wave',
          label: `Challenge ${state.visiting.host.display_name} (Space)`,
          run: () => {
            state.playerAvatar.triggerWave();
            state.hostAvatar.triggerWave();
            openVisitChallengeDrawer({
              drawer,
              visitId: state.visiting.visitId,
              hostName: state.visiting.host.display_name,
              refreshUser: refreshUserData,
              showToast,
              onCelebration: triggerCelebration,
              state
            });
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

  // Own lab stations: Bench/Titrate Flame Test, Periodic Table Practice, Exit Door Visit
  const placements = state.lab?.placements || [];
  let nearestBench = null;
  let nearestDist = Infinity;
  for (const p of placements) {
    if ((p.item_id !== 'bench' && p.item_id !== 'titrate') || (p.layer && p.layer !== 'floor')) continue;
    const cx = p.x + p.w / 2 - 5;
    const cz = p.z + p.d / 2 - 5;
    const d = Math.hypot(pos.x - cx, pos.z - cz);
    if (d <= 1.55 && d < nearestDist) {
      nearestDist = d;
      nearestBench = p;
    }
  }
  if (nearestBench) {
    return {
      key: `sim:${nearestBench.id}`,
      icon: 'flame',
      label: 'Flame Test (Space)',
      run: () => openSimulationModal(nearestBench.id)
    };
  }

  if (pos.z <= -3.3 && pos.x >= -1.8 && pos.x <= 1.8) {
    return {
      key: 'study_wall',
      icon: 'flask',
      label: 'Chemistry Practice (Space)',
      run: () =>
        openStudyDrawer({
          drawer,
          state,
          refreshUser: refreshUserData,
          showToast,
          onCelebration: triggerCelebration,
          makeSkipBtn: makeSkipFxBtn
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

  const [catRes, invRes, labRes] = await Promise.all([api.getCatalog(), api.getInventory(), api.getLab()]);
  state.catalog = catRes.items;
  state.catalogById = new Map(catRes.items.map((i) => [i.item_id, i]));
  state.inventory = invRes.items;
  state.lab = labRes;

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
      onActorClick: (actor) => {
        actor.triggerWave();
        if (state.visiting && actor === state.hostAvatar) {
          state.playerAvatar.triggerWave();
          openVisitChallengeDrawer({
            drawer,
            visitId: state.visiting.visitId,
            hostName: state.visiting.host.display_name,
            refreshUser: refreshUserData,
            showToast,
            onCelebration: triggerCelebration,
            state
          });
        } else if (!state.visiting) {
          openStudyDrawer({
            drawer,
            state,
            refreshUser: refreshUserData,
            showToast,
            onCelebration: triggerCelebration,
            makeSkipBtn: makeSkipFxBtn
          });
        }
      },
      onFurnitureClick: (entry) => {
        const id = entry?.item?.item_id;
        if (!id) return;
        if (id === 'bench' || id === 'titrate') {
          if (state.visiting) {
            openVideoTheater({ drawer, initialId: id === 'titrate' ? 'titration' : 'flame_test', showToast });
          } else {
            openBenchHub(entry.placement.id);
          }
        } else if (isWashStationItem(id)) {
          if (state.visiting) {
            state.room?.cinematic?.playWaterRinseFx(entry, 2.4);
            sound.playPop();
            state.playerAvatar?.say('Rinsing glassware!');
          } else {
            openTapStation(entry);
          }
        } else if (id === 'f01' || id === 'sofa') {
          const p = entry.root.position;
          state.playerAvatar?.setSitting(true, [p.x, p.z], entry.root.rotation.y, id === 'sofa' ? 0.22 : 0.26);
          state.playerAvatar?.say('Cozy break time!');
          sound.playPop();
        } else if (id === 'lamp' || id === 'f03' || id === 'beakers' || id === 'prism') {
          const on = state.room?.toggleFurnitureLight(entry);
          sound.playClick();
          state.playerAvatar?.say(on ? 'Glow ON' : 'Glow OFF');
        }
      },
      hasActiveSelection: () => Boolean(state.selectedInvToPlace || state.selectedPlacedId),
      onEditFurnitureClick: (entry) => {
        if (!state.editMode || !entry?.placement) return;
        const p = entry.placement;
        state.selectedPlacedId = p.id;
        state.selectedInvToPlace = null;
        state.placeRotation = p.rotation || 0;
        if (!p.layer || p.layer === 'floor') {
          state.room.setSelectedTile(p.x, p.z);
        }
        updateHud();
        showToast(`Selected ${entry.item?.name || p.item_id} — click floor to move, or Rotate!`);
      },
      onGridHover: async ({ x, z }) => {
        if (!state.editMode) return;
        const inv = state.selectedInvToPlace ||
          state.inventory.find((i) => i.id === state.selectedPlacedId);
        if (!inv) return;
        const item = state.catalogById.get(inv.item_id);
        const { candidate, host } = buildPlacementCandidate(inv, item, x, z, state.placeRotation, state.editDraft.placements);
        const valid = validateDraftPlacement(state.editDraft.placements, candidate);
        state.room.setSelectedTile(x, z);
        await state.room.showPreview(
          item,
          inv.variant_id,
          candidate.x,
          candidate.z,
          candidate.rotation,
          candidate.w,
          candidate.d,
          valid,
          { layer: candidate.layer, surfaceY: host ? (SURFACE_HEIGHTS[host.item_id] ?? 0.80) : 0 }
        );
      },
      onGridTap: async ({ x, z }) => {
        if (!state.editMode) return;
        if (state.selectedInvToPlace || state.selectedPlacedId) {
          const inv = state.selectedInvToPlace ||
            state.inventory.find((i) => i.id === state.selectedPlacedId);
          const item = state.catalogById.get(inv.item_id);
          const { candidate, host } = buildPlacementCandidate(inv, item, x, z, state.placeRotation, state.editDraft.placements);
          if (!validateDraftPlacement(state.editDraft.placements, candidate)) {
            showToast(item.heightTier === 'H' ? 'Tall furniture must sit near a room wall' : 'Cannot place here — overlaps another item or boundary');
            return;
          }
          pushUndo();
          const idx = state.editDraft.placements.findIndex((p) => p.id === inv.id);
          if (idx >= 0) state.editDraft.placements[idx] = candidate;
          else state.editDraft.placements.push(candidate);
          state.selectedInvToPlace = null;
          state.selectedPlacedId = inv.id;
          state.room.clearPreview();
          updateHud();
          await refreshScene();
          if (host) showToast(`Snapped ${item.name} onto ${state.catalogById.get(host.item_id)?.name || 'surface'}`);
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

    window.addEventListener('resize', () => state.room?.resize());
    let lastTs = performance.now();
    const tick = (ts) => {
      const dt = Math.min(0.1, (ts - lastTs) / 1000);
      lastTs = ts;
      if (state.playerAvatar && state.movement) {
        const mv = state.movement.getVector();
        state.playerAvatar.setMoveInput(mv.x, mv.y);
        state.playerAvatar.update(dt);
      }
      if (state.hostAvatar && state.playerAvatar) {
        const dist = state.hostAvatar.group.position.distanceTo(state.playerAvatar.group.position);
        state.hostAvatar.setNearbyPlayer(dist <= 1.85 ? state.playerAvatar.group.position : null);
        state.hostAvatar.update(dt);
      }
      updateProximityPrompt();
      state.room?.update(dt);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  updateHud();
  await refreshScene({ respawn: state.needsRespawn });
  if (!state.lab?.shell_style?.styleChosen && !state.visiting && !state.editMode && !drawer.currentName) {
    openStarterStyleModal({ firstTime: true });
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
  const msUntilMidnight =
    ((23 - hkTime.getHours()) * 3600 + (59 - hkTime.getMinutes()) * 60 + (62 - hkTime.getSeconds())) * 1000;
  setTimeout(() => {
    if (state.boot && !state.boot.me?.must_change) {
      refreshUserData().catch(() => {});
    }
    scheduleHkMidnightRefresh();
  }, Math.max(5000, msUntilMidnight));
}
scheduleHkMidnightRefresh();

// Boot
api
  .bootstrap()
  .then(() => initSession())
  .catch(() => {
    showLoginOverlay('login');
  });
