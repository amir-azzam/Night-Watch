# Night Watch (`swarmAmirKudo`)

![Night Watch crowd combat](docs/screens/v6/chars/crowd.jpg)

A cooperative 3D horde-survival action roguelite for 1 to 4 players. The primary game runs in the browser with TypeScript, Three.js, and a Node WebSocket server, alongside a native Rust PC client (Bevy 0.20 + Vulkan) and Vulkan crowd benchmark for Windows and Linux.

| Heroes and Evolutions | Boss Encounters |
| --- | --- |
| ![Evolved hero squad](docs/screens/v6/chars/crew-1-evolved.jpg) | ![Hive Mother boss sweep](docs/screens/v6/chars/boss-sweep.jpg) |

## Features

- **1 to 4 player co-op:** Authoritative 30 Hz server simulation (`game/server/sim/`) with 20 Hz binary delta snapshots over WebSockets (`/ws`), client-side movement prediction, median ping smoothing, teammate revives, and rejoin support.
- **10 playable heroes:** `Pella`, `Sivra`, `Brontel`, `Ombru`, `Zesty`, `Dorrum`, `Veskir`, `Nacreth`, `Tullo`, and `Torven` defined in `characters/heroes.json`, each with a signature weapon, weapon evolution, and 4 active abilities (`Q`, `E`, `F`, `R`).
- **5 maps and boss fight:** `city`, `camp`, `farm`, `hospital`, and `railyard` with prop collision, event zones, map quests, and the Hive Mother boss encounter.
- **3 difficulty tiers and 2 run lengths:** Host-selectable `Story` (1x HP / 1x gold), `Hard` (3x HP / 1.5x gold), and `Extreme` (7x HP / 2.25x gold), plus `Test` (5 min) and `Full` (15 min) runs.
- **Builds and progression:** 5 weapon slots, 3 passive slots, 24 items, 24 class build sets, weapon evolutions, live scaling totals on level-up cards, and a persistent meta shop.
- **Client diagnostics:** Live WebGL GPU name, rolling FPS readout, and integrated/software GPU warnings in Settings.
- **Native Rust PC client (MVP):** Isolated 2-crate Cargo workspace in `native-client/` (`night-watch-sim` + Bevy 0.20 `night-watch-app`) with 4 starter heroes (`Pella`, `Dorrum`, `Torven`, `Zesty`), local JSON saves, automatic integrated-GPU low-spec mode, `--smoke`, and `--bench`.

## Architecture

```mermaid
flowchart LR
    Data["Shared JSON Data\n(characters/heroes.json, design.json, maps.json)"] --> WebSim["Server Sim (TypeScript)\n30 Hz tick, spatial hash, quests"]
    Data --> WebClient["Web Client\nThree.js + WebGL2 + prediction"]
    Data --> RustSim["Native Sim (crates/sim)\nPure deterministic Rust"]
    WebSim --> Server["Node HTTP + WS Server\n20 Hz binary snapshots + /healthz"]
    Server <--> WebClient
    RustSim --> RustApp["Native PC Client (crates/app)\nBevy 0.20 + Vulkan"]
```

## Quick Start (Web Game)

Requires Node.js 22.

```sh
cd game
npm ci
npm run dev
```

Open `http://localhost:3000`. The health endpoint responds at `http://localhost:3000/healthz` with `{ ok, rooms, players }`.

### Controls (Web)

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` or arrow keys | Move |
| `Space` | Dash (brief invulnerability) |
| `Q` `E` `F` `R` | Cast hero abilities |
| `C` | Cycle aim mode |
| `1` `2` `3` `4` or click | Pick a level-up card |

## Native Rust PC Client (`native-client/`)

An offline single-player PC client MVP written in Rust with Bevy 0.20 and Vulkan (default backend on Windows and Linux; Metal on macOS; override with `WGPU_BACKEND`). See [native-client/README.md](native-client/README.md) for full controls, flags, and GPU presets.

```sh
# Run pure simulation tests (no GPU or windowing packages required)
cd native-client
cargo test --locked -p night-watch-sim
```

```sh
# Build and run on Linux (requires Vulkan and X11/Wayland/ALSA dev packages)
cd native-client
cargo build --release -p night-watch-app
./target/release/night-watch-app
```

```powershell
# Build and run on Windows (MSVC toolchain)
cd native-client
cargo +stable-x86_64-pc-windows-msvc build --release -p night-watch-app
.\target\release\night-watch-app.exe
```

## Native Rust Benchmark (`native-bench/`)

Standalone Bevy + Vulkan crowd benchmark testing up to 4,000 animated enemies (measured at 218 FPS on RTX 3060 + Vulkan with shadows on, and 84 FPS on AMD Radeon integrated graphics + Vulkan with shadows off). See [native-bench/README.md](native-bench/README.md) and [ADR 0001](docs/adr/0001-rust-bevy-wgpu-pc-client.md).

```sh
cd native-bench
WGPU_BACKEND=vulkan cargo run --release -- --auto-bench
```

## Scripts and Verification

### Web Game (`game/`)

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start development server with Vite hot reload. |
| `npm run start` | Serve the built production client and WebSocket server. |
| `npm run typecheck` | Run `tsc --noEmit`. |
| `npm test` | Run the Vitest suite (39 files). |
| `npm run build` | Build the Vite production bundle into `game/dist/client`. |
| `npm run bots` | Run four bots through a full match to the boss. |
| `npm run stress` | Benchmark the 30 Hz server simulation under heavy load. |
| `npm run perf` | Measure server tick time and network bandwidth with bots. |
| `npm run share` | Start a shareable local session. |

### Native Rust (`native-client/` and `native-bench/`)

```sh
cargo fmt --check
cargo test
cargo clippy --all-targets -- -D warnings
```

GitHub Actions (`.github/workflows/ci.yml`) runs the `web-game` suite on pushes and pull requests to `dev`/`main`, and runs `rust-check` when `native-bench/` or `native-client/` changes.

## Docker and Deployment

The root `Dockerfile` builds a `node:22-slim` container that installs production dependencies, bundles the client with `npm run build`, exposes port `3000`, and starts `server/index.ts`.

| Environment Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | HTTP and WebSocket listen port. |
| `PROFILES_PATH` | `game/data/profiles.json` | Persistent meta-shop profiles file (`/data/profiles.json` in Docker). |
| `RUN_SECONDS` | `0` (host choice) | Optional fixed run duration override in seconds. |
| `MAX_ROOMS` | `6` | Maximum concurrent rooms per server instance. |

Merging into `main` triggers automatic deployment to Railway. Always develop on `dev` (or feature branches off `dev`) and verify `/healthz` reports `"players": 0` before shipping `dev` to `main`. See [AGENTS.md](AGENTS.md).

## Repository Layout

| Path | Contents |
| --- | --- |
| `game/client/` | Three.js 3D renderer, HUD, scenes, audio, input prediction, GPU diagnostics. |
| `game/server/` | HTTP/WebSocket server, room lifecycle, 30 Hz simulation, binary snapshots, profiles. |
| `game/shared/` | Wire protocol, binary delta codec, hero/weapon/card/item/map data tables. |
| `game/test/` | Server, combat, difficulty, networking, card, quest, and stuck-path tests. |
| `native-client/` | Rust PC client workspace (`crates/sim` simulation + `crates/app` Bevy renderer). |
| `native-bench/` | Standalone Rust Bevy 4,000-enemy Vulkan benchmark. |
| `characters/` | Shared `heroes.json` definitions, portraits, and character assets. |
| `docs/` | Design specs, principles, project goals, ADRs, inspiration log, and screenshots. |
| `tools/` | Blender character and map asset pipelines. |
| `.github/workflows/ci.yml` | Automated CI checks for TypeScript and Rust crates. |
| `Dockerfile` | Production container image for the web game server. |

## Read Next

- [Contributor guide](CONTRIBUTING.md)
- [Branch and deployment rules](AGENTS.md)
- [Native client guide](native-client/README.md)
- [Native benchmark guide](native-bench/README.md)
- [Design principles](docs/design-principles.md)
- [Project goals](docs/project-goals.md)
- [Inspiration and references](docs/inspiration-and-references.md)
- [Architecture Decision Records](docs/adr/)
