# Luminous Chem Lab (ChemLab) — Verification & Handoff Report

## 1. Mac mini Environment
- **Hardware / OS**: Apple M4 (10-core, 16 GB RAM), macOS 26.7.3
- **Node.js**: `v24.24.0` (`/Applications/Node24/bin/node`)
- **Blender**: `4.3.2` (`/Applications/Blender.app/Contents/MacOS/Blender`)
- **Caddy**: `v2.11.9` (`/Applications/Caddy/caddy`)
- **Shell PATH**: Configured in `~/.zshrc` (`# >>> ChemLab Mac mini tools >>>`)

---

## 2. Automated Verification & Performance Summary

| Check | Command | Status | Observed Metrics / Scope |
|---|---|---|---|
| Baseline contract | `npm test` | **PASS** | SQLite schema (`user_version = 4`), 37 SKUs / 163 variants, reward/bonus math, `beakers.glb` material slots & fallback proxies |
| Full integration + Stage 08 suite | `npm run test:all` | **PASS (12/12)** | Production path checks, 30+1 auth/scrypt/static isolation, `main->concept->extension` state machine, English & Chinese rubric grading, 20->10 concurrent free-claim lock, 100-bit `10×10` layout validator (including `shell_style` & `layer: 'surface'` placement), `GET /api/v1/videos` & MP4 static serving, visits (with `hairStyle`/`hairColor` & `shell_style`), 7-day check-ins, expired/cross-midnight simulations, 4 quest types, `__Host-lab` (`SameSite=Lax`) cookie, `EXAM_DATE` override, read-only `GET /api/v1/teacher/overview`, Test 10 CSRF bootstrap cookie recovery (`lab_csrf` + `/visits` + `/simulations`), all 32 GLB budgets/AO, 6-color non-bleed, 100 random `10×10` avatar BFS paths, Stage 08.4 (157 catalog GLB PNG thumbnails), and Stage 08.5 (4 rendered 3D experiment MP4 videos > 20 KB) |
| Question-bank dry-run CLI | `npm run validate-questions -- data/questions_sample.json` | **PASS (prior baseline)** | Verified `total: 2` (`mainCount: 1`, `visitCount: 1`, `Acids & Bases`, `Atomic Structure`) — re-run pending consolidated question bank |
| 31-user HTTP benchmark | `npm run bench` | **PASS (prior baseline)** | 31 concurrent users (`8×8` baseline); 403 steady-state requests: **0 errors**, **p50 = 8.06 ms**, **p95 = 13.02 ms** |
| 31-user Caddy HTTPS TLS soak | `npm run soak` | **PASS (prior baseline)** | Real Caddy TLS proxy (`__Host-lab` + 404 static isolation); 744 steady-state HTTPS requests: **0 errors**, **p50 = 10.30 ms**, **p95 = 30.04 ms** |
| 3D GLB, Cycles AO, Thumbnails & Videos | Blender 4.3 + Metal GPU (`M4`) | **PASS** | `lab_shell.glb` (`457 KB`, `10×10` zoned interior, beveled oak/brass trim, seam-free floor) + `bench.glb` (`335 KB`) + `host.glb` (`398 KB`) = **1,190 KB**; **157** `512×512` studio-calibrated PNG thumbnails (`4` palettes on all 12 Free items + `6` palettes on paid furniture/wearables); **4** H.264 MP4 clips |
| Vite production build | `npm run build` | **PASS** | `dist/` gzipped: `203.77 KB` JS + `3.35 KB` CSS + `0.29 KB` HTML (**207.41 KB**); core cold-start GLBs + JS/CSS = **~1.40 MB** (< 2 MB target) |

---

## 3. Browser Walkthrough Metrics (`http://127.0.0.1:3100`)
- **Console / uncaught page errors**: 0 across verified sessions (`1440×900` desktop and `1024×768` iPad).
- **Network / CSRF checks**: 44/44 requests succeeded (`0` HTTP `>= 400`, `0` `403`, `0` `CSRF_INVALID`), including `POST /api/v1/visits` (`201`), `PUT /api/v1/visits/:id/like` (`200`), `POST /api/v1/simulations` (`201`), and `/assets/videos/flame_test.mp4` (`206`).
- **Verified 6-Point Studio Overhaul**:
  - **Single Steady Normal Lab Lighting**: Removed top-bar Night/Day toggle; calibrated mid-contrast daylight (`exposure: 0.98`, `DirectionalLight` `2048px` `PCFSoftShadowMap`, `RoomEnvironment` PMREM `0.36`, bloom disabled).
  - **Zero Out-of-Bounds Framing**: Locked `OrbitControls` `minZoom: 1.0`, zoom-gated panning (`enablePan` only when `zoom > 1.12`), tight `_clampTarget()`, and deep charcoal-slate studio radial backdrop (`#263040` → `#1E2634` → `#161C27`).
  - **CSRF Cookie & `apiFetch()` Sync**: `lab_csrf` (`SameSite=Lax`, `Secure` on HTTPS only) synced via `GET /api/v1/bootstrap` + `apiFetch()` (`credentials: 'include'` with single auto-refresh retry on `403 CSRF_INVALID`).
  - **Zero Emojis -> Unified SVG Icons**: Created `client/src/icons.js` (`1.75px` round-cap stroke SVGs) replacing all emojis across top bar, bottom dock, emotes, drawers, Study, and Video Theater (`0` emoji matches verified across `client/src/*.js` & rendered DOM).
  - **Multi-Color Lab Shop & Safe Layout Margins**: All Free items (`4` variants) and Furniture/Wearables (`6` palettes) show multi-color `512×512` thumbnails with live swatch switching, `.thumb-lv-badge` top-right inside thumbnail frames, and `68px` top/bottom `.drawer-backdrop` padding keeping the top-left `DSE Chemistry · 122d left` pill (`x=20, y=12`) 100% unclipped at `1440×900` and `1024×768`.
  - **Studio Blender & PBR Craft**: `24×5` oak plank floorboards, `roughness: 0.90` matte plaster walls, `metalness: 0.85 / roughness: 0.28` brushed brass, `transmission: 0.85 / roughness: 0.08` physical glassware, grounded avatar radial contact shadow disc, and `Bench` + `Avatar` close-ups inspected.
- **Note on FPS**: WebGL `requestAnimationFrame` FPS could not be sampled programmatically inside the browser verifier due to the worker's no-`evaluate` constraint; physical iPad Safari FPS (≥ 30 fps) remains on the pre-class gate checklist below.

---

## 4. Pre-Class Gate Checklist (Remaining School/Teacher Items)
Per [06-antigravity.md](file:///Users/kw/KW_PROCOWORK/CHEM%20LAB/ChemLab/06-antigravity.md):
1. **Official DSE Exam Date**: Set `EXAM_DATE=YYYY-MM-DD` in `deploy/com.chemlab.server.plist` (currently `2027-04-20`).
2. **Consolidated Question Bank**: Validate and import your private JSON via `npm run validate-questions -- "$HOME/ChemPrivate/questions.json"`.
3. **School LAN HTTPS & Physical iPad Soak**: Configure `deploy/Caddyfile` with the school's trusted TLS certificate, run `./server/scripts/macmini-setup.sh`, and test 31 simultaneous devices + physical iPad Safari (≥ 30 fps) over school Wi-Fi for 15 minutes.

---

## 5. Mac mini Operations, Backup & Rollback
See [deploy/README-macmini.md](file:///Users/kw/KW_PROCOWORK/CHEM%20LAB/ChemLab/deploy/README-macmini.md) for LaunchAgent installation (`com.chemlab.server`, `com.chemlab.backup`, `com.chemlab.verify-restore`), Caddy commands, and backup/restore scripts.

```bash
git log --oneline
git revert <commit-sha>
```
