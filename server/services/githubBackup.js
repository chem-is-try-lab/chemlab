import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { gunzipSync, gzipSync } from 'node:zlib';
import { hkDay } from './clock.js';

const MAGIC = Buffer.from('CLBK01', 'ascii'); // 6 bytes
const SQLITE_MAGIC = Buffer.from('SQLite format 3\0', 'ascii');
const IV_LEN = 12;
const TAG_LEN = 16;

export function deriveKey(secret) {
  if (!secret || typeof secret !== 'string' || !secret.trim()) {
    throw new Error('BACKUP_ENCRYPTION_KEY_MISSING');
  }
  return createHash('sha256').update(secret.trim(), 'utf8').digest();
}

export function encryptSnapshot(rawBuf, secret) {
  if (!Buffer.isBuffer(rawBuf) || rawBuf.length < SQLITE_MAGIC.length) {
    throw new Error('INVALID_SQLITE_BUFFER');
  }
  if (!rawBuf.subarray(0, SQLITE_MAGIC.length).equals(SQLITE_MAGIC)) {
    throw new Error('INVALID_SQLITE_HEADER');
  }
  const key = deriveKey(secret);
  const gz = gzipSync(rawBuf, { level: 6 });
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(gz), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([MAGIC, iv, tag, encrypted]);
}

export function decryptSnapshot(encBuf, secret) {
  if (!Buffer.isBuffer(encBuf) || encBuf.length < MAGIC.length + IV_LEN + TAG_LEN + 1) {
    throw new Error('INVALID_BACKUP_FORMAT');
  }
  if (!encBuf.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new Error('INVALID_BACKUP_MAGIC');
  }
  const key = deriveKey(secret);
  let offset = MAGIC.length;
  const iv = encBuf.subarray(offset, offset + IV_LEN);
  offset += IV_LEN;
  const tag = encBuf.subarray(offset, offset + TAG_LEN);
  offset += TAG_LEN;
  const ciphertext = encBuf.subarray(offset);

  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const gz = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  const raw = gunzipSync(gz);
  if (!raw.subarray(0, SQLITE_MAGIC.length).equals(SQLITE_MAGIC)) {
    throw new Error('CORRUPTED_SQLITE_HEADER');
  }
  return raw;
}

export function createAtomicSqliteSnapshot(db, tmpPath = null) {
  const target = tmpPath || join(tmpdir(), `chemlab-snap-${process.pid}-${Date.now()}-${randomBytes(4).toString('hex')}.sqlite`);
  const safePath = target.replace(/'/g, "''");
  try {
    db.exec(`VACUUM INTO '${safePath}'`);
    return readFileSync(target);
  } finally {
    rmSync(target, { force: true });
  }
}

function ghHeaders(token, extra = {}) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'ChemLab-CloudBackup/1.0',
    'X-GitHub-Api-Version': '2022-11-28',
    ...extra
  };
}

export async function uploadGithubFile({ repo, token, path, buffer, message, fetchImpl = globalThis.fetch }) {
  const cleanRepo = String(repo || '').trim().replace(/^\/+|\/+$/g, '');
  const cleanPath = String(path || '').trim().replace(/^\/+/, '');
  const url = `https://api.github.com/repos/${cleanRepo}/contents/${cleanPath}`;

  let existingSha = null;
  const headRes = await fetchImpl(url, { method: 'GET', headers: ghHeaders(token) });
  if (headRes.status === 200) {
    const meta = await headRes.json().catch(() => null);
    if (meta && typeof meta.sha === 'string') existingSha = meta.sha;
  } else if (headRes.status !== 404) {
    const txt = await headRes.text().catch(() => '');
    throw new Error(`GitHub GET ${cleanPath} failed (${headRes.status}): ${txt.slice(0, 200)}`);
  }

  const body = {
    message: message || `ChemLab backup ${cleanPath}`,
    content: buffer.toString('base64'),
    ...(existingSha ? { sha: existingSha } : {})
  };
  const putRes = await fetchImpl(url, {
    method: 'PUT',
    headers: ghHeaders(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(body)
  });
  if (!putRes.ok) {
    const txt = await putRes.text().catch(() => '');
    throw new Error(`GitHub PUT ${cleanPath} failed (${putRes.status}): ${txt.slice(0, 200)}`);
  }
  return putRes.json().catch(() => ({ ok: true }));
}

export async function restoreLatestSnapshot({ dbPath, repo, token, secret, fetchImpl = globalThis.fetch }) {
  const cleanRepo = String(repo || '').trim().replace(/^\/+|\/+$/g, '');
  if (!cleanRepo || !token || !secret) {
    return { restored: false, reason: 'not_configured' };
  }
  if (existsSync(dbPath)) {
    return { restored: false, reason: 'db_already_exists' };
  }

  const url = `https://api.github.com/repos/${cleanRepo}/contents/latest/class.sqlite.gz.enc`;
  const res = await fetchImpl(url, {
    method: 'GET',
    headers: ghHeaders(token, { Accept: 'application/vnd.github.raw+json' })
  });
  if (res.status === 404) {
    return { restored: false, reason: 'not_found' };
  }
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`GitHub restore GET failed (${res.status}): ${txt.slice(0, 200)}`);
  }

  const encBuf = Buffer.from(await res.arrayBuffer());
  const rawSql = decryptSnapshot(encBuf, secret);

  mkdirSync(dirname(dbPath), { recursive: true, mode: 0o700 });
  const tmpRestore = `${dbPath}.restore.tmp`;
  try {
    writeFileSync(tmpRestore, rawSql, { mode: 0o600 });
    renameSync(tmpRestore, dbPath);
  } catch (err) {
    rmSync(tmpRestore, { force: true });
    throw err;
  }

  return { restored: true, bytes: rawSql.length };
}

export function createGithubBackupManager({
  db,
  repo,
  token,
  secret,
  intervalMs = 180_000,
  nowFn = () => Math.floor(Date.now() / 1000),
  fetchImpl = globalThis.fetch
}) {
  let lastUploadedHash = null;
  let inFlight = null;
  let timer = null;

  async function syncNow(reason = 'interval') {
    if (inFlight) return inFlight;
    inFlight = (async () => {
      const rawBuf = createAtomicSqliteSnapshot(db);
      const hash = createHash('sha256').update(rawBuf).digest('hex');
      if (hash === lastUploadedHash) {
        return { uploaded: false, skipped: true, reason: 'unchanged', hash };
      }

      const encBuf = encryptSnapshot(rawBuf, secret);
      const dayStr = hkDay(nowFn());
      const msg = `ChemLab snapshot (${reason}) ${dayStr}`;

      await uploadGithubFile({
        repo,
        token,
        path: 'latest/class.sqlite.gz.enc',
        buffer: encBuf,
        message: msg,
        fetchImpl
      });
      await uploadGithubFile({
        repo,
        token,
        path: `daily/${dayStr}.sqlite.gz.enc`,
        buffer: encBuf,
        message: msg,
        fetchImpl
      });

      lastUploadedHash = hash;
      return { uploaded: true, skipped: false, reason, hash, encBytes: encBuf.length, day: dayStr };
    })();

    try {
      return await inFlight;
    } finally {
      inFlight = null;
    }
  }

  function start() {
    if (timer) return;
    timer = setInterval(() => {
      syncNow('interval').catch((err) => {
        console.error('[ChemLab CloudBackup] Interval sync error:', err?.message || err);
      });
    }, intervalMs);
    timer.unref?.();
  }

  function stop() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  return { syncNow, start, stop };
}
