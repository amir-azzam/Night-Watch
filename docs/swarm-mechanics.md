# LoL Swarm — Mechanics Reference (for building our own game)

Swarm (aka "Operation: Anima Squad") was a 1–4 player co-op PvE "bullet heaven" mode in League of Legends, live July 17 – August 19, 2024. This doc breaks down how it worked so we can build our own game in the same genre.

> Use these as **design patterns**, not assets. Make our own heroes, names, art and story. Copy the systems and numbers, not Riot's characters.

Confidence tags: **[wiki]** = LoL wiki with exact numbers · **[guide]** = third-party guide · **[gap]** = could not confirm.

---

## 1. Core loop

```
spawn → move (WASD) and auto-fire → kill → XP orbs → level up (pause, pick 1 of 3)
     → elites drop Access Cards (free pick, can evolve a weapon)
     → optional spire missions (buffs / augments / trials)
     → 15:00 boss → win (or 5 min later boss enrage → team wipe)
gold earned (win or lose) → lobby shop → permanent upgrades → next run
```

- **Win:** survive to **15:00 game time**, then kill the boss. A run is about 20–25 real minutes. [wiki]
- **Lose:** every player down at the same time = defeat. **Gold is kept either way.** [wiki]
- **Maps:** 4, played in order. Each map unlocks the next. Then Hard, then Extreme. [wiki]
- Enemies spawn in waves **around each player** from second 0, growing in count and tier over time. They run at the nearest player. [wiki]

## 2. Controls

- **WASD** to move. Weapons **fire automatically**.
- **Aim:** toggle (C) between cursor aim and auto-aim (nearest enemy in range). [wiki]
- Level-up picks with the mouse. TAB shows stats and the weapon/evolution legend.

## 3. Heroes

- Each hero has: **Signature weapon** (start) + **Innate passive** + **Active ability (unlocks at level 3)** + **Ultimate (unlocks at level 6)**. Abilities scale with level automatically, with no skill points. [wiki]
- **Shared base stats:** Move Speed 350, Pickup Radius 100, Crit 5%, Crit damage 200%, hitbox radius 65. Health and Armor differ per hero. [wiki]
- **Example kit (Jinx), for scale:** [wiki]
  - HP 1000, Armor 0.
  - Innate: after 70 kills (or 1 elite kill), +150 Ability Haste and a decaying Move Speed burst for 8 s.
  - Active: 8 s cooldown, 9 rockets in random directions, 49 (+6/level) damage each.
  - Ult: 50 s cooldown, big rocket for 450 (+50/level), +0–200% vs missing HP.
  - Signature weapon: 2.5 s cooldown, 3→7 clusters at 20 damage each.
- **Hero unlocks are tied to achievements**, e.g. "get weapon X to level 2", "beat map 2", "kill 25 elites on Hard". This gives long-term goals. [wiki]
- 9 heroes covered roles: support/heal, tank/area damage, melee dasher, ranged damage. [guide]

## 4. XP and leveling

- Enemies drop **XP orbs**. Pick up within **Pickup Radius**; orbs then fly to you. [wiki]
- **XP is shared.** Any orb anyone picks up fills the **team** bar. Everyone levels together. [wiki]
- Level cap 99. Each level costs more XP than the last (exact curve **[gap]**).
- **On level-up:** the game **pauses**. Each player gets **3 random choices** (weapon or passive), personal to them. 30 s timer. The game resumes about 1 s after everyone picks. [wiki]
- Each level-up also gives **+10 gold**. [wiki]
- No reroll or banish in Swarm. [wiki says nothing] Worth adding in ours.

## 5. Weapons

- **5 weapon slots:** signature + 4 picked. [wiki]
- Picking an owned weapon again **levels it up, max level 5**.
- Weapons scale with global stats: Damage, Area Size, Projectile Count, Duration, Ability Haste (cooldown), Crit.
- **Weapon archetypes** (good palette to copy): [wiki]

| Archetype | Swarm example | Behavior |
|---|---|---|
| Orbit | Cyclonic Slicers | Blades circle you for X seconds, then cooldown |
| Cone stream | Gatling Bunny-Guns | Continuous cone fire in front |
| Fast single shots | UwU Blaster | Rapid shots at nearest enemy |
| Beam / line | Lioness's Lament | Lines in several directions |
| Ground zone | Searing Shortbow | Arrows leave burning zones (damage over time) |
| Mines / traps | Ani-Mines | Drop mines that explode |
| Bouncer | Anti-Shark Sea Mine | Bounces between enemies |
| Boomerang | Blade-o-rang | Goes out and comes back |
| Airstrike | Bunny Mega-Blast | Strikes on random targets |
| Wall-bouncing | Echoing Batblades | Spikes bounce off terrain |
| Trail | Paw Print Poisoner | Poison clouds where you walk |
| Aura | Radiant Field | Damage circle around you, scales with max HP |
| Chain | Statikk Sword | Lightning chains to the highest-HP enemies |
| Pet | T.I.B.B.E.R.S | Summoned bear fights for 20–28 s |
| Nuke | The Annihilator | 60–100 s cooldown, screen-wide strike for 1000+ |
| Helper drone | YuumiBot | Rams enemies, collects XP orbs |
| Spinning stream | Vortex Glove | Rotating spray of orbs |
| Armor nova | Iceblast Armor | Stun nova that scales with Armor |
| Linear crush | Final City Transit | Train runs across, scales with Armor |

- **Number shape** (UwU Blaster, levels 1→5): cooldown 1 → 0.5 s, shots 1/1/2/2/3, damage 45→65. Weapons mostly gain **count and fire rate** per level, and only a little damage. [wiki]

### Evolution (key system)
1. Weapon at **level 5**, **and**
2. Its **paired passive** owned (at least 1 level, from a passive pick), **then**
3. An **Access Card** pick (from elites/mini-bosses) **may** offer the evolution. It is not guaranteed. [wiki]

Evolution = new permanent behavior plus big numbers. Examples:
- Orbit blades → **permanent** orbit at 350% size.
- Gatling cone → adds stacking slow that turns into a 6 s stun.
- Aura → enemies that die in it explode for 300.
- Shots → cooldown 0.5 → 0.25 s.

Pairings: weapon ↔ one stat passive (Ability Haste, Area Size, Crit, Move Speed, Health Regen, Projectile Count, Duration, Armor, Max HP, Damage, EXP, Pickup Radius). [wiki]

## 6. Passives (stat items)

- **3 slots at start, up to 6** (extra slots unlocked by achievements). Picking an owned passive again stacks it. When the slots are full, no new passives are offered. [wiki]
- **Per pick:** Ability Haste +10 · Area +11% · Armor +8 · Crit +8% · Damage +10% · Duration +12% · EXP +10% · Regen +4 · Max HP +150 · Move Speed +9% · Pickup +35% · Projectiles +1 (scaling 1/1/2/2/3). [wiki]
- **Filler** when nothing is left: +25 gold, or heal 25%. [wiki]
- **Stacking:** most stats multiply. Haste, Crit, Regen and Projectiles add. [wiki]

## 7. Boosts (in-run temporary and team-wide)

### Spires (random optional missions; stand in a circle to capture, faster with more players) [wiki]
1. **Boon spire → 15 s team buff:** invulnerable car (no attacking), +Area and +Projectiles, +Move Speed, auto fireballs, heal per kill, kills drop gold, big shield, freezing shockwaves, +Ability Haste.
2. **Quest spire → mini-game → permanent team Augment** (rest of the run).
3. **Trial spire → hard event or big wave → big XP orb, gold, several Access Cards.** Risk vs reward.

### Augments (permanent run modifiers, usually upside plus downside) [wiki]
Good templates:
- **Glass Cannon:** +40% damage, −30% HP.
- **Heavy Hitter:** +50% damage, −30 haste.
- **Spray and Pray:** +4 projectiles, −35% damage.
- **Bite Sized:** smaller, −20% HP, +20% speed, +36 haste.
- **Larger Than Life:** bigger, +30% HP and regen, −15% speed.
- **Celebration:** big buffs for 8 s after each level-up.
- **Circle of Stats:** a different buff every 8 s.
- **Long Range / Point Blank:** damage scales with distance.
- **Pick-Me-Up:** no pickup radius, but auto-vacuum every 60 s.
- **Metabolic Overdrive:** heal 20%/s, −60% max HP.
- **Immobile Immolation:** standing still trades HP for haste.

### Map megastructures (one per map) [wiki]
- **Healing fountain:** stand on it to charge (faster with more players), heals team 50%, long recharge.
- **Ion cannon:** carry a fuel cell to it, lasers for 30 s.
- **Freeze bomb:** two cores at opposite ends, large-radius stun.
- **NPC helper:** wanders and shoots enemies.

### Pickups and pods [wiki]
**Pods** (breakable, 100 HP, random spots) drop one of:
- gold
- team heal 20%
- **vacuum** (pulls all XP and gold for 6 s)
- **sea mine** (huge AoE on pickup)

## 8. Enemies

- **Normal:** small, fast, weak, lots of them. One-shot early, tanky later. [wiki]
- **Elite:** normal enemy with a huge HP pool and a glow. **Drops an Access Card.** [wiki]
- **Mini-boss:** big, slow, strong single-target or area attacks. HP bar ticked every 1000 HP. Drops an Access Card. Example: rock golem with big area attacks and a passive that triggers when you're close. [wiki, guide]
- **Rules:** basic attacks always hit (unless the enemy is stunned or the target is down). **Spells have long windups and ground indicators**, so they can be dodged by leaving the area. [wiki]
- Per-enemy behaviors (ranged, charger, exploder) per map: **[gap]**.

## 9. Bosses

### Universal boss rules [wiki]
- Boss arrives at **15:00**.
- **Enrage** 5 min after spawn: +20% damage for 30 s, glowing.
- If still alive after that: a **nova kills the whole team** (hard DPS check).
- Multi-phase boss: the timer restarts each phase.
- **Gates** (temporary walls) can lock the arena.

### Per boss (what we found)

| Map | Boss | Mechanics |
|---|---|---|
| 1 | Burrowing bug (Rek'Sai) | Burrows and leaves **tunnels**; destroying a tunnel removes about **20% of its HP** (main damage route). **Rock barrage** that gets longer as the fight goes on. **Marks one player, channels, then charges** them (single-target). One big AoE attack. [guide] |
| 2 | Thorn berserker (Briar) | **Arena ring:** standing outside it deals heavy damage, and the boss pushes players to the edge. **Spams fear cones**, often several at once. [guide] |
| 3 | Void queen (Bel'Veth) | Teleported back to spawn; a **closing death wave** chases you to the arena. **Telegraphed dashes** (indicator zones). Quick spike attack with **knock-up** (danger: knocked into the death wave). **Falling rubble** covers the arena while the ring closes. At half HP: summons **exploding pods**. Ult spawns **4 corals in a square** (kill them fast). Final form: same moves, buffed, can one-shot. [guide] |
| 4 | Final boss (Aatrox) | **2 phases.** After phase 1, the **ocean floods half the map** westward (50 damage per 0.165 s on contact), shrinking the arena. **Destroy pillars** to damage him effectively. **Beach cannons** to use. [wiki, guide] Detailed attack list **[gap]**. |

**Boss design pattern to copy:**
- each boss has 1 **arena gimmick** (tunnels, ring, death wave, flood),
- plus 1 **targeted attack** (mark → charge),
- plus 1 **area spam** (cones, barrage, rubble),
- plus a **summon or phase change** at about 50% HP,
- plus the **enrage timer**.

## 10. Co-op rules

- **Down, not dead:** 10 s downed circle; a teammate standing in it revives you. Revived = 50% HP + 4 s invulnerable. [wiki]
- **If not revived:** respawn timer 15 s, +9 s per death, max 60 s. [wiki]
- **All down = lose.** Solo mode has no downed state. [wiki]
- **Shared:** XP bar, gold, Access Card picks (each player picks their own), augments, boons.
- **Personal:** level-up choices (rolled per player), weapon and passive builds.
- Enemy count and attack count **scale with player count**. [wiki]

## 11. Difficulty [wiki]

| | Story | Hard | Extreme |
|---|---|---|---|
| Enemy HP | 1× | 3× | 7× |
| Enemy attack damage | 1× | 2× | 3× |
| Enemy spell damage | 1× | 1.5× | 2× |
| Gold earned | 1× | 1.5× | 2.25× |

Plus faster ability rates and speeds on higher tiers.

## 12. Meta progression (between runs) [wiki]

**Gold sources:**
- +10 per level-up
- pods
- elites and mini-bosses
- trials
- objectives

**Lobby shop (permanent, per level):**

| Upgrade | Per level | Max levels |
|---|---|---|
| Damage | +10% | 8 |
| Armor | +5 | 5 |
| Max HP | +10% | 5 |
| Regen | +3 | 5 |
| Move Speed | +5% | 4 |
| Pickup Radius | +25% | 3 |
| Area | +5% | 4 |
| Duration | +5% | 4 |
| Crit | +5% | 4 |
| Haste | +5 | 5 |
| EXP | +5% | 5 |
| Projectiles | +1 | 2 |
| Gold Multiplier | +15% | 3 |
| Boon Duration | +25% | 2 |

- **Endless sink:** "Anima Power", 100 levels at 3000 gold each, +1% to several stats per level.
- Cost curve for normal upgrades: **[gap]**.

**Objectives and achievements** unlock heroes, passive slots, shop upgrades, difficulty tiers and maps.

## 13. Tech notes (from Riot engineering blog)

- About **550 active enemies** cap (spiked to about 1000).
- **Flowfield pathfinding** (Dijkstra map from each player outward) instead of per-enemy A*. Cost stays flat no matter how many enemies.
- Lightweight enemy class; normal enemies **cannot hold buffs**. Bosses can; elites get **batched** buffs.
- **Waves are data-driven:** timing, composition, count, location, shape, all scaled by player count and difficulty.
- Bottlenecks: **particles/VFX** on the client, **network bandwidth** in 4-player games (8× solo).
- **Server-authoritative.** For a friends game, host-authoritative (one player hosts) or a simple listen server is enough.

## 14. Minimum build order (suggested)

1. One hero, WASD, auto-fire weapon, enemies chasing (flowfield), XP orbs, level-up pick-1-of-3 → **fun test**.
2. Weapon levels 1–5 + 6 weapons + 6 passives + evolution via elite drops.
3. Online co-op: shared XP, downed/revive, enemy scaling by player count.
4. 15:00 timer + 1 boss (arena gimmick + mark-charge + area spam + enrage).
5. Gold + lobby shop. Spires (boon/quest/trial) + augments.
6. More heroes, maps, difficulty tiers.

## Sources
- LoL Wiki — Swarm: https://wiki.leagueoflegends.com/en-us/Swarm
- LoL Wiki — Swarm/Weapons: https://wiki.leagueoflegends.com/en-us/Swarm/Weapons
- LoL Wiki — Swarm/Jinx: https://wiki.leagueoflegends.com/en-us/Swarm/Jinx
- Riot — The Tech Behind Swarm: https://www.riotgames.com/en/news/the-tech-behind-swarm
- MagicStark wiki: https://magicstark.cz/en/wiki/swarm-operation-anima-squad/
- Backdash — enemy types: https://www.thebackdash.com/league-of-legends/all-enemy-types-in-swarm
- The Nerd Stash — Subterranean Lab: https://thenerdstash.com/league-of-legends-swarm-how-to-beat-subterranean-lab
- GameLeap: https://gameleap.com/articles/lol-swarm-game-mode-explained
- esports.gg boss guides (search snippets only, pages blocked): https://esports.gg/guides/league-of-legends/league-of-legends-swarm-reksai-guide
