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
| Full integration + Stage 08 suite | `npm run test:all` | **PASS (9/9)** | Production path checks, 30+1 auth/scrypt/static isolation, `main->concept->extension` state machine, English & Chinese rubric grading, 20->10 concurrent free-claim lock, 64-bit layout validator, visits, 7-day check-ins, expired/cross-midnight simulations, 4 quest types, `__Host-lab` cookie, `EXAM_DATE` override, read-only `GET /api/v1/teacher/overview`, all 32 GLB budgets/AO, 6-color non-bleed, and 100 random avatar BFS paths |
| Question-bank dry-run CLI | `npm run validate-questions -- data/questions_sample.json` | **PASS** | Verified `total: 2` (`mainCount: 1`, `visitCount: 1`, `Acids & Bases`, `Atomic Structure`) |
| 31-user HTTP benchmark | `npm run bench` | **PASS** | 31 concurrent users; login/password-change burst: 4095.6 ms; 403 steady-state requests: **0 errors**, **p50 = 8.06 ms**, **p95 = 13.02 ms**, `integrity_check=ok`, ledger consistent |
| 31-user Caddy HTTPS TLS soak | `npm run soak` | **PASS** | Real Caddy TLS proxy (`__Host-lab; Secure; HttpOnly; SameSite=Strict` + 404 on `/data`, `/config`, `/server`, DB); 744 steady-state HTTPS requests: **0 errors**, **p50 = 10.30 ms**, **p95 = 30.04 ms** (target < 250 ms), p99 = 33.61 ms, max = 36.05 ms; mid-soak & final encrypted AES-256 backup/restore verified |
| 3D GLB & Cycles AO | Blender 4.3 + Stage 08 test | **PASS** | `beakers.glb` + 30 catalog GLBs + animated `host.glb` (`Idle`/`Walk`/`Wave` + `Socket_*`); all 30 catalog GLBs baked with 512² Cycles AO `occlusionTexture` |
| Vite production build | `npm run build` | **PASS** | Cold-start core assets: `dist/` gzip ~187.2 KB + `lab_shell.glb` (448 KB) + `bench.glb` (308 KB) + `host.glb` (360 KB) = **~1.30 MB** (< 2 MB target) |

---

## 3. Browser Walkthrough Metrics (`http://127.0.0.1:3100`)
- **Console / uncaught page errors**: 0 across verified post-login sessions (desktop `1280×800`, iPad `1024×768` & `768×1024`, mobile `390×844`).
- **Page load (`page.goto` reload)**: **274 ms**; initial Cozy Diorama 3D cold-start assets: `lab_shell.glb` (448 KB, denoised 1024² Metal Cycles AO + layered walnut/oak plinth + timber beam + oval rug + UV0 Periodic Table & Cork Board) + `bench.glb` (308 KB, denoised 1024² Metal Cycles AO) + `host.glb` (360 KB) + `dist/` gzipped (~187.2 KB) = **~1.30 MB** (< 2 MB target).
- **Verified Cozy Diorama & Playable Flows**: Layered walnut & honey-oak diorama plinth, 2048px/1024px honey-oak floor PBR (`map`+`bump`+`roughness`) + 1024² OpenImageDenoise Cycles AO, cream plaster walls with wainscoting & exposed timber ceiling rafters, upright Periodic Table & Cork Bulletin Board textures, PMREM `RoomEnvironment`, 2048² diagonal window sunlight shadows + additive sunbeam + drifting golden dust motes + rising flask bubbles, bounded `OrbitControls` + toggleable `✨ Glow` (`UnrealBloomPass`), strict playable floor clamping (`[-3.58, 3.58]`) with front-center spawn (`[0.0, 1.35]`), Dual-Avatar visiting (`Student 02` + `Chem Teacher`), unclipped top-left `DSE Chemistry · 123d left` pill across `1280×800` & `390×844`, and `Day`/`Dusk`/`Night` lighting transitions with `0` console errors.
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
