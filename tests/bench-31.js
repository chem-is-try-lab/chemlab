import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { openDatabase } from '../server/db.js';
import { buildApp } from '../server/main.js';
import { provisionClassroom } from '../server/scripts/provision.js';

function makeBenchQuestions() {
  const qs = [];
  for (let i = 1; i <= 10; i++) {
    qs.push({
      id: `bench_m_${i}`,
      version: 1,
      unit: i % 2 === 0 ? '酸與鹼' : '氧化還原',
      pool: 'main',
      stem: `模擬題 ${i}：0.01 mol dm⁻³ HCl 的 pH 為何？`,
      choices: { A: '1', B: '2', C: '3', D: '4' },
      answer: 'B',
      hint: '把濃度寫成十的冪。',
      concept: {
        stem: 'HCl 屬於強酸還是弱酸？',
        choices: { A: '強酸', B: '弱酸', C: '強鹼', D: '中性' },
        answer: 'A'
      },
      extension: {
        stem: '簡述稀釋十倍後的 pH 變化。',
        points: [['體積變為十倍'], ['濃度變為十分之一'], ['pH=3']],
        reference: '體積變為十倍，濃度變為十分之一，pH=3。'
      }
    });
  }
  for (let i = 1; i <= 3; i++) {
    qs.push({
      id: `bench_v_${i}`,
      version: 1,
      unit: '原子結構',
      pool: 'visit',
      stem: `探訪題 ${i}：碳原子的原子序是多少？`,
      choices: { A: '4', B: '6', C: '8', D: '12' },
      answer: 'B'
    });
  }
  return qs;
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Number(sorted[idx].toFixed(2));
}

async function apiCall(baseUrl, method, path, body, state, idempotent = false) {
  const headers = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (state.origin) headers.origin = state.origin;
  if (state.cookie) headers.cookie = state.cookie;
  if (method !== 'GET' && state.csrf) headers['x-csrf-token'] = state.csrf;
  if (idempotent) headers['idempotency-key'] = randomUUID();

  const t0 = performance.now();
  const res = await fetch(baseUrl + '/api/v1' + path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const ms = performance.now() - t0;
  const setCookie = res.headers.get('set-cookie');
  if (setCookie) {
    state.cookie = setCookie.split(';')[0];
  }
  const data = res.status === 204 ? null : await res.json().catch(() => ({}));
  return { status: res.status, data, ms };
}

const dir = mkdtempSync(join(tmpdir(), 'chemlab-bench31-'));
const dbPath = join(dir, 'class.sqlite');
const qPath = join(dir, 'questions.json');
writeFileSync(qPath, JSON.stringify(makeBenchQuestions()), 'utf8');

const db = openDatabase(dbPath);
const accounts = await provisionClassroom(db, { studentCount: 30 });
const app = await buildApp({ db, questionDbPath: qPath, quiet: true, keepDbOpen: true });

try {
  const addr = await app.listen({ host: '127.0.0.1', port: 0 });
  const baseUrl = `http://127.0.0.1:${addr.split(':').pop()}`;

  // Phase A: 31 concurrent initial logins + password change + re-login (scrypt concurrency cap = 4)
  const tLoginStart = performance.now();
  const sessions = await Promise.all(
    accounts.map(async (acc) => {
      const s = { origin: baseUrl, cookie: '', csrf: '' };
      const l1 = await apiCall(baseUrl, 'POST', '/sessions', { username: acc.username, password: acc.password }, s);
      assert.equal(l1.status, 201);
      s.csrf = l1.data.csrf;
      const newPwd = `BenchPass_${acc.username}_2027!`;
      const chg = await apiCall(baseUrl, 'PUT', '/me/password', { old: acc.password, new: newPwd }, s);
      assert.equal(chg.status, 200);
      s.cookie = '';
      s.csrf = '';
      const l2 = await apiCall(baseUrl, 'POST', '/sessions', { username: acc.username, password: newPwd }, s);
      assert.equal(l2.status, 201);
      s.csrf = l2.data.csrf;
      return { acc, s };
    })
  );
  const loginBurstMs = Number((performance.now() - tLoginStart).toFixed(1));

  // Phase B: Steady-state 31-user concurrent classroom workflow
  const latencies = [];
  let unexpectedErrors = 0;

  await Promise.all(
    sessions.map(async ({ acc, s }, idx) => {
      const rec = (res, expectedStatuses) => {
        latencies.push(res.ms);
        if (!expectedStatuses.includes(res.status)) {
          unexpectedErrors++;
          console.error(`Unexpected ${res.status} for ${acc.username}:`, res.data);
        }
        return res;
      };

      const boot = rec(await apiCall(baseUrl, 'GET', '/bootstrap', undefined, s), [200]);
      rec(await apiCall(baseUrl, 'GET', '/catalog', undefined, s), [200]);
      rec(await apiCall(baseUrl, 'POST', '/me/checkins', {}, s, true), [201]);

      const run = rec(await apiCall(baseUrl, 'POST', '/runs', {}, s, true), [201]);
      const ans = rec(
        await apiCall(baseUrl, 'POST', `/runs/${run.data.id}/answers`, { rev: 0, stage: 'main', choice: 'B' }, s, true),
        [200]
      );
      if (ans.data.phase === 'extension') {
        rec(
          await apiCall(
            baseUrl,
            'POST',
            `/runs/${run.data.id}/extension`,
            { rev: ans.data.rev, text: '體積變為十倍，濃度變為十分之一，pH=3' },
            s,
            true
          ),
          [200]
        );
      }

      const free = rec(
        await apiCall(baseUrl, 'POST', '/me/free', { item_id: 'f01', variant_id: 'f01_1' }, s, true),
        [201]
      );
      const lab = rec(await apiCall(baseUrl, 'GET', '/me/lab', undefined, s), [200]);
      const nextPlacements = [
        ...lab.data.placements,
        { id: free.data.id, item_id: 'f01', variant_id: 'f01_1', x: 0, z: 0, rotation: 0, w: 1, d: 1 }
      ];
      rec(
        await apiCall(
          baseUrl,
          'PUT',
          '/me/lab',
          { revision: lab.data.revision, theme_id: lab.data.theme_id, placements: nextPlacements },
          s,
          true
        ),
        [200]
      );

      const hostId = boot.data.peers?.[0] || (idx === 0 ? 2 : 1);
      const vis = rec(await apiCall(baseUrl, 'POST', '/visits', { hostId }, s, true), [201]);
      rec(await apiCall(baseUrl, 'PUT', `/visits/${vis.data.id}/like`, { liked: true }, s, true), [200]);
      const ch = rec(await apiCall(baseUrl, 'POST', `/visits/${vis.data.id}/challenge`, {}, s, true), [201]);
      rec(
        await apiCall(baseUrl, 'POST', `/runs/${ch.data.id}/answers`, { rev: 0, stage: 'visit', choice: 'B' }, s, true),
        [200]
      );
    })
  );

  latencies.sort((a, b) => a - b);
  const p50 = percentile(latencies, 50);
  const p95 = percentile(latencies, 95);
  const p99 = percentile(latencies, 99);
  const maxMs = Number((latencies[latencies.length - 1] || 0).toFixed(2));

  assert.equal(unexpectedErrors, 0, 'Expected 0 unexpected HTTP errors');
  assert.ok(p95 < 250, `Expected p95 < 250ms, got ${p95}ms`);

  // Verify SQLite integrity + foreign keys + ledger consistency across all 31 accounts
  const integrity = db.prepare('PRAGMA integrity_check').all();
  assert.equal(integrity[0].integrity_check, 'ok');
  const fks = db.prepare('PRAGMA foreign_key_check').all();
  assert.equal(fks.length, 0);
  const mismatches = db
    .prepare(
      `SELECT s.username, s.tokens, s.exp,
              COALESCE(SUM(l.dt), 0) AS lt, COALESCE(SUM(l.dx), 0) AS lx
       FROM students s LEFT JOIN ledger l ON l.student_id = s.id
       GROUP BY s.id HAVING s.tokens != lt OR s.exp != lx`
    )
    .all();
  assert.equal(mismatches.length, 0, `Ledger mismatches: ${JSON.stringify(mismatches)}`);

  console.log(
    JSON.stringify(
      {
        users: sessions.length,
        loginBurstMs,
        steadyStateRequests: latencies.length,
        unexpectedErrors,
        p50Ms: p50,
        p95Ms: p95,
        p99Ms: p99,
        maxMs,
        sqliteIntegrity: 'ok',
        ledgerConsistent: true
      },
      null,
      2
    )
  );
} finally {
  await app.close();
  db.close();
  rmSync(dir, { recursive: true, force: true });
}
