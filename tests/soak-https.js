process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

import assert from 'node:assert/strict';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { openDatabase } from '../server/db.js';
import { buildApp } from '../server/main.js';
import { provisionClassroom } from '../server/scripts/provision.js';
import { runBackup } from '../server/scripts/backup.js';
import { restoreAndVerify } from '../server/scripts/restore.js';
import { verifyLatestBackup } from '../server/scripts/verify-latest-backup.js';

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
    srv.on('error', reject);
  });
}

function makeQuestions() {
  const qs = [];
  for (let i = 1; i <= 20; i++) {
    qs.push({
      id: `soak_m_${i}`,
      version: 1,
      unit: i % 2 === 0 ? 'Acids & Bases' : 'Redox',
      pool: 'main',
      stem: `Soak Q${i}: What is the pH of 0.010 mol dm⁻³ HCl at 25 °C?`,
      choices: { A: '1', B: '2', C: '3', D: '12' },
      answer: 'B',
      hint: 'Write concentration as a power of 10.',
      concept: {
        stem: 'How many moles of H⁺ per mole of HCl?',
        choices: { A: '0', B: '1', C: '2', D: '3' },
        answer: 'B'
      },
      extension: {
        stem: 'Explain dilution by 10x.',
        points: [['volume increases tenfold'], ['concentration becomes one-tenth'], ['pH = 3']],
        reference: 'Volume increases tenfold, concentration becomes one-tenth, pH = 3.'
      }
    });
  }
  for (let i = 1; i <= 5; i++) {
    qs.push({
      id: `soak_v_${i}`,
      version: 1,
      unit: 'Atomic Structure',
      pool: 'visit',
      stem: `Visit Q${i}: Electrons in neutral carbon atom?`,
      choices: { A: '3', B: '6', C: '12', D: '18' },
      answer: 'B'
    });
  }
  return qs;
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Number(sorted[idx].toFixed(2));
}

async function waitForHttpsReady(url, timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(url + '/api/v1/bootstrap');
      if (r.status === 401) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('Timed out waiting for Caddy HTTPS proxy');
}

async function callHttps(baseUrl, method, path, body, s, { idempotent = false, explicitKey = null } = {}) {
  const headers = { origin: baseUrl };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (s.cookie) headers.cookie = s.cookie;
  if (method !== 'GET' && s.csrf) headers['x-csrf-token'] = s.csrf;
  if (idempotent) headers['idempotency-key'] = explicitKey || randomUUID();

  const t0 = performance.now();
  const res = await fetch(baseUrl + '/api/v1' + path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const ms = performance.now() - t0;
  const setCookie = res.headers.get('set-cookie');
  if (setCookie) {
    s.rawSetCookie = setCookie;
    s.cookie = setCookie.split(';')[0];
  }
  const data = res.status === 204 ? null : await res.json().catch(() => ({}));
  return { status: res.status, data, ms, headers: res.headers };
}

const dir = mkdtempSync(join(tmpdir(), 'chemlab-soak-'));
const dbPath = join(dir, 'class.sqlite');
const qPath = join(dir, 'questions.json');
const backupDir = join(dir, 'backups');
const caddyfilePath = join(dir, 'Caddyfile');
mkdirSync(backupDir, { recursive: true, mode: 0o700 });
writeFileSync(qPath, JSON.stringify(makeQuestions()), 'utf8');

const db = openDatabase(dbPath);
const accounts = await provisionClassroom(db, { studentCount: 30 });
const app = await buildApp({ db, questionDbPath: qPath, trustProxy: true, quiet: true, keepDbOpen: true });

let caddyProc = null;
try {
  const appAddr = await app.listen({ host: '127.0.0.1', port: 0 });
  const appPort = Number(appAddr.split(':').pop());
  const httpsPort = await getFreePort();

  writeFileSync(
    caddyfilePath,
    `{\n  admin off\n  auto_https disable_redirects\n  skip_install_trust\n}\nhttps://127.0.0.1:${httpsPort} {\n  tls internal\n  reverse_proxy 127.0.0.1:${appPort} {\n    header_up X-Forwarded-Proto https\n    header_up X-Forwarded-Host {http.request.hostport}\n  }\n}\n`,
    'utf8'
  );

  caddyProc = spawn('/Applications/Caddy/caddy', ['run', '--config', caddyfilePath, '--adapter', 'caddyfile'], {
    env: { ...process.env, XDG_DATA_HOME: dir, XDG_CONFIG_HOME: dir },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  const httpsBase = `https://127.0.0.1:${httpsPort}`;
  await waitForHttpsReady(httpsBase);

  // 1. Static isolation over HTTPS
  for (const forbidden of ['/data/questions_sample.json', '/config/catalog.json', '/config/gameConfig.js', '/server/schema.sql', '/class.sqlite']) {
    const r = await fetch(httpsBase + forbidden);
    assert.equal(r.status, 404, `Expected 404 for ${forbidden}, got ${r.status}`);
  }

  // 2. Authenticate all 31 accounts over real HTTPS & verify __Host-lab Secure cookie
  const sessions = await Promise.all(
    accounts.map(async (acc) => {
      const s = { cookie: '', csrf: '', rawSetCookie: '' };
      const l1 = await callHttps(httpsBase, 'POST', '/sessions', { username: acc.username, password: acc.password }, s);
      assert.equal(l1.status, 201);
      assert.match(s.rawSetCookie, /^__Host-lab=/);
      assert.match(s.rawSetCookie, /Secure/);
      assert.match(s.rawSetCookie, /HttpOnly/);
      assert.match(s.rawSetCookie, /SameSite=Strict/);
      s.csrf = l1.data.csrf;

      const newPwd = `SoakPass_${acc.username}_2027!`;
      const chg = await callHttps(httpsBase, 'PUT', '/me/password', { old: acc.password, new: newPwd }, s);
      assert.equal(chg.status, 200);
      s.cookie = '';
      s.csrf = '';
      const l2 = await callHttps(httpsBase, 'POST', '/sessions', { username: acc.username, password: newPwd }, s);
      assert.equal(l2.status, 201);
      s.csrf = l2.data.csrf;
      return { acc, s };
    })
  );

  // 3. Sustained multi-round HTTPS soak + mid-soak encrypted backup
  const latencies = [];
  let unexpectedErrors = 0;
  const track = (res, expected, tag) => {
    latencies.push(res.ms);
    if (!expected.includes(res.status)) {
      unexpectedErrors++;
      console.error(`Soak error [${tag}] HTTP ${res.status}:`, res.data);
    }
    return res;
  };

  // Round 1: bootstrap, catalog, checkin, study + idempotent duplicate replay
  await Promise.all(
    sessions.map(async ({ acc, s }) => {
      track(await callHttps(httpsBase, 'GET', '/bootstrap', undefined, s), [200], `${acc.username}:boot`);
      track(await callHttps(httpsBase, 'GET', '/catalog', undefined, s), [200], `${acc.username}:cat`);
      track(await callHttps(httpsBase, 'POST', '/me/checkins', {}, s, { idempotent: true }), [201], `${acc.username}:chk`);

      const r = track(await callHttps(httpsBase, 'POST', '/runs', {}, s, { idempotent: true }), [201], `${acc.username}:run1`);
      const ansKey = randomUUID();
      const a1 = track(
        await callHttps(httpsBase, 'POST', `/runs/${r.data.id}/answers`, { rev: 0, stage: 'main', choice: 'B' }, s, {
          idempotent: true,
          explicitKey: ansKey
        }),
        [200],
        `${acc.username}:ans1`
      );
      // Duplicate idempotent replay
      const a1Dup = track(
        await callHttps(httpsBase, 'POST', `/runs/${r.data.id}/answers`, { rev: 0, stage: 'main', choice: 'B' }, s, {
          idempotent: true,
          explicitKey: ansKey
        }),
        [200],
        `${acc.username}:ans1dup`
      );
      assert.equal(a1Dup.data.token, a1.data.token);

      if (a1.data.phase === 'extension') {
        track(
          await callHttps(
            httpsBase,
            'POST',
            `/runs/${r.data.id}/extension`,
            { rev: a1.data.rev, text: 'volume increases tenfold, concentration becomes one-tenth, pH = 3' },
            s,
            { idempotent: true }
          ),
          [200],
          `${acc.username}:ext1`
        );
      }
    })
  );

  // Round 2: claim free item + place + purchase hint skill
  await Promise.all(
    sessions.map(async ({ acc, s }) => {
      const f = track(
        await callHttps(httpsBase, 'POST', '/me/free', { item_id: 'f01', variant_id: 'f01_1' }, s, { idempotent: true }),
        [201],
        `${acc.username}:free`
      );
      const lab = track(await callHttps(httpsBase, 'GET', '/me/lab', undefined, s), [200], `${acc.username}:getlab`);
      track(
        await callHttps(
          httpsBase,
          'PUT',
          '/me/lab',
          {
            revision: lab.data.revision,
            theme_id: lab.data.theme_id,
            placements: [
              ...lab.data.placements,
              { id: f.data.id, item_id: 'f01', variant_id: 'f01_1', x: 0, z: 0, rotation: 0, w: 1, d: 1 }
            ]
          },
          s,
          { idempotent: true }
        ),
        [200],
        `${acc.username}:putlab`
      );
      track(
        await callHttps(httpsBase, 'POST', '/me/purchases', { item_id: 'hint', variant_id: 'hint_1' }, s, { idempotent: true }),
        [201],
        `${acc.username}:buyhint`
      );
    })
  );

  // Round 3-5 concurrently WITH mid-soak encrypted backup!
  const midBackupPromise = runBackup({
    dbPath,
    questionDbPath: qPath,
    backupDir,
    passphrase: 'SoakTestPass2027!'
  });

  await Promise.all([
    midBackupPromise,
    ...sessions.map(async ({ acc, s }, idx) => {
      for (let round = 0; round < 3; round++) {
        const r = track(await callHttps(httpsBase, 'POST', '/runs', {}, s, { idempotent: true }), [201], `${acc.username}:r${round}`);
        const a = track(
          await callHttps(httpsBase, 'POST', `/runs/${r.data.id}/answers`, { rev: 0, stage: 'main', choice: 'B' }, s, {
            idempotent: true
          }),
          [200],
          `${acc.username}:a${round}`
        );
        if (a.data.phase === 'extension') {
          track(
            await callHttps(
              httpsBase,
              'POST',
              `/runs/${r.data.id}/extension`,
              { rev: a.data.rev, text: 'volume increases tenfold, pH = 3' },
              s,
              { idempotent: true }
            ),
            [200],
            `${acc.username}:e${round}`
          );
        }
      }
      const hostId = ((idx + 1) % 30) + 1;
      const v = track(await callHttps(httpsBase, 'POST', '/visits', { hostId }, s, { idempotent: true }), [201], `${acc.username}:visit`);
      track(await callHttps(httpsBase, 'PUT', `/visits/${v.data.id}/like`, { liked: true }, s, { idempotent: true }), [200], `${acc.username}:like`);
      const ch = track(await callHttps(httpsBase, 'POST', `/visits/${v.data.id}/challenge`, {}, s, { idempotent: true }), [201], `${acc.username}:ch`);
      track(
        await callHttps(httpsBase, 'POST', `/runs/${ch.data.id}/answers`, { rev: 0, stage: 'visit', choice: 'B' }, s, {
          idempotent: true
        }),
        [200],
        `${acc.username}:chans`
      );
    })
  ]);

  // Verify mid-soak encrypted backup
  const midCheck = verifyLatestBackup({ backupDir, passphrase: 'SoakTestPass2027!' });
  assert.equal(midCheck.ok, true);
  assert.equal(midCheck.studentCount, 31);

  // Final encrypted backup & restore parity check
  await new Promise((r) => setTimeout(r, 15));
  const finalBkp = await runBackup({
    dbPath,
    questionDbPath: qPath,
    backupDir,
    passphrase: 'SoakTestPass2027!'
  });
  const restoredPath = join(dir, 'final-restored.sqlite');
  const finalCheck = restoreAndVerify({
    backupFile: finalBkp.encryptedFiles[0],
    targetDbPath: restoredPath,
    passphrase: 'SoakTestPass2027!'
  });
  assert.equal(finalCheck.ok, true);
  assert.equal(finalCheck.studentCount, 31);
  assert.equal(finalCheck.layoutCount, 31);

  latencies.sort((a, b) => a - b);
  const p50 = percentile(latencies, 50);
  const p95 = percentile(latencies, 95);
  const p99 = percentile(latencies, 99);
  const maxMs = Number((latencies[latencies.length - 1] || 0).toFixed(2));

  assert.equal(unexpectedErrors, 0, 'Expected 0 unexpected errors during HTTPS soak');
  assert.ok(p95 < 250, `Expected HTTPS p95 < 250ms, got ${p95}ms`);

  console.log(
    JSON.stringify(
      {
        proxy: 'Caddy HTTPS TLS',
        users: sessions.length,
        totalRequests: latencies.length,
        unexpectedErrors,
        p50Ms: p50,
        p95Ms: p95,
        p99Ms: p99,
        maxMs,
        midSoakEncryptedBackupOk: midCheck.ok,
        finalEncryptedRestoreOk: finalCheck.ok,
        __HostLabCookieVerified: true
      },
      null,
      2
    )
  );
} finally {
  if (caddyProc) {
    caddyProc.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 200));
  }
  await app.close();
  db.close();
  rmSync(dir, { recursive: true, force: true });
}
