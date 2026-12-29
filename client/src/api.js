const CSRF_STORAGE_KEY = 'chemlab_csrf_token';
const CSRF_COOKIE_NAME = 'lab_csrf';

function readCookie(name) {
  if (typeof document === 'undefined') return '';
  const prefix = `${name}=`;
  for (const part of document.cookie.split(';')) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return '';
}

let csrfToken = sessionStorage.getItem(CSRF_STORAGE_KEY) || readCookie(CSRF_COOKIE_NAME) || '';

export function setCsrfToken(token) {
  csrfToken = token || '';
  if (csrfToken) {
    sessionStorage.setItem(CSRF_STORAGE_KEY, csrfToken);
  } else {
    sessionStorage.removeItem(CSRF_STORAGE_KEY);
  }
}

export function getCsrfToken() {
  return csrfToken || readCookie(CSRF_COOKIE_NAME) || '';
}

function makeUuid() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const ERROR_MESSAGES = {
  INVALID_CREDENTIALS: 'Incorrect username or password',
  RATE_LIMITED: 'Too many attempts — please wait a moment and try again',
  MUST_CHANGE_PASSWORD: 'You must change your initial password before continuing',
  PASSWORD_TOO_SHORT: 'New password must be 6–12 characters',
  PASSWORD_TOO_LONG: 'New password must be at most 12 characters',
  TEACHER_LAB_LOCKED: 'Teacher lab structure is fixed — only colours and palettes can be changed',
  STUDENT_FEMALE_ONLY: 'Student characters use female hairstyles and appearance styles',
  FINISH_NOT_UNLOCKED: 'Unlock this special finish in the Shop first',
  CHEER_DAILY_LIMIT: 'Daily cheer limit reached (5/5) — resets at 06:00 HKT',
  NOTE_COOLDOWN: 'Please wait 5 minutes before leaving another note here',
  NOTE_DAILY_LIMIT: 'Daily lab note limit reached (10/10)',
  NOTE_FORBIDDEN_CONTENT: 'Please keep lab notes friendly and respectful',
  INVALID_NOTE_LENGTH: 'Lab note must be 1–120 characters',
  CLASS_MISMATCH: 'Notes can only be left within your own class',
  DB_UNAVAILABLE: 'Database is busy — please retry in a moment',
  ORIGIN_WAKING: 'ChemLab server is waking up — please wait a moment',
  PASSWORD_UNCHANGED: 'New password must differ from your current password',
  INVALID_OLD_PASSWORD: 'Current password is incorrect',
  INVALID_DISPLAY_NAME: 'Nickname must be 1–12 characters (letters, numbers, spaces, or _)',
  FORBIDDEN_DISPLAY_NAME: 'Nickname contains restricted words or reserved teacher titles',
  FREE_LIMIT: 'You have claimed all 2 free starter apparatus',
  ALREADY_CLAIMED_FREE: 'You already claimed this item for free — repeat copies cost CHEM coins',
  LEVEL_TOO_LOW: 'Level requirement not yet met for this item',
  INSUFFICIENT_TOKENS: 'Not enough CHEM coins',
  ALREADY_OWNED: 'You already own this wearable or theme',
  REVISION_CONFLICT: 'Room version changed — please refresh and try again',
  HIGH_ITEM_NOT_ON_WALL: 'Tall furniture must sit near a room wall',
  TILE_COLLISION: 'Items cannot overlap here — move to clear floor space',
  OUT_OF_BOUNDS: 'Item extends outside the 10×10m lab interior',
  ENTRANCE_BLOCKED: 'Cannot block the lab entrance doorway',
  SURFACE_FULL: 'Tabletop or shelf already holds up to 3 props',
  INVALID_SURFACE_HOST: 'Place small props on a desk, shelf, or cabinet',
  WALL_SLOT_OCCUPIED: 'That wall slot already has a mounted item',
  INVALID_SHELL_STYLE: 'Unsupported wall, floor, or rug style',
  INSUFFICIENT_WALKABLE_SPACE: 'At least 6 walkable tiles must stay reachable from the entrance',
  ALREADY_CHECKED_IN: 'You have already checked in today',
  SIM_DAILY_LIMIT: 'Daily simulation limit reached (3/3)',
  SIM_COOLDOWN: 'Simulation is cooling down',
  SIM_EXPIRED: 'Simulation timed out — please start a new one',
  SKILL_DATA_UNAVAILABLE: 'No hint data available for this question (card not consumed)',
  QUEST_NOT_ELIGIBLE: 'Quest requirements not yet met',
  QUEST_ALREADY_CLAIMED: 'Quest reward already claimed',
  BENCH_LIMIT_EXCEEDED: 'Level up to unlock more experiment bench slots',
  MISSING_APPARATUS: 'Required clean apparatus not available — buy it or wash dirty glassware at the tap',
  MISSING_MATERIALS: 'Not enough consumable raw materials — buy more in the Shop or check in daily',
  BENCH_BUSY: 'This bench already has an active experiment running',
  EXPERIMENT_NOT_READY: 'This experiment is still running — wait until the timer completes',
  WASH_SLOTS_FULL: 'All washing tap slots are currently busy — upgrade your tap for more slots',
  APPARATUS_NOT_DIRTY: 'Only dirty apparatus need to be washed',
  APPARATUS_NOT_WASHABLE: 'Burners, balances, and fume hoods do not need washing!',
  BASIC_DAILY_LIMIT: 'Daily Practice complete (1/1) — resets tomorrow at 06:00 HKT!',
  BASIC_BANK_EXHAUSTED: 'Amazing! You have answered every unique basic practice question in the bank!',
  STYLE_SWITCH_REQUIRES_UPGRADE: 'Switching full architectural lab styles costs 5 CHEM coins — use Lab Style in Decoration Shop!',
  UPGRADE_REQUIRED: 'Unlock this room size or shape in the Decoration Shop first!',
  ALREADY_GREETED_TODAY: 'You already greeted this host today (resets at 06:00 HKT)',
  ALREADY_CHALLENGED_OWNER_TODAY: 'You already sent this lab owner a challenge today!',
  DAILY_CLASSMATE_VISIT_LIMIT: 'Daily classmate assist limit reached (3/3) — try the Teacher lab!',
  DAILY_TEACHER_VISIT_LIMIT: 'You already completed the Teacher lab challenge today (1/1)',
  ALREADY_ASSISTED_SETUP: 'You already assisted this active experiment setup',
  FAST_FORWARD_DISABLED: 'Fast-forward is only enabled in local demo mode',
  CSRF_INVALID: 'Security session refreshed — please retry your action'
};

export class ClientApiError extends Error {
  constructor(status, code, extra = {}) {
    super(ERROR_MESSAGES[code] || code);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export async function apiFetch(url, options = {}, { retryCsrf = true } = {}) {
  const method = String(options.method || 'GET').toUpperCase();
  const headers = { ...(options.headers || {}) };
  if (method !== 'GET' && method !== 'HEAD') {
    const token = getCsrfToken();
    if (token && !headers['X-CSRF-Token']) {
      headers['X-CSRF-Token'] = token;
    }
  }

  const res = await fetch(url, {
    ...options,
    method,
    headers,
    credentials: 'include'
  });

  if (res.status === 403 && retryCsrf && method !== 'GET' && method !== 'HEAD') {
    const clone = res.clone();
    const errBody = await clone.json().catch(() => ({}));
    if (errBody?.error?.code === 'CSRF_INVALID') {
      const bootRes = await fetch('/api/v1/bootstrap', { method: 'GET', credentials: 'include' });
      if (bootRes.ok) {
        const bootData = await bootRes.json().catch(() => ({}));
        if (bootData?.csrf) setCsrfToken(bootData.csrf);
      }
      return apiFetch(url, options, { retryCsrf: false });
    }
  }
  return res;
}

const SILENT_LOADING_PATHS = new Set(['/presence/heartbeat', '/bootstrap']);
let activeLoadingCount = 0;
let loadingShowTimer = null;
let loadingPillEl = null;

function inferLoadingLabel(path = '') {
  if (/\/(assist|challenge|practice|questions)/.test(path)) return 'Loading question…';
  if (/\/visits/.test(path)) return 'Entering lab…';
  if (/\/(purchase|materials\/buy|animal-skins\/buy|claim-free|room\/upgrade)/.test(path)) return 'Purchasing…';
  if (/\/experiments/.test(path)) return 'Preparing bench…';
  return 'Loading…';
}

export function setLoadingOverlay(visible, label = 'Loading…') {
  if (typeof document === 'undefined') return;
  if (!loadingPillEl) {
    loadingPillEl = document.createElement('div');
    loadingPillEl.className = 'global-loading-pill';
    loadingPillEl.setAttribute('role', 'status');
    loadingPillEl.setAttribute('aria-live', 'polite');
    loadingPillEl.innerHTML = '<span class="loading-spinner" aria-hidden="true"></span><span class="loading-pill-text"></span>';
    document.body.appendChild(loadingPillEl);
  }
  const txt = loadingPillEl.querySelector('.loading-pill-text');
  if (txt) txt.textContent = label;
  loadingPillEl.classList.toggle('visible', Boolean(visible));
}

function beginLoading(path) {
  if (typeof document === 'undefined' || SILENT_LOADING_PATHS.has(path)) return () => {};
  activeLoadingCount += 1;
  const label = inferLoadingLabel(path);
  if (!loadingShowTimer && activeLoadingCount === 1) {
    loadingShowTimer = setTimeout(() => {
      loadingShowTimer = null;
      if (activeLoadingCount > 0) setLoadingOverlay(true, label);
    }, 180);
  } else if (loadingPillEl?.classList.contains('visible')) {
    setLoadingOverlay(true, label);
  }
  let ended = false;
  return () => {
    if (ended) return;
    ended = true;
    activeLoadingCount = Math.max(0, activeLoadingCount - 1);
    if (activeLoadingCount === 0) {
      if (loadingShowTimer) {
        clearTimeout(loadingShowTimer);
        loadingShowTimer = null;
      }
      setLoadingOverlay(false);
    }
  };
}

async function request(method, path, body = undefined, { idempotent = false } = {}) {
  const headers = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (method !== 'GET' && method !== 'HEAD') {
    if (idempotent) headers['Idempotency-Key'] = makeUuid();
  }

  const doneLoading = beginLoading(path);
  try {
    const res = await apiFetch('/api/v1' + path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });

    if (res.status === 204) return null;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const code = data?.error?.code || `HTTP_${res.status}`;
      throw new ClientApiError(res.status, code, data?.error || {});
    }
    if (path === '/bootstrap' && data?.csrf) {
      setCsrfToken(data.csrf);
    }
    return data;
  } finally {
    doneLoading();
  }
}

export const api = {
  login: (username, password) => request('POST', '/sessions', { username, password }),
  changePassword: (oldPwd, newPwd, staySignedIn = false) =>
    request('PUT', '/me/password', { old: oldPwd, new: newPwd, ...(staySignedIn ? { staySignedIn: true } : {}) }),
  requestPasswordReset: (username) => request('POST', '/password-reset-requests', { username }),
  checkGateStatus: async () => {
    try {
      const res = await fetch('/__gate-status', { credentials: 'include', cache: 'no-store' });
      const ct = res.headers.get('content-type') || '';
      if (!res.ok || !ct.includes('application/json')) return { passed: true, localDev: true };
      return await res.json();
    } catch {
      return { passed: true, localDev: true };
    }
  },
  submitClassCode: async (code) => {
    const res = await fetch('/__gate', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error?.message || 'Incorrect class code');
    return data;
  },
  logout: () => request('DELETE', '/sessions/current'),
  bootstrap: () => request('GET', '/bootstrap'),
  updateNickname: (display_name) => request('PATCH', '/me', { display_name }),
  updateProfile: (payload) => request('PATCH', '/me', payload),
  getClass: () => request('GET', '/class'),
  getCatalog: () => request('GET', '/catalog'),
  getInventory: () => request('GET', '/me/inventory'),
  claimFree: (item_id, variant_id) => request('POST', '/me/free', { item_id, variant_id }, { idempotent: true }),
  purchase: (item_id, variant_id) => request('POST', '/me/purchases', { item_id, variant_id }, { idempotent: true }),
  getLab: () => request('GET', '/me/lab'),
  getVideos: () => request('GET', '/videos'),
  saveLab: (payload) => request('PUT', '/me/lab', payload, { idempotent: true }),
  roomUpgrade: (payload) => request('POST', '/me/room-upgrade', payload, { idempotent: true }),
  saveAvatar: (avatar_rev, avatar) => request('PUT', '/me/avatar', { avatar_rev, avatar }, { idempotent: true }),
  buyAnimalSkin: (skinId) => request('POST', '/me/animal-skins/buy', { skinId }, { idempotent: true }),
  startRun: () => request('POST', '/runs', {}, { idempotent: true }),
  getRun: (id) => request('GET', `/runs/${id}`),
  submitAnswer: (id, rev, stage, choice) => request('POST', `/runs/${id}/answers`, { rev, stage, choice }, { idempotent: true }),
  submitExtension: (id, rev, text) => request('POST', `/runs/${id}/extension`, { rev, text }, { idempotent: true }),
  useSkill: (id, inventoryId, rev) => request('POST', `/runs/${id}/skills`, { inventoryId, rev }, { idempotent: true }),
  checkin: () => request('POST', '/me/checkins', {}, { idempotent: true }),
  startSim: (inventoryId) => request('POST', '/simulations', { inventoryId }, { idempotent: true }),
  submitSim: (id, choice) => request('POST', `/simulations/${id}/submit`, { choice }, { idempotent: true }),
  refreshPeers: () => request('POST', '/peers/refresh', {}),
  visitHost: (hostId) => request('POST', '/visits', { hostId }, { idempotent: true }),
  likeVisit: (visitId, liked) => request('PUT', `/visits/${visitId}/like`, { liked }, { idempotent: true }),
  getVisitors: (cursor = null) => request('GET', '/me/visitors?limit=20' + (cursor ? `&cursor=${encodeURIComponent(cursor)}` : '')),
  startVisitChallenge: (visitId) => request('POST', `/visits/${visitId}/challenge`, {}, { idempotent: true }),
  greetHost: (visitId) => request('POST', `/visits/${visitId}/greet`, {}, { idempotent: true }),
  challengeOwner: (visitId) => request('POST', `/visits/${visitId}/challenge-owner`, {}, { idempotent: true }),
  getMyChallenges: () => request('GET', '/me/challenges'),
  acceptChallenge: (id) => request('POST', `/challenges/${id}/accept`, {}, { idempotent: true }),
  answerChallenge: (id, rev, choice) => request('POST', `/challenges/${id}/answer`, { rev, choice }, { idempotent: true }),
  submitChallengeExtension: (id, rev, text) => request('POST', `/challenges/${id}/extension`, { rev, text }, { idempotent: true }),
  getQuests: () => request('GET', '/quests'),
  claimQuest: (id) => request('POST', `/quests/${id}/claim`, {}, { idempotent: true }),
  createQuest: (q) => request('POST', '/teacher/quests', q, { idempotent: true }),
  getTeacherOverview: () => request('GET', '/teacher/overview'),
  getTeacherStats: () => request('GET', '/teacher/stats'),
  resetAllData: (confirmText, mode = 'clear_all') => request('POST', '/teacher/reset-all-data', { confirmText, mode }),
  getTeacherResetRequests: () => request('GET', '/teacher/reset-requests'),
  resetStudentPassword: (studentId) => request('POST', '/teacher/reset-student-password', { studentId }),
  getTeacherQuestionBank: (params = null) => {
    if (!params) return request('GET', '/teacher/question-bank');
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    }
    return request('GET', `/teacher/question-bank?${qs.toString()}`);
  },
  getQuestionHistory: (params = {}) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    }
    const qStr = qs.toString();
    return request('GET', `/me/question-history${qStr ? `?${qStr}` : ''}`);
  },
  leaveLabNote: (visitId, body) => request('POST', `/visits/${visitId}/note`, { body }, { idempotent: true }),
  getMyNotes: () => request('GET', '/me/notes'),
  markNotesRead: () => request('POST', '/me/notes/read', {}),
  deleteLabNote: (noteId) => request('DELETE', `/me/notes/${noteId}`),
  getLabState: () => request('GET', '/me/lab-state'),
  startExperiment: (benchInvId, expId, slotIdx = 0) => request('POST', '/experiments/start', { benchInvId, expId, slotIdx }, { idempotent: true }),
  collectExperiment: (expId) => request('POST', `/experiments/${expId}/collect`, {}, { idempotent: true }),
  speedupExperiment: (expId, skillItemId) => request('POST', `/experiments/${expId}/speedup`, { skillItemId }, { idempotent: true }),
  startWashing: (apparatusIds) => request('POST', '/washing/start', { apparatusIds }, { idempotent: true }),
  speedupWashing: (skillItemId) => request('POST', '/washing/speedup', { skillItemId }, { idempotent: true }),
  refillAssistEnergy: () => request('POST', '/assist-energy/refill', {}, { idempotent: true }),
  useSkillCard: (itemId) => request('POST', '/skills/use-card', { itemId }, { idempotent: true }),
  sendPresenceHeartbeat: (labOwnerId, x, z, yaw) => request('POST', '/presence/heartbeat', { labOwnerId, x, z, yaw }),
  buyMaterial: (materialId, qty = 1) => request('POST', '/materials/buy', { materialId, qty }, { idempotent: true }),
  startBasicPractice: () => request('POST', '/practice/basic', {}, { idempotent: true }),
  answerBasicPractice: (id, choice) => request('POST', `/practice/basic/${id}/answer`, { choice }, { idempotent: true }),
  startBenchAssist: (visitId, benchExpId, apparatus = 'beaker') =>
    request('POST', `/visits/${visitId}/assist`, { benchExpId, apparatus }, { idempotent: true }),
  answerBenchAssist: (visitId, assistId, rev, choice) => request('POST', `/visits/${visitId}/assist/${assistId}/answer`, { rev, choice }, { idempotent: true }),
  submitBenchAssistExtension: (visitId, assistId, rev, text) => request('POST', `/visits/${visitId}/assist/${assistId}/extension`, { rev, text }, { idempotent: true }),
  getNotifications: () => request('GET', '/notifications'),
  markNotificationsRead: () => request('POST', '/notifications/read', {}),
  getTeacherBoard: () => request('GET', '/teacher-board'),
  postTeacherBoard: (body, kind = 'chat') => request('POST', '/teacher-board', { body, kind }),
  deleteTeacherBoard: (id) => request('DELETE', `/teacher-board/${id}`),
  claimGoldenGift: (awardId) => request('POST', '/awards/golden-gift/claim', { awardId }, { idempotent: true }),
  claimBonusGift: (giftId) => request('POST', '/gifts/bonus/claim', { giftId }, { idempotent: true }),
  devFastForward: () => request('POST', '/dev/fast-forward', {})
};
