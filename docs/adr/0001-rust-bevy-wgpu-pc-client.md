# ADR 0001: Native Rust PC Client Using Bevy and wgpu (Vulkan Default)

Date: 2026-12-30
Status: Accepted (empirical benchmark passed on 2026-12-30; pending Amir's Linux run and real enemy model pass)

## Context

Night Watch currently runs in a web browser using Three.js and WebGL2. On Windows hybrid laptops, browsers routinely fall back to integrated graphics, force multisampled half float buffers that break outside Google Chrome, and lose frame rate under large crowds.

We need a native PC client that:
* Runs natively on both **Windows** and **Linux** from one codebase.
* Uses **zero Electron** and avoids browser runtime overhead.
* Scales through 400, 1,000, 2,000, and **4,000 animated 3D enemies** at **60 FPS minimum (16.67 ms p99 frame time)**.
* Shares Night Watch hero, weapon, card, map, audio, and art assets without breaking the existing web build.

## Empirical Benchmark Results (2026-12-30, ASUS ROG Zephyrus G14, 1920x1080)

Measured in `native-bench/` with 420 triangle animated enemies, vsync off, and CPU spatial hash crowd step (~2 ms at 4,000 enemies):

| Hardware Profile | Backend | Shadows | 400 FPS | 1,000 FPS | 2,000 FPS | 4,000 FPS | 4,000 p99 ms | Shader Ready | Verdict |
|---|---|---|---|---|---|---|---|---|---|
| RTX 3060 Laptop (all cores) | **Vulkan** | On | 309 | 297 | 272 | **218** | **7.13 ms** | 0.8 s | PASS (3 of 3) |
| RTX 3060 Laptop (all cores) | DirectX 12 | On | 149 | 128 | 103 | 68 | 16.66 ms | 7.2 s | Borderline (1 of 4 pass) |
| RTX 3060 Laptop (4 threads) | **Vulkan** | On | 265 | 244 | 216 | **177** | **7.95 ms** | 1.0 s | PASS |
| RTX 3060 Laptop (4 threads) | DirectX 12 | On | 141 | 125 | 102 | 68 | 16.80 ms | 12.8 s | FAIL p99 |
| AMD Radeon iGPU (4 threads) | **Vulkan** | On | 86 | 65 | 42 | 31 | 614.33 ms | 1.3 s | PASS up to 1,000 |
| AMD Radeon iGPU (4 threads) | **Vulkan** | **Off** | 110 | 128 | 99 | **84** | **11.51 ms** | 0.8 s | **PASS at 4,000** |
| AMD Radeon iGPU (4 threads) | DirectX 12 | Any | Device Lost | | | | | | **CRASHED (`0x887A0005`)** |

## Decision

1. **Engine:** Build the native PC client in **Pure Rust** using **Bevy (0.19/0.20)** on **wgpu** inside an isolated `native-client/` folder.
2. **Default backend:** Use **Vulkan by default on BOTH Windows and Linux**, with DirectX 12 kept only as an opt in fallback for discrete GPUs. Never force DirectX 12 on AMD integrated graphics because it triggered a device loss hang (`0x887A0005`).
3. **Integrated GPU preset:** Detect `DeviceType::IntegratedGpu` at startup and automatically disable expensive dynamic shadows (or switch to a cheap blob shadow preset) so integrated GPUs stay above 60 FPS even at 4,000 enemies.
4. **Follow up validation:** Keep a built in benchmark mode inside `native-client/` and retest once real Night Watch enemy meshes, textures, effects, and UI are wired, plus verify Amir's native Linux Vulkan run.

## Consequences

* **One unified backend:** Windows and Linux share the exact same Vulkan path, cutting shader compile time from 7 to 16 seconds down to about 1 second and tripling RTX frame rate.
* **Compile time self healing:** Rust types, Clippy lints, and module boundaries prevent bad states before runtime.
* **Separate renderer from web client:** Three.js web rendering and Bevy native rendering remain separate while reading the same JSON game data and media assets.

## Alternatives Rejected

* **Electron:** Rejected for heavy RAM usage, large bundle size, and browser WebGL2 limits.
* **Tauri (WebView2):** Small binary, but keeps WebGL2 ceilings and Windows hybrid GPU switching issues.
* **Blood (Anomaly):** Pre alpha compiler with open ownership checker bugs; too risky for shipping today.
* **Blade (kvark/blade):** Lean Vulkan layer, but lacks built in UI, audio, and ECS scene tooling.
