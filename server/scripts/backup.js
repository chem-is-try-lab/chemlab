import { backup, DatabaseSync } from 'node:sqlite';
import { copyFileSync, existsSync, mkdirSync, readdirSync, unlinkSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export async function runBackup({ dbPath, questionDbPath, backupDir, passphrase = process.env.BACKUP_PASSPHRASE, retainDays = 14 } = {}) {
  mkdirSync(backupDir, { recursive: true, mode: 0o700 });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const snapDb = join(backupDir, `class-${stamp}.sqlite`);

  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    await backup(db, snapDb);
  } finally {
    db.close();
  }
  chmodSync(snapDb, 0o600);

  let snapQuestions = null;
  if (questionDbPath && existsSync(questionDbPath)) {
    snapQuestions = join(backupDir, `questions-${stamp}.json`);
    copyFileSync(questionDbPath, snapQuestions);
    chmodSync(snapQuestions, 0o600);
  }

  let encryptedFiles = [];
  if (passphrase) {
    for (const f of [snapDb, snapQuestions].filter(Boolean)) {
      const encPath = `${f}.enc`;
      execFileSync('openssl', ['enc', '-aes-256-cbc', '-pbkdf2', '-salt', '-in', f, '-out', encPath, '-pass', `env:BACKUP_PASSPHRASE`], {
        env: { ...process.env, BACKUP_PASSPHRASE: passphrase }
      });
      chmodSync(encPath, 0o600);
      unlinkSync(f);
      encryptedFiles.push(encPath);
    }
  }

  // Rotate backups older than retainDays
  const cutoffMs = Date.now() - retainDays * 86_400_000;
  for (const name of readdirSync(backupDir)) {
    if (!name.startsWith('class-') && !name.startsWith('questions-')) continue;
    const m = /(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z)/.exec(name);
    if (!m) continue;
    const iso = m[1].replace(/^(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z$/, '$1T$2:$3:$4.$5Z');
    const ts = Date.parse(iso);
    if (Number.isFinite(ts) && ts < cutoffMs) {
      unlinkSync(join(backupDir, name));
    }
  }

  return encryptedFiles.length ? { encryptedFiles } : { snapDb, snapQuestions };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const home = process.env.HOME || '/tmp';
  const dbPath = process.env.DB_PATH || join(home, 'ChemPrivate', 'class.sqlite');
  const questionDbPath = process.env.QUESTION_DB_PATH || join(home, 'ChemPrivate', 'questions.json');
  const backupDir = process.env.BACKUP_DIR || join(home, 'ChemPrivate', 'backups');
  const res = await runBackup({ dbPath, questionDbPath, backupDir });
  console.log('Backup completed:', JSON.stringify(res));
}
