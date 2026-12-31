# Night Watch native client

This is a PC version of Night Watch. It is written in Rust. It uses Bevy 0.20 and Vulkan.
You pick one of ten heroes and one of three maps, and you stay alive as long as you can.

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
| `1` to `9` and `0`, or a click | Pick a hero in the menu |
| `Tab` | Go to the next map in the menu |
| `Enter` | Start the run |
| `1` `2` `3` or a click | Pick a level up card |
| `Esc` | Pause and resume |
| `M` | End the run (from the pause screen) |
| `F2` | Stress test: 400, 1000, 2000, 4000 enemies, then off |

The weapon attacks automatically. In AUTO aim, the hero attacks the nearest threat.
In CURSOR aim, the hero attacks in the direction of the mouse.
A run that used the stress test does not change your records.

## The world

* **Maps:** overrun city streets, camp and farm. The layouts come from `game/shared/data/maps.json`.
* **Walls:** the hero and the enemies slide along solid objects. Tall objects also stop shots.
  Enemies find a path around buildings.
* **Events:** the first event starts after 45 seconds. Hold a zone for 6 seconds, or hunt one marked elite.
* **Elites:** a red circle shows where an elite will hit the ground. Leave the circle or dash.
* **Evolutions:** each weapon has one paired upgrade. The card shows the pair.
  An access card offers the evolution when the weapon is at rank 5 and you have the pair.
* **Item sets:** three items of a set turn on the set bonus. The left side of the screen counts them.

## Flags

| Flag | Function |
|---|---|
| `--hero <NAME>` | Start a run with one of the ten heroes, for example `pella` or `zesty` |
| `--map <NAME>` | Use the map `city`, `camp` or `farm`. The default is `city`. |
| `--low-spec` | Use the low specification preset on any GPU |
| `--smoke` | Show every screen and check the state of the game on each one, then exit after 3 seconds. The exit code is not 0 if a check fails. It does not check the pixels. |
| `--screenshots <FOLDER>` | Save pictures of the screens. Use it only with `--smoke`. |
| `--bench` | Measure 400, 1000, 2000 and 4000 enemies on the map while the hero walks, print a table, then exit |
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

Hero numbers come from `characters/heroes.json` and map layouts come from `game/shared/data/maps.json`.
The program looks in the folder of the program,
then in the working folder and its parent folders.
A weapon can have the optional fields `arcDegrees` and `knockback` (in the distance units of the file).
Without them, the program reads the numbers in the `behavior` text, then a table for each hero in `hero.rs`.
If a file is missing or damaged, or if a number is not safe, the program uses a copy that is inside the program.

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

Evolved hero weapons get stronger numbers, and some also hit all around or go through more enemies.
They do not have the other special effects of the web game yet, for example the second explosion of Pella.

There is no audio, no hero ability (Q, E, F, R), no character model, no boss and no network play.
The heroes, the enemies and the buildings are simple shapes without textures. The benchmark numbers are for these
simple shapes. They do not show the speed of the game with the real Night Watch models, textures and effects.
