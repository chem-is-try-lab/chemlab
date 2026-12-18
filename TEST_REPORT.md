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
| Baseline contract | `npm test` | **PASS** | SQLite schema, 37 SKUs / 127 variants, reward/bonus math, `beakers.glb` material slots & fallback proxies |
| Full integration + Stage 08 suite | `npm run test:all` | **PASS (11/11)** | Production path checks, 30+1 auth/scrypt/static isolation, `main->concept->extension` state machine, English & Chinese rubric grading, 20->10 concurrent free-claim lock, 100-bit `10×10` layout validator (including `shell_style` & `layer: 'surface'` placement), `GET /api/v1/videos` & MP4 static serving, visits (with `hairStyle`/`hairColor` & `shell_style`), 7-day check-ins, expired/cross-midnight simulations, 4 quest types, `__Host-lab` cookie, `EXAM_DATE` override, read-only `GET /api/v1/teacher/overview`, all 32 GLB budgets/AO, 6-color non-bleed, 100 random `10×10` avatar BFS paths, Stage 08.4 (120+ catalog GLB PNG thumbnails), and Stage 08.5 (4 rendered 3D experiment MP4 videos > 20 KB) |
| Question-bank dry-run CLI | `npm run validate-questions -- data/questions_sample.json` | **PASS (prior baseline)** | Verified `total: 2` (`mainCount: 1`, `visitCount: 1`, `Acids & Bases`, `Atomic Structure`) — re-run pending consolidated question bank |
| 31-user HTTP benchmark | `npm run bench` | **PASS (prior baseline)** | 31 concurrent users (`8×8` baseline); 403 steady-state requests: **0 errors**, **p50 = 8.06 ms**, **p95 = 13.02 ms** |
| 31-user Caddy HTTPS TLS soak | `npm run soak` | **PASS (prior baseline)** | Real Caddy TLS proxy (`__Host-lab` + 404 static isolation); 744 steady-state HTTPS requests: **0 errors**, **p50 = 10.30 ms**, **p95 = 30.04 ms** |
| 3D GLB, Cycles AO, Thumbnails & Videos | Blender 4.3 + Metal GPU (`M4`) | **PASS** | `lab_shell.glb` (`463 KB`, `7,676` tris, `10×10` zoned interior) + `bench.glb` (`335 KB`, `5,176` tris) + `host.glb` (`398 KB`, `13,124` tris, 2.2-head chibi + `HairStyle_*` + 5 `Socket_*`) = **1,196 KB** (< 1.8 MB); **121** `512×512` studio-calibrated PNG thumbnails; **4** `768×432` H.264 MP4 clips (`flame_test.mp4` 151K, `titration.mp4` 117K, `effervescence.mp4` 120K, `precipitation.mp4` 99K) |
| Vite production build | `npm run build` | **PASS** | `dist/` gzipped: `201.76 KB` JS + `3.22 KB` CSS + `0.29 KB` HTML (**~205.3 KB**); core cold-start GLBs + JS/CSS = **~1.37 MB** (< 2 MB target) |

---

## 3. Browser Walkthrough Metrics (`http://127.0.0.1:3100`)
- **Console / uncaught page errors**: 0 across verified post-login sessions (`1440×900` desktop and `1024×768` iPad). Pre-login stale-cookie sign-out triggered expected `403 CSRF_INVALID`; all post-login requests succeeded cleanly (`200`/`201`/`206`).
- **Verified Warm Cozy Studio Color Tone, Shop Fix, Video Theater, Duolingo Loop & Living Visits**:
  - **Warm Cozy Studio Palette & Ghibli Window Depth**: Richer honey-walnut floor planks (`#B5814C`), warm oatmeal-cream plaster (`#E6D9C3`), deep cocoa plinth (`#522E1A`), Ghibli outdoor tree silhouettes & clouds outside the window, calibrated `exposure: 0.92`, zero milky haze, crisp ~75% framing across `1440×900` and `1024×768`.
  - **Shop Stress Test (Blank-Page Fix)**: Refactored `ShopPreviewStage` to reuse a single persistent `WebGLRenderer`; switched across all 5 tabs (`Free`, `Furniture`, `Wearables`, `Themes`, `Skill Cards`) and clicked 4 cards + 6 swatches with **0 WebGL context losses** and a non-blank rendered main `#scene-canvas` on exit.
  - **Experiment Video Theater**: Played Blender-rendered `flame_test.mp4` and `titration.mp4` cleanly (`HTTP 206 Partial Content`, `711×360` rendered `<video>`) with play/pause, replay, `0.5× / 1× / 1.5×` speed toggles, and DSE chemical equations.
  - **Duolingo Practice Loop & Audio**: Verified 3-segment `.progress-steps`, `.mascot-banner`, contextual `🎬 Watch Experiment Video` launch (`class_03`), WebAudio SFX engine with frosted `🔊 / 🔇` HUD toggle, combo tracking, and `[hidden]` CSS fix cleanly hiding unused `skillTipBox`.
  - **Animal Crossing Living Lab & Visit Flow**: Verified `Emote` bar (`👋` speech bubble `"Hello, fellow chemist! 👋"`), **Visit Teacher** (`Chem Teacher` wave + welcome speech bubble), **`❤️ Like`** heart particle burst + thank-you bubble, and **Return Home**.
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
