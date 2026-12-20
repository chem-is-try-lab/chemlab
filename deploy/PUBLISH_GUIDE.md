# Publishing Luminous Chem Lab Safely for Mobile Phones (\$0/month)

This guide uses the **3-Layer Class-Code Bunker** so:
- Students open **one link on their phone** → enter your **Class Code** (no email registration needed).
- Strangers & internet bots are blocked at **Cloudflare's Edge** before any packet reaches your Mac mini.
- Your personal files in `/Users/kw/` stay completely isolated from the game server.

---

## Step 1 — Install Tailscale on Your Mac mini
1. Install **Tailscale** from the **Mac App Store** (or download directly from `https://tailscale.com/download/mac`).
   - *(If you use Homebrew, `brew install tailscale` also works.)*
*(Optional, strongest Mac isolation)*: Install **Colima** + **Docker CLI** so ChemLab runs inside a read-only Linux container:
```bash
brew install colima docker
colima start --cpu 2 --memory 2
```

---

## Step 2 — Prepare Production Data Folder (Outside Project Folder)
```bash
mkdir -p ~/ChemLabProdData
chmod 700 ~/ChemLabProdData
cp "/Users/kw/KW_PROCOWORK/CHEM LAB/ChemLab/data/questions_sample.json" ~/ChemLabProdData/questions.json
```
*(Tip: When you edit concept/basic questions later, update `~/ChemLabProdData/questions.json`.)*

Provision the 31 accounts (`student01`–`student30` + `teacher`):
```bash
cd "/Users/kw/KW_PROCOWORK/CHEM LAB/ChemLab"
DB_PATH="$HOME/ChemLabProdData/class.sqlite" \
OUT_PATH="$HOME/ChemLabProdData/initial_passwords.txt" \
/Applications/Node24/bin/node server/scripts/provision.js
```

---

## Step 3 — Start ChemLab in Hardened Production Mode
```bash
cd "/Users/kw/KW_PROCOWORK/CHEM LAB/ChemLab"
chmod +x deploy/start-isolated-mac.sh deploy/backup-db.sh
./deploy/start-isolated-mac.sh
```
This automatically generates a 256-bit `EDGE_GATE_SECRET` inside `~/ChemLabProdData/chemlab.env`. View it with:
```bash
cat ~/ChemLabProdData/chemlab.env
```

---

## Step 4 — Turn On Tailscale Funnel (Free Encrypted Outbound Tunnel)
1. Open Tailscale and sign in (free Personal account).
2. Expose **only** `127.0.0.1:3100` (no router port forwarding, hidden home IP):
```bash
/Applications/Tailscale.app/Contents/MacOS/Tailscale funnel --bg 3100
/Applications/Tailscale.app/Contents/MacOS/Tailscale funnel status
```
*(If installed via Homebrew, use `tailscale funnel --bg 3100` and `tailscale funnel status`.)*
Note your HTTPS URL (e.g. `https://mac-mini.your-tailnet.ts.net`). Direct visits to this URL are **rejected with 403 (`EDGE_GATE_REQUIRED`)** unless they come through your Cloudflare Worker with the secret header!

---

## Step 5 — Deploy Free Cloudflare Worker Class-Code Gate
1. Create a free account at https://dash.cloudflare.com/ → **Workers & Pages** → **Create Worker**.
2. Paste the contents of `deploy/cloudflare-worker.js` and click **Deploy**.
3. Under **Settings → Variables & Secrets**, add:
   - `ORIGIN_URL` (Text): your Tailscale Funnel URL (no trailing `/`), e.g. `https://mac-mini.your-tailnet.ts.net`
   - `ALLOW_HK_ONLY` (Text): `1` (blocks overseas scanners) or `0` (allow worldwide)
   - `CLASS_CODE` (Secret): your class join code (e.g. `CHEM2027`)
   - `EDGE_SECRET` (Secret): exact value of `EDGE_GATE_SECRET` from `~/ChemLabProdData/chemlab.env`
   - `COOKIE_SECRET` (Secret): another random secret (`openssl rand -hex 32`)
4. Share your `https://<worker-name>.<your-subdomain>.workers.dev` link + Class Code with students!

---

## Step 6 — Prevent Sleep & Schedule Nightly Backups
- **System Settings → Energy**: enable **Prevent automatic sleeping when the display is off**.
- **Nightly backup (`crontab -e`)**:
  ```
  30 3 * * * /Users/kw/KW_PROCOWORK/CHEM\ LAB/ChemLab/deploy/backup-db.sh
  ```
- **Students on iPhone/Android**: Open link → Enter Class Code → Sign in → Tap **Share → Add to Home Screen** (iOS) or **Menu → Install app** (Android) for full-screen play!
