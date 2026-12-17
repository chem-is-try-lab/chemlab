import './styles.css';
import { api, setCsrfToken } from './api.js';
import { LabRoom } from './room.js';
import { LabAvatar } from './avatar.js';
import { RoomInput } from './input.js';
import { DrawerController, el } from './drawer.js';
import { openStudyDrawer, openVisitChallengeDrawer } from './study.js';

const appEl = document.getElementById('app');
appEl.innerHTML = `
  <div id="scene-wrap"><canvas id="scene-canvas"></canvas></div>
  <div id="nameplate-layer"></div>
  <div id="hud-root"></div>
  <div id="drawer-root"></div>
  <div id="toast" class="toast" hidden></div>
  <div id="login-root"></div>
`;

const hudRoot = document.getElementById('hud-root');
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
  lightMode: 'morning',
  room: null,
  avatar: null
};

const drawer = new DrawerController(drawerRoot, toastEl, () => {
  updateHud();
});
const showToast = (msg, ms) => drawer.showToast(msg, ms);

// Client-side layout validator matching server rules for instant placement feedback
function validateDraftPlacement(draftPlacements, candidate) {
  const grid = new Set();
  for (const p of draftPlacements) {
    if (p.id === candidate.id) continue;
    for (let dz = 0; dz < p.d; dz++) {
      for (let dx = 0; dx < p.w; dx++) {
        grid.add(`${p.x + dx},${p.z + dz}`);
      }
    }
  }
  const item = state.catalogById.get(candidate.item_id);
  if (!item) return false;
  if (candidate.x < 0 || candidate.z < 0 || candidate.x + candidate.w > 8 || candidate.z + candidate.d > 8) return false;
  if (item.heightTier === 'H' && candidate.x !== 0 && candidate.z !== 0) return false;
  for (let dz = 0; dz < candidate.d; dz++) {
    for (let dx = 0; dx < candidate.w; dx++) {
      const k = `${candidate.x + dx},${candidate.z + dz}`;
      if (k === '7,7' || grid.has(k)) return false;
      grid.add(k);
    }
  }
  // BFS from (7,7) >= 6 reachable cells
  const visited = new Set(['7,7']);
  const q = [[7, 7]];
  while (q.length > 0) {
    const [cx, cz] = q.shift();
    for (const [nx, nz] of [[cx + 1, cz], [cx - 1, cz], [cx, cz + 1], [cx, cz - 1]]) {
      if (nx < 0 || nx > 7 || nz < 0 || nz > 7) continue;
      const k = `${nx},${nz}`;
      if (grid.has(k) || visited.has(k)) continue;
      visited.add(k);
      q.push([nx, nz]);
    }
  }
  return visited.size >= 6;
}

function avatarIdsToVariantMap(avatarIdsObj) {
  const out = {};
  for (const [slot, invId] of Object.entries(avatarIdsObj || {})) {
    const inv = state.inventory.find((i) => i.id === invId);
    if (inv) out[slot] = inv.variant_id;
  }
  return out;
}

async function refreshScene() {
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

  // Auto-align lighting to theme default if user hasn't manually overridden? Keep current or subtle default
  await state.room.setPlacements(activeLab.placements || [], state.catalogById);
  state.avatar.updatePlacements(activeLab.placements || []);

  if (state.visiting) {
    await state.avatar.load(state.visiting.host.display_name, state.visiting.host.avatar, state.catalogById);
  } else {
    const bootMe = state.boot.me;
    await state.avatar.load(bootMe.display_name, avatarIdsToVariantMap(state.lab.avatar), state.catalogById);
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

function updateHud() {
  hudRoot.innerHTML = '';
  if (!state.boot || state.boot.me?.must_change) return;

  const me = state.boot.me;
  const dayText =
    state.boot.days === 0
      ? '今天考試'
      : state.boot.days < 0
        ? '辛苦了'
        : `DSE Chemistry · 尚餘 ${state.boot.days} 天`;

  const topBar = el('div', { class: 'hud-top' }, [
    el('div', { class: 'hud-pill' }, [
      el('strong', { text: dayText }),
      el('div', { class: 'hud-stats' }, [
        el('span', { class: 'badge', text: `Lv.${me.level}` }),
        el('span', { class: 'badge', text: `EXP ${me.exp}` }),
        el('span', { class: 'badge amber', text: `🪙 ${me.tokens}` })
      ])
    ]),
    el('div', { class: 'hud-actions' }, [
      el('button', {
        class: 'icon-btn',
        title: '切換燈光',
        text: state.lightMode === 'morning' ? '☀️ 晨' : state.lightMode === 'dusk' ? '🌇 暮' : '🌙 夜',
        onClick: () => {
          const order = ['morning', 'dusk', 'night'];
          const next = order[(order.indexOf(state.lightMode) + 1) % order.length];
          state.lightMode = next;
          state.manualLightOverride = true;
          state.room?.applyLightingMode(next, false);
          updateHud();
        }
      }),
      el('button', {
        class: `icon-btn ${state.showAll ? 'active' : ''}`,
        text: state.showAll ? '顯示全部 ✓' : '防遮擋',
        onClick: () => {
          state.showAll = !state.showAll;
          state.room?.setShowAll(state.showAll);
          updateHud();
        }
      }),
      el('button', {
        class: 'icon-btn',
        text: '⚙',
        title: '帳號設定',
        onClick: openAccountDrawer
      })
    ])
  ]);
  hudRoot.appendChild(topBar);

  if (state.visiting) {
    const v = state.visiting;
    hudRoot.appendChild(
      el('div', { class: 'visit-banner' }, [
        el('span', { text: `正在探訪：${v.host.display_name}（點角色可揮手答題）` }),
        el('button', {
          class: `btn ${v.liked ? 'amber' : ''}`,
          style: 'min-height:34px;padding:4px 10px',
          text: v.liked ? '❤️ 已讚' : '🤍 讚',
          onClick: async () => {
            try {
              const res = await api.likeVisit(v.visitId, !v.liked);
              v.liked = res.liked;
              updateHud();
            } catch (err) {
              showToast(err.message);
            }
          }
        }),
        el('button', {
          class: 'btn',
          style: 'min-height:34px;padding:4px 10px',
          text: '返回我的實驗室',
          onClick: async () => {
            state.visiting = null;
            updateHud();
            await refreshScene();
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
          text: '挑選家具/換裝',
          onClick: openLayoutDrawer
        }),
        el('button', {
          class: 'btn',
          text: `旋轉 ${state.placeRotation}°`,
          onClick: () => {
            state.placeRotation = (state.placeRotation + 90) % 360;
            if (state.selectedPlacedId) {
              rotateSelectedPlaced();
            }
            updateHud();
          }
        }),
        el('button', {
          class: 'btn',
          disabled: !state.selectedPlacedId,
          text: '收回倉庫',
          onClick: removeSelectedPlaced
        }),
        el('button', {
          class: 'btn',
          disabled: state.editUndoStack.length === 0,
          text: '撤回',
          onClick: undoEdit
        }),
        el('button', {
          class: 'btn primary',
          text: '確認存檔',
          onClick: saveLabLayout
        }),
        el('button', {
          class: 'btn',
          text: '取消',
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
      text: '練習',
      onClick: () => openStudyDrawer({ drawer, state, refreshUser: refreshUserData, showToast })
    }),
    el('button', {
      class: `nav-btn ${drawer.currentName === 'shop' ? 'active' : ''}`,
      text: '商店',
      onClick: openShopDrawer
    }),
    el('button', {
      class: `nav-btn ${state.editMode ? 'active' : ''}`,
      text: '佈置',
      onClick: enterEditMode
    }),
    el('button', {
      class: `nav-btn ${drawer.currentName === 'visits' ? 'active' : ''}`,
      text: '探訪',
      onClick: () => openVisitsDrawer('peers')
    }),
    el('button', {
      class: `nav-btn ${drawer.currentName === 'quests' ? 'active' : ''}`,
      text: state.boot.me.checkedInToday ? '任務' : '任務 •',
      onClick: openQuestsDrawer
    })
  ]);
  hudRoot.appendChild(nav);
}

// ---------- Account / Login / Password ----------
function showLoginOverlay(mode = 'login', prefillUser = '') {
  loginRoot.innerHTML = '';
  const card = el('div', { class: 'drawer-card', style: 'max-width:400px;padding:20px;gap:12px;' });

  if (mode === 'login') {
    const userIn = el('input', { class: 'input', placeholder: '帳號（例如 class_01 或 teacher）', value: prefillUser });
    const passIn = el('input', { class: 'input', type: 'password', placeholder: '密碼' });
    const submitBtn = el('button', {
      class: 'btn primary',
      text: '進入微光化學室',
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
      el('h2', { class: 'drawer-title', text: '微光化學室 · 登入' }),
      el('p', { class: 'muted', text: '香港 DSE 化學練習與專屬實驗室' }),
      userIn,
      passIn,
      submitBtn
    );
  } else {
    const oldIn = el('input', { class: 'input', type: 'password', placeholder: '初始密碼' });
    const newIn = el('input', { class: 'input', type: 'password', placeholder: '新密碼（至少 12 個字元）' });
    const submitBtn = el('button', {
      class: 'btn primary',
      text: '設定新密碼並重新登入',
      onClick: async () => {
        try {
          await api.changePassword(oldIn.value, newIn.value);
          setCsrfToken('');
          showToast('密碼已更新，請使用新密碼重新登入');
          showLoginOverlay('login', prefillUser);
        } catch (err) {
          showToast(err.message);
        }
      }
    });
    card.append(
      el('h2', { class: 'drawer-title', text: '首次登入更改密碼' }),
      el('p', { class: 'muted', text: '為保障帳號安全，首次登入須設定至少 12 字元的新密碼。' }),
      oldIn,
      newIn,
      submitBtn
    );
  }

  loginRoot.appendChild(el('div', { class: 'login-overlay' }, [card]));
}

function openAccountDrawer() {
  const me = state.boot.me;
  drawer.open('account', '帳號與暱稱設定', (body) => {
    const nickIn = el('input', { class: 'input', value: me.display_name, maxlength: '24' });
    body.appendChild(
      el('div', { class: 'card' }, [
        el('strong', { text: `帳號：${me.username}（${me.role === 'teacher' ? '教師' : '學生'}）` }),
        el('p', { class: 'muted', text: state.boot.milestone }),
        el('label', { text: '公開暱稱（1–12 字）' }),
        nickIn,
        el('button', {
          class: 'btn primary',
          text: '更新暱稱',
          onClick: async () => {
            try {
              await api.updateNickname(nickIn.value);
              await refreshUserData();
              showToast('暱稱已更新');
            } catch (err) {
              showToast(err.message);
            }
          }
        })
      ])
    );

    const oldIn = el('input', { class: 'input', type: 'password', placeholder: '目前密碼' });
    const newIn = el('input', { class: 'input', type: 'password', placeholder: '新密碼（至少 12 字元）' });
    body.appendChild(
      el('div', { class: 'card' }, [
        el('strong', { text: '變更密碼' }),
        oldIn,
        newIn,
        el('button', {
          class: 'btn',
          text: '修改密碼',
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
        text: '登出',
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

// ---------- Shop ----------
function openShopDrawer() {
  let activeTab = 'free';
  const selectedVariantByItem = new Map();

  const render = () => {
    const me = state.boot.me;
    drawer.open('shop', `共通商店 · 🪙 ${me.tokens}`, (body) => {
      const tabs = [
        ['free', `免費家具 (${me.free_items_claimed}/10)`],
        ['furniture', '付費家具'],
        ['wear', '穿戴造型'],
        ['theme', '實驗室主題'],
        ['skill', '答題技能']
      ];
      body.appendChild(
        el('div', { class: 'tabs' }, tabs.map(([id, label]) =>
          el('button', {
            class: `tab-btn ${activeTab === id ? 'active' : ''}`,
            text: label,
            onClick: () => {
              activeTab = id;
              render();
            }
          })
        ))
      );

      const list = state.catalog.filter((i) => {
        if (activeTab === 'free') return i.is_free;
        if (activeTab === 'furniture') return i.kind === 'furniture' && !i.is_free;
        return i.kind === activeTab;
      });

      const grid = el('div', { class: 'grid-cards' });
      for (const item of list) {
        const curVarId = selectedVariantByItem.get(item.item_id) || item.variants[0]?.variant_id;
        const curVar = item.variants.find((v) => v.variant_id === curVarId) || item.variants[0];
        const locked = me.level < item.min_level;
        const alreadyOwnedSingle =
          (item.kind === 'wear' && state.inventory.some((x) => x.item_id === item.item_id && x.variant_id === curVar.variant_id)) ||
          (item.kind === 'theme' && state.inventory.some((x) => x.item_id === item.item_id));
        const cantAfford = !item.is_free && me.tokens < item.price;
        const freeExhausted = item.is_free && me.free_items_claimed >= 10;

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
                onClick: () => {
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
            : item.slot || (item.kind === 'theme' ? '主題' : '技能');

        grid.appendChild(
          el('div', { class: 'card' }, [
            el('div', { class: 'row' }, [
              el('strong', { text: item.name }),
              el('span', { class: 'badge', text: `Lv.${item.min_level}` })
            ]),
            el('span', { class: 'muted', text: `${sizeText} · ${curVar?.name || ''}` }),
            item.variants.length > 1 ? swatchRow : null,
            el('button', {
              class: `btn ${item.is_free ? 'primary' : 'amber'}`,
              disabled: locked || alreadyOwnedSingle || cantAfford || freeExhausted,
              text: locked
                ? `需 Lv.${item.min_level}`
                : alreadyOwnedSingle
                  ? '已擁有'
                  : item.is_free
                    ? freeExhausted
                      ? '額度已滿'
                      : '免費領取'
                    : `${item.price} 幣購買`,
              onClick: async () => {
                try {
                  if (item.is_free) {
                    await api.claimFree(item.item_id, curVar.variant_id);
                    showToast(`已領取 ${item.name}`);
                  } else {
                    await api.purchase(item.item_id, curVar.variant_id);
                    showToast(`已購買 ${item.name}（${curVar.name}）`);
                  }
                  await refreshUserData();
                  render();
                } catch (err) {
                  showToast(err.message);
                }
              }
            })
          ])
        );
      }
      body.appendChild(grid);
    });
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
    placements: structuredClone(state.lab.placements)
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
  const nextRot = (p.rotation + 90) % 360;
  const rotated = nextRot === 90 || nextRot === 270;
  const w = rotated ? item.footprint[1] : item.footprint[0];
  const d = rotated ? item.footprint[0] : item.footprint[1];
  const candidate = { ...p, rotation: nextRot, w, d };
  if (!validateDraftPlacement(state.editDraft.placements, candidate)) {
    showToast('旋轉後會碰撞或超出邊界');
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
  const candidateList = state.editDraft.placements.filter((_, i) => i !== idx);
  if (candidateList.length > 0 && !validateDraftPlacement(candidateList, candidateList[0])) {
    showToast('無法移除');
    return;
  }
  pushUndo();
  state.editDraft.placements.splice(idx, 1);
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
      placements: state.editDraft.placements
    });
    state.editMode = false;
    state.editDraft = null;
    state.selectedInvToPlace = null;
    state.selectedPlacedId = null;
    state.room.setEditMode(false);
    state.room.setSelectedTile(null);
    await refreshUserData();
    showToast(`佈置已保存（版本 #${res.revision}）`);
  } catch (err) {
    showToast(err.message);
  }
}

function openLayoutDrawer() {
  let tab = 'place';
  const render = () => {
    drawer.open('layout', '實驗室佈置與換裝', (body) => {
      body.appendChild(
        el('div', { class: 'tabs' }, [
          el('button', { class: `tab-btn ${tab === 'place' ? 'active' : ''}`, text: '擺放倉庫', onClick: () => { tab = 'place'; render(); } }),
          el('button', { class: `tab-btn ${tab === 'placed' ? 'active' : ''}`, text: '已擺清單（選取遮擋物）', onClick: () => { tab = 'placed'; render(); } }),
          el('button', { class: `tab-btn ${tab === 'theme' ? 'active' : ''}`, text: '房間主題', onClick: () => { tab = 'theme'; render(); } }),
          el('button', { class: `tab-btn ${tab === 'wear' ? 'active' : ''}`, text: '角色換裝', onClick: () => { tab = 'wear'; render(); } })
        ])
      );

      if (tab === 'place') {
        const placedSet = new Set(state.editDraft.placements.map((p) => p.id));
        const available = state.inventory.filter((inv) => {
          const item = state.catalogById.get(inv.item_id);
          return item && (item.kind === 'starter' || item.kind === 'furniture') && !placedSet.has(inv.id);
        });
        if (available.length === 0) {
          body.appendChild(el('p', { class: 'muted', text: '倉庫沒有未擺放的家具，可先到商店領取免費家具或購買新品！' }));
        } else {
          body.appendChild(el('p', { class: 'muted', text: '選取家具後關閉視窗，點擊房間地板格位即可擺放。' }));
          const grid = el('div', { class: 'grid-cards' });
          for (const inv of available) {
            const item = state.catalogById.get(inv.item_id);
            const v = item.variants.find((x) => x.variant_id === inv.variant_id);
            grid.appendChild(
              el('div', { class: `card ${state.selectedInvToPlace?.id === inv.id ? 'selected' : ''}` }, [
                el('strong', { text: item.name }),
                el('span', { class: 'muted', text: `${v?.name || ''} · ${item.footprint[0]}×${item.footprint[1]} ${item.heightTier}` }),
                el('button', {
                  class: 'btn primary',
                  text: '選取擺放',
                  onClick: () => {
                    state.selectedInvToPlace = inv;
                    state.selectedPlacedId = null;
                    drawer.close();
                    showToast(`請點選地板格位擺放 ${item.name}`);
                  }
                })
              ])
            );
          }
          body.appendChild(grid);
        }
      } else if (tab === 'placed') {
        const grid = el('div', { class: 'grid-cards' });
        for (const p of state.editDraft.placements) {
          const item = state.catalogById.get(p.item_id);
          grid.appendChild(
            el('div', { class: `card ${state.selectedPlacedId === p.id ? 'selected' : ''}` }, [
              el('strong', { text: item?.name || p.item_id }),
              el('span', { class: 'muted', text: `格位 (${p.x}, ${p.z}) · ${p.w}×${p.d} · ${p.rotation}°` }),
              el('button', {
                class: 'btn',
                text: '選取此件',
                onClick: () => {
                  state.selectedPlacedId = p.id;
                  state.selectedInvToPlace = null;
                  state.placeRotation = p.rotation;
                  state.room.setSelectedTile(p.x, p.z);
                  drawer.close();
                  updateHud();
                  showToast(`已選取 ${item?.name}，可點地板移動、旋轉或收回倉庫`);
                }
              })
            ])
          );
        }
        body.appendChild(grid);
      } else if (tab === 'theme') {
        const themes = state.inventory.filter((inv) => state.catalogById.get(inv.item_id)?.kind === 'theme');
        body.appendChild(
          el('button', {
            class: `btn ${state.editDraft.theme_id === null ? 'primary' : ''}`,
            text: '預設素色實驗室',
            onClick: async () => {
              pushUndo();
              state.editDraft.theme_id = null;
              await refreshScene();
              render();
            }
          })
        );
        for (const t of themes) {
          const item = state.catalogById.get(t.item_id);
          body.appendChild(
            el('button', {
              class: `btn ${state.editDraft.theme_id === t.id ? 'primary' : ''}`,
              text: item.name,
              onClick: async () => {
                pushUndo();
                state.editDraft.theme_id = t.id;
                await refreshScene();
                render();
              }
            })
          );
        }
      } else if (tab === 'wear') {
        const slots = [['Head', '頭部'], ['Face', '臉部'], ['Body', '身體'], ['Back', '背部']];
        const draftAvatar = { ...state.lab.avatar };
        for (const [slot, label] of slots) {
          const owned = state.inventory.filter((inv) => state.catalogById.get(inv.item_id)?.slot === slot);
          const sel = el('select', { class: 'select' }, [
            el('option', { value: '', text: `（未裝備 ${label}）` }),
            ...owned.map((inv) => {
              const item = state.catalogById.get(inv.item_id);
              const v = item.variants.find((x) => x.variant_id === inv.variant_id);
              return el('option', {
                value: String(inv.id),
                selected: draftAvatar[slot] === inv.id,
                text: `${item.name}（${v?.name || ''}）`
              });
            })
          ]);
          sel.addEventListener('change', async () => {
            const val = sel.value ? Number(sel.value) : null;
            if (val === null) delete draftAvatar[slot];
            else draftAvatar[slot] = val;
            try {
              const res = await api.saveAvatar(state.lab.avatar_rev, draftAvatar);
              state.lab.avatar = { ...draftAvatar };
              state.lab.avatar_rev = res.avatar_rev;
              await refreshUserData();
              showToast('角色穿戴已更新');
            } catch (err) {
              showToast(err.message);
            }
          });
          body.appendChild(el('div', { class: 'row' }, [el('strong', { text: label }), sel]));
        }
      }
    });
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
    drawer.open('visits', '探訪與訪客日誌', (body) => {
      body.appendChild(
        el('div', { class: 'tabs' }, [
          el('button', {
            class: `tab-btn ${activeTab === 'peers' ? 'active' : ''}`,
            text: '探訪同學',
            onClick: () => {
              activeTab = 'peers';
              render();
            }
          }),
          el('button', {
            class: `tab-btn ${activeTab === 'log' ? 'active' : ''}`,
            text: '訪客日誌',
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
            el('span', { class: 'muted', text: '每日答對不同場主首題各 +3 EXP（最多 3 位）' }),
            el('button', {
              class: 'btn',
              text: '換一批同學',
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
                el('strong', { text: `🎓 ${teacher.display_name}` }),
                el('button', {
                  class: 'btn amber',
                  text: '探訪老師',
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
              el('span', { class: 'muted', text: `穿戴 ${Object.keys(p.avatar || {}).length} 件` }),
              el('button', {
                class: 'btn primary',
                text: '拜訪房間',
                onClick: () => enterVisit(p.id)
              })
            ])
          );
        }
        body.appendChild(grid);
      } else {
        if (logLoading && !logLoaded) {
          body.appendChild(el('p', { class: 'muted', text: '載入訪客紀錄中…' }));
          return;
        }
        if (logError && !logLoaded) {
          body.appendChild(el('p', { text: logError }));
          return;
        }
        if (logRows.length === 0) {
          body.appendChild(el('p', { class: 'muted', text: '暫未有同學來訪。' }));
          return;
        }
        for (const r of logRows) {
          const dt = new Date(r.visited_at * 1000).toLocaleString('zh-HK', { timeZone: 'Asia/Hong_Kong' });
          body.appendChild(
            el('div', { class: 'card' }, [
              el('div', { class: 'row' }, [
                el('strong', { text: r.display_name }),
                el('span', { class: 'muted', text: dt })
              ]),
              el('div', { class: 'row' }, [
                el('span', { class: 'badge', text: r.liked ? '❤️ 已按讚' : '未按讚' }),
                el('span', { class: 'badge amber', text: r.challenge_done ? '挑戰成功 ✓' : '未完成挑戰' })
              ])
            ])
          );
        }
        if (nextCursor) {
          body.appendChild(
            el('button', {
              class: 'btn',
              text: '載入更多',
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
    drawer.close();
    updateHud();
    await refreshScene();
    showToast(`已進入 ${res.host.display_name} 的實驗室，點擊角色可開始挑戰！`);
  } catch (err) {
    showToast(err.message);
  }
}

// ---------- Daily Checkin, Simulation, Quests ----------
async function openSimulationModal(invId) {
  try {
    const sim = await api.startSim(invId);
    drawer.open('sim', `實驗室模擬：${sim.ion} 焰色反應`, (body) => {
      body.appendChild(el('p', { text: `請選出 ${sim.ion} 進行焰色試驗時的火焰顏色（限時 ${sim.ttl} 秒）：` }));
      for (const opt of sim.options) {
        body.appendChild(
          el('button', {
            class: 'btn choice-btn',
            text: opt,
            onClick: async () => {
              try {
                const res = await api.submitSim(sim.id, opt);
                if (res.balance) await refreshUserData();
                body.innerHTML = '';
                body.appendChild(
                  el('div', { class: 'card' }, [
                    el('strong', { text: res.passed ? '實驗結果正確！' : '焰色判斷錯誤' }),
                    el('p', {
                      text: res.passed
                        ? `獲得 +${res.token} 幣、+${res.exp} EXP（今日尚餘 ${res.remaining} 次）`
                        : `今日尚餘 ${res.remaining} 次（冷卻 10 分鐘後可再試）`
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
    });
  } catch (err) {
    showToast(err.message);
  }
}

async function openQuestsDrawer() {
  drawer.open('quests', '每日簽到 · 模擬實驗 · 特別任務', (body) => {
    body.appendChild(el('p', { class: 'muted', text: '載入任務中…' }));
  });
  try {
    const qRes = await api.getQuests();
    const render = (quests) => {
      const me = state.boot.me;
      const benchPlacement = state.lab.placements.find((p) => p.item_id === 'bench' || p.item_id === 'titrate');

      drawer.open('quests', '每日簽到 · 模擬實驗 · 特別任務', (body) => {
        body.appendChild(
          el('div', { class: 'card' }, [
            el('div', { class: 'row' }, [
              el('div', {}, [
                el('strong', { text: `每日簽到（目前連簽 ${me.streakCount} 天）` }),
                el('div', { class: 'muted', text: '連續第 7 天額外贈送概念提示卡！' })
              ]),
              el('button', {
                class: 'btn primary',
                disabled: me.checkedInToday,
                text: me.checkedInToday ? '今日已簽到 ✓' : '立即簽到',
                onClick: async () => {
                  try {
                    const res = await api.checkin();
                    showToast(`簽到成功！+${res.token} 幣、+${res.exp} EXP${res.gift ? ' + 提示卡！' : ''}`);
                    await refreshUserData();
                    openQuestsDrawer();
                  } catch (err) {
                    showToast(err.message);
                  }
                }
              })
            ])
          ])
        );

        body.appendChild(
          el('div', { class: 'card' }, [
            el('div', { class: 'row' }, [
              el('div', {}, [
                el('strong', { text: '焰色反應模擬實驗' }),
                el('div', { class: 'muted', text: `今日已成功 ${me.simCountToday}/3 次（冷卻 10 分鐘）` })
              ]),
              el('button', {
                class: 'btn amber',
                disabled: !benchPlacement,
                text: benchPlacement ? '開始模擬' : '需擺放實驗桌',
                onClick: () => openSimulationModal(benchPlacement.id)
              })
            ])
          ])
        );

        if (me.role === 'teacher') {
          const titleIn = el('input', { class: 'input', placeholder: '任務名稱（例如：酸鹼小週）' });
          const kindSel = el('select', { class: 'select' }, [
            el('option', { value: 'solve', text: '解題數量 (solve)' }),
            el('option', { value: 'streak', text: '連續簽到 (streak)' }),
            el('option', { value: 'visit', text: '探訪挑戰 (visit)' }),
            el('option', { value: 'accuracy', text: '單元首答率 % (accuracy)' })
          ]);
          const unitIn = el('input', { class: 'input', placeholder: '單元名稱（accuracy 必填，例如：酸與鹼）' });
          const targetIn = el('input', { class: 'input', type: 'number', value: '5', placeholder: '目標值' });
          const rewardIn = el('input', { class: 'input', type: 'number', value: '12', placeholder: '獎勵幣 (1-100)' });
          const daysIn = el('input', { class: 'input', type: 'number', value: '7', placeholder: '天數' });

          body.appendChild(
            el('div', { class: 'card', style: 'background:#fdecd8;' }, [
              el('strong', { text: '🎓 教師發布特別任務' }),
              titleIn,
              kindSel,
              unitIn,
              el('div', { class: 'row' }, [targetIn, rewardIn, daysIn]),
              el('button', {
                class: 'btn amber',
                text: '發布任務',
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
                    showToast('已發布特別任務');
                    openQuestsDrawer();
                  } catch (err) {
                    showToast(err.message);
                  }
                }
              })
            ])
          );
        }

        body.appendChild(el('strong', { text: '特別任務進度' }));
        if (quests.length === 0) {
          body.appendChild(el('p', { class: 'muted', text: '目前沒有特別任務。' }));
        } else {
          for (const q of quests) {
            const progText =
              q.kind === 'accuracy'
                ? `${q.value}/${q.denominator}（目標 ≥${q.target}%，最少 ${q.min_n} 題，期末領取）`
                : `${q.value}/${q.target}`;
            body.appendChild(
              el('div', { class: 'card' }, [
                el('div', { class: 'row' }, [
                  el('strong', { text: q.title }),
                  el('span', { class: 'badge amber', text: `+${q.reward} 幣` })
                ]),
                el('div', { class: 'row' }, [
                  el('span', { class: 'muted', text: `進度：${progText}` }),
                  el('button', {
                    class: 'btn primary',
                    disabled: !q.eligible || q.claimed,
                    text: q.claimed ? '已領取 ✓' : q.eligible ? '領取獎勵' : '未達標',
                    onClick: async () => {
                      try {
                        const res = await api.claimQuest(q.id);
                        showToast(`已領取任務獎勵 +${res.token} 幣`);
                        await refreshUserData();
                        openQuestsDrawer();
                      } catch (err) {
                        showToast(err.message);
                      }
                    }
                  })
                ])
              ])
            );
          }
        }
      });
    };
    render(qRes.rows);
  } catch (err) {
    showToast(err.message);
  }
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
    state.room = new LabRoom(canvas, boot.lighting);
    state.avatar = new LabAvatar(state.room);
    state.room.actor = state.avatar;

    new RoomInput(state.room, {
      isEditMode: () => state.editMode,
      onAvatarClick: () => {
        state.avatar.triggerWave();
        if (state.visiting) {
          openVisitChallengeDrawer({
            drawer,
            visitId: state.visiting.visitId,
            hostName: state.visiting.host.display_name,
            refreshUser: refreshUserData,
            showToast
          });
        } else {
          openStudyDrawer({ drawer, state, refreshUser: refreshUserData, showToast });
        }
      },
      onFurnitureClick: (entry) => {
        if (!state.visiting && (entry.item.item_id === 'bench' || entry.item.item_id === 'titrate')) {
          openSimulationModal(entry.placement.id);
        }
      },
      onGridHover: async ({ x, z }) => {
        if (!state.editMode) return;
        const inv = state.selectedInvToPlace ||
          state.inventory.find((i) => i.id === state.selectedPlacedId);
        if (!inv) return;
        const item = state.catalogById.get(inv.item_id);
        const rotated = state.placeRotation === 90 || state.placeRotation === 270;
        const w = rotated ? item.footprint[1] : item.footprint[0];
        const d = rotated ? item.footprint[0] : item.footprint[1];
        const candidate = { id: inv.id, item_id: inv.item_id, variant_id: inv.variant_id, x, z, rotation: state.placeRotation, w, d };
        const valid = validateDraftPlacement(state.editDraft.placements, candidate);
        state.room.setSelectedTile(x, z);
        await state.room.showPreview(item, inv.variant_id, x, z, state.placeRotation, w, d, valid);
      },
      onGridTap: async ({ x, z }) => {
        if (!state.editMode) return;
        if (state.selectedInvToPlace || state.selectedPlacedId) {
          const inv = state.selectedInvToPlace ||
            state.inventory.find((i) => i.id === state.selectedPlacedId);
          const item = state.catalogById.get(inv.item_id);
          const rotated = state.placeRotation === 90 || state.placeRotation === 270;
          const w = rotated ? item.footprint[1] : item.footprint[0];
          const d = rotated ? item.footprint[0] : item.footprint[1];
          const candidate = { id: inv.id, item_id: inv.item_id, variant_id: inv.variant_id, x, z, rotation: state.placeRotation, w, d };
          if (!validateDraftPlacement(state.editDraft.placements, candidate)) {
            showToast(item.heightTier === 'H' && x !== 0 && z !== 0 ? '高身家具須貼牆 (x=0 或 z=0)' : '此格位不可擺放');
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
          return;
        }
        // Tap existing placed furniture at tile
        const hit = state.editDraft.placements.find(
          (p) => x >= p.x && x < p.x + p.w && z >= p.z && z < p.z + p.d
        );
        if (hit) {
          state.selectedPlacedId = hit.id;
          state.placeRotation = hit.rotation;
          state.room.setSelectedTile(hit.x, hit.z);
          updateHud();
          showToast(`已選取 ${state.catalogById.get(hit.item_id)?.name}`);
        }
      }
    });

    window.addEventListener('resize', () => state.room?.resize());
    let lastTs = performance.now();
    const tick = (ts) => {
      const dt = Math.min(0.1, (ts - lastTs) / 1000);
      lastTs = ts;
      state.avatar?.update(dt);
      state.room?.update(dt);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  updateHud();
  await refreshScene();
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
