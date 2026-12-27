# Design v3

This file holds the numbers and player text for the v3 round. The story is in [world.md](world.md). Hero looks, stats and abilities are in `characters/heroes.json`.

Every JSON block below is one table, keyed by its name. Load them into `game/shared/data` as they are. Every `effect`, `task`, `goal` and `bonus` is final player text. All times are seconds of a full 15-minute run unless the key says otherwise.

| Block | Holds |
| --- | --- |
| `visuals` | accent color and outline per hero, and the 8 classes |
| `rules` | picks, dodge, aim modes, balance changes |
| `cards` | 100 cards |
| `items` | 24 build items |
| `buildSets` | 24 sets, 3 per class |
| `itemDrops` | where items come from |
| `shop` | the menu shop, payout and hero unlocks |
| `evolutions` | one task and one evolved weapon per hero |
| `mapQuests` | one quest per map |

## What the code has to change

- **Ability text.** The text for Q, E, F and R is in the existing `effect` field of `heroes.json`. There is no separate `description` field, so nothing can drift apart.
- **Card ids are unchanged.** Many names changed so that the name says what the card does. Take names and text from the `cards` block and drop `WEAPON_SUMMARY` and the texts in `BOONS` and `PASSIVES`.
- **Two-card picks.** The engine now gives 2 cards to every pick after 80% of the run. It should do that only for endgame picks, as described under Picks. Access cards and items keep 3.
- **Away players.** A player whose connection dropped can still pick while others are choosing. After that they get the first card.
- **Seats.** Each seat has its own reconnect token, so two tabs on one profile each get their own hero back. The aim mode comes back with the seat.
- **Extra projectile.** A rank that only adds a projectile is not offered when no held weapon gains one (auras, pulses, beams and wires). Otherwise the card names those weapons.
- **A dead card rank.** Ranks 2 and 4 of Projectile count give nothing today, because its table goes 1, 1, 2, 2, 3. They now give +8% damage.
- **Hero evolutions** no longer need level 5 and a paired passive. The 6 shared weapons keep that rule.
- **Old hero fields.** The unused `innate`, `active` and `ultimate` entries are gone from every hero except Torven. No code reads them.
- **Gold.** `team.gold` stops paying for level-ups and quests. Gold is now the payout at the end of a run.
- **Tullo's crabs** become robots. The code draws them, so the `p_crab` texture and the Mother cog zone need new art. See Robots below.
- **Torven's `unlock` text** still says "Defeat 500 enemies in one run", because his entry was only allowed new fields. The `shop` block lists him as free, and that list wins.

## Classes and heroes

| Hero | Class | Weapon | Range | Difficulty | Accent | Seen from above |
| --- | --- | --- | --- | --- | --- | --- |
| Pella | Mage | Flare staff | ranged | easy | `#FF5FA2` | Long diagonal staff with a burning pink tip. |
| Sivra | Support | Vial launcher | ranged | easy | `#4CC46A` | Big green square pack with a white plus. |
| Brontel | Tank | Ballistic shield | melee | easy | `#3F7DFF` | Flat black and blue slab in front of a wide round body. |
| Ombru | Fighter | Ring burner | melee | medium | `#FF7A1A` | Silver bell with a ring of orange flame. |
| Kestil | Assassin | Sword | melee | hard | `#E23B3B` | Small red hood with a long thin blade behind it. |
| Dorrum | Fighter | Hammer | melee | medium | `#F5C518` | Wide yellow vest with two gray stripes and an I-shaped hammer head. |
| Veskir | Marksman | Bow | ranged | hard | `#A77BFF` | Dark triangle crossed by a wide bow. |
| Nacreth | Controller | Cryo launcher | ranged | medium | `#6FE0FF` | White figure under one big steel circle ringed in cyan. |
| Tullo | Summoner | Robots | ranged | medium | `#B6E03A` | Round lime helmet between two thin antennas. |
| Torven | Marksman | Rifle | ranged | medium | `#C9B48A` | Broad figure with a long tan rifle. |

Marksman and Fighter have two heroes each. The other six classes have one. No hero stat or ability number changed.

```json
{
  "visuals": {
    "heroVisuals": [
      {"id": "pella", "accent": "#FF5FA2", "silhouette": "Long diagonal staff with a burning pink tip."},
      {"id": "sivra", "accent": "#4CC46A", "silhouette": "Big green square pack with a white plus."},
      {"id": "brontel", "accent": "#3F7DFF", "silhouette": "Flat black and blue slab in front of a wide round body."},
      {"id": "ombru", "accent": "#FF7A1A", "silhouette": "Silver bell with a ring of orange flame."},
      {"id": "kestil", "accent": "#E23B3B", "silhouette": "Small red hood with a long thin blade behind it."},
      {"id": "dorrum", "accent": "#F5C518", "silhouette": "Wide yellow vest with two gray stripes and an I-shaped hammer head."},
      {"id": "veskir", "accent": "#A77BFF", "silhouette": "Dark triangle crossed by a wide bow."},
      {"id": "nacreth", "accent": "#6FE0FF", "silhouette": "White figure under one big steel circle ringed in cyan."},
      {"id": "tullo", "accent": "#B6E03A", "silhouette": "Round lime helmet between two thin antennas."},
      {"id": "torven", "accent": "#C9B48A", "silhouette": "Broad figure with a long tan rifle."}
    ],
    "classes": [
      {"id": "tank", "name": "Tank", "text": "Takes hits and protects allies."},
      {"id": "fighter", "name": "Fighter", "text": "Deals melee damage and can take some hits."},
      {"id": "assassin", "name": "Assassin", "text": "Fast and fragile, with bursts of damage."},
      {"id": "marksman", "name": "Marksman", "text": "Deals steady damage from far away."},
      {"id": "mage", "name": "Mage", "text": "Hits whole areas at once."},
      {"id": "support", "name": "Support", "text": "Heals and shields the team."},
      {"id": "summoner", "name": "Summoner", "text": "Fights through robots."},
      {"id": "controller", "name": "Controller", "text": "Slows, holds and stuns enemies."}
    ]
  }
}
```

### Robots

- **Picker robot, 60x60.** A flat, square, six-wheeled robot seen from above. Dark gray body, one lime stripe, and one two-jaw steel clamp at the front. It replaces the crab.
- **Heavy loader, 160x160.** A tracked loader in dark gray with two flat steel forks at the front and one lime warning light. It replaces the giant crab of R.

## Picks, dodge and aim modes

**Picks.** The plan's rule is confirmed, with one definition added.
- A normal pick shows 3 cards. Level-ups and Access cards give normal picks.
- An endgame pick shows 2 cards, both from the endgame pool. Every level-up after 80% of the run is one, and so is the extra draft when the boss arrives. That is minute 12:00 of a full run and 4:00 of a test run.
- Access cards from brutes stay normal picks after 12:00. About 7 brutes come in those 3 minutes, and 7 more endgame cards per player would make the end too easy.
- Bots get 4 endgame level-ups plus the boss draft, so a player ends with about 5 endgame cards. Today a player who always takes them is offered about the same number.
- A card shown at either of the last 2 level-ups can't come back. With 3 cards per pick that blocks up to 6 ids, so 9 fallback cards are needed to always fill a pick. The engine already has all 9.
- If fewer than 2 endgame cards are left, fill the pick with epic cards, then with fallback cards.
- An evolution card is added next to the others. It ignores the repeat rule and returns at every level-up until the player takes it. The server must therefore accept a choice index up to 3.

**Dodge.** The plan's numbers are confirmed. 220 units is enough to leave the boss's charge lane.
- It passes through enemies, stops at props and ignores haste.
- Dodge cards and items multiply. The cooldown never drops below 1.5 seconds.
- A dodge counts as a dash for Kestil's evolution task. It doesn't set the return point of her F.

**Aim modes.** The plan's three modes are confirmed. No mode casts abilities on its own.

```json
{
  "rules": {
    "picks": {
      "cardsPerPick": 3,
      "endgameCards": 2,
      "endgameFrom": 0.8,
      "historyLevelUps": 2,
      "normalPick": {"sources": ["level", "card"], "cards": 3, "pool": "every card except endgame"},
      "endgamePick": {"sources": ["level", "boss"], "cards": 2, "pool": "endgame", "when": "time >= 0.8 * bossAt, or the boss is out"},
      "itemPick": {"sources": ["item"], "cards": 3, "pool": "items"},
      "evolutionCard": "added on top of the normal or endgame cards, never replaces one",
      "rarityOdds": {"early": {"common": 60, "rare": 30, "epic": 10}, "late": {"common": 41, "rare": 35, "epic": 24}, "lateFromLevel": 16},
      "fallbackCards": 9
    },
    "dodge": {
      "key": "Space",
      "distance": 220,
      "seconds": 0.18,
      "immunitySeconds": 0.25,
      "cooldownSeconds": 4,
      "minCooldownSeconds": 1.5,
      "direction": "move direction, or facing direction when standing still",
      "passesEnemies": true,
      "stopsAtProps": true,
      "affectedByHaste": false
    },
    "aimModes": [
      {"id": "manual", "name": "Manual", "text": "You aim and fire. Abilities go toward the cursor."},
      {"id": "auto", "name": "Auto attack", "text": "Your weapon fires on its own. Abilities go the way you face."},
      {"id": "auto_mouse", "name": "Auto attack, mouse aim", "text": "Your weapon fires on its own. Abilities go toward the cursor."}
    ],
    "balance": {"fullRunHp": 55, "testRunHp": 3.1, "testRunDamage": 1.55, "nestDamageFrac": 0.05, "growth": {"lateFrom": 5, "hpLate": 0.07, "damage": 0.08, "damageLate": 0.35}}
  }
}
```

## Cards

The pool has 100 cards, 24 of them new.

| Kind | Count | How it works |
| --- | ---: | --- |
| `weapon` | 22 | 10 class weapons and 12 shared ones, 5 levels each. `effect` is the level 1 text, and `ranks` holds the text for levels 2 to 5. |
| `passive` | 18 | 5 ranks each. Every rank gives the same amount unless `ranks` says otherwise. |
| `upgrade` | 33 | Taken once. |
| `endgame` | 12 | Taken once, only in endgame picks. The rarity id stays `broken`, and players see "Endgame". |
| `fallback` | 9 | Never run out. `{3n}` means 3 times the number of this pick, so the second one gives 6. |
| `evolution` | 6 | Shared weapons only. Hero evolutions are in their own block. |

A full run has about 16 normal level-ups and 26 Access cards, so about 42 normal picks. One player can take 39 weapon levels and passive ranks plus 33 upgrades before the fallback cards are needed, so the pool doesn't run dry. 55 cards are offense, 22 defense, 17 utility and 6 build. Build cards change how items work.

Offer a card with `minPlayers` only in teams of that size, and one with `needsItems` only to a player who carries that many items. A card is identified by `kind` and `id` together. An evolution card has the id of the weapon it replaces, the same way the game's `evolve` choice does.

`status` is `kept` for cards in the game today, `engine` for the three fallback cards added this round, and `new` for cards still to build.

```json
{
  "cards": [
    {"id": "sig_pella", "kind": "weapon", "name": "Flare volley", "rarity": "common", "tag": "offense", "max": 5, "effect": "Fire 3 flares that burst for 24 damage each.", "status": "kept", "hero": "pella", "ranks": ["+1 flare, +2 damage, attacks 9% faster, 5% larger.", "+1 flare, +2 damage, attacks 10% faster, 5% larger.", "+1 flare, +2 damage, attacks 11% faster, 5% larger.", "+1 flare, +2 damage, attacks 12% faster, 5% larger."]},
    {"id": "sig_sivra", "kind": "weapon", "name": "Phage vials", "rarity": "common", "tag": "offense", "max": 5, "effect": "Fire vials that splash for 44 damage.", "status": "kept", "hero": "sivra", "ranks": ["+5 damage, attacks 17% faster, 7% larger.", "+1 vial, -16 damage each, 7% larger.", "+3 damage, attacks 20% faster, 6% larger.", "+5 damage, attacks 11% faster, 6% larger."]},
    {"id": "sig_brontel", "kind": "weapon", "name": "Breach shield", "rarity": "common", "tag": "offense", "max": 5, "effect": "Bash a half circle for 48 damage, plus armor.", "status": "kept", "hero": "brontel", "ranks": ["+7 damage, attacks 9% faster, 9% larger.", "+7 damage, attacks 10% faster, 9% larger.", "+7 damage, attacks 11% faster, 8% larger.", "+7 damage, attacks 13% faster, 7% larger."]},
    {"id": "sig_ombru", "kind": "weapon", "name": "Ring burner", "rarity": "common", "tag": "offense", "max": 5, "effect": "Pulse fire around you for 24, plus 1.5% of max HP.", "status": "kept", "hero": "ombru", "ranks": ["+4 damage, attacks 10% faster, 11% larger.", "+4 damage, attacks 12% faster, 10% larger.", "+4 damage, attacks 13% faster, 9% larger.", "+4 damage, attacks 15% faster, 11% larger."]},
    {"id": "sig_kestil", "kind": "weapon", "name": "Spring blade", "rarity": "common", "tag": "offense", "max": 5, "effect": "Slash a wide arc in front for 40 damage.", "status": "kept", "hero": "kestil", "ranks": ["+6 damage, attacks 12% faster, 12% larger.", "+1 cut, -14 damage each, 10% larger.", "+4 damage, attacks 14% faster, 9% larger.", "+4 damage, attacks 8% faster, 9% larger."]},
    {"id": "sig_dorrum", "kind": "weapon", "name": "Rail hammer", "rarity": "common", "tag": "offense", "max": 5, "effect": "Swing for 92 damage and knock enemies back 75 units.", "status": "kept", "hero": "dorrum", "ranks": ["+10 damage, attacks 10% faster, 10% larger.", "+10 damage, attacks 11% faster, 9% larger.", "+10 damage, attacks 12% faster, 10% larger.", "+10 damage, attacks 14% faster, 9% larger."]},
    {"id": "sig_veskir", "kind": "weapon", "name": "Compound bow", "rarity": "common", "tag": "offense", "max": 5, "effect": "Fire arrows that pierce 4 enemies for 75 damage.", "status": "kept", "hero": "veskir", "ranks": ["+9 damage, attacks 10% faster, 11% larger.", "+9 damage, attacks 12% faster, 10% larger.", "+9 damage, attacks 13% faster, 9% larger.", "+9 damage, attacks 15% faster, 8% larger."]},
    {"id": "sig_nacreth", "kind": "weapon", "name": "Cryo canisters", "rarity": "common", "tag": "offense", "max": 5, "effect": "Lob canisters for 48 damage that slow enemies by 25%.", "status": "kept", "hero": "nacreth", "ranks": ["+1 canister, +2 damage, attacks 10% faster, 5% larger.", "+4 damage, attacks 11% faster, 5% larger.", "+1 canister, +4 damage, attacks 12% faster, 5% larger.", "+4 damage, attacks 14% faster, 4% larger."]},
    {"id": "sig_tullo", "kind": "weapon", "name": "Picker robots", "rarity": "common", "tag": "offense", "max": 5, "effect": "Send 2 robots that clamp enemies for 25 damage.", "status": "kept", "hero": "tullo", "ranks": ["+5 damage, attacks 10% faster, 11% larger.", "+1 robot, -2 damage each, attacks 4% faster, 10% larger.", "+4 damage, attacks 12% faster, 9% larger.", "+1 robot, -1 damage each, attacks 4% faster, 8% larger."]},
    {"id": "sig_torven", "kind": "weapon", "name": "Vanguard carbine", "rarity": "common", "tag": "offense", "max": 5, "effect": "Fire 5 rounds a second for 7 damage each.", "status": "kept", "hero": "torven", "ranks": ["+2 damage, attacks 11% faster.", "+2 damage, attacks 12% faster.", "+2 damage, attacks 14% faster.", "+2 damage, attacks 17% faster."]},
    {"id": "orbit_blades", "kind": "weapon", "name": "Orbit blades", "rarity": "common", "tag": "offense", "max": 5, "effect": "2 blades circle you for 22 damage a hit.", "status": "kept", "ranks": ["+1 blade, +4 damage, attacks 4% faster, lasts 0.5 s longer.", "+4 damage, attacks 4% faster, lasts 0.5 s longer, 6% larger.", "+1 blade, +4 damage, attacks 5% faster, lasts 0.5 s longer.", "+1 blade, +6 damage, attacks 5% faster, lasts 0.5 s longer."]},
    {"id": "chain_lightning", "kind": "weapon", "name": "Chain lightning", "rarity": "rare", "tag": "offense", "max": 5, "effect": "Shock the toughest enemy for 35, then jump to 2 more.", "status": "kept", "ranks": ["+1 jump, +7 damage, attacks 7% faster, 4% larger.", "+1 jump, +8 damage, attacks 8% faster, 4% larger.", "+1 jump, +8 damage, attacks 13% faster, 4% larger.", "+1 jump, +10 damage, attacks 15% faster, 4% larger."]},
    {"id": "fire_arrows", "kind": "weapon", "name": "Fire arrows", "rarity": "common", "tag": "offense", "max": 5, "effect": "Set the ground on fire for 20 damage a second.", "status": "kept", "ranks": ["+6 damage a second, attacks 6% faster, +0.25 s burn.", "+1 fire, +2 damage a second, attacks 10% faster, +0.25 s burn.", "+6 damage a second, attacks 7% faster, +0.25 s burn.", "+1 fire, +6 damage a second, attacks 12% faster, +0.25 s burn."]},
    {"id": "hook_blade", "kind": "weapon", "name": "Hook blade", "rarity": "rare", "tag": "offense", "max": 5, "effect": "Throw a blade for 40 damage that returns for 60.", "status": "kept", "ranks": ["+14 damage, attacks 9% faster, 14% larger.", "+1 blade, attacks 5% faster, 12% larger.", "+12 damage, attacks 11% faster, 11% larger.", "+1 blade, +10 damage, attacks 12% faster, 10% larger."]},
    {"id": "damage_aura", "kind": "weapon", "name": "Damage aura", "rarity": "common", "tag": "offense", "max": 5, "effect": "Burn everything within 150 units for 10 damage a second.", "status": "kept", "ranks": ["+2 damage, attacks 7% faster, 13% larger.", "+3 damage, attacks 7% faster, 12% larger.", "+3 damage, attacks 13% faster, 11% larger.", "+4 damage, attacks 13% faster, 10% larger."]},
    {"id": "mines", "kind": "weapon", "name": "Mines", "rarity": "common", "tag": "offense", "max": 5, "effect": "Drop a mine at your feet every 3 seconds for 60.", "status": "kept", "ranks": ["+1 mine, +15 damage, attacks 7% faster, 9% larger.", "+20 damage, attacks 12% faster, lasts 1 s longer, 8% larger.", "+1 mine, +20 damage, attacks 9% faster, 8% larger.", "+25 damage, attacks 15% faster, lasts 1 s longer, 7% larger."]},
    {"id": "rivet_gun", "kind": "weapon", "name": "Rivet gun", "rarity": "common", "tag": "offense", "max": 5, "effect": "Fire a rivet through 4 enemies for 48, pinning them 0.3 seconds.", "status": "kept", "ranks": ["+12 damage.", "+12 damage.", "+12 damage.", "+12 damage."]},
    {"id": "salt_spray", "kind": "weapon", "name": "Slowing spray", "rarity": "common", "tag": "utility", "max": 5, "effect": "Spray a cone for 65 damage that slows enemies by 30%.", "status": "kept", "ranks": ["+16 damage.", "+16 damage.", "+16 damage.", "+16 damage."]},
    {"id": "tripwire", "kind": "weapon", "name": "Tripwire", "rarity": "rare", "tag": "offense", "max": 5, "effect": "String a wire across your path that cuts for 110 damage.", "status": "kept", "ranks": ["+28 damage.", "+28 damage.", "+28 damage.", "+28 damage."]},
    {"id": "scrap_drone", "kind": "weapon", "name": "Gun drone", "rarity": "rare", "tag": "offense", "max": 5, "effect": "A drone shoots the toughest enemy for 28, 2.5 times a second.", "status": "kept", "ranks": ["+7 damage.", "+7 damage.", "+7 damage.", "+7 damage."]},
    {"id": "harbor_bell", "kind": "weapon", "name": "Shock siren", "rarity": "epic", "tag": "offense", "max": 5, "effect": "Hit everything around you for 180 and push it back 160.", "status": "kept", "ranks": ["+45 damage.", "+45 damage.", "+45 damage.", "+45 damage."]},
    {"id": "rail_spike", "kind": "weapon", "name": "Rail spike", "rarity": "epic", "tag": "offense", "max": 5, "effect": "Pierce a 1,000-unit line for 220 damage every 3 seconds.", "status": "kept", "ranks": ["+55 damage.", "+55 damage.", "+55 damage.", "+55 damage."]},
    {"id": "damage", "kind": "passive", "name": "More damage", "rarity": "common", "tag": "offense", "max": 5, "effect": "+10% damage.", "status": "kept", "stats": [{"stat": "damage", "op": "mul", "value": 1.1}]},
    {"id": "area", "kind": "passive", "name": "Larger attacks", "rarity": "common", "tag": "offense", "max": 5, "effect": "+11% attack size.", "status": "kept", "stats": [{"stat": "area", "op": "mul", "value": 1.11}]},
    {"id": "projectiles", "kind": "passive", "name": "Extra projectile", "rarity": "rare", "tag": "offense", "max": 5, "effect": "+1 projectile, swing or robot per attack.", "status": "kept", "stats": [], "ranks": ["+1 projectile, swing or robot per attack.", "+8% damage.", "+1 projectile, swing or robot per attack.", "+8% damage.", "+1 projectile, swing or robot per attack."], "rankStats": [[{"stat": "projectiles", "op": "add", "value": 1}], [{"stat": "damage", "op": "mul", "value": 1.08}], [{"stat": "projectiles", "op": "add", "value": 1}], [{"stat": "damage", "op": "mul", "value": 1.08}], [{"stat": "projectiles", "op": "add", "value": 1}]]},
    {"id": "duration", "kind": "passive", "name": "Longer effects", "rarity": "common", "tag": "utility", "max": 5, "effect": "Timed effects last 12% longer.", "status": "kept", "stats": [{"stat": "duration", "op": "mul", "value": 1.12}]},
    {"id": "haste", "kind": "passive", "name": "Shorter cooldowns", "rarity": "common", "tag": "utility", "max": 5, "effect": "+10 haste, so cooldowns are about 9% shorter.", "status": "kept", "stats": [{"stat": "haste", "op": "add", "value": 10}]},
    {"id": "crit", "kind": "passive", "name": "Critical chance", "rarity": "rare", "tag": "offense", "max": 5, "effect": "+8% critical hit chance.", "status": "kept", "stats": [{"stat": "crit", "op": "add", "value": 0.08}]},
    {"id": "armor", "kind": "passive", "name": "Armor", "rarity": "common", "tag": "defense", "max": 5, "effect": "+8 armor, so you take about 7% less damage.", "status": "kept", "stats": [{"stat": "armor", "op": "add", "value": 8}]},
    {"id": "maxHp", "kind": "passive", "name": "Max HP", "rarity": "common", "tag": "defense", "max": 5, "effect": "+150 maximum HP.", "status": "kept", "stats": [{"stat": "maxHp", "op": "add", "value": 150}]},
    {"id": "regen", "kind": "passive", "name": "HP regeneration", "rarity": "common", "tag": "defense", "max": 5, "effect": "Recover 4 HP every second.", "status": "kept", "stats": [{"stat": "regen", "op": "add", "value": 4}]},
    {"id": "moveSpeed", "kind": "passive", "name": "Move speed", "rarity": "common", "tag": "utility", "max": 5, "effect": "+9% move speed.", "status": "kept", "stats": [{"stat": "moveSpeed", "op": "mul", "value": 1.09}]},
    {"id": "pickup", "kind": "passive", "name": "Pickup range", "rarity": "common", "tag": "utility", "max": 5, "effect": "+35% pickup range.", "status": "kept", "stats": [{"stat": "pickup", "op": "mul", "value": 1.35}]},
    {"id": "xp", "kind": "passive", "name": "More XP", "rarity": "rare", "tag": "utility", "max": 5, "effect": "XP orbs you collect are worth 10% more.", "status": "kept", "stats": [{"stat": "xp", "op": "mul", "value": 1.1}]},
    {"id": "field_kit", "kind": "passive", "name": "Better healing", "rarity": "common", "tag": "defense", "max": 5, "effect": "+12% healing received.", "status": "kept", "stats": [{"stat": "healing", "op": "add", "value": 0.12}]},
    {"id": "steel_toes", "kind": "passive", "name": "Steady footing", "rarity": "common", "tag": "defense", "max": 5, "effect": "You are knocked back 15% less.", "status": "kept", "stats": [{"stat": "knockResist", "op": "add", "value": 0.15}]},
    {"id": "trophy_belt", "kind": "passive", "name": "Elite hunter", "rarity": "rare", "tag": "offense", "max": 5, "effect": "+12% damage to brutes and the boss.", "status": "kept", "stats": [{"stat": "eliteDamage", "op": "add", "value": 0.12}]},
    {"id": "spare_parts", "kind": "passive", "name": "Stronger shields", "rarity": "rare", "tag": "defense", "max": 5, "effect": "+15% shield strength.", "status": "kept", "stats": [{"stat": "shieldPower", "op": "add", "value": 0.15}]},
    {"id": "heavy_rounds", "kind": "passive", "name": "Critical damage", "rarity": "rare", "tag": "offense", "max": 5, "effect": "+20% critical damage, from a base of 200%.", "status": "kept", "stats": [{"stat": "critMult", "op": "add", "value": 0.2}]},
    {"id": "sharp_edges", "kind": "passive", "name": "Spiked armor", "rarity": "common", "tag": "defense", "max": 5, "effect": "Enemies that touch you take 25 damage.", "status": "kept", "stats": [{"stat": "thorns", "op": "add", "value": 25}]},
    {"id": "first_strike", "kind": "upgrade", "name": "First strike", "rarity": "common", "tag": "offense", "max": 1, "effect": "+40% damage to enemies above 90% HP.", "status": "kept"},
    {"id": "last_stand", "kind": "upgrade", "name": "Last stand", "rarity": "rare", "tag": "defense", "max": 1, "effect": "+35 armor while you are below 35% HP.", "status": "kept"},
    {"id": "hot_barrel", "kind": "upgrade", "name": "Hot streak", "rarity": "rare", "tag": "offense", "max": 1, "effect": "Every 10 kills, your class weapon fires 30% faster for 4 seconds.", "status": "kept"},
    {"id": "quick_draw", "kind": "upgrade", "name": "Quick Q", "rarity": "common", "tag": "utility", "max": 1, "effect": "Q cooldown is 25% shorter.", "status": "kept"},
    {"id": "second_wind", "kind": "upgrade", "name": "Healing E", "rarity": "rare", "tag": "defense", "max": 1, "effect": "Casting E heals 6% of your HP, once every 8 seconds.", "status": "kept"},
    {"id": "fuse_box", "kind": "upgrade", "name": "F readies Q", "rarity": "epic", "tag": "utility", "max": 1, "effect": "Casting F makes Q ready, once every 12 seconds.", "status": "kept"},
    {"id": "deadeye", "kind": "upgrade", "name": "Ultimate focus", "rarity": "epic", "tag": "offense", "max": 1, "effect": "After R, weapon hits always crit for 4 seconds.", "status": "kept"},
    {"id": "shrapnel", "kind": "upgrade", "name": "Shrapnel kills", "rarity": "rare", "tag": "offense", "max": 1, "effect": "Every 5th kill throws 5 fragments for 50 damage.", "status": "kept"},
    {"id": "rescue_flare", "kind": "upgrade", "name": "Panic blast", "rarity": "common", "tag": "defense", "max": 1, "effect": "When hit, deal 120 damage around you, once every 8 seconds.", "status": "kept"},
    {"id": "salvage", "kind": "upgrade", "name": "Healing orbs", "rarity": "common", "tag": "defense", "max": 1, "effect": "Every 8 XP orbs you collect heal 15 HP.", "status": "kept"},
    {"id": "cold_snap", "kind": "upgrade", "name": "Emergency freeze", "rarity": "rare", "tag": "defense", "max": 1, "effect": "Below half HP, freeze nearby enemies for 2 seconds, every 25 seconds.", "status": "kept"},
    {"id": "long_shot", "kind": "upgrade", "name": "Long shot", "rarity": "common", "tag": "offense", "max": 1, "effect": "+30% damage to enemies more than 450 units away.", "status": "kept"},
    {"id": "close_quarters", "kind": "upgrade", "name": "Close quarters", "rarity": "common", "tag": "offense", "max": 1, "effect": "+25% damage to enemies within 180 units.", "status": "kept"},
    {"id": "overdrive", "kind": "upgrade", "name": "Double volley", "rarity": "epic", "tag": "offense", "max": 1, "effect": "Every 5th class weapon attack fires twice.", "status": "kept"},
    {"id": "blood_trail", "kind": "upgrade", "name": "Bleeding crits", "rarity": "rare", "tag": "offense", "max": 1, "effect": "Critical hits bleed for 25 damage a second for 3 seconds.", "status": "kept"},
    {"id": "static_rounds", "kind": "upgrade", "name": "Static rounds", "rarity": "rare", "tag": "offense", "max": 1, "effect": "Every 10th weapon hit shocks 3 nearby enemies for 40.", "status": "new", "rule": {"on": "weaponHit", "every": 10, "targets": 3, "damage": 40, "radius": 260}},
    {"id": "dodge_strike", "kind": "upgrade", "name": "Dodge strike", "rarity": "common", "tag": "offense", "max": 1, "effect": "After a dodge, deal 30% more damage for 3 seconds.", "status": "new", "rule": {"on": "dodge", "damageBonus": 0.3, "seconds": 3}},
    {"id": "finisher", "kind": "upgrade", "name": "Finisher", "rarity": "rare", "tag": "offense", "max": 1, "effect": "+30% damage to enemies below 30% HP.", "status": "new", "rule": {"on": "hit", "targetHpBelow": 0.3, "damageBonus": 0.3}},
    {"id": "crowd_breaker", "kind": "upgrade", "name": "Crowd breaker", "rarity": "common", "tag": "offense", "max": 1, "effect": "+4% damage per enemy within 250 units, up to 32%.", "status": "new", "rule": {"perEnemy": 0.04, "radius": 250, "cap": 0.32, "recountSeconds": 0.25}},
    {"id": "heavy_abilities", "kind": "upgrade", "name": "Heavy abilities", "rarity": "common", "tag": "offense", "max": 1, "effect": "Q, E and F deal 25% more damage.", "status": "new", "rule": {"slots": [0, 1, 2], "damageBonus": 0.25}},
    {"id": "team_fire", "kind": "upgrade", "name": "Team fire", "rarity": "rare", "tag": "offense", "max": 1, "effect": "+20% damage while an ally is within 300 units.", "status": "new", "minPlayers": 2, "rule": {"radius": 300, "damageBonus": 0.2}},
    {"id": "shielded_dodge", "kind": "upgrade", "name": "Shielded dodge", "rarity": "common", "tag": "defense", "max": 1, "effect": "Dodging gives you a 120 HP shield for 3 seconds.", "status": "new", "rule": {"on": "dodge", "shield": 120, "seconds": 3}},
    {"id": "thick_skin", "kind": "upgrade", "name": "Thick skin", "rarity": "epic", "tag": "defense", "max": 1, "effect": "No single hit takes more than 35% of your maximum HP.", "status": "new", "rule": {"on": "damageTaken", "capOfMaxHp": 0.35}},
    {"id": "kill_heal", "kind": "upgrade", "name": "Healing kills", "rarity": "common", "tag": "defense", "max": 1, "effect": "Every 8 kills heal 1% of your maximum HP.", "status": "new", "rule": {"on": "kill", "every": 8, "healOfMaxHp": 0.01}},
    {"id": "field_medic", "kind": "upgrade", "name": "Fast revive", "rarity": "common", "tag": "defense", "max": 1, "effect": "Revive allies in 1.5 seconds, and they return with 80% HP.", "status": "new", "minPlayers": 2, "rule": {"reviveSeconds": 1.5, "reviveHp": 0.8}},
    {"id": "fast_dodge", "kind": "upgrade", "name": "Fast dodge", "rarity": "common", "tag": "utility", "max": 1, "effect": "Dodge cooldown is 30% shorter.", "status": "new", "rule": {"dodgeCooldown": 0.7}},
    {"id": "kill_sprint", "kind": "upgrade", "name": "Kill sprint", "rarity": "common", "tag": "utility", "max": 1, "effect": "+15% move speed for 2 seconds after a kill.", "status": "new", "rule": {"on": "kill", "moveSpeed": 1.15, "seconds": 2}},
    {"id": "orb_pull", "kind": "upgrade", "name": "Orb pull", "rarity": "rare", "tag": "utility", "max": 1, "effect": "Every 25 seconds, pull in all orbs within 900 units.", "status": "new", "rule": {"every": 25, "radius": 900}},
    {"id": "extra_pocket", "kind": "upgrade", "name": "Extra pocket", "rarity": "rare", "tag": "build", "max": 1, "effect": "Carry 7 items instead of 6.", "status": "new", "rule": {"itemSlots": 1}},
    {"id": "set_expert", "kind": "upgrade", "name": "Set expert", "rarity": "epic", "tag": "build", "max": 1, "effect": "Item sets need 2 items instead of 3.", "status": "new", "needsItems": 1, "rule": {"itemsPerSet": 2}},
    {"id": "treasure_nose", "kind": "upgrade", "name": "Treasure nose", "rarity": "common", "tag": "build", "max": 1, "effect": "Item picks show you 4 items instead of 3.", "status": "new", "rule": {"itemChoices": 4}},
    {"id": "matched_gear", "kind": "upgrade", "name": "Matched gear", "rarity": "rare", "tag": "build", "max": 1, "effect": "+4% damage and +4 armor per item from your class sets.", "status": "new", "needsItems": 1, "rule": {"perClassItem": {"damage": 0.04, "armor": 4}}},
    {"id": "spare_plan", "kind": "upgrade", "name": "Second look", "rarity": "common", "tag": "build", "max": 1, "effect": "+1 card reroll in this run.", "status": "new", "rule": {"rerolls": 1}},
    {"id": "double_shift", "kind": "endgame", "name": "Double fire", "rarity": "broken", "tag": "offense", "max": 1, "effect": "Every weapon attack repeats once, 0.2 seconds later.", "status": "kept"},
    {"id": "borrowed_time", "kind": "endgame", "name": "Second life", "rarity": "broken", "tag": "defense", "max": 1, "effect": "Survive a killing blow at full HP, once every 60 seconds.", "status": "kept"},
    {"id": "chain_reaction", "kind": "endgame", "name": "Exploding kills", "rarity": "broken", "tag": "offense", "max": 1, "effect": "Every enemy you kill explodes for 350 damage.", "status": "kept"},
    {"id": "permanent_watch", "kind": "endgame", "name": "Fast ultimate", "rarity": "broken", "tag": "utility", "max": 1, "effect": "R cooldown is 60% shorter, and R lasts 50% longer.", "status": "kept"},
    {"id": "giant_killer", "kind": "endgame", "name": "Boss breaker", "rarity": "broken", "tag": "offense", "max": 1, "effect": "Each second, hits strip 2% HP from elites, 0.5% from the boss.", "status": "kept"},
    {"id": "bottomless_magazine", "kind": "endgame", "name": "Triple fire rate", "rarity": "broken", "tag": "offense", "max": 1, "effect": "Your class weapon attacks 3 times as often.", "status": "kept"},
    {"id": "rapid_abilities", "kind": "endgame", "name": "Rapid abilities", "rarity": "broken", "tag": "utility", "max": 1, "effect": "Q, E and F cooldowns are 50% shorter.", "status": "new", "rule": {"slots": [0, 1, 2], "cooldown": 0.5}},
    {"id": "huge_attacks", "kind": "endgame", "name": "Huge attacks", "rarity": "broken", "tag": "offense", "max": 1, "effect": "All your attacks are 60% larger.", "status": "new", "stats": [{"stat": "area", "op": "mul", "value": 1.6}]},
    {"id": "iron_body", "kind": "endgame", "name": "Iron body", "rarity": "broken", "tag": "defense", "max": 1, "effect": "+60 armor and +600 maximum HP.", "status": "new", "stats": [{"stat": "armor", "op": "add", "value": 60}, {"stat": "maxHp", "op": "add", "value": 600}]},
    {"id": "blast_dodge", "kind": "endgame", "name": "Blast dodge", "rarity": "broken", "tag": "utility", "max": 1, "effect": "Dodging deals 400 damage nearby and recharges in 1.5 seconds.", "status": "new", "rule": {"on": "dodge", "damage": 400, "radius": 260, "dodgeCooldownSeconds": 1.5}},
    {"id": "life_steal", "kind": "endgame", "name": "Life steal", "rarity": "broken", "tag": "defense", "max": 1, "effect": "Heal 2% of damage you deal, up to 60 HP a second.", "status": "new", "rule": {"on": "hit", "healOfDamage": 0.02, "capPerSecond": 60}},
    {"id": "loaded_kit", "kind": "endgame", "name": "Loaded kit", "rarity": "broken", "tag": "build", "max": 1, "effect": "+7% damage and +40 HP for each item you carry.", "status": "new", "rule": {"perItem": {"damage": 0.07, "maxHp": 40}}},
    {"id": "muscle", "kind": "fallback", "name": "Bonus damage", "rarity": "common", "tag": "offense", "max": null, "effect": "+{3n}% damage.", "status": "kept", "step": 3, "stats": [{"stat": "damage", "op": "add", "value": 0.03}]},
    {"id": "padding", "kind": "fallback", "name": "Bonus HP", "rarity": "common", "tag": "defense", "max": null, "effect": "+{40n} maximum HP.", "status": "kept", "step": 40, "stats": [{"stat": "maxHp", "op": "add", "value": 40}]},
    {"id": "plating", "kind": "fallback", "name": "Bonus armor", "rarity": "common", "tag": "defense", "max": null, "effect": "+{2n} armor.", "status": "kept", "step": 2, "stats": [{"stat": "armor", "op": "add", "value": 2}]},
    {"id": "springs", "kind": "fallback", "name": "Bonus haste", "rarity": "common", "tag": "utility", "max": null, "effect": "+{3n} haste, so cooldowns get shorter.", "status": "kept", "step": 3, "stats": [{"stat": "haste", "op": "add", "value": 3}]},
    {"id": "rations", "kind": "fallback", "name": "Bonus regeneration", "rarity": "common", "tag": "defense", "max": null, "effect": "Recover {1n} more HP every second.", "status": "kept", "step": 1, "stats": [{"stat": "regen", "op": "add", "value": 1}]},
    {"id": "reach", "kind": "fallback", "name": "Bonus size", "rarity": "common", "tag": "offense", "max": null, "effect": "+{3n}% attack size.", "status": "kept", "step": 3, "stats": [{"stat": "area", "op": "add", "value": 0.03}]},
    {"id": "stride", "kind": "fallback", "name": "Bonus speed", "rarity": "common", "tag": "utility", "max": null, "effect": "+{5n} move speed.", "status": "engine", "step": 5, "stats": [{"stat": "moveSpeed", "op": "add", "value": 5}]},
    {"id": "focus", "kind": "fallback", "name": "Bonus critical chance", "rarity": "common", "tag": "offense", "max": null, "effect": "+{1n}% critical hit chance.", "status": "engine", "step": 1, "stats": [{"stat": "crit", "op": "add", "value": 0.01}]},
    {"id": "satchel", "kind": "fallback", "name": "Bonus pickup range", "rarity": "common", "tag": "utility", "max": null, "effect": "+{15n} pickup range.", "status": "engine", "step": 15, "stats": [{"stat": "pickup", "op": "add", "value": 15}]},
    {"id": "orbit_blades", "kind": "evolution", "name": "Endless saws", "rarity": "epic", "tag": "offense", "max": 1, "effect": "6 blades circle you all the time for 55 damage a hit.", "status": "kept", "needs": {"level": 5, "passive": "duration"}, "source": "card"},
    {"id": "chain_lightning", "kind": "evolution", "name": "Storm cage", "rarity": "epic", "tag": "offense", "max": 1, "effect": "Lightning hits 14 enemies for 100 and stuns for 0.5 seconds.", "status": "kept", "needs": {"level": 5, "passive": "crit"}, "source": "card"},
    {"id": "fire_arrows", "kind": "evolution", "name": "Wildfire", "rarity": "epic", "tag": "offense", "max": 1, "effect": "Start 5 fires at once, each for 60 damage a second.", "status": "kept", "needs": {"level": 5, "passive": "area"}, "source": "card"},
    {"id": "hook_blade", "kind": "evolution", "name": "Razor halo", "rarity": "epic", "tag": "offense", "max": 1, "effect": "6 blades fly out in every direction for 90 damage each.", "status": "kept", "needs": {"level": 5, "passive": "haste"}, "source": "card"},
    {"id": "damage_aura", "kind": "evolution", "name": "Radiant wall", "rarity": "epic", "tag": "offense", "max": 1, "effect": "Burn within 300 units. Enemies it kills explode for 60.", "status": "kept", "needs": {"level": 5, "passive": "maxHp"}, "source": "card"},
    {"id": "mines", "kind": "evolution", "name": "Minefield", "rarity": "epic", "tag": "offense", "max": 1, "effect": "Drop 6 mines at once for 220 damage each.", "status": "kept", "needs": {"level": 5, "passive": "damage"}, "source": "card"}
  ]
}
```

## Build items and sets

A player carries up to 6 items, one of each kind. Items have no price, because they drop inside the run. Each class has 3 sets of 4 items, and any 3 of the 4 give the bonus. Six items are therefore enough for two sets.

Within one class no item belongs to two sets, so an item card needs only one line for progress, such as "Wall 1 of 3". The other 12 items still work but don't count toward a set for that class. Show the bonus text on the item card and in the HUD.

| Class | Set | Items | Bonus with 3 |
| --- | --- | --- | --- |
| Tank | Wall | Plate carrier, Riot padding, Ration box, Trauma kit | Allies within 300 units take 15% less damage. |
| Tank | Spikes | Spiked guard, Whetstone, Wide nozzle, Fuel can | When hit, deal 150 damage within 220 units, once a second. |
| Tank | Bodyguard | Battery pack, Running shoes, Field radio, Adrenaline shot | Allies within 320 units gain 50% of every shield you gain. |
| Fighter | Brawler | Whetstone, Plate carrier, Spiked guard, Trauma kit | Weapon attacks that hit 4 or more enemies heal 1.5% HP. |
| Fighter | Heavyweight | Ration box, Wide nozzle, Adrenaline shot, Battery pack | Class weapon hits add 2% of your maximum HP as damage. |
| Fighter | Momentum | Running shoes, Knee pads, Weighted grip, Fuel can | Your first weapon attack after a dodge deals 3 times the damage. |
| Assassin | Executioner | Steel core rounds, Weighted grip, Whetstone, Knee pads | Critical kills cut Q and dodge cooldowns by 1 second. |
| Assassin | Hit and run | Running shoes, Battery pack, Hollow points, Salvage magnet | +1% damage per 10 move speed above 450, up to 40%. |
| Assassin | Bleed out | Fuel can, Extended magazine, Adrenaline shot, Coolant lines | Weapon hits bleed for 30 damage a second for 3 seconds. |
| Marksman | Long sight | Long scope, Steel core rounds, Weighted grip, Extra barrel | +2% damage per 50 units to the target, up to 30%. |
| Marksman | Suppression | Extended magazine, Coolant lines, Stun charges, Hollow points | Weapon hits slow by 15%. Slowed enemies take 20% more damage. |
| Marksman | Field command | Field radio, Running shoes, Plate carrier, Bounty poster | You and allies within 350 units attack 12% faster. |
| Mage | Firestorm | Fuel can, Wide nozzle, Long fuse, Hollow points | Every 3rd kill explodes for 90 damage within 130 units. |
| Mage | Quick cast | Battery pack, Extended magazine, Knee pads, Adrenaline shot | Every 4th Q, E or F has no cooldown. |
| Mage | Big blast | Extra barrel, Weighted grip, Bounty poster, Ration box | Blasts that hit 5 or more enemies deal 30% more damage. |
| Support | Lifeline | Trauma kit, Battery pack, Field radio, Ration box | Your heals also give a shield worth 50% of the amount. |
| Support | War medic | Extended magazine, Coolant lines, Hollow points, Salvage magnet | Allies you heal deal 15% more damage for 4 seconds. |
| Support | Guardian | Riot padding, Plate carrier, Running shoes, Adrenaline shot | Every 90 seconds, save an ally near you from a killing blow. |
| Summoner | Full crew | Extra barrel, Extended magazine, Hollow points, Stun charges | +2 robots. |
| Summoner | Explosive crew | Fuel can, Wide nozzle, Long fuse, Bounty poster | Every 4th robot hit explodes for 120 damage. |
| Summoner | Handler | Salvage magnet, Running shoes, Riot padding, Trauma kit | Take 3% less damage per robot, up to 20%. |
| Controller | Deep cold | Coolant lines, Long fuse, Wide nozzle, Trauma kit | Enemies you slow or stun take 15% more damage from everyone. |
| Controller | Shatter | Stun charges, Weighted grip, Steel core rounds, Hollow points | Stunned enemies you kill explode for 110 damage. |
| Controller | Time thief | Battery pack, Knee pads, Salvage magnet, Field radio | Stunning an enemy cuts cooldowns by 0.1 seconds, 2 at most. |

```json
{
  "items": [
    {"id": "hollow_points", "name": "Hollow points", "tag": "offense", "effect": "+12% damage.", "stats": [{"stat": "damage", "op": "mul", "value": 1.12}]},
    {"id": "extended_mag", "name": "Extended magazine", "tag": "offense", "effect": "Your class weapon attacks 15% faster.", "rule": {"classWeaponRate": 1.15}},
    {"id": "scope", "name": "Long scope", "tag": "offense", "effect": "+20% damage to enemies more than 450 units away.", "rule": {"minDistance": 450, "damageBonus": 0.2}},
    {"id": "whetstone", "name": "Whetstone", "tag": "offense", "effect": "+20% damage to enemies within 200 units.", "rule": {"maxDistance": 200, "damageBonus": 0.2}},
    {"id": "steel_core", "name": "Steel core rounds", "tag": "offense", "effect": "+10% critical hit chance.", "stats": [{"stat": "crit", "op": "add", "value": 0.1}]},
    {"id": "weighted_grip", "name": "Weighted grip", "tag": "offense", "effect": "+30% critical damage, from a base of 200%.", "stats": [{"stat": "critMult", "op": "add", "value": 0.3}]},
    {"id": "fuel_can", "name": "Fuel can", "tag": "offense", "effect": "Weapon hits burn for 15 damage a second for 2 seconds.", "rule": {"on": "weaponHit", "burnPerSecond": 15, "seconds": 2, "stacks": false}},
    {"id": "wide_nozzle", "name": "Wide nozzle", "tag": "offense", "effect": "+14% attack size.", "stats": [{"stat": "area", "op": "mul", "value": 1.14}]},
    {"id": "extra_barrel", "name": "Extra barrel", "tag": "offense", "effect": "+1 projectile, swing or robot per attack.", "stats": [{"stat": "projectiles", "op": "add", "value": 1}], "notFor": ["ombru"]},
    {"id": "bounty_poster", "name": "Bounty poster", "tag": "offense", "effect": "+20% damage to brutes and the boss.", "stats": [{"stat": "eliteDamage", "op": "add", "value": 0.2}]},
    {"id": "plate_carrier", "name": "Plate carrier", "tag": "defense", "effect": "+14 armor.", "stats": [{"stat": "armor", "op": "add", "value": 14}]},
    {"id": "ration_box", "name": "Ration box", "tag": "defense", "effect": "+220 maximum HP.", "stats": [{"stat": "maxHp", "op": "add", "value": 220}]},
    {"id": "trauma_kit", "name": "Trauma kit", "tag": "defense", "effect": "+20% healing received, and recover 3 HP a second.", "stats": [{"stat": "healing", "op": "add", "value": 0.2}, {"stat": "regen", "op": "add", "value": 3}]},
    {"id": "riot_padding", "name": "Riot padding", "tag": "defense", "effect": "+30% shield strength and +6 armor.", "stats": [{"stat": "shieldPower", "op": "add", "value": 0.3}, {"stat": "armor", "op": "add", "value": 6}]},
    {"id": "spiked_guard", "name": "Spiked guard", "tag": "defense", "effect": "Enemies that touch you take 60 damage.", "stats": [{"stat": "thorns", "op": "add", "value": 60}]},
    {"id": "adrenaline_shot", "name": "Adrenaline shot", "tag": "defense", "effect": "Below 35% HP, heal 20%, once every 45 seconds.", "rule": {"on": "hpBelow", "share": 0.35, "healOfMaxHp": 0.2, "cooldown": 45}},
    {"id": "running_shoes", "name": "Running shoes", "tag": "utility", "effect": "+8% move speed.", "stats": [{"stat": "moveSpeed", "op": "mul", "value": 1.08}]},
    {"id": "battery_pack", "name": "Battery pack", "tag": "utility", "effect": "+14 haste, so cooldowns are 12% shorter.", "stats": [{"stat": "haste", "op": "add", "value": 14}]},
    {"id": "long_fuse", "name": "Long fuse", "tag": "utility", "effect": "Timed effects last 18% longer.", "stats": [{"stat": "duration", "op": "mul", "value": 1.18}]},
    {"id": "salvage_magnet", "name": "Salvage magnet", "tag": "utility", "effect": "+45% pickup range, and orbs give 6% more XP.", "stats": [{"stat": "pickup", "op": "mul", "value": 1.45}, {"stat": "xp", "op": "mul", "value": 1.06}]},
    {"id": "knee_pads", "name": "Knee pads", "tag": "utility", "effect": "Dodge cooldown is 20% shorter.", "rule": {"dodgeCooldown": 0.8}},
    {"id": "coolant_lines", "name": "Coolant lines", "tag": "utility", "effect": "Weapon hits slow enemies by 15% for 1 second.", "rule": {"on": "weaponHit", "slow": 0.15, "seconds": 1, "keepStrongerSlow": true}},
    {"id": "stun_charges", "name": "Stun charges", "tag": "utility", "effect": "Every 12th weapon hit stuns for 0.6 seconds.", "rule": {"on": "weaponHit", "every": 12, "stun": 0.6}},
    {"id": "field_radio", "name": "Field radio", "tag": "utility", "effect": "You and allies within 350 units deal 8% more damage.", "rule": {"aura": 350, "damageBonus": 0.08, "stacksWithSame": false}}
  ]
}
```

```json
{
  "buildSets": [
    {"id": "wall", "class": "tank", "name": "Wall", "items": ["plate_carrier", "riot_padding", "ration_box", "trauma_kit"], "need": 3, "bonus": "Allies within 300 units take 15% less damage.", "rule": {"aura": 300, "damageTaken": 0.85, "includesYou": true}},
    {"id": "spikes", "class": "tank", "name": "Spikes", "items": ["spiked_guard", "whetstone", "wide_nozzle", "fuel_can"], "need": 3, "bonus": "When hit, deal 150 damage within 220 units, once a second.", "rule": {"on": "damageTaken", "damage": 150, "radius": 220, "cooldown": 1}},
    {"id": "bodyguard", "class": "tank", "name": "Bodyguard", "items": ["battery_pack", "running_shoes", "field_radio", "adrenaline_shot"], "need": 3, "bonus": "Allies within 320 units gain 50% of every shield you gain.", "rule": {"on": "shieldGained", "share": 0.5, "radius": 320}},
    {"id": "brawler", "class": "fighter", "name": "Brawler", "items": ["whetstone", "plate_carrier", "spiked_guard", "trauma_kit"], "need": 3, "bonus": "Weapon attacks that hit 4 or more enemies heal 1.5% HP.", "rule": {"on": "weaponAttack", "minHits": 4, "healOfMaxHp": 0.015}},
    {"id": "heavyweight", "class": "fighter", "name": "Heavyweight", "items": ["ration_box", "wide_nozzle", "adrenaline_shot", "battery_pack"], "need": 3, "bonus": "Class weapon hits add 2% of your maximum HP as damage.", "rule": {"on": "classWeaponHit", "damageOfMaxHp": 0.02}},
    {"id": "momentum", "class": "fighter", "name": "Momentum", "items": ["running_shoes", "knee_pads", "weighted_grip", "fuel_can"], "need": 3, "bonus": "Your first weapon attack after a dodge deals 3 times the damage.", "rule": {"on": "dodge", "nextWeaponAttack": 3}},
    {"id": "executioner", "class": "assassin", "name": "Executioner", "items": ["steel_core", "weighted_grip", "whetstone", "knee_pads"], "need": 3, "bonus": "Critical kills cut Q and dodge cooldowns by 1 second.", "rule": {"on": "criticalKill", "cutSeconds": 1, "slots": ["Q", "Space"]}},
    {"id": "hit_and_run", "class": "assassin", "name": "Hit and run", "items": ["running_shoes", "battery_pack", "hollow_points", "salvage_magnet"], "need": 3, "bonus": "+1% damage per 10 move speed above 450, up to 40%.", "rule": {"per": 10, "above": 450, "damageBonus": 0.01, "cap": 0.4}},
    {"id": "bleed_out", "class": "assassin", "name": "Bleed out", "items": ["fuel_can", "extended_mag", "adrenaline_shot", "coolant_lines"], "need": 3, "bonus": "Weapon hits bleed for 30 damage a second for 3 seconds.", "rule": {"on": "weaponHit", "bleedPerSecond": 30, "seconds": 3, "stacks": false}},
    {"id": "long_sight", "class": "marksman", "name": "Long sight", "items": ["scope", "steel_core", "weighted_grip", "extra_barrel"], "need": 3, "bonus": "+2% damage per 50 units to the target, up to 30%.", "rule": {"per": 50, "damageBonus": 0.02, "cap": 0.3}},
    {"id": "suppression", "class": "marksman", "name": "Suppression", "items": ["extended_mag", "coolant_lines", "stun_charges", "hollow_points"], "need": 3, "bonus": "Weapon hits slow by 15%. Slowed enemies take 20% more damage.", "rule": {"on": "weaponHit", "slow": 0.15, "seconds": 1, "damageBonusToSlowed": 0.2, "keepStrongerSlow": true}},
    {"id": "field_command", "class": "marksman", "name": "Field command", "items": ["field_radio", "running_shoes", "plate_carrier", "bounty_poster"], "need": 3, "bonus": "You and allies within 350 units attack 12% faster.", "rule": {"aura": 350, "weaponRate": 1.12}},
    {"id": "firestorm", "class": "mage", "name": "Firestorm", "items": ["fuel_can", "wide_nozzle", "long_fuse", "hollow_points"], "need": 3, "bonus": "Every 3rd kill explodes for 90 damage within 130 units.", "rule": {"on": "kill", "every": 3, "damage": 90, "radius": 130}},
    {"id": "quick_cast", "class": "mage", "name": "Quick cast", "items": ["battery_pack", "extended_mag", "knee_pads", "adrenaline_shot"], "need": 3, "bonus": "Every 4th Q, E or F has no cooldown.", "rule": {"on": "cast", "slots": ["Q", "E", "F"], "every": 4}},
    {"id": "big_blast", "class": "mage", "name": "Big blast", "items": ["extra_barrel", "weighted_grip", "bounty_poster", "ration_box"], "need": 3, "bonus": "Blasts that hit 5 or more enemies deal 30% more damage.", "rule": {"on": "areaHit", "minHits": 5, "damageBonus": 0.3}},
    {"id": "lifeline", "class": "support", "name": "Lifeline", "items": ["trauma_kit", "battery_pack", "field_radio", "ration_box"], "need": 3, "bonus": "Your heals also give a shield worth 50% of the amount.", "rule": {"on": "heal", "shieldShare": 0.5, "seconds": 5}},
    {"id": "war_medic", "class": "support", "name": "War medic", "items": ["extended_mag", "coolant_lines", "hollow_points", "salvage_magnet"], "need": 3, "bonus": "Allies you heal deal 15% more damage for 4 seconds.", "rule": {"on": "heal", "damageBonus": 0.15, "seconds": 4, "includesYou": true}},
    {"id": "guardian", "class": "support", "name": "Guardian", "items": ["riot_padding", "plate_carrier", "running_shoes", "adrenaline_shot"], "need": 3, "bonus": "Every 90 seconds, save an ally near you from a killing blow.", "rule": {"on": "killingBlow", "radius": 500, "cooldown": 90, "leaves": 1, "immunitySeconds": 1, "includesYou": true}},
    {"id": "full_crew", "class": "summoner", "name": "Full crew", "items": ["extra_barrel", "extended_mag", "hollow_points", "stun_charges"], "need": 3, "bonus": "+2 robots.", "rule": {"robots": 2}},
    {"id": "explosive_crew", "class": "summoner", "name": "Explosive crew", "items": ["fuel_can", "wide_nozzle", "long_fuse", "bounty_poster"], "need": 3, "bonus": "Every 4th robot hit explodes for 120 damage.", "rule": {"on": "robotHit", "every": 4, "damage": 120, "radius": 140}},
    {"id": "handler", "class": "summoner", "name": "Handler", "items": ["salvage_magnet", "running_shoes", "riot_padding", "trauma_kit"], "need": 3, "bonus": "Take 3% less damage per robot, up to 20%.", "rule": {"perRobot": 0.03, "cap": 0.2}},
    {"id": "deep_cold", "class": "controller", "name": "Deep cold", "items": ["coolant_lines", "long_fuse", "wide_nozzle", "trauma_kit"], "need": 3, "bonus": "Enemies you slow or stun take 15% more damage from everyone.", "rule": {"damageBonusFromEveryone": 0.15, "stacksWithMark": true}},
    {"id": "shatter", "class": "controller", "name": "Shatter", "items": ["stun_charges", "weighted_grip", "steel_core", "hollow_points"], "need": 3, "bonus": "Stunned enemies you kill explode for 110 damage.", "rule": {"on": "kill", "targetStunned": true, "damage": 110, "radius": 150}},
    {"id": "time_thief", "class": "controller", "name": "Time thief", "items": ["battery_pack", "knee_pads", "salvage_magnet", "field_radio"], "need": 3, "bonus": "Stunning an enemy cuts cooldowns by 0.1 seconds, 2 at most.", "rule": {"on": "stun", "cutSeconds": 0.1, "capPerCast": 2}}
  ]
}
```

### Where items come from

| Source | When | Items per player |
| --- | --- | --- |
| Chest | 3:30, 7:00 and 11:00, open it within 60 seconds | 3 |
| Quest crates 1, 3 and 5 | when the team wins the quest | up to 3 |
| Brutes | 10% chance, and the 10th at the latest | about 3 |
| Item card in a normal pick | 8% of picks | about 1 |

Each source gives every living player their own pick of 3 items. One of the 3 always continues a set the player has started and not finished. In a simulation of 4,000 runs with these rates, a player who aims for sets has the first one at about 6:40. In 73% of runs they also finish a second, at about 10:10. A player who picks at random finishes a set in 57% of runs. The simulation counts 85% of crate quests as won, which matches the bots.

```json
{
  "itemDrops": {
    "slots": 6,
    "choices": 3,
    "unique": true,
    "offer": [
      "one item from a class set the player has started, or any class set if none is started",
      "one item from a different class set",
      "any item the player does not own"
    ],
    "whenFull": "chests, crates and elites give a normal 3-card pick instead",
    "sharing": "one chest or crate gives every living player their own pick",
    "sources": [
      {"id": "chest", "at": [210, 420, 660], "staysSeconds": 60, "openSeconds": 0.5, "openRadius": 100, "distanceFromTeam": [700, 1100], "gives": "item"},
      {"id": "questCrate", "quests": [1, 3, 5], "gives": "item", "note": "on top of the heal, shield and damage rewards. Quests 2 and 4 keep their card reward."},
      {"id": "elite", "chance": 0.1, "guaranteedAfter": 9, "gives": "item", "note": "replaces the Access card of that brute, so it adds no extra pause"},
      {"id": "levelCard", "chance": 0.08, "gives": "one of the 3 cards in a normal pick is an item", "note": "at most one per pick, never in an endgame pick"}
    ],
    "testRun": {"at": [70, 140, 220], "eliteChance": 0.3, "guaranteedAfter": 3}
  }
}
```

## Shop

The shop is a menu screen. It sells small permanent upgrades for gold, and every run pays gold. Upgrades work only for the player who bought them. "Refund all" returns every coin spent on upgrades. Unlocked heroes stay unlocked and are not refunded.

| Upgrade | Effect | Cost per rank | Total |
| --- | --- | --- | ---: |
| Tougher | +3% maximum HP per rank. | 80, 160, 280, 440, 640 | 1,600 |
| Stronger | +2% damage per rank. | 100, 200, 350, 550, 800 | 2,000 |
| Thicker armor | +2 armor per rank. | 80, 160, 280, 440, 640 | 1,600 |
| Quicker hands | +3 haste per rank, so cooldowns are about 3% shorter. | 100, 200, 350, 550, 800 | 2,000 |
| Faster | +2% move speed per rank. | 100, 200, 350, 550 | 1,200 |
| Longer reach | +5% pickup range per rank. | 50, 100, 175, 275 | 600 |
| Faster learner | XP orbs you collect are worth 2% more per rank. | 100, 200, 350, 550 | 1,200 |
| Better pay | +5% gold from every run per rank. | 60, 120, 210, 330, 480 | 1,200 |
| Second chance | 1 time per run, get up by yourself with 50% HP. | 900 | 900 |
| New cards | 1 time per run, replace all the cards in one pick. | 500 | 500 |

The whole tree costs 12,800 gold and the four locked heroes cost 1,200. At an average of 300 gold per run that is about 47 runs. A run that pays anything for the first time is topped up to 50 gold, once per profile, so the first loss already buys the cheapest rank.

Ranks add up. Five ranks of Stronger give +10%, not +10.4%. A new player has none of this, so the game they meet is as hard as it is today.

### What a run pays

| Run | Gold |
| --- | ---: |
| Full run, down at 3:00 | 66 |
| Full run, down at 8:00, two quests | 162 |
| Full run, lost to the boss at half HP, four quests | 367 |
| Full run, won, five quests and the map quest | 527 |
| Test run, won, five quests and the map quest | 184 |

Quests, boss damage and the win pay a third in a test run, because it is a third as long. That keeps short runs from being the best way to earn. Everyone in the team gets the same amount before their own Better pay ranks. Show the parts on the result screen.

A player who leaves before 0:30 with fewer than 10 team kills gets nothing.

### Heroes

Six heroes are free from the start, one for each of six classes. The other four cost 300 gold each. They had unlock tasks until v4, which removed them (docs/plan-v4.md). All ten are open today, so this is the one change that takes something away. If that feels wrong in the playtest, empty the `locked` list and nothing else has to change.

```json
{
  "shop": {
    "currency": "gold",
    "saveNote": "No account needed. This browser holds your save, so clearing its data starts you over.",
    "payout": {
      "base": 10,
      "perMinuteBeforeBoss": 8,
      "killsPerGold": 40,
      "perCrateQuest": 20,
      "mapQuest": 40,
      "bossDamageFull": 60,
      "win": 60,
      "perGoldPickup": 5,
      "formula": "floor((base + 8 * min(minutes, bossAt / 60) + teamKills / players / 40 + goldPickups * 5 + L * (20 * crateQuestsWon + 40 * mapQuestDone + 60 * bossHpShareRemoved + 60 * won)) * (1 + 0.05 * goldGainRank))",
      "L": "runSeconds / 900",
      "paidWhen": "the run ends, or the player leaves",
      "everyoneGetsTheSame": true
    },
    "upgrades": [
      {"id": "max_hp", "name": "Tougher", "ranks": 5, "effect": "+3% maximum HP per rank.", "costs": [80, 160, 280, 440, 640], "perRank": {"stat": "maxHp", "op": "mul", "value": 1.03}, "sum": "add"},
      {"id": "damage", "name": "Stronger", "ranks": 5, "effect": "+2% damage per rank.", "costs": [100, 200, 350, 550, 800], "perRank": {"stat": "damage", "op": "mul", "value": 1.02}, "sum": "add"},
      {"id": "armor", "name": "Thicker armor", "ranks": 5, "effect": "+2 armor per rank.", "costs": [80, 160, 280, 440, 640], "perRank": {"stat": "armor", "op": "add", "value": 2}, "sum": "add"},
      {"id": "cooldowns", "name": "Quicker hands", "ranks": 5, "effect": "+3 haste per rank, so cooldowns are about 3% shorter.", "costs": [100, 200, 350, 550, 800], "perRank": {"stat": "haste", "op": "add", "value": 3}, "sum": "add"},
      {"id": "move_speed", "name": "Faster", "ranks": 4, "effect": "+2% move speed per rank.", "costs": [100, 200, 350, 550], "perRank": {"stat": "moveSpeed", "op": "mul", "value": 1.02}, "sum": "add"},
      {"id": "pickup_range", "name": "Longer reach", "ranks": 4, "effect": "+5% pickup range per rank.", "costs": [50, 100, 175, 275], "perRank": {"stat": "pickup", "op": "mul", "value": 1.05}, "sum": "add"},
      {"id": "xp_gain", "name": "Faster learner", "ranks": 4, "effect": "XP orbs you collect are worth 2% more per rank.", "costs": [100, 200, 350, 550], "perRank": {"stat": "xp", "op": "mul", "value": 1.02}, "sum": "add"},
      {"id": "gold_gain", "name": "Better pay", "ranks": 5, "effect": "+5% gold from every run per rank.", "costs": [60, 120, 210, 330, 480], "perRank": {"stat": "gold", "op": "mul", "value": 1.05}, "sum": "add"},
      {"id": "extra_revive", "name": "Second chance", "ranks": 1, "effect": "1 time per run, get up by yourself with 50% HP.", "costs": [900], "rule": {"perRun": 1, "afterSeconds": 3, "hp": 0.5, "immunitySeconds": 4, "worksSolo": true}},
      {"id": "reroll", "name": "New cards", "ranks": 1, "effect": "1 time per run, replace all the cards in one pick.", "costs": [500], "rule": {"perRun": 1, "keepsHistory": true, "keepsEvolutionCard": true}}
    ],
    "totalCost": 12800,
    "refund": {"button": "Refund all", "returns": "100% of gold spent on upgrades", "heroUnlocks": "not refunded"},
    "heroes": {
      "freeFromStart": ["torven", "pella", "sivra", "brontel", "kestil", "dorrum"],
      "locked": [{"id": "ombru", "gold": 300}, {"id": "veskir", "gold": 300}, {"id": "nacreth", "gold": 300}, {"id": "tullo", "gold": 300}]
    }
  }
}
```

## Evolution

Each hero has one task. It counts from the first second and the HUD shows it as "Kill 400 enemies from more than 350 units away. 212 of 400". When it is done, the next level-up adds the evolution card.

The goals were measured with bots on all 3 maps, solo and in teams of 4. The bots pick cards at random, don't know about the tasks, and get up again every time they go down. The medians land between 6:10 and 6:45 in a full run and between 2:05 and 2:20 in a test run. Single runs spread widely around them, from about 3:00 to 12:30 in a full run.

| Hero | Full run, solo | Full run, 4 players | Test run, solo | Test run, 4 players | Evolved weapon | Effect |
| --- | ---: | ---: | ---: | ---: | --- | --- |
| Pella | 31 | 31 | 7 | 11 | Magnesium rain | Every burst goes off twice, and you fire 1 more flare. |
| Sivra | 4,800 | 4,800 | 1,300 | 1,963 | Living cure | Each attack heals the weakest ally near the splash for 12. |
| Brontel | 3,000 | 2,730 | 800 | 968 | Siege gate | Bash all around you, then again behind you for 50% damage. |
| Ombru | 560 | 476 | 150 | 150 | Blast furnace | Enemies the pulse kills explode for 60. HP bonus is 2.5%. |
| Kestil | 465 | 409 | 90 | 68 | Wind cutter | Every cut throws a slash 220 units forward for half damage. |
| Dorrum | 38 | 28 | 20 | 9 | Aftershock | Every swing sends a second wave for 75 damage. |
| Veskir | 115 | 146 | 32 | 43 | True flight | Arrows pierce everything. Every 3rd arrow is a critical hit. |
| Nacreth | 410 | 410 | 112 | 112 | Black ice | Each splash leaves ice for 2 seconds, dealing 18 a second. |
| Tullo | 270 | 367 | 80 | 90 | Breaker robots | Every 2nd clamp hits the same enemy again for 18. |
| Torven | 180 | 326 | 36 | 69 | Hard target | Rounds pierce up to 3 enemies that are already slowed. |

**Strength.** The evolved weapon keeps its level and still levels up to 5. Each number is the current level's number times `scale`, plus `addCount` attacks. At level 5 this gives exactly the evolved numbers in the game today, so an early evolution isn't a jump in power. The new behavior starts at once.

**Goal numbers.** `need` is the goal of a solo full run and `needTestRun` of a solo test run. Each player past the first changes it by `perExtraPlayer` or `perExtraPlayerTestRun` of that number. Healing and blocking grow with the team, and so do some kill counts, while the hammer goal shrinks. `task` is the solo full run text. The game builds the text for the run being played from `taskTemplate`, and the map quest text from `goalTemplate`.

```json
{
  "evolutions": [
    {"hero": "pella", "weapon": "sig_pella", "counter": "fourInOneQ", "need": 31, "needTestRun": 7, "perExtraPlayer": 0, "perExtraPlayerTestRun": 0.19, "task": "Catch 4 or more enemies with one Q, 31 times.", "taskTemplate": "Catch 4 or more enemies with one Q, {need} times.", "rule": {"on": "cast", "slot": 0, "minHits": 4}, "name": "Magnesium rain", "effect": "Every burst goes off twice, and you fire 1 more flare.", "scale": {"cooldown": 0.882, "damage": 1.188, "area": 1.174, "addCount": 1}, "look": "The staff head grows from three tubes to six in a ring. The flare burns white with a pink edge, and sparks fall from it."},
    {"hero": "sivra", "weapon": "sig_sivra", "counter": "healing", "need": 4800, "needTestRun": 1300, "perExtraPlayer": 0, "perExtraPlayerTestRun": 0.17, "task": "Restore 4,800 HP to yourself or allies.", "taskTemplate": "Restore {need} HP to yourself or allies.", "rule": {"on": "heal", "count": "HP restored by your weapon and abilities, overheal excluded"}, "name": "Living cure", "effect": "Each attack heals the weakest ally near the splash for 12.", "scale": {"cooldown": 0.889, "damage": 1.122, "area": 1.167, "addCount": 0}, "look": "The drum holds nine vials instead of six, and a second green vial glows along the barrel. Splashes leave small white plus signs."},
    {"hero": "brontel", "weapon": "sig_brontel", "counter": "blocked", "need": 3000, "needTestRun": 800, "perExtraPlayer": -0.03, "perExtraPlayerTestRun": 0.07, "task": "Block 3,000 damage with shields you give.", "taskTemplate": "Block {need} damage with shields you give.", "rule": {"on": "shieldAbsorb", "count": "damage absorbed by shields from Q or E, on you or allies"}, "name": "Siege gate", "effect": "Bash all around you, then again behind you for 50% damage.", "scale": {"cooldown": 0.917, "damage": 1.184, "area": 1.114, "addCount": 0}, "look": "The shield gets a second blue band and a row of four blunt steel ram teeth on the front edge."},
    {"hero": "ombru", "weapon": "sig_ombru", "counter": "closeKills", "need": 560, "needTestRun": 150, "perExtraPlayer": -0.05, "perExtraPlayerTestRun": 0, "task": "Kill 560 enemies within 200 units of you.", "taskTemplate": "Kill {need} enemies within 200 units of you.", "rule": {"on": "kill", "maxDistance": 200}, "name": "Blast furnace", "effect": "Enemies the pulse kills explode for 60. HP bonus is 2.5%.", "scale": {"cooldown": 0.85, "damage": 1.2, "area": 1.115, "addCount": 0}, "look": "The belt gets a second row of nozzles, and all tips burn white with an orange edge. The lance mouth doubles in width."},
    {"hero": "kestil", "weapon": "sig_kestil", "counter": "dashKills", "need": 465, "needTestRun": 90, "perExtraPlayer": -0.04, "perExtraPlayerTestRun": -0.08, "task": "Kill 465 enemies within 1.5 seconds of a dash.", "taskTemplate": "Kill {need} enemies within 1.5 seconds of a dash.", "rule": {"on": "kill", "sinceDash": 1.5, "dashes": ["E", "Space"]}, "name": "Wind cutter", "effect": "Every cut throws a slash 220 units forward for half damage.", "scale": {"cooldown": 0.923, "damage": 1.15, "area": 1.132, "addCount": 0}, "look": "The blade gains a hand of length and its edge glows red. Each cut leaves one thin red crescent in the air."},
    {"hero": "dorrum", "weapon": "sig_dorrum", "counter": "wideSwings", "need": 38, "needTestRun": 20, "perExtraPlayer": -0.09, "perExtraPlayerTestRun": -0.18, "task": "Hit 3 or more enemies with one hammer swing, 38 times.", "taskTemplate": "Hit 3 or more enemies with one hammer swing, {need} times.", "rule": {"on": "weaponAttack", "minHits": 3}, "name": "Aftershock", "effect": "Every swing sends a second wave for 75 damage.", "scale": {"cooldown": 0.893, "damage": 1.167, "area": 1.117, "addCount": 0}, "look": "The hammer head becomes two rail sections bolted side by side, with bright yellow bolts. Swings crack the ground in a fan."},
    {"hero": "veskir", "weapon": "sig_veskir", "counter": "lineShots", "need": 115, "needTestRun": 32, "perExtraPlayer": 0.09, "perExtraPlayerTestRun": 0.11, "task": "Hit 3 or more enemies with one arrow, 115 times.", "taskTemplate": "Hit 3 or more enemies with one arrow, {need} times.", "rule": {"on": "projectile", "minHits": 3}, "name": "True flight", "effect": "Arrows pierce everything. Every 3rd arrow is a critical hit.", "scale": {"cooldown": 0.85, "damage": 1.171, "area": 1.25, "addCount": 0}, "look": "The bow gets two extra cams and a longer violet sight. Arrows leave a straight violet line."},
    {"hero": "nacreth", "weapon": "sig_nacreth", "counter": "heldKills", "need": 410, "needTestRun": 112, "perExtraPlayer": 0, "perExtraPlayerTestRun": 0, "task": "Kill 410 slowed or stunned enemies.", "taskTemplate": "Kill {need} slowed or stunned enemies.", "rule": {"on": "kill", "targetSlowedOrStunned": true}, "name": "Black ice", "effect": "Each splash leaves ice for 2 seconds, dealing 18 a second.", "scale": {"cooldown": 0.909, "damage": 1.161, "area": 1.167, "addCount": 1}, "look": "The launcher gets a second square mouth beside the first, and frost covers the whole flask. Splashes leave flat dark blue ice."},
    {"hero": "tullo", "weapon": "sig_tullo", "counter": "robotKills", "need": 270, "needTestRun": 80, "perExtraPlayer": 0.12, "perExtraPlayerTestRun": 0.04, "task": "Get 270 kills with your robots.", "taskTemplate": "Get {need} kills with your robots.", "rule": {"on": "kill", "source": "robots"}, "name": "Breaker robots", "effect": "Every 2nd clamp hits the same enemy again for 18.", "scale": {"cooldown": 0.833, "damage": 1.161, "area": 1.154, "addCount": 0}, "look": "The grabber pole gets a lime light at the clamp. Each robot has a second clamp and a lime stripe down its back."},
    {"hero": "torven", "weapon": "sig_torven", "counter": "farKills", "need": 180, "needTestRun": 36, "perExtraPlayer": 0.27, "perExtraPlayerTestRun": 0.31, "task": "Kill 180 enemies from more than 350 units away.", "taskTemplate": "Kill {need} enemies from more than 350 units away.", "rule": {"on": "kill", "minDistance": 350}, "name": "Hard target", "effect": "Rounds pierce up to 3 enemies that are already slowed.", "scale": {"cooldown": 0.833, "damage": 1.133, "area": 1.0, "addCount": 0}, "look": "The same carbine with a longer suppressor and a round drum magazine. Rounds leave thin tan tracer lines."}
  ]
}
```

## Map quests

Each map has one quest, separate from the timed crates. It is open from 0:10, has no time limit and ends when the boss arrives. It runs next to a crate quest without blocking it. Zombies it spawns give no XP, like other quest zombies. Finishing it pays 40 gold and gives the whole team a reward for the rest of the run.

| Map | Quest | Goal | Reward |
| --- | --- | --- | --- |
| City | Route nine | Search 5 wrecks for parts, then repair the bus for 20 seconds. | Whole team: +10% move speed, and dodge cooldown is 20% shorter. |
| Camp | Call the battery | Bring generators 4 fuel cans, then hold the radio for 25 seconds. | Every 45 seconds, a mortar shell hits the largest crowd for 500. |
| Farm | Pull the roots | Destroy 6 root clusters. They heal if you leave them alone. | Whole team: recover 5 HP a second, and +15% healing received. |

All points use props and open ground that exist on the current maps. The team can walk from the start to at least 49% of the ground inside every circle.

```json
{
  "mapQuests": [
    {
      "id": "route_nine",
      "map": "city",
      "name": "Route nine",
      "goal": "Search 5 wrecks for parts, then repair the bus for 20 seconds.",
      "goalTemplate": "Search {count} wrecks for parts, then repair the bus for {seconds} seconds.",
      "availableFrom": 10,
      "timeLimit": null,
      "steps": [
        {"kind": "search", "label": "Wrecks searched", "points": [{"x": 940, "y": 1345}, {"x": 3840, "y": 2330}, {"x": 2575, "y": 3560}, {"x": 1220, "y": 4445}, {"x": 2368, "y": 550}], "radius": 190, "seconds": 5, "onDone": {"spawn": "runner", "perPlayer": 4}},
        {"kind": "hold", "label": "Bus repaired", "points": [{"x": 1320, "y": 2325}], "radius": 320, "seconds": 20, "every": 5, "spawn": "shambler", "perPlayer": 4}
      ],
      "reward": {"text": "Whole team: +10% move speed, and dodge cooldown is 20% shorter.", "stats": [{"stat": "moveSpeed", "op": "mul", "value": 1.1}], "rule": {"dodgeCooldown": 0.8}, "lasts": "rest of the run"},
      "testRun": {"points": 3, "timeScale": 0.5}
    },
    {
      "id": "call_the_battery",
      "map": "camp",
      "name": "Call the battery",
      "goal": "Bring generators 4 fuel cans, then hold the radio for 25 seconds.",
      "goalTemplate": "Bring generators {count} fuel cans, then hold the radio for {seconds} seconds.",
      "availableFrom": 10,
      "timeLimit": null,
      "steps": [
        {"kind": "carry", "label": "Cans delivered", "from": [{"x": 950, "y": 1059}, {"x": 4150, "y": 1059}, {"x": 950, "y": 3879}, {"x": 4150, "y": 3879}], "pickupRadius": 170, "to": [{"x": 1340, "y": 1940}, {"x": 2700, "y": 2980}], "deliverRadius": 190, "perTarget": 2, "carrierSpeed": 0.85, "dropsWhenDowned": true, "canExpires": false, "onDone": {"spawn": "runner", "perPlayer": 4}},
        {"kind": "hold", "label": "Radio held", "points": [{"x": 2040, "y": 1760}], "radius": 260, "seconds": 25, "every": 5, "spawn": "shambler", "perPlayer": 4}
      ],
      "reward": {"text": "Every 45 seconds, a mortar shell hits the largest crowd for 500.", "rule": {"every": 45, "damage": 500, "radius": 280, "warnSeconds": 1, "hurtsPlayers": false}, "lasts": "rest of the run"},
      "testRun": {"points": 2, "timeScale": 0.5}
    },
    {
      "id": "pull_the_roots",
      "map": "farm",
      "name": "Pull the roots",
      "goal": "Destroy 6 root clusters. They heal if you leave them alone.",
      "goalTemplate": "Destroy {count} root clusters. They heal if you leave them alone.",
      "availableFrom": 10,
      "timeLimit": null,
      "steps": [
        {"kind": "destroy", "label": "Roots destroyed", "points": [{"x": 640, "y": 760}, {"x": 2880, "y": 1880}, {"x": 1480, "y": 2300}, {"x": 800, "y": 3560}, {"x": 4300, "y": 4060}, {"x": 4180, "y": 3160}], "radius": 65, "hpPerPlayer": 1200, "usesHpGrowth": true, "healPerSecond": 0.05, "healsAfter": 6, "every": 6, "withinOfPlayer": 700, "spawn": "shambler", "perPlayer": 3, "autoAimCanTarget": true}
      ],
      "reward": {"text": "Whole team: recover 5 HP a second, and +15% healing received.", "stats": [{"stat": "regen", "op": "add", "value": 5}, {"stat": "healing", "op": "add", "value": 0.15}], "lasts": "rest of the run"},
      "testRun": {"points": 3, "timeScale": 0.5}
    }
  ]
}
```

## Balance

The players liked the game hard. The first version of this round made it easier: bot heroes went down less in 5-minute runs, full runs were won 12 of 12 and the boss often died in under 60 seconds. The boss claw sweep also covered 2 degrees instead of 120. These are the numbers after the fix.

- **Boss health.** `BOSS.fullRunHp` is 55 in a full run. `BOSS.testRunHp` is 3.1 in a test run, on top of the zombie growth the boss already gets there.
- **Enrage.** The boss enrages 100 seconds after arriving in a full run, where `BOSS.enrageCap` cuts the 5 minutes short, and wipes the team 30 seconds later. A test run already enraged at 100 seconds. Fights ran about 95 seconds whatever her health, so the old timer never mattered.
- **Nests.** A destroyed nest takes 5% of the boss's maximum health, down from 8%. At 8%, nests were so large a share of the fight that more health hardly lengthened it.
- **Zombie health after minute 5.** `hpGrowth` adds `0.07 * max(0, k - 5) ** 2`.
- **Zombie damage after minute 5.** `damageGrowth` adds `0.35` for each minute past 5, on top of 8% a minute.
- The first 5 minutes of zombie growth are unchanged.

Bot runs, 4 players, 6 seeds on each map (`npm run bots -- --fast --seeds 6`):

| Run | Teams that won | Boss fight, seconds (median) | Fastest boss fight |
| --- | --- | ---: | ---: |
| Full, before | 18 of 18 | 76 | 60 |
| Full, now | 12 of 18 | 101 | 80 |
| Test, before | 15 of 18 | 68 | 40 |
| Test, now | 11 of 18 | 88 | 67 |

### Not checked

- The bots pick cards at random and don't use Space, so how hard the game is for a person is not measured.
- Every full run the bots lost was lost before the boss, between 7:50 and 10:05. No bot team lost a full run at the boss.
- The difficulty numbers are for 4 players. Solo, 2 and 3 player difficulty is not measured.
- The set bonuses were judged by eye against each other.
