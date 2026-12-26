# Plan v2: playtest feedback round

This round answers the user's first playtest. Every worker reads this file. Each section names its owner.

## User feedback, as given
1. The map looks like shapes. It must look like a real game map. Make several maps, then pick the better designs from Gemini and Astra.
2. Characters move too slowly.
3. Players level up too fast.
4. Each hero needs 4 abilities the player uses.
5. Show a countdown after a level-up pick before the game resumes.
6. Improve the layout of the ability bar and the HP bar.
7. Redesign the level-up cards with a shorter summary.
8. Add a main menu.
9. Every effect is a circle. Players can't tell which circles hurt them and which are their own attacks.
10. Late-game level-ups show 3 identical, repeated cards. Show 2 cards instead. Add new cards so the late game never repeats, and add "broken" endgame cards.
11. There is no sound for shooting or killing.
12. There is no background music.
13. Show each player's ping. Add a 5-minute test mode instead of the full 15 minutes.
14. Add map events: boxes that open at set times with a quest, like domination or capture the flag.
15. Redesign the boomerang. It looks bad.
16. The game is too easy. Make it hard.
17. Characters face only left or right. Shooting up or down must turn the character. Every hero and every zombie needs 4 facings: down (face), up (back), right and left.

## Shared formats (every worker follows these exactly)

### Directional sprite sheet
This replaces the v1 side-only sheet. One PNG per character with a 6-column grid. Cells are 128x128 for heroes. Enemy cell sizes are below.

**Hero rows:**
| Rows | Content |
|---|---|
| 0–3 | `idle_down`, `idle_up`, `idle_right`, `idle_left`, 4 frames each |
| 4–7 | `walk_down`, `walk_up`, `walk_right`, `walk_left`, 6 frames each |
| 8–11 | `attack_down`, `attack_up`, `attack_right`, `attack_left`, 4 frames each |
| 12 | `hurt`, 2 frames, facing down |
| 13 | `downed`, 2 frames |

**Enemy rows:**
| Rows | Content |
|---|---|
| 0–3 | `walk_down`, `walk_up`, `walk_right`, `walk_left`, 6 frames each |
| 4–7 | `attack_down`, `attack_up`, `attack_right`, `attack_left`, 4 frames each |
| 8 | `hurt`, 2 frames |
| 9 | `death`, 6 frames |
| 10+ | single-facing extras, drawn facing right |

**Enemy extras:**
- spitter: `spit` (4)
- bloater: `swell` (4)
- brute: `slam` (5)
- hive_mother: `idle` (4), `windup` (4), `charge` (4), `stagger` (3), `summon` (4)

**Enemy cell sizes:**
- shambler, runner, spitter: 96
- bloater: 128
- brute: 160
- hive_mother: 320

**Frame map** `<id>.json`:
```json
{ "frameWidth": 128, "frameHeight": 128, "directional": true,
  "rows": { "idle_down": {"row":0,"frames":4,"fps":6}, "walk_right": {"row":6,"frames":6,"fps":10}, "hurt": {"row":12,"frames":2,"fps":10} } }
```

**Drawing rules:**
- Use a 3/4 top-down camera, the same one for every character.
- Down shows the face. Up shows the back. Left and right are separate drawings, not mirrors, so a weapon stays in the correct hand.
- Feet sit on the same baseline in every frame. The background is transparent.

**Art output paths:**
- heroes: `characters/sheets4/<id>.png` and `.json`
- enemies: `characters/sheets4/enemies/<id>.png` and `.json`

### Map package
A map is ground tiles, props and a layout. It is not one blurry painting. World size is 4800x4800 units, and the camera shows about 1600x900.

Per map, at `characters/maps/<source>/<mapId>/`:
- `ground/*.png`: 2 to 4 seamless 512x512 ground textures (asphalt, dirt, grass, tiles), plus a few decal PNGs with transparency (cracks, blood-free stains, puddles, road paint).
- `props/*.png`: 15 to 30 top-down 3/4 prop sprites with transparency. Examples: wrecked cars, barricades, sandbags, crates, trees, fences, tents, lamp posts, burning barrels, building rooftops and walls.
- `map.json`:
  ```json
  { "id": "...", "name": "...", "size": 4800,
    "ground": [{"texture":"ground/asphalt.png","rect":[x,y,w,h]}],
    "decals": [{"image":"ground/crack1.png","x":0,"y":0,"rot":0,"scale":1}],
    "props": [{"image":"props/car_wreck.png","x":0,"y":0,"rot":0,"scale":1,"collide":[x,y,w,h] | null,"layer":"below|above"}],
    "spawn": {"x":2400,"y":2400},
    "eventZones": [{"id":"z1","kind":"domination|flag|flag_base|crate","x":0,"y":0,"r":180}],
    "bossArena": {"x":0,"y":0,"r":700} }
  ```
- `preview.png`: a downscaled render of the whole map, composed from the layout.

Make 3 maps:
1. **Overrun city streets:** a downtown intersection with wrecks and storefront rooftops.
2. **Quarantine camp:** a military field camp with tents, fences, sandbags and floodlights.
3. **Dead forest farm:** a farmhouse, fields, dead trees, a river with bridges.

All art must be our own original designs, with no logos or real brands.

### Audio package
Output path: `game/public/audio/`.
- `sfx/<name>.ogg`: one or more takes per event. Events:
  - a shot per weapon kind: `shot_rifle`, `shot_cannon`, `shot_bow`, `shot_magic`
  - `hit`, `zombie_death`, `zombie_groan`
  - `player_hurt`, `levelup`, `card_pick`, `countdown_tick`, `countdown_go`
  - `pickup_xp`, `chest_open`, `boss_roar`, `ui_click`
- `music/menu.ogg`, `music/run.ogg`, `music/boss.ogg`: loopable.
- `manifest.json`: `{ "sfx": { "shot_rifle": ["sfx/shot_rifle_1.ogg", ...] }, "music": { "menu": "music/menu.ogg", ... } }`
- `LICENSES.md`: the source and license of every file. Use CC0 only, such as Kenney.nl or OpenGameArt CC0 packs.

### Game design data (owner: design worker)
- `characters/heroes.json` v2: each of the 10 heroes gets 4 player-cast abilities on keys Q, E, F and R (R is the ultimate). Each ability has cooldown, damage, scaling, area or shape, and a short description of at most 12 words.
  - Their signature weapon still auto-fires.
  - Abilities unlock at levels 1, 2, 4 and 6.
- `docs/design-v2.md`:
  - the late-game card pool: 25 or more new cards, rarity tiers, about 6 "broken" endgame cards, and anti-repeat rules
  - the event and quest design: crates and quests on a timetable, with domination, capture the flag and more
  - difficulty numbers
  - the new XP curve
  - move speeds

## Code owner rules
- Code lives in `game/`.
- One code owner at a time edits it. No other worker writes into `game/`, except the audio worker, which writes only `game/public/audio/`.
- No git commits.
