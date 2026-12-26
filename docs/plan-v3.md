# Plan v3: online playtest round

This round answers the user's first online playtest with a friend. Every worker reads this file first. Each section names its owner and the files it may touch.

The user liked the difficulty. Keep it hard. Nothing in this round makes enemies weaker unless a section says so.

## User feedback, as given
1. Players get stuck between terrain pieces. Moving around the map is harder than it should be.
2. Level-ups offer only 2 cards. Keep 2 cards only for the endgame cards shown before the boss. The rest of the run offers 3.
3. The cards look plain and badly designed.
4. Card names don't say what the card does. Every card needs an explanation.
5. Add a build system, so a hero can be built toward a stronger endgame.
6. The C key needs a third mode. Mode 3: auto attack on, and the abilities aim at the mouse cursor. Abilities never fire on their own.
7. Add a shop. Show how it works and say whether it needs an account.
8. Space dodges.
9. The game feels laggy. Find out if it's the code or only the network, and fix what is ours.
10. New card designs that make the UI look current.
11. Character, power-up and pickup animations look low quality and dated. Improve all of them.
12. Running should look smoother for heroes and for every zombie. Polish the final boss design.
13. Evolution: each hero's primary weapon evolves after a task. The task is available from the start, is hard early, and can be finished around mid-run or a little before. Each map also gets its own quest.
14. Redesign 9 heroes. Torven stays. The other 9 look bad, and their theme is weak and too busy.
15. Players can't tell which hero is a mage, melee, tank or sword user, or what each one does. Give heroes clear classes like an MMO.
16. Give every hero a backstory, all set in one shared world.

## Decisions already made
- **Shop (item 7).** The shop sits outside the runs, as in roguelike games, so every run adds a little permanent progress. It needs no account.
  - Every run pays out gold, win or lose. The payout grows with time survived, kills, quests and boss damage. A short run still pays something.
  - The menu's Shop screen sells permanent upgrades with ranks: max HP, damage, move speed, pickup range, XP gain, gold gain, cooldowns, armor, one extra revive per run, and one card reroll per run. Each rank is small (about +2% to +5%), and costs rise each rank. The full tree takes many runs to max. The design worker sets the list and the numbers so the user's chosen difficulty still holds for new players.
  - Gold also unlocks heroes early, as an alternative to their unlock task.
  - A "Refund all" button gives back all spent gold, so a player can try other upgrades.
  - Upgrades apply only to the player who bought them. In co-op, each player brings their own.
  - Saving: the host server keeps profiles in `game/data/profiles.json`, keyed by a random id the browser makes once and keeps in `localStorage`. There is no login and no email. A cleared browser starts over. The Shop screen explains this in one line.
- **Builds come from inside the run,** not from the shop. Build items drop from chests, elites and quest crates, and some level-up cards are build items. Owning 3 items of one path gives the set bonus.
- **Classes (item 15).** Use this fixed list. Every hero gets one class and one weapon type. The menu and the hero card show both, with the range (melee or ranged) and the difficulty.
  - Tank: soaks damage and protects allies.
  - Fighter: melee damage with some toughness.
  - Assassin: fast, fragile, burst damage.
  - Marksman: long-range sustained damage.
  - Mage: area spells.
  - Support: heals and shields.
  - Summoner: fights through pets or turrets.
  - Controller: slows, roots and stuns.
- **Cards per pick (item 2).** 3 cards per level-up. After the endgame cards unlock, which is the last 20% of the run before the boss, endgame picks show 2 cards. Keep the anti-repeat rule.
- **Aim modes (item 6).** C cycles 3 modes, and the HUD shows the current one:
  1. Manual: you aim and fire.
  2. Auto attack: the weapon fires at the nearest enemy, and abilities cast toward the facing direction.
  3. Auto attack with mouse aim: the weapon auto-fires, and Q, E, F and R cast toward the mouse cursor when pressed.
- **Dodge (item 8).** Space dashes about 220 units in the move direction (the facing direction when standing still) over 0.18 s. You can't be hurt for 0.25 s. The cooldown is 4 s, and the HUD shows it as a fifth slot. Movement and damage are decided on the server.
- **World (item 16).** One setting for all 10 heroes, written by the design worker. Torven's grounded military look is the anchor. The other 9 move toward that grounded survivor tone. Each keeps one readable silhouette idea and one accent color. No sea, kelp or whimsical themes unless they fit the outbreak world. Hero ids stay the same so the code and save data keep working. Names may change only if the design worker has a strong reason.

## Work packages and order

```
A design (Opus 5.6 xhigh) ──► C2 hero art (Astra) ──► D import + feature code (Sonnet)
B engine code (Sonnet) ────────────────────────────► D
C1 UI and effects art (Astra) ─────────────────────► D
                                                      └──► E council of judges ──► F fixes
```

A, B and C1 start together. A doesn't touch `game/`. C1 writes only under `characters/`. B is the only code owner in `game/` while it runs. D starts after B finishes and A is written. C2 starts once A is written.

### A. Design (owner: design worker, Claude Opus 5.6 xhigh)
May touch `docs/design-v3.md`, `docs/world.md` and `characters/heroes.json`.
- `docs/world.md`: the shared world, the outbreak and where it came from, the factions, and one backstory of 120 to 200 words per hero. Every backstory links the hero to at least two other heroes.
- `characters/heroes.json` v3: per hero, add `class`, `weaponType`, `range` (melee or ranged), `tagline` (at most 8 words, in the player's language), and a rewritten `look` in Torven's level of detail, grounded and readable from above. Keep the 4 abilities on Q, E, F and R, and rewrite each `description` so it says what the ability does in plain words, at most 14 words. Retune numbers only where a class change requires it.
- `docs/design-v3.md`:
  - **Cards.** Every card gets a name and a one-line effect of at most 12 words, with real numbers ("+20% fire rate"). Mark each card's tag: offense, defense, utility or build. Add 15 or more cards. The pool must still never repeat late.
  - **Builds.** 3 build paths per class. A path is a set of in-run items, and owning 3 items of one path gives a set bonus that makes the endgame stronger. Define 18 to 30 items. Each has a tag, a drop source and a one-line effect.
  - **Shop.** The meta shop's upgrade ranks and costs, the gold payout per run, and item drop sources and rates.
  - **Evolution.** One task per hero, tracked from the start of the run, finishable around minute 6 to 7 of 15 by a player who works on it. Examples are "land 300 hits with the weapon" or "kill 40 enemies while below half HP". When the task is done, the next level-up offers the evolution as a guaranteed extra card. Give the evolved weapon's name, effect and how it looks different.
  - **Map quests.** One quest per map (city, camp, farm), different from the crate quests. Each is available from the start, gives a run-wide reward, and states its win condition and its numbers.
  - **Dodge, aim modes and the 3-or-2 card rule.** Confirm or adjust the numbers above.

### B. Engine code (owner: code worker 1, Claude Sonnet 5.6 high)
The only code owner in `game/` while it runs. Does not touch `characters/heroes.json`.
1. **Lag (item 9).** First measure, then fix. Report:
   - server tick time (mean and max) with 4 bots at minute 12
   - snapshot bytes per second per client
   - client frame time
   - whether the slowdown shows up on localhost
   Fix what is ours: snapshot size (delta or quantize, and drop fields that never change), the work done per tick, client draw calls and object churn, and interpolation buffering. Give before and after numbers.
2. **Terrain stuck (item 1).** Players and zombies slide along props instead of sticking. Close gaps narrower than a hero so nobody wedges in them. Add a test that walks a hero diagonally into every prop on every map and asserts it keeps moving.
3. **Smooth movement (item 12, motion part).** Heroes and zombies interpolate without stutter. Walk animation speed follows actual speed. Facing changes ease in instead of snapping each frame.
4. **Dodge** as decided above.
5. **Aim modes** as decided above. Q, E, F and R take an aim point from the client.
6. **3 cards per pick,** and 2 for endgame picks.
- Verify: `npm test` and `npx tsc --noEmit` stay green. Run the bots script to show a 4-player run with no errors. Write the measured numbers in `docs/perf-v3.md`.

### C1. UI and effects art (owner: art worker 1, gpt-6.3-astra)
Writes only under `characters/ui/` and `characters/fx/`. Every piece is original.
- **Card frames.** One frame per rarity (common, rare, epic, endgame, evolution) and one per tag (offense, defense, utility, build). Each frame is 300x420 and has a calm area for the title, the effect text and an icon.
- **Icons.** 64x64 icons on a transparent background for: the 8 classes, the 4 card tags, gold, each meta shop upgrade, dodge, and 3 aim-mode icons.
- **Pickups and power-ups.** Animated sprite strips at 64x64, 6 to 8 frames each: XP gem small, medium and large, heal, magnet, chest, build item drop, and quest crate.
- **Effects.** Strips for muzzle flash, hit spark, death burst, level-up burst, dodge trail, evolution flash, and the endgame card glow.
- **Boss polish.** A new Hive Mother sheet in the 320 px format from `docs/plan-v2.md`, with the same rows. It must read better from above: clear head, clear weak point, clear wind-up pose.
- Write a `manifest.json` in each folder listing every file, its size, its frame count and its fps.

### C2. Hero art (owners: 3 art workers, gpt-6.3-astra, 3 heroes each)
Starts after A writes the new `look` fields. The 9 heroes are split into 3 groups so 3 workers draw at once. Each worker writes only its own heroes' files. Writes only under `characters/art/` and `characters/sheets4/`.
- New concept art and portrait for the 9 heroes other than Torven.
- New 4-direction sheets in the plan-v2 sheet format, 128 px cells, with all rows filled. Keep Torven's sheet.
- Fix the known sheet bugs: Brontel's down-attack faces sideways, and Tullo has painted crabs that duplicate the crabs the game draws.
- Also write each hero's evolved-weapon variant as a strip in `characters/sheets4/evolved/<id>.png`. Its rows match `attack_*`.

### D. Feature code (owners: D1 and D2, Claude Sonnet 5.6 high)
Starts after B ends and A is written. The art imports wait until C1 and C2 land.
- **D1 (server and data)** owns `game/server/`, `game/shared/` and the tests. It builds items 2 to 6 and 10 on the server, and writes the protocol changes first, as types in `game/shared/protocol.ts`.
- **D2 (client)** owns `game/client/` and `game/public/`. It starts once D1 writes the protocol types, then builds items 1, 7, 8 and 9 and the client side of the rest.
- Neither one edits the other's folders. Anything that needs a change across the line goes through the orchestrator.
1. Card UI redesign. Use the C1 frames and icons. Show the name, the effect line, the tag, the rarity and the current level. Animate cards in and out. Hovering raises the card a few pixels. Endgame and evolution cards look clearly different.
2. Load all card text from the design data.
3. Build items from drops and cards, set bonuses, and an HUD line for set progress.
4. Meta shop: the profile file, the gold payout at run end (shown on the results screen), the menu Shop screen with ranked upgrades and refund-all, and the upgrades applied when a run starts.
5. Evolution tasks: a HUD tracker, the guaranteed evolution card, the evolved weapon's behavior and look.
6. Map quests per map.
7. Hero select. Show class icon, class, weapon type, range, difficulty, tagline, the 4 abilities with their descriptions, and a "Story" panel with the backstory.
8. Animation pass. Use the C1 pickup and effect strips. Pickups bob and get pulled in with easing. Add hit flashes, death bursts and screen feedback on level-up. Add the boss sheet.
9. Import the C2 hero sheets with `scripts/import-sheets4.py`.
10. Rejoin after refresh, with the same id from `localStorage`.
- Verify: tests and typecheck green. Add a test for each new rule: set bonus at 3 items, evolution unlocks at the task count, 3 or 2 cards, dodge immunity, shop purchase with too little gold, refund, and upgrades applied at run start. Bots finish a 5-minute test run. Screenshots of the menu, hero select, a 3-card pick, a 2-card endgame pick, the shop, the evolution card and the boss go to `docs/screens/v3/`.

### E. Council of judges
After D, run 3 judges in parallel, each on a different model: Claude Opus 5.6 high, gpt-6.2-sol high and gemini-4-neon high. Each judge:
- runs the game locally with bots
- reads the screenshots and the diff against this plan
- plays through the hero select, a run and the shop with the browser tools
- scores each feedback item 1 to 5, with evidence

The orchestrator merges the findings, runs a two-model debate on any disputed item, and sends real failures to F.

### F. Fixes
A fresh Sonnet 5.6 high code owner fixes the council's confirmed findings. The orchestrator re-runs tests, the bots and screenshots, and reports what was not checked.

## Rules for every worker
- Only one code owner in `game/` at a time. Art and design workers never write into `game/`.
- No git commits.
- Do not copy existing games' characters, names, art or UI.
- Player-facing text: plain words, sentence case, no exclamation marks, no emoji. Say what a thing does, with its number.
- Prove each change by running it. Say plainly what was not checked.
