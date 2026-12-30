# Night Watch (`swarmAmirKudo`)

![Night Watch crowd combat](docs/screens/v6/chars/crowd.jpg)

A cooperative 3D horde survival action roguelite for 1 to 4 players. Built with TypeScript, Three.js, and WebSockets, with a native Rust PC client (Bevy + Vulkan) now in active development for Windows and Linux.

| Heroes and Evolutions | Boss Encounters |
| --- | --- |
| ![Evolved hero squad](docs/screens/v6/chars/crew-1-evolved.jpg) | ![Hive Mother boss sweep](docs/screens/v6/chars/boss-sweep.jpg) |

## Architecture at a Glance

```mermaid
flowchart LR
    Data["Shared JSON Data\n(heroes, weapons, cards, maps)"] --> Sim["Pure Deterministic Sim\n(30 Hz tick, spatial hash, flowfield)"]
    Data --> Web["Web Client\n(Three.js + WebGL2)"]
    Data --> Rust["Native PC Client\n(Rust + Bevy + Vulkan)"]
    Sim --> Server["Node WebSocket Server\n(20 Hz binary snapshots)"]
    Server <--> Web
    Server <-.-> Rust
```

## Quick Start (Web Version)

Requires Node 22.

```sh
cd game
npm ci
npm run dev
```

Open `http://localhost:3000`. Health check endpoint: `http://localhost:3000/healthz`.

## Native Rust Benchmark (Windows and Linux)

Empirically verified on an ASUS ROG Zephyrus G14 (1920x1080): **218 FPS at 4,000 animated enemies** on RTX 3060 (Vulkan, shadows on) and **84 FPS at 4,000 enemies** on AMD Radeon integrated graphics (Vulkan, shadows off). See [ADR 0001](docs/adr/0001-rust-bevy-wgpu-pc-client.md) and [native-bench/README.md](native-bench/README.md).

```sh
# Linux (native Vulkan)
cd native-bench
WGPU_BACKEND=vulkan cargo run --release -- --auto-bench
```

## Scripts (`game/`)

| Command | What it does |
| --- | --- |
| `npm run typecheck` | Checks TypeScript types. |
| `npm test` | Runs all automated tests. |
| `npm run build` | Builds the web client. |
| `npm run stress` | Benchmarks the 30 Hz server simulation under heavy load. |
| `npm run perf` | Measures tick time and network bandwidth with four bots. |
| `npm run bots` | Runs four bots through a full match to the boss. |

## Repo Layout

| Path | Contents |
| --- | --- |
| `game/` | Web client, Node WebSocket server, shared game data, and tests. |
| `native-bench/` | Cross platform Rust Bevy 4,000 enemy Vulkan benchmark. |
| `characters/` | Hero definitions, portraits, and sprite sheets. |
| `docs/` | Design principles, project goals, ADRs, inspiration log, and screenshots. |
| `tools/` | Blender character and map asset pipelines. |

## Read Next

* [Contributor guide](CONTRIBUTING.md)
* [Branch and deploy rules](AGENTS.md)
* [Design principles](docs/design-principles.md)
* [Project goals](docs/project-goals.md)
* [Inspiration and references](docs/inspiration-and-references.md)
* [Architecture Decision Records](docs/adr/)
