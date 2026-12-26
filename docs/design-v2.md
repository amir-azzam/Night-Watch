# Playtest 2 balance

## Move speeds

Use world units per second. The hero file includes the 30% increase, rounded to the nearest unit. Apply equipment after reading it.

| Hero | Speed | Enemy | Speed |
| --- | ---: | --- | ---: |
| Pella | 455 | Shambler | 200 |
| Sivra | 455 | Runner | 410 |
| Brontel | 410 | Spitter | 185 |
| Ombru | 429 | Bloater | 155 |
| Kestil | 514 | Brute | 175 |
| Dorrum | 390 | Hive Mother | 135 |
| Veskir | 468 | Nest | 0 |
| Nacreth | 449 | Supply pod | 0 |
| Tullo | 455 | | |
| Torven | 442 | | |

Every 5 seconds within 500 units, a runner crouches for 0.5 seconds. It then sprints at 560 for 0.8 seconds along the marked line. Sidestep to dodge it.

### Hero casts

Read only the four entries in `abilities` for casts. Keep the old innate, active and ultimate fields for older clients. Disable their triggers in v2. The signature weapon fires automatically. Q, E, F and R unlock at team levels 1, 2, 4 and 6. R is the ultimate.

Use team level L. Each hit deals `damage + perLevel × L` before modifiers. Cooldown and duration use seconds. Each pulse hits once per enemy. Start periodic effects at time zero and stop before expiry, except Red sky order hits at 0, 1 and 2. A dash hits once along its full width. Cone angles use degrees. A line starts at the caster. Clamp aimed centers to range. Zero range centers on the caster. Zones stay put. Repeated circles follow their caster unless aimed. Allies include the caster. Bosses ignore displacement, taunts, roots and stuns.

Use 120 units for Soft landing's orb check around the patient. Space Pella's mines every 60 units over her last 360, each with radius 105. Running stitch spins through 360 degrees. Unpick requires a dash within 3 seconds. Parallax fires one copy for the listed damage. Backwash caps healing at HP lost since the saved frame and stops at the nearest walkable point. Reject invalid casts without spending cooldown.

## XP curve

Start at level 1. Charge `70 + 20 × (L − 1)` shared XP for the next level. Carry excess forward. Total XP to reach L is `(L − 1) × (70 + 10 × (L − 2))`. Stop at 99.

| Level | Total XP | Next cost |
| ---: | ---: | ---: |
| 1 | 0 | 70 |
| 2 | 70 | 90 |
| 3 | 160 | 110 |
| 4 | 270 | 130 |
| 5 | 400 | 150 |
| 6 | 550 | 170 |
| 7 | 720 | 190 |
| 8 | 910 | 210 |
| 10 | 1350 | 250 |
| 12 | 1870 | 290 |
| 14 | 2470 | 330 |
| 15 | 2800 | 350 |
| 16 | 3150 | 370 |
| 18 | 3910 | 410 |
| 20 | 4750 | 450 |
| 21 | 5200 | 470 |

Each regular wave enemy drops one orb worth `4 / P` XP for P players. Accumulate fractions before rounding. Apply the collector's EXP bonus once. Elites, nests and quest or boss summons give no XP. Replace the old enemy XP amounts.

For four players the schedule budgets 2,400 enemies by 5:00 and 12,000 by 15:00. If the team collects XP from 40% of scheduled enemies, it earns 960 and 4,800 XP, reaching levels 8 and 20. This is a tuning assumption. Log scheduled enemies, kills, collected XP and level at both times. If the median collection share is c over ten runs without EXP, multiply orb value by 0.40 / c.

## Difficulty

Lock P at run start. Use these Story values before applying the existing difficulty multipliers once. Set m to elapsed run minutes capped at 15. At spawn, round base HP times `1 + 0.25m + 0.01m²`. At impact, round base contact and spell damage times `1 + 0.08m`. Keep the 0.8 second contact cooldown. At minute 15 a shambler has 210 HP and hits for 31.

| Enemy | Base HP | Contact | Spell damage |
| --- | ---: | ---: | --- |
| Shambler | 30 | 14 | None |
| Runner | 20 | 12 | None |
| Spitter | 45 | 10 | 45 on hit and 25 per second for 3 seconds |
| Bloater | 130 | 0 | 95 on burst |
| Brute | 1400 | 30 | 160 on slam |

### Wave schedule

Count individual enemies per second across the map. Accumulate fractional spawns. Split groups of four around living players in rotation. Place every third group ahead of movement outside the camera. At 400 living regular enemies discard excess spawns. Reserve space for elites and objectives.

| Start | Solo | Duo | Trio | Four | Shambler / runner / spitter / bloater percentages |
| --- | ---: | ---: | ---: | ---: | --- |
| 0:00 | 1.5 | 3 | 4.5 | 6 | 95 / 5 / 0 / 0 |
| 2:30 | 2.5 | 5 | 7.5 | 10 | 76 / 16 / 6 / 2 |
| 5:00 | 3 | 6 | 9 | 12 | 66 / 22 / 8 / 4 |
| 7:30 | 4 | 8 | 12 | 16 | 60 / 25 / 10 / 5 |
| 10:00 | 4.5 | 9 | 13.5 | 18 | 54 / 28 / 12 / 6 |
| 12:30 | 4.5 | 9 | 13.5 | 18 | 48 / 32 / 12 / 8 |

Spawn a brute at 1:00, then every 60 seconds through 5:00. Spawn every 40 seconds after 5:00 through 9:40, then every 25 seconds starting at 10:00 until the boss. Multiply brute HP by 1 / 1.5 / 2 / 2.5 for P of 1 / 2 / 3 / 4. Each drops one team access card. Stop elite spawns at boss arrival. Continue the final regular mix at 35% rate.

### Hive Mother

At 15:00 use the map's boss arena. Set S to 1 / 1.6 / 2.2 / 2.8 by player count. Give the boss 28,000 × S HP and 65 contact damage. Boss and nest stats skip minute growth. Start each attack after its first interval. Delay overlapping windups until 0.5 seconds after the previous impact.

| Attack | Interval in seconds | Warning and result |
| --- | ---: | --- |
| Nests | 25 | Spawn two opposite nests 450 from center, cap four. Each has 1,200 × S HP and releases three runners every 3 seconds. Each kill removes 8% of boss maximum HP and stuns her for 1.5 seconds. |
| Charge | 9 | Mark the farthest player for 1.5 seconds. Rush at 1,500 through a lane 240 wide, overshoot by 300, deal 300 and push 260. |
| Barrage | 6 | Warn for 1 second. Strike 6 + P spots of radius 120 for 135 each. Add one spot every 20 seconds, cap 14. |
| Claw sweep | 13 | Mark a 120 degree cone of range 580 for 1.2 seconds. Hit for 240. At half HP repeat opposite after another warning. |
| Spore wall | 17 | Below half HP, warn for 1.5 seconds. Sweep a strip 90 wide across the arena at 330 with a marked gap 320 wide. Deal 210 once per crossing. |

At 50% HP spawn one brute and 5 × P runners once. Shorten barrage interval to 4 seconds. At 300 fight seconds increase boss damage by 20%. At 330 seconds wipe the team.

### Five-minute test

Run three fixed simulation steps per normal step. Advance movement, attacks, cooldowns, XP collection, quest clocks, waves and boss patterns on the same simulation clock. Keep input polling and rendering at normal cadence. The boss arrives at 5:00 of unpaused wall time. Enrage starts 100 seconds later and the wipe follows 10 seconds after that. Leave card selection and the resume countdown on wall time. This mode compresses reaction windows and tests progression only.

## Level-up

Pause combat. Each player sees two cards and picks one within 30 seconds. On timeout take the left card. After all picks show 3, 2, 1 for one second each before resuming. Process queued levels first and count down once.

Keep five weapon slots including the signature and three passive slots. Weapons and passives cap at rank five. Upgrades and broken cards take no slot and apply once per player. Offer only the player's own signature. At rank five with the paired passive, an access card can offer the existing evolution in place of its weapon. Keep the same card ID through ranks and evolution.

1. Remove locked, maxed, owned single-use and incompatible cards. Remove both IDs shown at each of the player's last two level-ups, including declined cards.
2. Roll rarity per slot with weights 60 common, 30 rare, 10 epic and 0 broken. At level 16 or once the boss appears use 35, 30, 20 and 15. At boss arrival grant one extra draft with a guaranteed broken first slot if eligible.
3. Ignore empty tiers and normalize remaining weights. Draw uniformly within the tier. Remove that ID before drawing again. Apply the same exclusions to bonus drafts and access cards. Only level-up drafts advance the two-level history.
4. Fill missing slots with distinct eligible fallback IDs. Keep six fallback IDs so four excluded IDs always leave two. Never clear level history to force a roll.

### Existing cards

Weapon numbers show rank one. Keep current rank tables and pairings except for the boomerang replacement. Passive numbers apply per pick unless stated. Use the effect column as card text.

| Card | Rarity | Effect | Numbers |
| --- | --- | --- | --- |
| Whistle pots | common | Lob shells at separate targets. | 3 × 24 every 2.5 s |
| Pollen buoy | common | Burst seeds on impact. | 44 every 1.4 s |
| Lock plate | common | Bash enemies in front. | 48 every 1.8 s |
| Kiln breath | common | Burn nearby enemies. | 24 every 1.6 s |
| Bias cut | common | Slash through nearby enemies. | 40 every 0.9 s |
| Mooring head | common | Knock enemies back. | 92 every 2.2 s |
| Meridian bow | common | Pierce a line of enemies. | 75 every 1.6 s |
| Minute glass | common | Hit enemies with trapped seawater. | 48 every 1.7 s |
| Latchlings | common | Send crabs after enemies. | 2 × 25 every 1.6 s |
| Vanguard carbine | common | Fire a stream of rounds. | 7 every 0.2 s |
| Orbit blades | common | Spin blades around you. | 2 × 22 for 3 s every 5 s |
| Chain lightning | rare | Shock the toughest enemy, then jump. | 3 × 35 every 3 s |
| Fire arrows | common | Burn the ground under enemies. | 10 per tick for 2.5 s every 3.5 s |
| Hook blade | rare | Cut outward, then steer the return by moving. | 40 outward, 60 back every 2.4 s |
| Damage aura | common | Burn nearby enemies. | 8 every 0.8 s within 150 |
| Mines | common | Leave traps behind you. | 60 every 3 s, radius 110 |
| Damage | common | Increase all damage. | ×1.10 |
| Area size | common | Widen attacks. | ×1.11 |
| Projectile count | rare | Fire extra projectiles. | +1/1/2/2/3 total |
| Duration | common | Extend timed effects. | ×1.12 |
| Ability haste | common | Shorten cooldowns. | +10 haste |
| Crit chance | rare | Land more critical hits. | +8 percentage points |
| Armor | common | Reduce incoming damage. | +8 armor |
| Max HP | common | Raise maximum health. | +150 HP |
| Health regen | common | Recover health each second. | +4 HP/s |
| Move speed | common | Move faster. | ×1.09 |
| Pickup radius | common | Collect pickups farther away. | ×1.35 |
| EXP | rare | Give the team more XP from your pickups. | ×1.10 |

### New cards

The first six are weapons. Target the nearest enemy within 650 unless the row says otherwise. Each extra rank adds 25% of base damage. The next six are passives with additive bonuses per rank. The remaining cards are upgrades. Apply percentage bonuses to the listed source. Extra hits cannot trigger extra hits.

| Card | Rarity | Effect | Numbers |
| --- | --- | --- | --- |
| Rivet gun | common | Pin a row of zombies. | 48 every 1.4 s, pierce 4, root 0.3 s |
| Salt spray | common | Slow enemies in a cone. | 65 every 2 s, range 300, 90 degrees, slow 30% for 2 s |
| Tripwire | rare | Stretch a wire across your path. | 110 every 4 s, length 360, lasts 5 s, one hit per foe |
| Scrap drone | rare | Send a drone after the toughest enemy. | 28 every 0.4 s, range 600 |
| Harbor bell | epic | Push crowds away with a shockwave. | 180 every 5 s, radius 340, push 160 |
| Rail spike | epic | Pierce enemies along the longest firing lane. | 220 every 3 s, length 1000, width 80, aim at farthest foe |
| Field kit | common | Increase healing received. | +12% |
| Steel toes | common | Resist knockback. | +15% resistance |
| Trophy belt | rare | Deal extra damage to elites and bosses. | +12% |
| Spare parts | rare | Increase shield strength. | +15% |
| Heavy rounds | rare | Increase critical hit damage. | +20 percentage points |
| Sharp edges | common | Hurt enemies that touch you. | 25 per contact hit |
| First strike | common | Hit healthy enemies harder. | +40% above 90% HP |
| Last stand | rare | Gain armor at low health. | +35 below 35% HP |
| Hot barrel | rare | Speed up signature fire after kills. | +30 haste for 4 s after 10 kills |
| Quick draw | common | Shorten Q cooldown. | ×0.75 |
| Second wind | rare | Heal when you cast E. | 6% maximum HP, 8 s cooldown |
| Fuse box | epic | Casting F resets Q. | 1 reset per 12 s |
| Deadeye | epic | Guarantee critical hits after casting R. | 4 s for weapons |
| Shrapnel | rare | Kills scatter fragments into nearby enemies. | Every fifth kill, 5 × 50 within 300 |
| Rescue flare | common | Blast enemies when you take damage. | 120 within 220, 8 s cooldown |
| Salvage | common | Orb pickups restore health. | 15 HP per 8 orbs |
| Cold snap | rare | Freeze enemies when your health drops below half. | Radius 300, 2 s, 25 s cooldown |
| Long shot | common | Hit distant targets harder. | +30% beyond 450 |
| Close quarters | common | Hit nearby targets harder. | +25% within 180 |
| Overdrive | epic | Double every fifth signature volley. | Repeat once after 0.15 s |
| Blood trail | rare | Critical hits cause bleeding. | 25/s for 3 s, refresh only |
| Double shift | broken | Repeat every weapon volley. | 1 repeat after 0.2 s at 100% damage |
| Borrowed time | broken | Survive a lethal hit and restore health. | 100% HP, 4 s immunity, 60 s cooldown |
| Chain reaction | broken | Explode every enemy you kill. | 350 damage within 250, no recursion |
| Permanent watch | broken | Cut ultimate cooldown and extend its effects. | ×0.4 cooldown, ×1.5 buff duration |
| Giant killer | broken | Strip health from bosses and elites on hit. | 2% target maximum HP, 1 s per target |
| Bottomless magazine | broken | Triple signature fire rate. | ×3 frequency |

### Fallbacks

Use n equal to prior picks of that fallback plus one. Each pick grants the listed permanent bonus. Draw uniformly without replacement after history exclusions. Replace the old gold and heal fillers.

| Card | Rarity | Effect | Numbers |
| --- | --- | --- | --- |
| Muscle | common | Increase damage. | +3n% of base |
| Padding | common | Increase maximum health. | +40n HP |
| Plating | common | Increase armor. | +2n armor |
| Springs | common | Shorten cooldowns. | +3n haste |
| Rations | common | Regenerate health. | +n HP/s |
| Reach | common | Widen attacks. | +3n% of base area |

## Map events and quests

Use the nearest reachable unused crate zone to the team center. Reuse zones after all have hosted a crate. Mark the crate 10 seconds before arrival. A living player within 100 units starts the quest by holding interact for 1 second. Open the crate on success and award everyone once. Remove it without reward if nobody starts within 40 seconds, the quest timer expires or the team wipes. Quest timers start on activation. Resolve success before timeout on the same tick. Use P at run start.

| Drop | Test drop | Quest | Limit | Team reward |
| --- | --- | --- | ---: | --- |
| 1:30 | 0:30 | Domination | 75 s | Heal 25% maximum HP and grant 50 gold |
| 4:30 | 1:30 | Capture the flag | 90 s | Grant one access card and 75 gold |
| 7:30 | 2:30 | Defend | 60 s | Grant 300 shield for 45 s and 100 gold |
| 10:30 | 3:30 | Hunt | 75 s | Grant one access card and 125 gold |
| 13:00 | 4:20 | Domination | 70 s | Grant 20% damage for 120 s and 150 gold |

- **Domination.** Hold two zones for one or two players, three for three or four. Each radius is 180. A living player captures a zone in 10 seconds. Enemies pause progress. Empty zones lose one second of progress per second. Captured zones stay locked so solo players can move on. Capture all before timeout.
- **Capture the flag.** Touch the flag and carry it to within 120 of the flag base. Reduce carrier speed by 15%. Spawn 2 × P runners every 6 seconds. They chase the carrier until killed. A downed carrier drops the flag. Allow 12 seconds to recover it or fail.
- **Defend.** Keep the generator at the crate alive for 60 seconds. Give it 1,200 + 400 × P HP. Every 5 seconds send 3 × P shamblers at it. Each deals 35 per second within 90. Fail at zero HP. Only these shamblers damage the generator.
- **Hunt.** Mark a brute 700 units along a walkable route from the crate. Give it 2,400 × P HP instead of normal HP scaling and 220 speed. Show its direction and HP until it dies. Kill it before timeout. It drops only the quest reward.

Use the map's domination, flag and flag_base zones. If a point is missing, sample walkable points 600 units apart on paths connected to the crate. Remove quest summons when the quest ends. Award no extra drops for summons.

## Readability

| Source | Color and mark |
| --- | --- |
| Enemy | Fill the exact hit shape orange #FF812E at 35% during warning and red #F23838 at 55% while active. Pulse a 3 to 6 px outline twice per second. Add inward teeth and a countdown sweep. |
| Your attacks | Use seat colors #52CCFF, #BC91FF, #FFE16A and #F99BDB at 90% opacity. Draw directional streaks, blades or impact sparks. Keep ground effects below 15% fill. |
| Ally attacks | Use the owner's color at 22% opacity with a 1 px edge. Hide ally damage numbers. |
| Healing | Use #42E88B with rising plus signs and a dashed edge. Show shields with a shield icon. |
| Pickups | Outline icons in black at 2 px. Use a diamond for XP, coin for gold, cross for health and key for access cards. |

Draw hostile warnings above friendly effects and below hero silhouettes. Keep solid warning edges visible under feet. Use lanes for charges, wedges for sweeps and strips for walls. Show the safe gap without fill.

## Boomerang

Replace the old boomerang in its existing slot with Hook blade. Draw a steel crescent with a dark inner cutout, a brass pivot and a bright tip in the owner's color. Rotate three turns per second. Taper the last 100 units of trail and flash the tip white for 0.08 seconds at the turn.

Aim at the nearest enemy. Fly 480 units at 800 units per second. Bend 90 units sideways at the midpoint using a sine curve. Return at 1,100 toward the owner's current position. Moving across the crowd steers the return. Catch within 35 units or expire after 2 seconds. Pierce all enemies once per leg. Clear the hit list at the turn. Deal 150% damage on return. Space blades 18 degrees apart.

| Rank | Cooldown in seconds | Blades | Outward damage | Hit radius |
| --- | ---: | ---: | ---: | ---: |
| 1 | 2.4 | 1 | 40 | 35 |
| 2 | 2.2 | 1 | 54 | 40 |
| 3 | 2.1 | 2 | 54 | 45 |
| 4 | 1.9 | 2 | 66 | 50 |
| 5 | 1.7 | 3 | 76 | 55 |

At rank five with Ability haste, an access card can grant Razor halo. Launch six blades 60 degrees apart every 1.5 seconds. Each deals 90 outward and 135 back with radius 65.
