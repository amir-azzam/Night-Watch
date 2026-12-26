# Plan v4: playtest 3 feedback

## Feedback (playtest 3, 2026-12-26)

1. C mode needs 3 clear modes: full auto, full manual, and auto basic attack with manual abilities.
2. The quest circle fills faster when 2 or more players stand in it.
3. Enemies inside the circle do not stop its counter.
4. Make the circle bigger.
5. Chests open when you stand on them, not with G.
6. New maps, art by Astra.
7. Use Three.js.
8. 3D animations, not only 2D.
9. Pause mid-run at any time with a team vote.
10. Every circle effect must look like what it does. Now they all look the same.
11. Locked heroes do not unlock by finishing a round.
12. Better music. It is too repetitive and noisy.
13. Players still get stuck on obstacles.
14. More cards, more upgrade cards.

## Decisions

- **Full 3D models** (user choice). The client moves from Phaser to Three.js. Heroes, zombies and the boss become rigged, animated 3D models. Menus, HUD, cards and shop stay as DOM over the canvas.
- Models come from CC0 packs (for example Quaternius or Kenney), customized per hero in code: colors, gear, held weapon, silhouette. Record each source and license in `game/public/models/LICENSES.md`. No paid or unclear-license assets.
- The server and sim stay 2D and authoritative. The client maps sim x/y to world x/z. No protocol rewrite beyond what features need.
- The old Phaser renderer stays behind `?renderer=2d` until the 3D one reaches parity, then it is deleted.
- **Unlocks: gold only** (user choice). Remove in-run unlock tasks. Locked heroes are bought in the shop.
- **C modes**, cycled with C:
  - Full auto: the weapon fires at the nearest enemy, and abilities cast by themselves when ready and useful (enemies in range; the ultimate at 6 or more enemies in range or on the boss).
  - Auto basic: the weapon fires at the nearest enemy, and abilities are cast by the player toward the mouse.
  - Full manual: the weapon fires toward the mouse, and abilities are cast toward the mouse.
- **Quest circle**: radius 1.5 times the current one. Fill rate 1x for 1 player, 1.5x for 2, 2x for 3, 2.5x for 4. Enemies inside do not pause or drain it. It only pauses when no player is inside.
- **Chests** open after standing on them for 0.5 s, with a fill ring. No key.
- **Pause vote**: any player presses P or uses the Esc menu to call a vote. It passes on a majority of connected players (solo is instant), with a 10 s window. Resume uses the same vote. A paused run shows who voted. Limit: 3 pauses per run per player calling them, to stop spam.
- **New maps**: 2 new maps, chosen to fit `docs/world.md`: the Varrow hospital grounds and the Line Nine rail yard. Each has its own map quest. Old maps are rebuilt in 3D.
- **Circle visual language**: every circular effect gets its own look by what it does: heal, damage zone, slow, shield, pull, warning telegraph, quest zone, pickup range. Defined in `design-v4.md`, built in the 3D effects pass.
- **Cards**: at least 40 new cards, mostly upgrades, with plain effect text and numbers.
- **Music**: adaptive music in layers that follow danger (calm, fight, horde, boss). Lower mix level, no harsh high end, longer phrases and variation so loops do not repeat every few seconds.
- **Stuck on obstacles**: treat as a bug with a real repro. Players are still stopped by props in real play even though tests pass.

## Packages

### A. Design (Claude Opus 5.6, xhigh)
Writes `docs/design-v4.md` with JSON blocks like `design-v3.md`:
- 40 or more new cards: name, tag, rarity, ranks, effect text with numbers, the rule in data terms. Fit the existing card system and sets.
- The 2 new maps: size, layout sketch (ASCII or coordinate list), prop types, spawn points, the map quest, and the art brief for Astra.
- Circle visual language: for each circle type its color, edge, fill, motion and any icon, readable at a glance and for colorblind players (shape and motion, not color only).
- 3D art direction: scale, camera angle, palette, how each hero's model is built from a base model plus gear, and the zombie and boss looks.
- Music direction: layers, tempo, instruments, when each layer plays.
- The numbers above (circle, chest, pause, C modes) as data.

### B. Server (Claude Sonnet 5.6, high)
Owns `game/server/`, `game/shared/`, `game/test/`, `game/scripts/`.
- First wave (no design needed): C modes, quest circle rules, chest auto-open, pause vote, gold-only unlocks, stuck-on-obstacles fix with a test that reproduces it.
- Second wave (after A): new cards and the 2 new maps' data and quests.

### C. 3D client (Claude Sonnet 5.6, high)
Owns `game/client/`, `game/public/`, `game/index.html`, the Vite config.
- First wave: Three.js renderer, camera, lighting and shadows, map rendering from map data, the model pipeline (glTF, animation mixer: idle, run, attack, cast, hit, die), heroes, zombies (instanced so 150 or more stay at 60 fps), boss, pickups, interpolation and prediction wired in, the HUD and menus kept.
- Second wave (after A and the art): circle effects, ability effects, new maps in 3D, animation polish, remove the 2D renderer.

### D. Map art (gpt-6.3-astra)
Owns `characters/maps/`.
- Concept art for the 2 new maps and the 3 old ones as 3D scenes.
- Tileable ground textures (1024 px) for all 5 maps, plus decals.
- Color reference sheets for each hero for the 3D models (front and back, palette swatches).

### E. Music and sound (Claude Sonnet 5.6, high)
Owns `game/client/audio/` and `game/public/audio/`.
- Adaptive layered music and a sound mix pass, per the decisions above. CC0 sources or code-made, license recorded.

### F. Council of judges
Opus 5.6, gpt-6.2-sol and gemini-4-neon, as in v3. Then fixes.

## Verify
- Tests and typecheck green, with a test for each new rule: circle fill by player count, enemies do not pause it, chest opens at 0.5 s, pause vote majority, full auto casts, gold-only unlock, the stuck repro.
- 60 fps at minute 12 with 4 players in Chrome. Server tick and bandwidth no worse than v3.
- Screenshots of the 3D game, each map, each circle effect, the pause vote and the new cards in `docs/screens/v4/`.
