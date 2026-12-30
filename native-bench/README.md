# Crowd benchmark (Bevy 0.20.1 on wgpu)

This program draws 400, 1000, 2000 and 4000 animated enemies. It measures the frame time.
The pass mark is a p99 frame time of 16.67 ms or less (60 FPS).

You need Rust 1.97.1 or later. The first build takes some minutes.

## Run on Linux (Amir)

Install the system packages (Ubuntu names):

```sh
sudo apt-get install g++ pkg-config libx11-dev libxkbcommon-dev libxkbcommon-x11-0 libwayland-dev
```

Then run this command in the `native-bench` folder:

```sh
WGPU_BACKEND=vulkan cargo run --release -- --auto-bench
```

Send back the table and the JSON block. Nobody has built or run this program on Linux yet.

## Run on Windows

The GNU toolchain with an old MinGW cannot link this program. Use the MSVC toolchain.
Run these commands in PowerShell:

```powershell
$env:WGPU_BACKEND = "vulkan"
cargo +stable-x86_64-pc-windows-msvc run --release -- --auto-bench
```

For DirectX 12, set `$env:WGPU_BACKEND = "dx12"`.

**Warning:** do not use DirectX 12 with the integrated AMD GPU on Ahmed's laptop.
The GPU device was lost in every attempt. After the last attempt the laptop stopped
responding and restarted.

## Run the low spec profile on Windows

Use a new PowerShell window. Close it after the run.

```powershell
$env:WGPU_BACKEND = "vulkan"
$env:WGPU_POWER_PREF = "low"
[Diagnostics.Process]::GetCurrentProcess().ProcessorAffinity = 0xF
cargo +stable-x86_64-pc-windows-msvc run --release -- --auto-bench --threads 4
```

The mask `0xF` gives 4 logical processors. On a Ryzen 9 5900HS that is 2 physical cores.
Use `--threads 4` also, because Rust on Windows does not count the mask.
The line "CPU threads" in the report continues to show 16.

Read the `GPU:` line in the report. It shows the GPU that the program used.

## Flags

| Flag | Function |
|---|---|
| `--auto-bench` | Run all stages (2 s warmup, 5 s measure), print the report, then exit. |
| `--count <N>` | Show N enemies. The window title shows the FPS. |
| `--no-shadows` | Turn off shadows. |
| `--threads <N>` | Limit the Bevy task threads. |
| `--screenshot <FILE>` | Save a PNG when the shaders are ready. Without `--auto-bench`, then exit. |

The warmup starts only when all shaders are ready.
If a shader is missing or broken, the program stops with an error.

## What the benchmark contains

* One shared mesh (420 triangles) and one shared material, so Bevy draws the enemies as instances.
* Bob and stride movement in a vertex shader. It is not skeletal animation and not a vertex animation texture.
* Crowd movement and separation with a spatial hash on the CPU, on one thread.
* One sun with shadows, ambient light, a ground plane and a player marker.
* A 1920x1080 window without vertical sync.
* The camera has the Night Watch pitch and field of view. It is farther away, so all 4000 enemies are on screen.

It does not contain real character models, textures, weapons, effects, UI, audio or network code.
A full game costs more than this.

## Results

Measured on 2026-12-30: Ryzen 9 5900HS, Windows 11, power plan "Balanced", charger connected,
web browser open. Columns show FPS, then p50 / p95 / p99 frame time in ms.
Unless a row says different, the values are from the first run.

### RTX 3060 Laptop, all CPU cores

| Enemies | Vulkan FPS | Vulkan ms | DirectX 12 FPS | DirectX 12 ms |
|---|---|---|---|---|
| 400 | 309 | 3.12 / 4.07 / 4.70 | 149 | 6.80 / 8.63 / 9.41 |
| 1000 | 297 | 3.27 / 4.15 / 4.81 | 128 | 7.73 / 9.96 / 10.60 |
| 2000 | 272 | 3.60 / 4.53 / 5.18 | 103 | 9.70 / 11.12 / 11.75 |
| 4000 | 218 | 4.33 / 6.37 / 7.13 | 68 | 14.68 / 16.06 / 16.66 |

p99 at 4000: Vulkan 7.03 to 7.13 ms (3 runs, all pass).
DirectX 12 16.66 to 16.85 ms (4 runs, 1 pass, 3 fail).

### RTX 3060 Laptop, 4 logical processors

| Enemies | Vulkan FPS | Vulkan ms | DirectX 12 FPS | DirectX 12 ms |
|---|---|---|---|---|
| 400 | 265 | 3.74 / 4.64 / 5.11 | 141 | 6.97 / 8.77 / 9.77 |
| 1000 | 244 | 4.08 / 4.87 / 5.43 | 125 | 8.16 / 9.98 / 10.63 |
| 2000 | 216 | 4.61 / 5.36 / 5.84 | 102 | 9.81 / 11.50 / 12.13 |
| 4000 | 177 | 5.57 / 7.02 / 7.95 | 68 | 14.74 / 16.05 / 16.80 |

### AMD Radeon integrated GPU, 4 logical processors, Vulkan

| Enemies | Shadows on FPS | Shadows on ms | Shadows off FPS | Shadows off ms |
|---|---|---|---|---|
| 400 | 86 | 10.23 / 11.08 / 11.85 | 110 | 5.29 / 6.21 / 6.70 |
| 1000 | 65 | 11.89 / 12.94 / 14.21 | 128 | 5.95 / 6.84 / 7.44 |
| 2000 | 42 | 15.05 / 16.20 / 480.94 | 99 | 6.98 / 8.14 / 9.57 |
| 4000 | 31 | 21.32 / 22.52 / 614.33 | 84 | 9.24 / 10.56 / 11.51 |

At 4000 with shadows on (4 runs): p50 20.26 to 21.32 ms, p99 28 to 614 ms. All fail.
With shadows off (2 runs): p99 11.51 to 11.68 ms. Both pass.

DirectX 12 on this GPU gave no result (device lost).

### Other observations

* Crowd movement on the CPU takes about 2 ms per frame at 4000 enemies.
* Shaders are ready after 0.7 to 1.3 s on Vulkan and 7 to 16 s on DirectX 12.
* The long frames with shadows on the integrated GPU have no known cause.
* The lost device on DirectX 12 has no known cause.
