# Publish ChemLab 100% in the Cloud (`chem-is-try-lab/chemlab` + Cloudflare)

This setup gives **maximum protection for your Mac mini**:
- **Zero connection to your Mac mini**: no tunnels, no open ports, and your Mac mini does not even need to stay turned on.
- **Private GitHub (`chem-is-try-lab/chemlab`)**: your HKDSE question bank, answers, and source code stay private.
- **Supports 30–40 students on the same school Wi-Fi**: Cloudflare's Hong Kong edge caches 3D models and cropped question diagrams, and the backend login limiter allows 240 requests/minute per shared school IP.
- **Zero student registration**: students simply open one link, enter your **Class Code**, and sign in with `student01`–`student30`.

---

## Step 1 — Push to Your Private GitHub Repository (`chem-is-try-lab/chemlab`)
1. Sign in to GitHub as **`chem-is-try-lab`** and create a new **Private** repository named **`chemlab`** (leave it empty — no README or `.gitignore`).
2. Push your code from Terminal on your Mac mini:
   ```bash
   cd "/Users/kw/KW_PROCOWORK/CHEM LAB/ChemLab"
   git push -u origin main
   ```
   *(Enter your GitHub username `chem-is-try-lab` and a Personal Access Token when prompted.)*

---

## Step 2 — Deploy the Node 24 Backend in the Cloud (\$0/month, Zero Mac Connection)
Connect your private **`chem-is-try-lab/chemlab`** repository to a free Docker host such as **Koyeb (Free)** or **Render (Free Web Service)**:
1. Choose **Deploy from GitHub** → select **`chem-is-try-lab/chemlab`** (`main` branch).
2. Set the builder to **Dockerfile** with path **`deploy/Dockerfile`** and port **`3100`**.
3. Add these **Environment Variables**:
   - `EDGE_GATE_SECRET`: copy the secret from `~/ChemLabProdData/chemlab.env` (or generate a 64-char hex string with `openssl rand -hex 32`)
   - `TEACHER_PASSWORD`: your chosen teacher password (min 12 chars)
   - `DEMO_FAST_FORWARD`: `0`
   - `EXAM_DATE`: `2027-04-20`
4. Deploy and copy your cloud backend URL (e.g. `https://chemlab-xxx.koyeb.app`).

> **Note on Free-Tier Storage**: Free cloud containers reset `/data/class.sqlite` when rebuilt or restarted after idle sleep. For multi-week term persistence, attach a persistent volume (e.g. Render Disk / Railway Volume) at `/data`, or use Teacher `Q&A Bank` / classroom exports as needed.

---

## Step 3 — Connect Cloudflare Worker Directly to `chem-is-try-lab/chemlab`
1. Open [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Import a repository**.
2. Connect GitHub account **`chem-is-try-lab`** and select **`chem-is-try-lab/chemlab`**.
3. Set **Root directory** to `deploy` (uses `deploy/wrangler.toml` + `deploy/cloudflare-worker.js`) and deploy.
4. Under **Settings → Variables & Secrets**, add:
   - `ORIGIN_URL` (Text): your cloud backend URL from Step 2 (no trailing `/`)
   - `ALLOW_HK_ONLY` (Text): `1` (restricts access to Hong Kong IPs, or `0` for anywhere)
   - `CLASS_CODE` (Secret): your classroom join code (e.g. `CHEM2027`)
   - `EDGE_SECRET` (Secret): exact same `EDGE_GATE_SECRET` from Step 2
   - `COOKIE_SECRET` (Secret): copy from `~/ChemLabProdData/worker_secrets.txt` (or `openssl rand -hex 32`)

---

## Step 4 — Share with Students
- Share your **`https://chemlab-gate.<your-subdomain>.workers.dev`** URL and **`CLASS_CODE`**.
- Students (`student01`–`student30`, initial password = username) can tap **Share → Add to Home Screen** (iPhone/iPad) or **Install app** (Android).
- Direct visits to the backend URL without your Cloudflare Worker `X-Edge-Secret` header are automatically rejected with **403 (`EDGE_GATE_REQUIRED`)**.
