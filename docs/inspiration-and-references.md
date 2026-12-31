# Game Design Inspiration and References

Living review sheet of external games we study for Night Watch. Every item lists what we want to borrow, why it fits Night Watch, and what we intentionally skip. Review this file anytime and cross out any idea that does not fit your vision.

## 1. League of Legends: Swarm (Primary Reference)

Sources: Riot Games tech blog (The Tech Behind Swarm), internal Riot screenshots, and Vandiril 24 minute gameplay guide.

* **Borrow:**
  * Fast first level up pick inside the first minute, showing icon, name, one short line, and clear old to new numbers.
  * Strict color language: reserve red only for enemy attacks and telegraphs, and fade player effects as enemy density grows.
  * Mid run pacing events every few minutes (minibosses, trials, map toys) with clear immediate rewards.
  * Story, Hard, and Extreme difficulty ladder plus a deep late game gold sink (Anima Power style).
  * Internal developer debug menu (instant level up, spawn waves, advance phase, toggle VFX) to test late game performance in seconds.
* **Skip:**
  * Hiding weapon evolution pairs inside HUD tooltips instead of stamping them directly on level up cards.
  * Classic per enemy script buffs (use batched area effects instead, per Riot's engine postmortem).

## 2. Vampire Survivors

* **Borrow:**
  * Clear visual evolution equations (`Weapon + Passive = Evolved`) accessible at any time.
  * Staggered treasure chest anticipation beats (1, 3, or 5 item reveals) for elite and boss drops.
  * Pitch escalating pickup sounds so vacuuming XP orbs climbs a musical scale instead of repeating one flat click.
  * Meta agency tools (Reroll, Skip, Banish, Seal) so players shape builds instead of fighting pure luck.
* **Skip:**
  * Visual clutter where late game player projectiles hide the character and floor hazards completely.

## 3. 20 Minutes Till Dawn

* **Borrow:**
  * Crisp manual aim plus responsive shooting feel (muzzle flash, punchy recoil, readable silhouette contrast against a dark ground).
  * Tight, readable enemy telegraphs and clean upgrade trees where each upgrade unlocks clear synergy branches.
* **Skip:**
  * Slow movement penalty while firing if it clashes with Swarm's fast kiting rhythm.

## 4. Hades and Hades II

* **Borrow:**
  * Fail forward meta loop: every failed run still advances gold, unlocks, or goals so losing never feels like wasted time.
  * Distinct bright card frames for rare synergies and duo style evolutions so players spot high value picks instantly.
  * Crisp hitstop and directional impact feedback on heavy hits and boss phase breaks.
* **Skip:**
  * Locking recipe and prerequisite hints behind late game meta unlocks (show synergy hints from run 1).

## 5. Brotato

* **Borrow:**
  * Scannable item tags and tiered set bonuses with inline stat scaling icons.
  * Clear computed stat deltas (inspired by the popular Improved Tooltips mod) so players never do mental math between waves.
* **Skip:**
  * Static wave shop screens that break continuous 15 minute map exploration.

## 6. Balatro and Slay the Spire

* **Borrow:**
  * Inline live computed totals directly on every scaling card (such as `Now: +28% dmg, +160 HP`) so players know exact value in under 1 second.
  * Clear distinction between flat base upgrades and multipliers to create exciting late run power spikes.
  * Readable enemy intent indicators (clear sign of what a tough enemy or boss is about to do next).
* **Skip:**
  * Turn based hover tooltips that assume unlimited reading time (Night Watch picks must read in one glance).

## 7. Teamfight Tactics and HoloCure

* **Borrow:**
  * Compact vertical set progress rail with lit and unlit breakpoint pips (`2/3`) so players instantly see when they are one item away from a set bonus.
  * Layered meta progression (HoloCure style): refundable stat upgrades, an Armory silhouette completion book (`?` slots), achievement gated unlocks, and per hero mastery ranks.
* **Skip:**
  * Color only tier indicators (always pair color with distinct shapes and icons for accessibility).
