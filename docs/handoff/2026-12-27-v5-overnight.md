# Handoff: v5 3D redesign and polish complete (2026-12-27)

## Goal
Co-op browser zombie survivors game (Node + ws authoritative server, pure sim in `game/server/sim`, Three.js client, DOM HUD). The user hosts locally and shares via `npm run share` (Cloudflare quick tunnel) for 2-4 player online playtests.

## Where `main` stands
- **Branch:** `main`, pushed to `origin/main` (clean working tree, no servers running).
- **Verified checks on `main`:**
  - `cd game && npx tsc --noEmit`: 0 errors
  - `cd game && npx vitest run`: 29/29 files, **480/480 tests passed**
  - `cd game && npm run build`: succeeded in ~244 ms (`game3d` 965 kB / 289 kB gzip; 2D Phaser renderer removed; 10.3 MB of unused `.glb` files deleted from `game/public/models/`)
- **Merged PRs from this session:**
  - **PR #44:** v4 UI, audio, and 2D renderer removal (ranked card labels, working Esc aim dropdown, remaining pause vote counter, fixed hospital/railyard quest labels, adaptive music ducking, Phaser removed).
  - **PR #45 (`art/v5-characters`):** Full v5 3D character, zombie, boss, and animation rebuild by Astra 6.3 (rounds 1-3) + Opus 5.6 (rounds 4-6).
  - **PR #46 (`art/v5-maps`):** Full v5 3D rebuild of all 5 maps, weathered props, lighting, turntable pit, and 3D lobby thumbnails by Astra 6.3 (rounds 1-3) + Opus 5.6 (rounds 4-7).
  - **PR #48 (`fix/v5-3d-chars`):** Gemini Neon fix pass addressing v5 judge character/zombie/boss/anim findings (repainted `infected.webp` without cartoon black outlines, rounded Brute limbs and flush hospital tags, flush Runner shin gel, `#D7E36A` chartreuse Spitter throat sac, curled hands, rebuilt Nest gel mat over broken hospital bed frame, Dorrum/Brontel head width counter-scale, unbleached Dorrum/Tullo forearms & vivid `#B6E03A` Tullo helmet, Kestil outward sword yaw, Veskir poncho hand clearance, Pella sculpted afro, non-metallic Hive Mother base gel pool, readable cast/ultimate/revive-crouch animations, deleted 8 unused `.glb` files + `models.ts`).
  - **PR #47 (`fix/v5-3d-world`):** Gemini Neon fix pass addressing v5 judge map/bloom/readability/effects findings (damage number coalescing by enemy ID capped at 24, raised translucent rims + always-visible perimeter rings on `warnEnemy`/`warnBoss`, color-coded labeled off-screen HUD pills `Chest`/`Crate`/`Card`/`Quest`/`Revive` capped to nearest 2 quests, HDR bloom threshold raised `0.95 -> 1.25` and lamp/canopy glare tamed, feathered Hask Farm plowed-field border + jittered stubble, tall narrow Gate Six `6` stencil + yard clutter, weathered Varrow General waste-yard curbing + sagging hoses, jagged pale-blue chain lightning, muted XP gems).
  - **Post-merge polish on `main`:**
    - Wired live `heavy` ultimate cast (`f.s === 3`) and `helping` revive-crouch (`REVIVE_RADIUS`) hooks in `game/client/controls.ts` and `game/client/three/game3d.ts`.
    - Fixed the post-fix re-judge's remaining nits directly: switched Nest puddle mat + veins from radial-striped `FLESH` to smooth `GEL` (`waste.ts`), anchored Brute's lower fused secondary arm solidly into the torso (`infected.ts`), and excluded pale gravel patches from Hask Farm's plowed fields (`farm.ts`).

## v5 judge scores (Gemini Neon, real browser + Playwright)
| Category | v5 Round 1 (`313ade3`) | Post-fix (`97dab4a`) | Notes |
| --- | ---: | ---: | --- |
| A. Maps | 8.0 | **8.7** | City 9.0, Hospital 8.8, Camp 8.5, Farm 8.5, Railyard 8.5 |
| B. Heroes | 7.8 | **8.6** | Torven 9.0, Dorrum 8.8, Brontel 8.8, Tullo/Kestil/Pella/Ombru/Sivra/Nacreth 8.5, Veskir 8.3 |
| C. Zombies & Boss | 6.5 | **8.2** | Boss 9.0, Zombies 7.8 (Nest mat striping and Brute arm gap fixed immediately after) |
| D. Animation | 7.5 | **8.8** | Live Q cast, R heavy ult, revive crouch, and floor-clear roll verified |
| E. Readability | 7.0 | **8.8** | Coalesced numbers (<=24), top-rendered warning rims, labeled colored arrows |
| F. Effects & Circles | 7.5 | **8.7** | Balanced bloom, jagged chain lightning, muted XP gems |
| G. Performance | 9.5 | **9.5** | Locked 60 FPS: p50 16.70 ms, p99 17.70 ms, CPU p99 4.90 ms, 99 draw calls, 420,936 tris |
| **H. Overall** | **8.0** | **8.8** | Big visual and readability jump with zero perf regression |

Note: Only the Gemini Neon judge completed during this session because Codex ran out of workspace credits, direct Claude hit its 5-hour limit (resetting 2026-12-27 03:50 EET), and Antigravity third-party Claude hit its weekly quota (~111h).

Screenshots are saved in:
- `docs/screens/v5/chars/` and `docs/screens/v5/maps/` (v5 rebuild rounds)
- `docs/screens/v5/fix-chars/` and `docs/screens/v5/fix-world/` (post-fix visual verification)

## Remaining work (not started / paused due to Claude limit)
### 1. F1 server fixes (delegate to Claude Sonnet 5.6 high once Claude quota is back)
Previously stopped before making edits (`fix/v5-server` had no commits). Owns `game/server/`, `game/shared/`, `game/test/`, and `game/scripts/` (plus `game/client/predict.ts` only if geometry requires parity):
1. **Diagonal dead stops in inside corners** on `city`, `camp`, and `farm` (6.8% camp, 2.6% city, 2.5% farm vs 0% on hospital/railyard). Repros:
   - camp `(881, 3833)` W+D
   - city `(773, 867)` S+D
   - city `(2732, 1956)` W+D
   - city hold A+S from `(2074, 1804)`
   - farm `(1382, 3348)` W+A
   Fix diagonal corner slip in `game/server/sim/geometry.ts`, clean up tiny inside-corner filler gaps in `game/shared/data/map.ts` (prefer merging/removing tiny gaps over moving big props so 3D props stay aligned; list every modified box in the PR), and add a test enforcing < 0.5% diagonal dead stops on all 5 maps plus each repro.
2. **Full-auto dash warning check:** check the collision-resolved landing point before auto-casting dash in `game/server/sim/abilities.ts` (~line 767) so it never lands inside a warning circle.
3. **Movement bonus displacement:** count resolved displacement rather than held input in `game/server/sim/players.ts` (~line 385).
4. **Full-run difficulty curve:** all full-run bot losses occurred at 7:47-11:15 while 100% of teams reaching the boss won. Ease minutes 8-11 slightly and toughen the full-run boss so some runs lose at the boss while keeping full-run win rate around 60-70% (do not change 5-minute test runs).
5. **Rail yard spawn vs Switch 2:** spawn `(2400, 2150)` is inside Switch 2's circle `(2400, 1880, r: 285)` (`dist = 201`), auto-completing 1/3 switches at 0:10. Move Switch 2 north or east (at least 450 units clear of spawn) in `game/shared/data/design-v4.json`.
6. **Quest step label field:** add an explicit step label field to each map quest's data matching `game/client/questText.ts` (`Gel mats destroyed`, `Switches thrown`, etc.).
7. **Cleanup:** delete `game/client/anim/sheets.ts` if unreferenced in `game/client/`, and remove the sheet-only parts of `game/test/v2.test.ts`.

### 2. Optional second-opinion judge (Opus 5.6 / Codex)
If desired once Claude / Codex quotas reset, run a quick judge pass on `main` after F1 lands to get a multi-model sign-off alongside Gemini Neon's 8.8/10.

### 3. Final verification and Playtest 4 share link
1. Run `cd game && npx tsc --noEmit && npx vitest run && npm run build`.
2. Verify bots across all 5 maps and check `npm run perf -- --browser`.
3. Start `cd game && npm run share` in the background, confirm the public `trycloudflare.com` URL returns HTTP 200, and send the link + short friend-invite instructions to the user.

## Operational notes
- Quota fallback order agreed with the user:
  - **3D work:** Astra 6.3 -> Opus 5.6 -> Opus 5.5 (Antigravity) -> Gemini Neon (Antigravity)
  - **Code work:** Sonnet 5.6 -> Sonnet 5.5 (Antigravity)
  - **Handoff & shutdown:** Gemini Neon (Antigravity) if Claude is limited.
- Never run broad `pkill` or touch `cloudflared` when stopping test servers; kill only your own PID.
- Old unused 2D sprite sheets (~28 MB) are still in `game/public/` if you want to prune them later (verify nothing references them first).
