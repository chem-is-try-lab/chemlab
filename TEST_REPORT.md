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
| Baseline contract | `npm test` | **PASS** | SQLite schema (`user_version = 5`, `4`-free-item cap), 37 SKUs / 163 variants, reward/bonus math, `beakers.glb` material slots & fallback proxies |
| Full integration + Stage 08 suite | `npm run test:all` | **PASS (12/12)** | Production path checks, 30+1 auth/scrypt/static isolation, `main->concept->extension` state machine, English & Chinese rubric grading, 20->4 concurrent free-claim lock, continuous 2D OBB non-grid `10×10` layout validator (including `starterStyle`, `styleChosen`, `shell_style`, continuous `0..359°` rotation, overlap rejection, and `layer: 'surface'` placement), `GET /api/v1/videos` & MP4 static serving, visits, 7-day check-ins, expired/cross-midnight simulations, 4 quest types, `__Host-lab` (`SameSite=Lax`) cookie, `EXAM_DATE` override, read-only `GET /api/v1/teacher/overview`, Test 10 CSRF bootstrap cookie recovery (`lab_csrf` + `/visits` + `/simulations`), all 32 GLB budgets/AO, 6-color non-bleed, 100 random `10×10` avatar BFS paths, Stage 08.4 (157 catalog GLB PNG thumbnails), and Stage 08.5 (4 rendered 3D experiment MP4 videos > 20 KB) |
| Question-bank dry-run CLI | `npm run validate-questions -- data/questions_sample.json` | **PASS (prior baseline)** | Verified `total: 2` (`mainCount: 1`, `visitCount: 1`, `Acids & Bases`, `Atomic Structure`) — re-run pending consolidated question bank |
| 31-user HTTP benchmark | `npm run bench` | **PASS (prior baseline)** | 31 concurrent users (`8×8` baseline); 403 steady-state requests: **0 errors**, **p50 = 8.06 ms**, **p95 = 13.02 ms** |
| 31-user Caddy HTTPS TLS soak | `npm run soak` | **PASS (prior baseline)** | Real Caddy TLS proxy (`__Host-lab` + 404 static isolation); 744 steady-state HTTPS requests: **0 errors**, **p50 = 10.30 ms**, **p95 = 30.04 ms** |
| 3D GLB, Cycles AO, Thumbnails & Videos | Blender 4.3 + Metal GPU (`M4`) | **PASS** | `lab_shell.glb` (`1,280.5 KB`, enclosed full-height room with 6 `StyleAccents_*` architectures, ceiling, Boolean-cut window & doorway, Cycles AO) + `bench.glb` (`335.7 KB`) + `host.glb` (`396.6 KB`) = **2,012.8 KB**; **6** `640×400` starter preview PNGs (`/assets/previews/starter_*.png`); **157** `512×512` studio-calibrated PNG thumbnails (upgraded multi-part beveled silhouettes for `f01`–`f12`, `lamp`, `trolley`, `sofa`); **4** H.264 MP4 clips |
| Vite production build | `npm run build` | **PASS** | `dist/` gzipped: `206.61 kB` JS (`780.43 kB` raw) + `3.58 kB` CSS (`14.87 kB` raw) + `0.29 kB` HTML (`0.41 kB` raw) = **210.48 kB** gzipped; built in `122 ms` |

---

## 3. Browser Walkthrough Metrics (`http://127.0.0.1:3100`)
- **Console / uncaught page errors**: `0` across all audit turns (`1440×900` desktop and `1024×768` iPad landscape).
- **Network / CSRF checks**: `0` HTTP `>= 400`, `0` `403`, `0` `404`, and `0` `CSRF_INVALID` after mounting `/assets/previews/` in `server/main.js`. Verified `PUT /api/v1/me/lab` (`200`), `POST /api/v1/visits` (`201`), `PUT /api/v1/visits/17/like` (`200`), `POST /api/v1/simulations` (`201`), `GET /api/v1/videos` (`200`), and `GET /assets/videos/flame_test.mp4` (`206`).
- **Verified Enclosed Lab, 6 Styles, Freeform Placement & 4-Free-Item Overhaul**:
  - **Enclosed Zero-Outbound Interior Camera**: Switched to clamped `PerspectiveCamera` inside the full-height room shell. Orbiting far left/right and zooming out to max distance showed **zero** outer void or floating plinth edge at both `1440×900` and `1024×768`. Hid `LoungeMat` to remove the bottom-left clipped rug corner and softened `mat_led` (`emissiveIntensity = 0.65`) for warm cove lighting.
  - **6 Distinct Starter Lab Styles**: Onboarding modal (`Choose Your Starting Chemistry Lab`) auto-opens when `!shell_style.styleChosen`; all 6 `/assets/previews/starter_*.png` images returned HTTP `200` (`640×400`). Verified live switching to **Botanical Alchemy Conservatory** (sage tiles, hanging herb planters, green chemistry poster, window sunbeams) and **Molecular Star Observatory** (starry navy walls, terrazzo floor, suspended brass armillary chandelier, neon molecule board, right-wall brass oculus alcove).
  - **Detailed Lab Shop & `4`-Free-Item Cap**: Verified `25` unique `512×512` PNG thumbnails (`HTTP 200`), instant swatch swap on `Tea & Coaster Set` (`f04_4` -> `f04_1`, `Terracotta Red`), and disabled `Limit 4/4` buttons (`class_02` demo DB retained `10` prior claims, so tab displayed `Free (10/4)`).
  - **Freeform Non-Grid Placement (2D OBB)**: Verified zero floor grid lines in `Decor` mode, red footprint/toast overlap rejection over the bench (`"Cannot place here — overlaps another item or boundary"`), `15°` rotation increments (`0° -> 15° -> 30°`), and persisted off-grid placement (`Tea & Coaster Set` saved at `x: 2.32, z: 4.38, rotation: 30`, `rev #9`).
  - **Visit, Like & Flame Test Close-Up**: Visited `Chem Teacher`, liked (`200`, bubble reply shown), returned home, and launched `Flame Test Lab: K⁺` (`201`). Smooth `PerspectiveCamera` bench dolly stayed strictly inside the room with zero wall clipping or outer void, showing glowing flame cone and rising reaction bubbles.
- **Note on FPS**: WebGL `requestAnimationFrame` FPS could not be sampled programmatically inside the browser verifier due to the worker's no-`evaluate` constraint; physical iPad Safari FPS (≥ 30 fps) remains on the pre-class gate checklist below.
- **Minor polish note**: On `Molecular Star Observatory`, the right-wall `ObsChartGlow` panel renders cleanly as a framed pale-blue brass oculus; a painted star-chart texture can be added in a future asset pass.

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
