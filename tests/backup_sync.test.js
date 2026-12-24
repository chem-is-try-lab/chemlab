import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase } from '../server/db.js';
import { provisionClassroom } from '../server/scripts/provision.js';
import {
  createGithubBackupManager,
  decryptSnapshot,
  encryptSnapshot,
  restoreLatestSnapshot
} from '../server/services/githubBackup.js';

function createMockGithubFetch() {
  const files = new Map(); // path -> { buffer, sha }
  let seq = 1;

  const fetchImpl = async (url, opts = {}) => {
    const u = new URL(url);
    const marker = '/contents/';
    const idx = u.pathname.indexOf(marker);
    const filePath = idx >= 0 ? u.pathname.slice(idx + marker.length) : u.pathname;
    const method = (opts.method || 'GET').toUpperCase();

    if (method === 'GET') {
      const entry = files.get(filePath);
      if (!entry) {
        return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
      }
      const accept = opts.headers?.Accept || opts.headers?.accept || '';
      if (accept.includes('raw')) {
        return new Response(entry.buffer, { status: 200 });
      }
      return new Response(JSON.stringify({ sha: entry.sha, size: entry.buffer.length }), { status: 200 });
    }

    if (method === 'PUT') {
      const body = JSON.parse(opts.body);
      const buf = Buffer.from(body.content, 'base64');
      const nextSha = `sha-${seq++}`;
      files.set(filePath, { buffer: buf, sha: nextSha });
      return new Response(JSON.stringify({ content: { sha: nextSha } }), { status: 200 });
    }

    return new Response('Method Not Allowed', { status: 405 });
  };

  return { fetchImpl, files };
}

test('Encrypted GitHub Backup: 3-min dirty-checked sync, daily snapshot, boot restore, and tamper rejection', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'chemlab-ghbk-'));
  const dbPath = join(dir, 'source.sqlite');
  const restorePath = join(dir, 'restored.sqlite');
  const secret = 'test-backup-secret-key-2027';
  const { fetchImpl, files } = createMockGithubFetch();

  try {
    // 1. Empty repo returns not_found on restore
    const emptyRes = await restoreLatestSnapshot({
      dbPath: restorePath,
      repo: 'chem-is-try-lab/chemlab-data',
      token: 'ghp_test',
      secret,
      fetchImpl
    });
    assert.equal(emptyRes.restored, false);
    assert.equal(emptyRes.reason, 'not_found');
    assert.equal(existsSync(restorePath), false);

    // 2. Provision DB and mutate student data
    const nowSec = Math.floor(Date.UTC(2027, 4, 15, 4, 0, 0) / 1000); // 12:00 HKT -> 2027-05-15
    const db = openDatabase(dbPath);
    await provisionClassroom(db, { now: nowSec, studentCount: 3 });
    db.prepare("UPDATE students SET display_name = 'Alice Cloud', tokens = 250, exp = 500, level = 4, must_change = 0, onboarding_step = 3 WHERE username = 's01'").run();
    db.prepare("INSERT INTO lab_notes(host_id, author_id, class_id, body, is_read, created_at) VALUES(1, 2, 'default', 'Survives Render restart!', 0, ?)").run(nowSec);

    const mgr = createGithubBackupManager({
      db,
      repo: 'chem-is-try-lab/chemlab-data',
      token: 'ghp_test',
      secret,
      nowFn: () => nowSec,
      fetchImpl
    });

    // 3. First sync uploads both latest + daily encrypted files
    const s1 = await mgr.syncNow('interval');
    assert.equal(s1.uploaded, true);
    assert.equal(s1.skipped, false);
    assert.ok(files.has('latest/class.sqlite.gz.enc'));
    assert.ok(files.has('daily/2027-05-15.sqlite.gz.enc'));

    // Encrypted bytes must not contain plaintext SQLite header or user strings
    const encBytes = files.get('latest/class.sqlite.gz.enc').buffer;
    assert.equal(encBytes.subarray(0, 6).toString('ascii'), 'CLBK01');
    assert.equal(encBytes.includes(Buffer.from('Alice Cloud')), false);

    // 4. Immediate second sync with no DB changes is skipped (dirty check)
    const s2 = await mgr.syncNow('interval');
    assert.equal(s2.uploaded, false);
    assert.equal(s2.skipped, true);

    // 5. Modify DB -> next sync uploads new snapshot
    db.prepare("UPDATE students SET tokens = 300 WHERE username = 's01'").run();
    const s3 = await mgr.syncNow('shutdown:SIGTERM');
    assert.equal(s3.uploaded, true);
    db.close();

    // 6. Wrong secret or tampered bytes are rejected cleanly without writing broken DB
    await assert.rejects(
      () => restoreLatestSnapshot({
        dbPath: restorePath,
        repo: 'chem-is-try-lab/chemlab-data',
        token: 'ghp_test',
        secret: 'wrong-key',
        fetchImpl
      })
    );
    assert.equal(existsSync(restorePath), false);

    const validEnc = files.get('latest/class.sqlite.gz.enc').buffer;
    const tampered = Buffer.from(validEnc);
    tampered[tampered.length - 1] ^= 0xff;
    assert.throws(() => decryptSnapshot(tampered, secret));

    // 7. Full restore into fresh path preserves all data
    const okRestore = await restoreLatestSnapshot({
      dbPath: restorePath,
      repo: 'chem-is-try-lab/chemlab-data',
      token: 'ghp_test',
      secret,
      fetchImpl
    });
    assert.equal(okRestore.restored, true);

    const restoredDb = openDatabase(restorePath);
    const stu = restoredDb.prepare("SELECT display_name, tokens, exp, level, must_change, onboarding_step FROM students WHERE username = 's01'").get();
    assert.equal(stu.display_name, 'Alice Cloud');
    assert.equal(stu.tokens, 300);
    assert.equal(stu.exp, 500);
    assert.equal(stu.level, 4);
    assert.equal(stu.must_change, 0);
    assert.equal(stu.onboarding_step, 3);
    const note = restoredDb.prepare('SELECT body FROM lab_notes LIMIT 1').get();
    assert.equal(note.body, 'Survives Render restart!');
    restoredDb.close();

    // 8. Non-SQLite buffer rejected by encryptSnapshot
    assert.throws(() => encryptSnapshot(Buffer.from('not sqlite'), secret), /INVALID_SQLITE/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
