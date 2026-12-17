import { DatabaseSync } from 'node:sqlite';
import { copyFileSync, mkdirSync, chmodSync } from 'node:fs';
import { dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export function restoreAndVerify({ backupFile, targetDbPath, passphrase = process.env.BACKUP_PASSPHRASE }) {
  mkdirSync(dirname(targetDbPath), { recursive: true, mode: 0o700 });
  if (backupFile.endsWith('.enc')) {
    if (!passphrase) throw new Error('BACKUP_PASSPHRASE required for .enc backup');
    execFileSync('openssl', ['enc', '-d', '-aes-256-cbc', '-pbkdf2', '-in', backupFile, '-out', targetDbPath, '-pass', 'env:BACKUP_PASSPHRASE'], {
      env: { ...process.env, BACKUP_PASSPHRASE: passphrase }
    });
  } else {
    copyFileSync(backupFile, targetDbPath);
  }
  chmodSync(targetDbPath, 0o600);

  const db = new DatabaseSync(targetDbPath);
  try {
    const integrity = db.prepare('PRAGMA integrity_check').all();
    if (integrity.length !== 1 || integrity[0].integrity_check !== 'ok') {
      throw new Error(`integrity_check failed: ${JSON.stringify(integrity)}`);
    }
    const fks = db.prepare('PRAGMA foreign_key_check').all();
    if (fks.length > 0) {
      throw new Error(`foreign_key_check failed: ${JSON.stringify(fks)}`);
    }
    const mismatches = db.prepare(`
      SELECT s.id, s.username, s.tokens, s.exp,
             COALESCE(SUM(l.dt), 0) AS ledger_tokens,
             COALESCE(SUM(l.dx), 0) AS ledger_exp
      FROM students s
      LEFT JOIN ledger l ON l.student_id = s.id
      GROUP BY s.id
      HAVING s.tokens != ledger_tokens OR s.exp != ledger_exp
    `).all();
    if (mismatches.length > 0) {
      throw new Error(`Ledger balance mismatch: ${JSON.stringify(mismatches)}`);
    }
    const studentCount = db.prepare('SELECT COUNT(*) AS n FROM students').get().n;
    const layoutCount = db.prepare('SELECT COUNT(*) AS n FROM lab_layouts').get().n;
    return { ok: true, studentCount, layoutCount };
  } finally {
    db.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const backupFile = process.argv[2];
  const targetDbPath = process.argv[3];
  if (!backupFile || !targetDbPath) {
    console.error('Usage: node server/scripts/restore.js <backupFile> <targetDbPath>');
    process.exit(1);
  }
  const result = restoreAndVerify({ backupFile, targetDbPath });
  console.log('Restore & verify OK:', JSON.stringify(result));
}
