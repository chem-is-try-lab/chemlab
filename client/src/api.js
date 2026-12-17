const CSRF_STORAGE_KEY = 'chemlab_csrf_token';

let csrfToken = sessionStorage.getItem(CSRF_STORAGE_KEY) || '';

export function setCsrfToken(token) {
  csrfToken = token || '';
  if (csrfToken) {
    sessionStorage.setItem(CSRF_STORAGE_KEY, csrfToken);
  } else {
    sessionStorage.removeItem(CSRF_STORAGE_KEY);
  }
}

export function getCsrfToken() {
  return csrfToken;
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
  INVALID_CREDENTIALS: '帳號或密碼錯誤',
  RATE_LIMITED: '嘗試過多，請稍後再試',
  MUST_CHANGE_PASSWORD: '首次登入必須先更改密碼',
  PASSWORD_TOO_SHORT: '新密碼至少需要 12 個字元',
  PASSWORD_UNCHANGED: '新密碼不可與舊密碼相同',
  INVALID_OLD_PASSWORD: '舊密碼不正確',
  INVALID_DISPLAY_NAME: '暱稱須為 1–12 個字元（僅限中英文、數字、底線及空白）',
  FORBIDDEN_DISPLAY_NAME: '暱稱包含禁用字詞或冒認老師名稱',
  FREE_LIMIT: '免費家具已領滿 10 件上限',
  LEVEL_TOO_LOW: '等級尚未解鎖此商品',
  INSUFFICIENT_TOKENS: '元素幣不足',
  ALREADY_OWNED: '你已擁有此款穿戴或主題',
  REVISION_CONFLICT: '房間版本已更新，請重新整理後再試',
  HIGH_ITEM_NOT_ON_WALL: '高身家具必須貼齊後牆（x=0 或 z=0）',
  TILE_COLLISION: '該格位已被其他家具佔用',
  OUT_OF_BOUNDS: '家具超出 8×8 實驗室範圍',
  ENTRANCE_BLOCKED: '不可遮擋入口 (7,7)',
  INSUFFICIENT_WALKABLE_SPACE: '入口連通空格不可少於 6 格',
  ALREADY_CHECKED_IN: '今日已完成簽到',
  SIM_DAILY_LIMIT: '今日已完成 3 次模擬實驗',
  SIM_COOLDOWN: '模擬實驗冷卻中',
  SIM_EXPIRED: '模擬實驗已逾時，請重新開始',
  SKILL_DATA_UNAVAILABLE: '此題沒有對應的技能提示資料（未扣除技能卡）',
  QUEST_NOT_ELIGIBLE: '尚未達成領取條件',
  QUEST_ALREADY_CLAIMED: '此任務獎勵已領取'
};

export class ClientApiError extends Error {
  constructor(status, code, extra = {}) {
    super(ERROR_MESSAGES[code] || code);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

async function request(method, path, body = undefined, { idempotent = false } = {}) {
  const headers = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (method !== 'GET' && method !== 'HEAD') {
    if (csrfToken) headers['X-CSRF-Token'] = csrfToken;
    if (idempotent) headers['Idempotency-Key'] = makeUuid();
  }

  const res = await fetch('/api/v1' + path, {
    method,
    headers,
    credentials: 'same-origin',
    body: body !== undefined ? JSON.stringify(body) : undefined
  });

  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = data?.error?.code || `HTTP_${res.status}`;
    throw new ClientApiError(res.status, code, data?.error || {});
  }
  return data;
}

export const api = {
  login: (username, password) => request('POST', '/sessions', { username, password }),
  changePassword: (oldPwd, newPwd) => request('PUT', '/me/password', { old: oldPwd, new: newPwd }),
  logout: () => request('DELETE', '/sessions/current'),
  bootstrap: () => request('GET', '/bootstrap'),
  updateNickname: (display_name) => request('PATCH', '/me', { display_name }),
  getClass: () => request('GET', '/class'),
  getCatalog: () => request('GET', '/catalog'),
  getInventory: () => request('GET', '/me/inventory'),
  claimFree: (item_id, variant_id) => request('POST', '/me/free', { item_id, variant_id }, { idempotent: true }),
  purchase: (item_id, variant_id) => request('POST', '/me/purchases', { item_id, variant_id }, { idempotent: true }),
  getLab: () => request('GET', '/me/lab'),
  saveLab: (payload) => request('PUT', '/me/lab', payload, { idempotent: true }),
  saveAvatar: (avatar_rev, avatar) => request('PUT', '/me/avatar', { avatar_rev, avatar }, { idempotent: true }),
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
  getQuests: () => request('GET', '/quests'),
  claimQuest: (id) => request('POST', `/quests/${id}/claim`, {}, { idempotent: true }),
  createQuest: (q) => request('POST', '/teacher/quests', q, { idempotent: true })
};
