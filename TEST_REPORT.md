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
| Baseline contract | `npm test` | **PASS** | SQLite schema (`user_version = 6`, `one_seed` on `(student_id, item_id)`, `4`-free-item cap), 42 SKUs / 184 variants (12 free, 5 washing taps), reward/bonus math, `beakers.glb` material slots & fallback proxies |
| Full integration + Stage 08 suite | `npm run test:all` | **PASS (12/12)** | Production path checks, 30+1 auth/scrypt/static isolation, `main->concept->extension` state machine, English & Chinese rubric grading, 20->4 concurrent free-claim lock, continuous 2D OBB non-grid `10×10` layout validator (including default seeded `tap` + `bench` free movement, `starterStyle`, `styleChosen`, `shell_style`, continuous `0..359°` rotation, overlap rejection, and `layer: 'surface'` placement), `GET /api/v1/videos` & MP4 static serving, visits, 7-day check-ins, expired/cross-midnight simulations, 4 quest types, `__Host-lab` (`SameSite=Lax`) cookie, `EXAM_DATE` override, read-only `GET /api/v1/teacher/overview`, Test 10 CSRF bootstrap cookie recovery (`lab_csrf` + `/visits` + `/simulations`), Stage 08.1 (all 37 GLBs + `lab_shell.glb` budgets/AO, incl. `beakers.glb` AO), 6-color non-bleed, 100 random `10×10` avatar BFS paths, Stage 08.4 (178 catalog GLB PNG thumbnails), and Stage 08.5 (4 rendered 3D experiment MP4 videos > 20 KB) |
| Question-bank dry-run CLI | `npm run validate-questions -- data/questions_sample.json` | **PASS (prior baseline)** | Verified `total: 2` (`mainCount: 1`, `visitCount: 1`, `Acids & Bases`, `Atomic Structure`) — re-run pending consolidated question bank |
| 31-user HTTP benchmark | `npm run bench` | **PASS (prior baseline)** | 31 concurrent users (`8×8` baseline); 403 steady-state requests: **0 errors**, **p50 = 8.06 ms**, **p95 = 13.02 ms** |
| 31-user Caddy HTTPS TLS soak | `npm run soak` | **PASS (prior baseline)** | Real Caddy TLS proxy (`__Host-lab` + 404 static isolation); 744 steady-state HTTPS requests: **0 errors**, **p50 = 10.30 ms**, **p95 = 30.04 ms** |
| 3D GLB, Cycles AO, Thumbnails & Videos | Blender 4.3 + Metal GPU (`M4`) | **PASS** | `38` `.glb` files total (`lab_shell.glb`: `2,010.5 KB`, `57,676` tris packed across 6 distinct full-room architectures; `bench.glb`: `335.7 KB`; `host.glb`: `397.7 KB`; total core cold-start GLBs `2,743.9 KB`); **6** `640×400` starter preview PNGs (`/assets/previews/starter_*.png`); **4** `256×256` hairstyle bust portraits (`/assets/previews/hair_*.png`); **178** `512×512` studio-calibrated PNG thumbnails (specific chemistry apparatus sets + 5 sculpted washing taps with `5` variants each on paid taps); **4** H.264 MP4 clips |
| Vite production build | `npm run build` | **PASS** | `dist/` gzipped: `210.34 kB` JS (`795.65 kB` raw) + `3.80 kB` CSS (`16.14 kB` raw) + `0.29 kB` HTML (`0.41 kB` raw) = **214.43 kB** gzipped; built in `84 ms` |

---

## 3. Browser Walkthrough Metrics (`http://127.0.0.1:3100`)
- **Console / uncaught page errors**: `0` across all audit turns (`1440×900` desktop and `1024×768` iPad landscape).
- **Network / CSRF checks**: `0` HTTP `>= 400`, `0` `403`, `0` `404`, and `0` `CSRF_INVALID` (`PUT /api/v1/me/lab` `200`, `PUT /api/v1/me/avatar` `200`, `POST /api/v1/visits` `201`, `PUT /api/v1/visits/17/like` `200`, `POST /api/v1/simulations` `201`, `GET /assets/videos/flame_test.mp4` `206`).
- **Verified Character Preview, 6 Totally Different Architectures, Specific Apparatus, Free Camera Drag & Washing Tap**:
  - **Zoomed-Out Overview, Free Drag & Richer Color Tone**: `DEFAULT_CAM_POS = (0, 4.48, 8.65)` with wide interior `OrbitControls` (`±83°` azimuth, `minPolarAngle: 0.22π`, `maxDistance: 10.6`). Dragging freely left/right/up/down and zooming out showed **zero** outer void or wall clipping at both `1440×900` and `1024×768`. Deepened wall/floor textures and `exposure: 0.90` deliver clear mid-contrast tones with zero washout.
  - **6 Totally Different Room Architectures**: Each `StyleAccents_<id>` owns distinct back-wall, ceiling, and right-wall built-ins (`starter_*.png` 6/6 HTTP `200`, `640×400`). Fixed open semi-circular arches (`greenhouse`, `apothecary`) and ceiling-hugging dome ribs (`observatory`). Live-verified **Coastal Electrochemistry Studio** (`marine`): backlit electrolysis aquarium tank with rising bubbles, driftwood shiplap ribs, deck louvers, brass ship lantern, and twin brass portholes.
  - **Character Style Visual Preview (`Decor -> Wardrobe`)**: Live draggable 3D avatar preview box (`756×196` `<canvas>`) + 4 rendered `256×256` hairstyle bust portraits (`hair_bob.png`, `hair_spiky.png`, `hair_bun.png`, `hair_wavy.png`, all HTTP `200`). Switched live to `Wavy Long` + `Berry` (`PUT /api/v1/me/avatar` `200`, instant 3D update).
  - **Specific Chemistry Apparatus & `Washing Taps` Shop**: Verified `29/29` checked `512×512` thumbnails HTTP `200` across `Free (10/4)`, `Apparatus & Lab` (`Volumetric Flask Set`, `Conical Flask Set`, `Beaker & Cylinder Set`, `Porcelain Mortar & Pestle`, `Spirit Burner & Tripod`, `Digital Analytical Balance`, `Liebig Distillation Rig`, etc.), and **`Washing Taps`** (`Double-Basin Lab Sink`, `Swan-Neck Brass Lab Tap`, `Cleanroom Sensor Wash Tap`, `Apothecary Copper Tap`, `Deionised Twin-Spout Tap`, `5` variants each on paid taps with instant swatch swap verified on `Burgundy & Antique Gold`).
  - **Washing Tap Station & Unobstructed Water Rinse FX**: Clicking the default `Standard Lab Washing Tap` dollies smoothly and opens the right-docked `Apparatus Washing Station` (`{ cinematic: true }`). Clicking **`Wash Glassware`** plays a continuous translucent cyan water stream, pulsing splash ring, and rising bubbles clearly visible on the left (`final_step_198.png`).
  - **Direct-Click Moving Tap & Bench (Freeform Non-Grid)**: Verified `Move Tap` pre-selects the tap, `Store` protects both `bench` and the last `tap` (`"Your lab always keeps a Bench and Washing Tap — move or upgrade it instead!"`), clicking directly on `Starter Lab Bench` selects it without Placed List, and off-grid moves saved cleanly (`rev #15`: `tap` at `x: 7.22, z: 4.38, rotation: 30°`; `bench` at `x: 6.5, z: 2.34, rotation: 0°`).
- **Note on FPS**: WebGL `requestAnimationFrame` FPS could not be sampled programmatically inside the browser verifier due to the worker's no-`evaluate` constraint; physical iPad Safari FPS (≥ 30 fps) remains on the pre-class gate checklist below.
- **Minor visual note**: In `Coastal Electrochemistry Studio`, the small electrolysis cell label text inside `createAquariumTexture` sits slightly soft behind the physical transmission glass, though the caustic light rays and rising bubble streams read crisply.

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

## Game Rules Blueprint v2, 15 Live 3D On-Bench Simulations, Clear Bench & Apparatus Cupboard (2026-12-19)
- **Blender & Asset Pipeline**:
  - Cleared `bench.glb` tabletop completely (smooth beveled legs, brass foot caps, double drawers, inlaid work mat, rear lip, subtle `mat_liquid` status gem).
  - Built & Metal-Cycles-AO-baked 5 new `.glb` assets: `cupboard.glb` (3 open shelves for live 3D owned apparatus & reagent display), `bench_extra.glb`, `filter_set.glb`, `electro_cell.glb`, `reflux_rig.glb`.
  - Rendered 22 new `512×512` transparent PNG thumbnails via `blender_assets/render_thumbnails.py` (`config/catalog.json` now `47` items, `12` free, `beakers_1` `#F6DBAC` preserved).
- **Game Rules & Schema (`user_version = 7`)**:
  - Currency unit updated to **`mol`** across the entire UI (`Coins` removed); levels expanded to **Lv.1–20** (`0..7,600 EXP`); multi-bench unlocks `1/2/3/4/5` at Lv. `1/2/5/10/20`.
  - **15 experiments** (5 Simple, 5 Moderate, 5 Advanced) running 12h with reusable apparatus (`clean → in_use → dirty → washing → clean`), 9 consumable raw materials (Starter Pack + Daily Check-In Gift Box + Shop `mol`), and upgradeable Washing Tap durations (`6h/2 slots` → `5h/3`, `4h/4`, `3h/5`, `2h/6`).
  - **Visits & Assists**: `3/day` classmate bench assists + separate `1/day` Teacher Lab harder challenge, hint on wrong answer + diminishing retry reward + elaborated thought-sequence bonus `mol`, Host Bonus `+20%` per assist (up to `+100%`), plus live Visitor & Assist pill and 4-box Visitor Log summary.
  - **Daily Basic Practice**: capped at `5/day` (Periodic Table, units/mol, lab basics), extra `EXP` only.
  - **Live 3D Displays**: `client/src/benchSim.js` mounts animated miniature 3D setups directly on active benches; `client/src/cupboardDisplay.js` populates the 3 open shelves of the cupboard with miniature 3D owned apparatus & colored chemical bottles.
  - **Local Demo Flag**: `DEMO_FAST_FORWARD=1` enables instant demo testing of 12h experiments & 6h washes (off in production).
  - Extracted browser-safe rules into `config/gameRules.js` (eliminating Vite `node:url` externalization warning).
  - Fixed `samplePeers` to prioritize classmates with active running setups at the top of the Visit list, and refined `materials-grid` to a clean 3-column layout with zero horizontal overflow.
- **Verification**:
  - `npm run build`: PASS (`162ms`, zero warnings).
  - `npm test` (`tests/check.js`): PASS.
  - `node --test tests/gameplay.test.js tests/server.test.js tests/stage08.test.js`: **13/13 PASS** (`0` failures).
  - Live demo DB `/tmp/chemlab_demo/class.sqlite`: migrated cleanly to `user_version = 7`, `PRAGMA foreign_key_check` = `[]`.
  - Browser audit (`http://127.0.0.1:3100/`, `1440×900` & `1024×768`): `0` console errors, `0` failed requests, `0` `CSRF_INVALID`, `0` `Coins` text, `0` emojis; verified clear bench, cupboard 3D display, live Flame Test & Teacher Esterification rigs, Shop (`Raw Materials`, `Apparatus & Benches`, `Washing Taps`), Daily Basic Practice (`1/5`), Visit (`KW` & `Student 03` pinned with `1 active setup to assist!`), Visitor Log 4-box summary, and iPad `1024×768`.

## All-Girl Wardrobe, Full-Screen Questions, 8 Stylized Decor Items, Complete Previews & Top Smart Hint Bar (2026-12-19)
- **Blender & Asset Pipeline (Metal GPU M4 Cycles AO)**:
  - Upgraded `host.glb` to all-girl silhouettes with eyelashes, pleated skirt, white knee socks, Mary-Jane shoes, **6 girl hairstyles** (`bob`, `ponytail`, `bun`, `wavy`, `pigtails`, `braid`), **8 hair colors**, **4 basic lab coat designs** (`classic`, `ribbon`, `cardigan`, `blazer`), and **8 coordinated outfit palettes**.
  - Built 8 visually distinct stylized decor `.glb` assets: `decor_arch_lamp`, `decor_terrarium`, `decor_neon_dna`, `decor_plush_chair`, `decor_globe`, `decor_jelly_tank`, `decor_library`, `decor_tea_cart` (5 variants each; `config/catalog.json` now **55 items, 12 free**, `beakers_1` `#F6DBAC` preserved).
  - Rendered **40** `512×512` transparent PNG decor thumbnails (`blender_assets/render_thumbnails.py`) and **10** wardrobe portraits (`6` `hair_*.png` + `4` `coat_*.png` via `blender_assets/render_hair_previews.py`).
- **Schema (`user_version = 8`) & Gameplay/UI**:
  - `server/db.js` migration `v8` upserts all 55 catalog items/variants and normalizes legacy `"spiky"` → `"ponytail"` hair styles; `server/services/layout.js` and `server/http.js` validate/pass `hairStyle`, `hairColor`, `coatStyle`, `coatColor`.
  - `client/src/avatar.js` (`applyAvatarAppearance`) & `client/src/preview.js` update hair styles, hair colors, lab coat silhouettes, and dual-tone outfit palettes live in 3D.
  - `client/src/drawer.js`, `client/src/styles.css`, and `client/src/study.js`: enabled full-screen focus mode across all 4 quiz/practice/assist drawers with centered `.study-fullscreen-wrap`. Fixed `skillTipBox`, `bar`, `showDone`, and `showExtensionResult` to render inside `.study-fullscreen-wrap`.
  - `client/src/main.js`: added top Smart Hint strip (`.hint-strip`, clickable action + `Next` cycle button), Shop `Lab Decor` tab, top SVG reagent bottle preview box (`Raw Materials`) showing experiment uses, rich preview boxes (`Themes`/`Skill Cards`), and live rotatable 3D `ShopPreviewStage` preview panels in Decor `Inventory` and `Placed List`.
  - Fixed `.hint-strip` z-index (`22 → 12`) and `.drawer-backdrop.fullscreen` (`z-index: 40`) so the hint bar stays cleanly behind open drawers and modals.
- **Verification**:
  - `npm run build`: PASS (`229ms`, zero errors; `dist/assets/index-CQWVCrVe.css`, `index-CheWuTPy.js`).
  - `npm test` (`tests/check.js`): PASS (`55` items, `12` free, `beakers_1 = #f6dbac`).
  - `node --test tests/gameplay.test.js tests/server.test.js tests/stage08.test.js`: **13/13 PASS** (`0` failures — includes all-girl wardrobe save/legacy `spiky → ponytail` normalization and `decor_arch_lamp` purchase).
  - Live demo DB `/tmp/chemlab_demo/class.sqlite`: migrated cleanly to `user_version = 8`, `PRAGMA foreign_key_check` = `[]`, `catalog_items = 55`, `spiky_left = 0`.
  - Browser audit (`http://127.0.0.1:3100/`, `1440×900` & `1024×768`): `0` console errors, `0` failed requests, `0` `CSRF_INVALID`, `0` broken images, `0` emojis; verified `.hint-strip` cycling on default lab & hidden behind open drawers, fullscreen Practice at `1440×900` & `1024×768`, Wardrobe auto-save + live 3D `Twin Pigtails` + `Sakura Pink` + `Ribbon Capelet` + `Sakura Blush`, Shop `Lab Decor` (`Stained-Glass Arch Floor Lamp` live preview & swatches), Shop `Raw Materials` (`Universal Indicator` SVG bottle & recipe list), and Decor `Placed List` live 3D preview (`Standard Lab Washing Tap`).

## Auto-Save Rearrangement, Wide Setup Studio, Carry-to-Sink Motion, 40 Non-Repeating Basic Questions & 3-Pillar Shop (`v9`, 2026-12-19)
- **Instant Auto-Save Rearrangement**: Serialized `autoSaveEditDraft()` saves on first move click, rotation, store, undo, wall mount, preset, and theme changes; Decor bar displays live `Auto-saved` badge + `Done` (no manual `Save` / `Cancel`).
- **Wide Visual Experiment Setup Studio**: Expanded 2-column drawer (`width: min(1160px, 96vw)`) with live rotating 3D `showExperimentSim()` preview (`188px`), side-by-side `Apparatus` (`512×512` PNG cards with live status pills) and `Raw Materials` (colored SVG reagent bottle cards + stock ratios), fitting above the fold at `1440×900` with zero scrollbar.
- **Physical Carry-Dirty-Apparatus-to-Sink Motion**: Clear benches with dirty apparatus display a 3D dirty glassware tray & floating `Dirty Apparatus (N) · Carry to Sink` badge. Clicking triggers choreographed avatar walking (`walkToWorldPoint` + visible 3D carried tray) from bench to Washing Tap, starts washing (`POST /api/v1/washing/start`), plays water rinse FX, and opens the Tap Station.
- **40 Non-Repeating Daily Basic Practice Questions (`user_version = 9`)**: Expanded `data/questions_sample.json` to `40` distinct foundational HKDSE Chemistry questions (`51` total). `POST /practice/basic` strictly excludes all `qid` ever served to that student across all days (returns `409 BASIC_BANK_EXHAUSTED` once exhausted).
- **Proper 3-Pillar Shop Classification & Paid Room Upgrades (`POST /me/room-upgrade`)**:
  - **`Apparatus (Experiments)`**: `Experiment Apparatus` (`14` active experiment items with `"Used in: ..."` + `2` future-prep items `scope`/`f10`), `Benches & Taps`, `Raw Materials`, `Skill Cards`.
  - **`Decoration (Room & Furniture)`**: `Furniture` (decorative only — zero apparatus), `Wall & Floor` (instant free finish swaps + themes), `Lab Style` (`6` full-package architectures — free first time, **`5 mol`** subsequent; direct `PUT /me/lab` bypass rejected with `409 STYLE_SWITCH_REQUIRES_UPGRADE`), `Room Size` (`10×10`, `12×12`, `14×14` with SVG floorplans & dynamic rectangular `gridW×gridD` scaling), `Room Shape` (`Square`, `Wide`, `Conservatory`, `Chamfered Bay` with 3D corner pilasters & SVG floorplans).
  - **`Wardrobe (Appearance)`**: `Hair & Coat` live 3D Girl Chemist editor + `Accessories`.
- **Verification**:
  - `npm run build`: PASS (`223ms`, `dist/assets/index-C5B731rU.css`, `index-CyVn7Dxy.js`).
  - `npm test` (`tests/check.js`): PASS.
  - `node --test tests/gameplay.test.js tests/server.test.js tests/stage08.test.js`: **13/13 PASS** (includes 10 unique non-repeating basic questions across 2 days, paid `5 mol` style switch + `PUT` bypass rejection, `wide` shape + `12×12` expansion + furniture placement at `x = 11.5`, free switch back to unlocked size).
  - Live demo DB `/tmp/chemlab_demo/class.sqlite`: `user_version = 9`, `foreign_key_check = []`, `40` basic questions (`51` total).
  - Browser audit (`http://127.0.0.1:3100/`, `1440×900` & `1024×768`): `0` console errors, `0` failed requests/`CSRF_INVALID`, `0` broken images, `0` emojis; visually inspected `v9_1`–`v9_8` plus `v9_polish_setup.png` and `v9_polish_room_shape.png` (confirming zero scrollbar above the fold in Setup Studio and zero title truncation in Room Shape).

## `CHEM coins` Logo, 06:00 HKT Reset, 360° Cutaway Orbit, One-Click Relocation, Greet & Challenges (`v10`, 2026-12-19)
- **One-Click Relocation (No `Done` Button)**: Clicking an item and clicking a new floor/surface spot auto-saves via `PUT /api/v1/me/lab` and exits edit mode immediately.
- **Selective Washing Rules**: Only washable glassware/apparatus (`!['f06','f07','hood']`) become `dirty` after experiments. Burners (`f06`), balances (`f07`), and fume hoods (`hood`) stay `clean` and reject `/washing/start` with `409 APPARATUS_NOT_WASHABLE`.
- **360° Camera Orbit with Dynamic Cutaway Walls**: Unlocked `minAzimuthAngle = -Infinity`, `maxAzimuthAngle = Infinity`, symmetric `_clampTarget()`, and dynamic outer-wall cutaway (`_updateCutawayWalls()`) for unobstructed 360° viewing.
- **HUD Cleanup (Zero Videos / Zero X-Ray / Zero Overlap)**: Removed `Videos` and `X-Ray` buttons plus video theater links/simulation triggers across HUD & drawers; wrapped top bar and Smart Hint strip inside `.hud-top-stack` so both `1440×900` and `1024×768` render in clean non-overlapping single rows.
- **`06:00 HKT` Daily Reset & `1/day` Daily Practice**: Shifted `hkDay()` and `hkDayStartSec()` by `6h` (`06:00:00 HKT` daily rollover); set `BASIC_PRACTICE_RULES.dailyCap = 1` (non-repeating across all days).
- **`CHEM coins` Branding & Custom SVG Logo**: Renamed `mol` currency to **`CHEM coins`** with bespoke golden hexagonal-medallion flask SVG (`chemCoinIcon()` in `client/src/icons.js`).
- **Social Greeting & Owner Challenges (`lab_challenges`)**:
  - `POST /visits/:id/greet`: `+10 EXP` classmate / `+15 EXP` teacher (once per host per game day).
  - `POST /visits/:id/challenge-owner`: sends a slightly difficult question to the lab owner.
  - `GET /me/challenges`, `POST /challenges/:id/accept`, `/answer`, `/extension`: incoming Challenges tab & fullscreen solver awarding **`+8 CHEM coins` / `+14 EXP`** (matching visiting lab challenge `caps.visit = [3, 0, 8, 14]`).
- **Limited Free Claims (`2` Max, No Free Repeats)**: Only `f02` (`Beaker & Cylinder Set`) and `filter_set` (`Glass Funnel & Filter Stand`) are claimable free once (`FREE_CLAIM_LIMIT = 2`, unique index `one_free_per_item`); repeat copies & all other items require **CHEM coins**.
- **Expanded Minimalist Color Dots**: Added **14** hair colors, **14** outfit palettes, **10** wall finishes, **8** floor styles, and **7** rug styles rendered as clean `.color-dot-btn` swatches (zero cluttered color text names or position/geometry strings).
- **Verification**:
  - `npm run build`: PASS (`180ms`, `40` modules, `dist/assets/index-Bea7YUF4.css`, `index-CSSPfGmG.js`).
  - `npm test` (`tests/check.js`): PASS (`55` items, `2` free: `f02`, `filter_set`, `one_free_per_item`, `FREE_LIMIT = 2`, `beakers_1 = #f6dbac`).
  - `node --test tests/gameplay.test.js tests/server.test.js tests/stage08.test.js`: **13/13 PASS** (includes `06:00 HKT` rollover, `f06` non-washable stay-clean + `Gravity Filtration` `dirtyCount = 2`, `1/day` non-repeating practice, `greet` `+10/+15 EXP`, and `challenge-owner` → `accept` → `answer` `+8 CHEM coins / +14 EXP`).
  - Live demo DB `/tmp/chemlab_demo/class.sqlite`: `user_version = 10`, `foreign_key_check = []`, `free_items = ['f02','filter_set']`, `dirty_non_wash = 0`, `lab_challenges_ok = true`.
  - Browser audit (`http://127.0.0.1:3100/`, `1440×900` & `1024×768`): `0` console errors, `0` failed requests/`CSRF_INVALID`, `0` broken images, `0` emojis; visually inspected `v10_1`–`v10_7` confirming hexagonal CHEM coin logo, zero `Videos`/`X-Ray`, non-overlapping `1440×900` & `1024×768` top stacks, 360° rear cutaway view, one-click bench relocation, Greet + Send Challenge to `Student 03`, `Free 1/2` apparatus shop, and clean 14-dot color swatches.
- **v11 Free Default-Item Relocation, Separated Design & Colour, Minor Shadows & Non-Blocking 360° Camera** (2026-12-19):
  - Removed `HIGH_ITEM_NOT_ON_WALL`, added movable `backdropPose` & `rugPose`, separated Design/Texture and Colour Dot pickers for Walls/Floor/Rug, and softened lighting/contact shadows.
- **v12 Verified ASTRA 6.3 MCQ Assist Bank, Chemicals & Agents Shop Overhaul & Solid Cutaway Camera** (2026-12-20):
  - `npm run build` (Vite production build): **PASS** (`181ms`, 0 errors).
  - `npm test` (`tests/check.js`): **PASS**.
  - `node --test tests/gameplay.test.js tests/server.test.js tests/stage08.test.js`: **15/15 PASS** (`0` failures), verifying:
    - Zero item transparency/ghosting when walking; solid visibility skip only for hidden cutaway outer walls and dead-end camera-blocking furniture/backdrops.
    - `"Chemicals and Agents"` category with 9 bespoke chemical SVG previews, anti-overlap grid/button CSS across desktop/iPad/mobile.
    - `loadMcqBank()` strictly loading all **552 verified keyed questions** (`395` Paper 1A originals + `157` Paper 1B/2 adaptations, `0` drafts/unkeyed/withdrawn), whitelisted `/assets/mcq/*.jpg` figure serving (`200`), private `answers.json`/`hints.json` protection (`404`), Teacher lab prioritizing Paper 1B/2, progressive 2-step prepared hints on failed attempts, fullscreen 2-column MCQ layout with zoom lightbox & source badge, and Daily Practice / Challenge remaining on simple concept questions.
- **v13 Fixed Walls + Individually Movable Default Props, Starter Bench Stool, Move Buttons, Full Text Clarity & Secure Publish Kit** (2026-12-20):
  - `npm run build`: **PASS** (`183ms`, 0 errors).
  - `npm test` (`tests/check.js`): **PASS** (`56` catalog items including starter `stool`).
  - `node --test tests/gameplay.test.js tests/server.test.js tests/stage08.test.js`: **16/16 PASS** (`0` failures), verifying starter `stool` provisioning + DB migration `v11`, individual `propPoses` persistence (rejecting non-movable walls), `X-Edge-Secret` guard (`403` without header, `200` with secret), and `/api/v1/health`.
  - Created `deploy/` publishing kit: `cloudflare-worker.js` (Class-Code Edge Gate + HK-only option + HMAC cookie), `Dockerfile`, `start-isolated-mac.sh` (read-only Podman/Docker isolation), `backup-db.sh`, `PUBLISH_GUIDE.md`, and mobile PWA `manifest.json`.
