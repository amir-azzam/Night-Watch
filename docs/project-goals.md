# Project Goals

Measurable success criteria for Night Watch across three tracks. Every goal has an outside verification check.

## Track 1: Fast Trust PR (Existing Web Game)

Goal: Ship one small, safe pull request off `dev` that solves immediate player pain without risking regressions.

* **GPU visibility:** Show the active graphics adapter and live FPS in Settings, with a clear warning when running on integrated graphics.
* **Card synergy clarity:** Restore dropped evolution pairing details on upgrade cards, render live computed totals on scaling cards (such as Loaded Kit), and show item icons beside item set names in Lobby Build.
* **Startup lag and ping spike fix:** Fix the server ping tracker so a single frame 1 freeze does not poison ping for 20 to 30 seconds or trigger the 11 Hz snapshot throttle, and prebuild map assets while waiting in the lobby.
* **Verification:** Zero TypeScript errors, all 628 existing tests green, clean production build, and live visual verification.

## Track 2: Native Rust PC Client (Windows and Linux)

Goal: Build a fast, native desktop client in Rust (zero Electron) that reuses the shared game data and assets while scaling far beyond browser limits.

* **Horde performance pass bar:** Hold **60 FPS minimum (16.67 ms frame time or lower)** at **4,000 active animated enemies** during the scaling stress test (400, 1,000, 2,000, and 4,000 enemies).
* **Low spec simulation gate:** Record benchmark numbers on both full hardware (dedicated GPU, full CPU cores) and a constrained low spec profile (limited CPU cores and integrated GPU) so scaling limits are transparent before shipping features.
* **Cross platform parity:** Run native DirectX 12 or Vulkan on Windows and native Vulkan on Linux from one codebase. Provide a one command Linux benchmark so Amir can verify Linux performance directly.
* **Offline and online support:** Launch offline with local save persistence and preserve multiplayer room parity.

## Track 3: Gameplay Clarity, General UX, and Progression

Goal: Make combat immediately readable and build a compelling long term loop without walls of text.

* **Combat, status, and movement clarity:** Fix unclear mouse cursor, aiming, walking, enemy behaviors, buffs, debuffs, and combat visual hierarchy. Reserve red strictly for enemy threats and fade player effects as enemy density grows.
* **Responsive combat feel:** Eliminate sluggish auto attack feel, fix target priority bugs, and add crisp impact feedback (hitstop, recoil, pitch escalating pickup audio).
* **General application UX:** Apply structured UI research across menus, lobby, shop, HUD, and upgrade picks so players read synergies and build state in under 1 second.
* **Difficulty and progression loop:** Wire Story, Hard, and Extreme difficulty tiers, milestone unlocks, an Armory completion view, and a deep late game gold sink.

## Track 4: Repo Hygiene, CI, and Contributor Onboarding

Goal: Make the repository clean, documented, and safe for multiple contributors and agents.

* **Clean repository basics:** Add a clear README, local setup guide, complete `.gitignore`, and contributor workflow notes (including how to run our rules, ADRs, and Linux benchmarks).
* **Automated CI:** Add GitHub Actions checks for typecheck, tests, build, and lint rules (including the no useless comments rule).

## Future Backlog (Not Active Yet)

* **Mobile and WebAssembly portability:** Keep the Rust architecture free of Windows only lock in so Android, iOS, or WebAssembly builds stay possible later without complicating Phase 1.
