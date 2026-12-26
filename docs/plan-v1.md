# Plan v1: first playable co-op build

## Goal
You and up to 3 friends open one link in a browser and play a survivors-like run together against zombies. The run has shared XP, pick-1-of-3 level-ups, weapon evolutions, downed/revive, a 15:00 timer and one boss. It's hosted on your own PC and shared through a free Cloudflare quick tunnel.

## Stack
- **Server:** Node 22 + TypeScript (run with `tsx`) + `ws`. The server is authoritative: the game simulation runs only on the server. One HTTP server on port 3000 serves both the built client and the WebSocket at `/ws`, so a single tunnel URL covers everything.
- **Client:** Phaser 3 + TypeScript, built with Vite. The client sends inputs and renders server snapshots with interpolation.
- **Shared:** `shared/` holds types, the message protocol and the data tables, imported by both sides.
- **Tunnel:** `npm run share` builds, starts the server, runs `cloudflared tunnel --url http://localhost:3000` and prints the public `https://*.trycloudflare.com` link. `cloudflared` is already installed at `/usr/local/bin/cloudflared`. Quick tunnels need no account and support WebSockets.

## Folder: `game/`
```
game/
  package.json  tsconfig.json  vite.config.ts
  shared/   protocol.ts  types.ts  data/ (heroes.ts, weapons.ts, passives.ts, enemies.ts, waves.ts, boss.ts)
  server/   index.ts (http+ws)  room.ts  sim/ (world.ts, players.ts, enemies.ts, weapons.ts, pickups.ts, boss.ts, spatialHash.ts, levelup.ts)
  client/   index.html  main.ts  scenes/ (Lobby, Game, Hud, LevelUp, End)  net.ts  interp.ts
  public/art/  (downscaled hero sprites + portraits)
  scripts/  share.mjs  bots.ts (headless 4-bot soak test)  make-sprites.py
  test/     (vitest unit tests for pure sim rules)
```

## Data shape (decide first)

### Room / run state machine
`lobby → running ⇄ levelup → boss → won | lost`

- **lobby:** a room code (4 letters), up to 4 players. Each player picks a hero and readies up. The host starts the run.
- **levelup:** the sim is paused. Every player has a pending choice of 3 options, with a 30 s timeout that auto-picks the first. Resume when everyone has chosen. Queue multiple level-ups.
- **boss:** entered at `RUN_SECONDS` (default 900). Normal spawns thin out and the boss spawns. The enrage timer starts.
- **won** when the boss dies. **lost** when every player is downed or dead at the same time.

### Player life state machine
`alive → downed (10 s circle; a teammate inside revives) → alive (50% HP, 4 s invulnerable)`

- If `downed` times out → `dead` with a respawn timer: 15 s, then +9 s per death, capped at 60.
- Solo play (1 player) has no downed state. Death = lost.

### Core records
- **Player:** id, name, heroId, pos, vel, aim, autoAim, hp, maxHp, stats (a computed `Stats` record), weapons (up to 5 `{id, level, evolved}`), passives (up to 3 `{id, stacks}`), cooldowns, life state, invulnUntil, pending choices.
- **Stats:** one record with every stat from `docs/swarm-mechanics.md` section 6 (damage, area, projectiles, duration, haste, crit, armor, maxHp, regen, moveSpeed, pickup, xp). It's computed from hero base + passives. Don't scatter the modifiers around the code.
- **Enemies:** struct-of-arrays pool (typed arrays) with a soft cap of 400 active.
  - Fields: x, y, hp, type, flags, target, attack cooldown.
  - Use a spatial hash for weapon hits and separation.
- **Projectiles / zones / pets:** pooled, data-driven by weapon definitions.
- **Pickups:**
  - XP orbs, in tiers.
  - Access Cards, dropped by elites.
  - Pod drops: heal 20% team, vacuum 6 s, gold.
- **Team:** shared xp, level, gold, kill count.

### Data tables (registries, not if-chains)
- **heroes:** loaded from `characters/heroes.json`.
  - v1 ships 4 heroes: **pella, sivra, brontel, torven**. Each has a signature weapon, innate, active and ultimate, with the numbers from the JSON.
  - The active (unlocks at level 3) auto-casts when ready.
  - The ultimate (unlocks at level 6) fires on **R**, or on **Space** as an alias.
- **weapons:** each hero signature weapon plus 6 shared weapons, each with level 1–5 rows and an evolution with a paired passive:
  1. orbit blades
  2. chain lightning
  3. fire zone arrows
  4. boomerang
  5. damage aura
  6. mines

  Weapon behaviors are a small set of kinds: `projectile | orbit | zone | chain | aura | mine | pet | cone`. Each is parameterized by a table row.
- **passives:** the 12 from the mechanics doc (section 6), plus fillers (+25 gold, heal 25%).
- **Evolution rule:** the weapon is level 5, the paired passive is owned, and an Access Card pickup may offer the evolution (Access Card = one free pick for every player).

### Zombies (enemies table)
| id | role | notes |
|---|---|---|
| shambler | basic chaser | slow, weak, lots of them |
| runner | fast chaser | low HP, appears from about 2:00 |
| spitter | ranged | stops at range, lobs acid with a ground telegraph (0.8 s), leaves a short acid puddle |
| bloater | exploder | slow, fat. On death or contact it swells for 0.6 s with a telegraph circle, then bursts for area damage |
| brute (elite) | tank | big HP pool, glow outline, slam with telegraph. **Drops an Access Card** |

- **Waves:** a data table of `{fromSec, toSec, type, ratePerSec, groupSize, ring}`.
- Spawns appear on a ring just off-screen around each player.
- Scale spawn rate by player count (×1, 1.6, 2.2, 2.8) and HP by elapsed time.
- **Difficulty:** Story only in v1, but keep a multiplier table.

### Boss: "The Hive Mother", a giant mutated zombie
- **Arena gimmick:** every 25 s it plants 2 **Infection Nests** (static, about 800 HP). Each nest pulses out shamblers. Destroying a nest stuns the boss 2 s and deals 15% of its max HP. This is the main damage route, like Swarm's tunnels.
- **Mark and charge:** it marks a random living player (red reticle over them for 1.5 s), then charges in a line. There's a telegraphed rectangle. A hit does heavy damage plus knockback.
- **Acid barrage:** 6–12 telegraphed circles (1 s warning) around players. The count grows the longer the fight runs.
- **Phase 2 at 50% HP:** summons a brute and 20 runners, and the barrage gets faster.
- **Enrage:** 5:00 after spawning, +20% damage for 30 s. If the boss is still alive after that, a wipe nova kills the whole team (lost).

### Controls and HUD
- **Controls:**
  - WASD to move
  - mouse to aim
  - **C** toggles auto-aim (on by default)
  - **R** or **Space** for the ultimate
  - 1/2/3 or click to make a level-up pick
- **HUD:**
  - timer
  - team XP bar (bottom)
  - level
  - own HP
  - weapon and passive icons with levels
  - teammate portraits with HP and downed state
  - boss HP bar
  - off-screen arrows to downed teammates

### Networking
- **Rates:** sim at 30 Hz. Snapshots at 20 Hz.
- **Snapshot contents:** players, a compact enemy array (id, type, x, y, hpPct), projectiles, telegraphs, pickups near each player (cull by distance), and team state.
- **Client input:** `{seq, moveX, moveY, aimAngle, autoAim, ult}` at 30 Hz. Plus discrete messages: `join`, `pickHero`, `ready`, `start`, `choose`.
- **Interpolation:** the client interpolates about 100 ms behind. Its own player is drawn at the server position, with light prediction allowed.
- **Message format:** JSON is fine for v1. Keep messages small with short keys.

### Art
- Hero sprites come from `characters/art/*.png`. Downscale them with PIL to `public/art/<id>.png` at 96 px tall for in-game sprites, and `<id>_portrait.png` at 256 px for the lobby and HUD.
- Zombies, projectiles and the boss are drawn procedurally in Phaser for now:
  - zombies: tinted shapes with eyes, a green/grey palette
  - the boss: a large pulsing shape
- Ground: a dark tiled ground with a few obstacle props (car wrecks / crates as rectangles, with collision).

### Dev knobs (env and query)
- `RUN_SECONDS` (default 900) puts the boss earlier for testing.
- `?debug=1` shows FPS and the entity count.
- `npm run bots` connects 4 headless bot clients that move randomly and auto-pick. It runs for N seconds, asserts the server didn't crash, the tick time stays under budget and the run reaches the boss, then prints stats.

## Done means
1. `cd game && npm install && npm run dev` starts it locally. Opening 2–4 browser tabs, all players join one room by link (`/?room=ABCD`), pick heroes and play together.
2. `npm run share` prints a public trycloudflare link that works from another device.
3. `npm test` passes the unit tests for these pure rules:
   - XP curve and level-up queue
   - choice generation (no full-slot passives, evolution only when eligible)
   - Stats computation
   - downed/revive/respawn timers
   - run state transitions
   - boss enrage → wipe
4. `RUN_SECONDS=60 npm run bots -- --seconds 150` reaches the boss with 4 bots, with no crash and an average server tick under 10 ms. Include the printed result.
5. A headless Chrome screenshot of the in-game view (with zombies, HUD and hero sprites) is saved to `docs/screens/v1-game.png`.

## Out of scope for v1
- the shop between runs and gold spending
- spires, augments and boons
- more maps and difficulties
- the other 6 heroes
- sound
- cloud hosting
