# ADR 0001: Native Rust PC Client Using Bevy and wgpu

Date: 2026-12-30
Status: Proposed (pending empirical 4,000 enemy benchmark)

## Context

Night Watch currently runs in a web browser using Three.js and WebGL2. On Windows hybrid laptops, browsers routinely default to the integrated GPU, force fragile multisampled half float buffers that break outside Google Chrome, and struggle as enemy counts rise.

We need a native PC client that:
* Runs natively on both **Windows** (tested by Ahmed) and **Linux** (tested by Amir).
* Uses **zero Electron** and avoids browser runtime overhead.
* Scales cleanly through 400, 1,000, 2,000, and **4,000 animated 3D enemies** at **60 FPS minimum**.
* Shares Night Watch hero, weapon, card, map, audio, and art assets without breaking the existing web build.

## Decision

Build the native PC client in **Pure Rust** using **Bevy (0.20)** on **wgpu**, placed in an isolated folder on a feature branch off `dev`.

Before writing full game features, run one mandatory **Empirical Research Gate**:
1. Build a minimal standalone benchmark spawning 400, 1,000, 2,000, and 4,000 animated enemies using GPU instancing and vertex animation textures.
2. Measure p50, p95, and p99 frame times on Windows across **DirectX 12** and **Vulkan** (`WGPU_BACKEND=dx12` vs `WGPU_BACKEND=vulkan`).
3. Measure both full hardware (dedicated GPU, full cores) and a simulated low spec profile (integrated GPU, pinned low CPU core count).
4. Hand Amir the exact Cargo run command to verify native Linux Vulkan numbers.

If the benchmark hits 60 FPS minimum at 4,000 enemies on dedicated GPU and scales predictably on low spec hardware, lock Bevy on wgpu. If it misses, diagnose the exact bottleneck or prototype an alternative before writing gameplay code.

## Consequences

* **Single shader and rendering codebase:** wgpu compiles one WGSL shader set to DirectX 12 and Vulkan on Windows and native Vulkan on Linux with zero translation layer.
* **Strong compile time guardrails:** Rust types, Clippy lints, and module boundaries let us enforce self healing rules before the game ever runs.
* **Separate renderer from web client:** Three.js web rendering and Bevy native rendering stay separate, while both read the same JSON game data and media assets.
* **Compile time discipline:** Keep workspace crates modular so incremental Rust checks stay fast.

## Alternatives Rejected

* **Electron:** Rejected for high memory usage, large bundle size, and keeping browser WebGL2 limits.
* **Tauri (WebView2):** Small binary, but still renders through WebGL2 inside Edge WebView2, failing the native 4,000 enemy speed goal and creating hybrid GPU switching quirks.
* **Blood (Anomaly):** Pre alpha compiler with open ownership checker bugs; too risky for shipping a real game today.
* **Blade (kvark/blade):** Lean Vulkan graphics library, but lacks a Windows DirectX 12 backend and lacks built in UI, audio, and ECS tooling.
