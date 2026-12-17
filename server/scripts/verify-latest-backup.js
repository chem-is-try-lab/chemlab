import { readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { restoreAndVerify } from './restore.js';

export function verifyLatestBackup({ backupDir, passphrase = process.env.BACKUP_PASSPHRASE } = {}) {
  const candidates = readdirSync(backupDir)
    .filter((f) => f.startsWith('class-') && (f.endsWith('.sqlite') || f.endsWith('.sqlite.enc')))
    .sort();

  if (candidates.length === 0) {
    throw new Error(`No backup files found in ${backupDir}`);
  }
  const latest = join(backupDir, candidates[candidates.length - 1]);
  const verifyTarget = join(tmpdir(), `chemlab-verify-${Date.now()}.sqlite`);
  try {
    const res = restoreAndVerify({ backupFile: latest, targetDbPath: verifyTarget, passphrase });
    return { latest, ...res };
  } finally {
    rmSync(verifyTarget, { force: true });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const home = process.env.HOME || '/tmp';
  const backupDir = process.env.BACKUP_DIR || join(home, 'ChemPrivate', 'backups');
  const res = verifyLatestBackup({ backupDir });
  console.log('Weekly backup verification PASSED:', JSON.stringify(res));
}
