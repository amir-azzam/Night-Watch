# Night Watch native client

This is a PC version of Night Watch. It is written in Rust. It uses Bevy 0.20 and Vulkan.
You pick one of four heroes and you stay alive as long as you can.

## Play on Windows

Install the MSVC toolchain and the Visual Studio C++ build tools.
The GNU toolchain with an old MinGW cannot link this program.

Run these commands in PowerShell, in the `native-client` folder:

```powershell
cargo +stable-x86_64-pc-windows-msvc build --release -p night-watch-app
.\target\release\night-watch-app.exe
```

## Play on Linux

Install the system packages (Ubuntu names):

```sh
sudo apt-get install g++ pkg-config libx11-dev libxkbcommon-dev libxkbcommon-x11-0 libwayland-dev mesa-vulkan-drivers
```

Then run these commands in the `native-client` folder:

```sh
cargo build --release -p night-watch-app
./target/release/night-watch-app
```

Nobody has built or run this program on Linux yet.

## Controls

| Input | Function |
|---|---|
| `W` `A` `S` `D` or the arrow keys | Move |
| `Space` | Dash. Enemies cannot hurt you during a dash. |
| `C` | Change between AUTO aim and CURSOR aim |
| `1` `2` `3` or a click | Pick a level up card |
| `Esc` | Pause and resume |
| `M` | End the run (from the pause screen) |
| `F2` | Stress test: 400, 1000, 2000, 4000 enemies, then off |

The weapon attacks automatically. In AUTO aim, the hero attacks the nearest threat.
In CURSOR aim, the hero attacks in the direction of the mouse.
A run that used the stress test does not change your records.

## Flags

| Flag | Function |
|---|---|
| `--hero <NAME>` | Start a run with `pella`, `dorrum`, `torven` or `zesty` |
| `--low-spec` | Use the low specification preset on any GPU |
| `--smoke` | Show and check every screen, then exit after 2 seconds. The exit code is not 0 if a screen is missing. |
| `--screenshots <FOLDER>` | Save pictures of the screens. Use it only with `--smoke`. |
| `--bench` | Measure 400, 1000, 2000 and 4000 enemies, print a table, then exit |
| `--no-vsync` | Turn off vertical sync. Use it only with `--bench`. |

## Weak PCs and integrated GPUs

The program uses Vulkan by default on Windows and Linux. You do not need to set a variable.
DirectX 12 caused a lost GPU device on an integrated AMD GPU in an earlier test.
To debug a different backend, set the `WGPU_BACKEND` variable, for example to `dx12`, `gl` or `vulkan`.
If the variable has no known backend name, the program uses the default.

If the PC has two GPUs, the program asks for the fast one.
If there is no fast GPU, the program uses the integrated GPU or a software driver.
If there is no driver for the selected backend, the program prints an error and stops.

At startup the program reads the GPU type and picks a preset:

| Setting | FULL (discrete GPU) | LOW SPEC (all other GPUs) |
|---|---|---|
| Moving shadows | On | Off |
| MSAA | 4x | Off |
| XP orbs, maximum | 400 | 150 |
| Shots, maximum | 256 | 128 |
| Effects, maximum | 96 | 32 |
| Enemies in the `F2` test, maximum | 4000 | 2000 |

When the orb pool is full, the XP goes into an orb that is already on the ground. No XP is lost.
A normal run has 600 enemies or fewer on each PC. `--bench` goes to 4000 enemies on each PC.
Vertical sync is on in normal play. This keeps the heat and the power use low.

The name of the GPU, the backend and the preset are at the bottom left of the screen.

## Build with low memory

`.cargo/config.toml` contains `jobs = 2`. Do not remove it and do not use a larger number.
A build with more jobs can use all the memory of a 16 GB laptop and stop Windows.
Run only one `cargo` command at a time.

The build profiles use `codegen-units = 16` and no LTO for the same reason.

## Files

| Folder | Content |
|---|---|
| `crates/sim` | All game rules. It does not use Bevy. |
| `crates/app` | The window, the 3D view, the menus and the input |

Hero numbers come from `characters/heroes.json`. The program looks in the folder of the program,
then in the working folder and its parent folders.
A weapon can have the optional fields `arcDegrees` and `knockback` (in the distance units of the file).
Without them, the program reads the numbers in the `behavior` text, then a table for each hero in `hero.rs`.
If the file is missing or damaged, or if a number is not safe, the program uses a copy that is inside the program.

The save file is `night_watch_save.json`:

* Windows: `%APPDATA%\NightWatch`
* Linux: `$XDG_DATA_HOME/NightWatch` or `~/.local/share/NightWatch`

If the save file is damaged, the program renames it to `night_watch_save.json.bad` and starts a new one.
If the program cannot read the save file, it does not change the file. It does not save records in that session.

## Checks

Run these commands one after the other:

```powershell
cargo +stable-x86_64-pc-windows-msvc test -p night-watch-sim
cargo +stable-x86_64-pc-windows-msvc test --release -p night-watch-app
cargo +stable-x86_64-pc-windows-msvc clippy --workspace --all-targets -- -D warnings
cargo +stable-x86_64-pc-windows-msvc fmt --check
cargo +stable-x86_64-pc-windows-msvc build --release -p night-watch-app
.\target\release\night-watch-app.exe --smoke
```

## Not in this version

There is no audio, no hero ability (Q, E, F, R), no character model, no boss and no network play.
