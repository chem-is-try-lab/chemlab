# Luminous Chem Lab (ChemLab) — Verification & Handoff Report

## 1. Mac mini Environment
- **Hardware / OS**: Apple M4 (10-core, 16 GB RAM), macOS 26.7.3
- **Node.js**: `v24.24.0` (`/Applications/Node24/bin/node`)
- **Blender**: `4.3.2` (`/Applications/Blender.app/Contents/MacOS/Blender`)
- **Shell PATH**: Configured in `~/.zshrc` (`# >>> ChemLab Mac mini tools >>>`)

---

## 2. Automated Verification & Performance Summary

| Check | Command | Status | Observed Metrics / Scope |
|---|---|---|---|
| Baseline contract | `npm test` | **PASS** | SQLite schema, 37 SKUs / 127 variants, reward/bonus math, `beakers.glb` material slots & fallback proxies |
| Full integration suite | `npm run test:all` | **PASS (6/6)** | Production path checks, 30+1 auth/scrypt/static isolation, `main->concept->extension` state machine, English & Chinese rubric grading, 20->10 concurrent free-claim lock, 64-bit layout validator, visits, 7-day check-ins, expired/cross-midnight simulations, 4 quest types, `__Host-lab` cookie, `EXAM_DATE` override, and read-only `GET /api/v1/teacher/overview` |
| Question-bank dry-run CLI | `npm run validate-questions -- data/questions_sample.json` | **PASS** | Verified `total: 2` (`mainCount: 1`, `visitCount: 1`, `Acids & Bases`, `Atomic Structure`) and per-item diagnostics |
| 31-user load benchmark | `npm run bench` | **PASS** | 31 concurrent users (30 students + 1 teacher); login/password-change burst: 4095.6 ms; steady-state 403 concurrent requests: **0 errors**, **p50 = 8.06 ms**, **p95 = 13.02 ms** (target < 250 ms), p99 = 62.41 ms, max = 81.59 ms; `integrity_check=ok`, `foreign_key_check=0`, 31/31 ledger balances match |
| 3D GLB & Cycles AO | Blender 4.3 + GLB check | **PASS** | `beakers.glb` + 30 catalog GLBs + animated `host.glb` (`Idle`/`Walk`/`Wave` + `Socket_*`); 12 key furniture GLBs baked with 512² Cycles AO `occlusionTexture` |
| Vite production build | `npm run build` | **PASS** | Built in 110 ms; cold-start core assets: `dist/` gzip ~168.4 KB + `bench.glb` 287 KB + `host.glb` 135 KB = **~590 KB** (target ≤ 2 MB) |

---

## 3. Pre-Class Gate Checklist (Remaining Teacher/School Items)
Per [06-antigravity.md](file:///Users/kw/KW_PROCOWORK/CHEM%20LAB/ChemLab/06-antigravity.md):
1. **Official DSE Exam Date**: Set `EXAM_DATE=YYYY-MM-DD` (default demo date is `2027-04-20`).
2. **Consolidated Question Bank**: Place the private UTF-8 JSON file outside the project root (e.g. `$HOME/ChemPrivate/questions.json`) and validate before launch:
   ```bash
   npm run validate-questions -- "$HOME/ChemPrivate/questions.json"
   ```
   Start production with `NODE_ENV=production` and explicit absolute `DB_PATH` and `QUESTION_DB_PATH`.
3. **School LAN HTTPS & Device Check**: Configure `deploy/Caddyfile` with the school's trusted TLS cert proxying port 443 to `127.0.0.1:3100`, then run a 15-minute 31-device soak + physical iPad (≥ 30 fps) check on school Wi-Fi.

---

## 4. Mac mini Operations, Backup & Rollback

### Local Demo / Play Server
```bash
cd "/Users/kw/KW_PROCOWORK/CHEM LAB/ChemLab"
npm run build
npm start
```

### Production Provisioning & LaunchAgent
```bash
umask 077
mkdir -p "$HOME/ChemPrivate/backups"
export DB_PATH="$HOME/ChemPrivate/class.sqlite"
export QUESTION_DB_PATH="$HOME/ChemPrivate/questions.json"
export EXAM_DATE="2027-04-20"
npm run validate-questions -- "$QUESTION_DB_PATH"
npm run build
npm run provision

cp deploy/com.chemlab.server.plist ~/Library/LaunchAgents/
launchctl load -w ~/Library/LaunchAgents/com.chemlab.server.plist
# To stop:
launchctl unload ~/Library/LaunchAgents/com.chemlab.server.plist
```

### Nightly Backup & Restore Verification
```bash
DB_PATH="$HOME/ChemPrivate/class.sqlite" \
QUESTION_DB_PATH="$HOME/ChemPrivate/questions.json" \
BACKUP_DIR="$HOME/ChemPrivate/backups" \
npm run backup

node server/scripts/restore.js "$HOME/ChemPrivate/backups/<backup-file>" /tmp/verify_restore.sqlite
```

### Git Rollback
```bash
git log --oneline
git revert <commit-sha>
```
