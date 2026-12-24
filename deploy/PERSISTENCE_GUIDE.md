# ChemLab Cloud Keep-Alive & Data Persistence Guide

## 1. 10-Minute Keep-Alive (Prevents Idle Sleep Only)
- **Lightweight Endpoint**: `GET /api/health` returns `{ "ok": true, "service": "chemlab" }` without querying SQLite.
- **Cloudflare Worker Cron Trigger**: Configured in `wrangler.toml` (`crons = ["*/10 * * * *"]`) and implemented in `deploy/cloudflare-worker.js` (`scheduled()`).
- **Waking Guard**: If Render returns `502`, `503`, or `504` during a cold start, the Cloudflare Worker returns structured JSON (`ORIGIN_WAKING`) for `/api/*` requests and an auto-refreshing branded waking page for browser visits.
- **Verify in Cloudflare Dashboard**: `Workers & Pages` -> `chemlab` -> `Settings` -> `Trigger Events` -> confirm `*/10 * * * *` is listed.

## 2. $0/month Permanent Persistence: Encrypted GitHub Auto-Sync (`chem-is-try-lab/chemlab-data`)
Pinging `/api/health` every 10 minutes keeps Render Free from spinning down after 15 minutes of inactivity, **but it does NOT protect against container restarts or manual redeploys**.

ChemLab automatically syncs an **AES-256-GCM encrypted, gzipped SQLite snapshot** (`latest/class.sqlite.gz.enc` + `daily/YYYY-MM-DD.sqlite.gz.enc`) to a separate private GitHub repository every **3 minutes** (only when data changed) and on **SIGTERM shutdown**, and auto-restores on boot before provisioning.

### 3-Step Setup
1. **Create a separate private GitHub repo**:
   - On GitHub (`chem-is-try-lab`), create a new **Private** repository named `chemlab-data` (keep it empty or with a README; do **not** connect it to Render so backups never trigger redeploys).
2. **Create a Fine-Grained Personal Access Token (PAT)**:
   - GitHub → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token.
   - **Repository access**: `Only select repositories` → choose `chem-is-try-lab/chemlab-data`.
   - **Permissions**: `Repository permissions` → **Contents: Read and write**.
3. **Add Environment Variables in Render (`chemlab-backend` → Environment)**:
   - `GITHUB_BACKUP_REPO` = `chem-is-try-lab/chemlab-data`
   - `GITHUB_BACKUP_TOKEN` = `<your fine-grained PAT>`
   - *(Optional)* `BACKUP_ENCRYPTION_KEY` = `<random 64-hex string>` (defaults to `EDGE_GATE_SECRET` if omitted).
