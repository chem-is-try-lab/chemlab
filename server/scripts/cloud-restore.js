import { existsSync } from 'node:fs';
import { restoreLatestSnapshot } from '../services/githubBackup.js';

const dbPath = process.env.DB_PATH || '/data/class.sqlite';
const repo = process.env.GITHUB_BACKUP_REPO || '';
const token = process.env.GITHUB_BACKUP_TOKEN || '';
const secret = process.env.BACKUP_ENCRYPTION_KEY || process.env.EDGE_GATE_SECRET || '';

if (existsSync(dbPath)) {
  console.log(`[ChemLab CloudRestore] Existing DB found at ${dbPath}; skipping restore.`);
  process.exit(0);
}

if (!repo.trim() || !token.trim()) {
  console.log('[ChemLab CloudRestore] GITHUB_BACKUP_REPO / GITHUB_BACKUP_TOKEN not configured; skipping restore.');
  process.exit(0);
}

if (!secret.trim()) {
  console.error('[ChemLab CloudRestore] Missing BACKUP_ENCRYPTION_KEY (or EDGE_GATE_SECRET); cannot decrypt snapshot.');
  process.exit(1);
}

try {
  const res = await restoreLatestSnapshot({ dbPath, repo, token, secret });
  if (res.restored) {
    console.log(`[ChemLab CloudRestore] Restored ChemLab DB from ${repo} (${res.bytes} bytes) -> ${dbPath}`);
  } else {
    console.log(`[ChemLab CloudRestore] No prior cloud backup (${res.reason}); proceeding with fresh provision.`);
  }
} catch (err) {
  console.error('[ChemLab CloudRestore] Restore failed:', err?.message || err);
  process.exit(1);
}
