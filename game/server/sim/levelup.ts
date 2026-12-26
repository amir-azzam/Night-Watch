// Pure rules for team XP and the cards offered at each pick.
import { BOON_TABLE, LATE_LEVEL, RARITY_ODDS, addsOnlyProjectiles, cardKey, type BoonDef } from '../../shared/data/cards';
import { PICK_GUARANTEE } from '../../shared/data/design';
import { PASSIVES, PASSIVE_IDS } from '../../shared/data/passives';
import { SHARED_WEAPON_IDS, WEAPONS, signatureOf, usesProjectiles } from '../../shared/data/weapons';
import {
  CARDS_PER_PICK, ENDGAME_CARDS, LEVEL_CAP, PASSIVE_MAX, PASSIVE_SLOTS, WEAPON_MAX, WEAPON_SLOTS, xpToNext,
} from '../../shared/data/rules';
import type { BoonSlot, Choice, HeroId, PassiveId, PassiveSlot, PickSource, Rarity, Team, WeaponSlot } from '../../shared/types';

/** Adds XP to the team and returns how many levels it gained. */
export function gainXp(team: Team, amount: number): number {
  let gained = 0;
  team.xp += amount;
  // A little slack, so fractions of an orb that add up to a level count as one.
  while (team.level < LEVEL_CAP && team.xp >= xpToNext(team.level) - 1e-6) {
    team.xp = Math.max(0, team.xp - xpToNext(team.level));
    team.level++;
    gained++;
  }
  return gained;
}

export interface Build {
  weapons: readonly WeaponSlot[];
  passives: readonly PassiveSlot[];
  boons?: readonly BoonSlot[];
  level?: number; // team level
  boss?: boolean; // the boss is out
  players?: number; // team size, for cards that need allies
  items?: readonly string[]; // build items carried
  /** The class weapon whose task is done, so its evolution card is waiting. */
  evolution?: WeaponSlot['id'];
  hero?: HeroId;
  runShare?: number; // run time as a share of bossAt
  activeSets?: number;
  freeItemSlots?: number;
}

export const canEvolve = (w: WeaponSlot, passives: readonly PassiveSlot[]) =>
  !w.evolved && w.level >= WEAPON_MAX && !!WEAPONS[w.id].evolution && passives.some((p) => p.id === WEAPONS[w.id].paired);

interface Card { choice: Choice; rarity: Rarity; scaling: boolean }

/** A card that is offered does something for the player who sees it. */
function offered(def: BoonDef, build: Build): boolean {
  if ((def.minPlayers ?? 1) > (build.players ?? 1) || (def.needsItems ?? 0) > (build.items?.length ?? 0)) return false;
  if (def.hero && def.hero !== build.hero) return false;
  if (build.hero && def.notFor?.includes(build.hero)) return false;
  const n = def.needs;
  if (!n) return true;
  const holds = (w: WeaponSlot) => n.weaponAny!.includes(w.id) && !(w.evolved && n.notEvolved?.includes(w.id));
  if (n.weaponAny && !build.weapons.some(holds)) return false;
  if (n.otherWeapons !== undefined && build.weapons.filter((w) => !build.hero || w.id !== signatureOf(build.hero)).length < n.otherWeapons) return false;
  if (n.heroAny && !(build.hero && n.heroAny.includes(build.hero))) return false;
  if (n.teamLevel !== undefined && (build.level ?? 1) < n.teamLevel) return false;
  if (n.before !== undefined && (build.runShare ?? 0) >= n.before) return false;
  if (n.activeSets !== undefined && (build.activeSets ?? 0) < n.activeSets) return false;
  return n.freeItemSlots === undefined || (build.freeItemSlots ?? 0) >= n.freeItemSlots;
}

export const isCore = (c: Choice) => c.t === 'weapon' || c.t === 'passive';

/** Every card this build could be offered right now. */
function candidates(build: Build): Card[] {
  const out: Card[] = [];
  const add = (choice: Choice, rarity: Rarity, scaling = false) => out.push({ choice, rarity, scaling });
  // An evolved class weapon keeps levelling up. A shared one only evolves at the last level.
  for (const w of build.weapons) {
    if (w.level < WEAPON_MAX) add({ t: 'weapon', id: w.id, level: w.level + 1 }, WEAPONS[w.id].rarity);
  }
  if (build.weapons.length < WEAPON_SLOTS) {
    for (const id of SHARED_WEAPON_IDS) {
      if (!build.weapons.some((w) => w.id === id)) add({ t: 'weapon', id, level: 1 }, WEAPONS[id].rarity);
    }
  }
  // A rank that only adds a projectile is dead when nothing held can fire one more.
  const fires = build.weapons.some((w) => usesProjectiles(w.id));
  const useful = (id: PassiveId, stacks: number) => id !== 'projectiles' || fires || !addsOnlyProjectiles(stacks);
  for (const p of build.passives) {
    if (p.stacks < PASSIVE_MAX && useful(p.id, p.stacks + 1)) add({ t: 'passive', id: p.id, stacks: p.stacks + 1 }, PASSIVES[p.id].rarity);
  }
  if (build.passives.length < PASSIVE_SLOTS) {
    for (const id of PASSIVE_IDS) {
      if (!build.passives.some((p) => p.id === id) && useful(id, 1)) add({ t: 'passive', id, stacks: 1 }, PASSIVES[id].rarity);
    }
  }
  for (const [id, def] of Object.entries(BOON_TABLE)) {
    const held = build.boons?.find((b) => b.id === id)?.stacks ?? 0;
    if (held >= def.max || !offered(def, build)) continue;
    add({ t: 'boon', id, stacks: held + 1 }, def.rarity, def.scaling === true);
  }
  return out;
}

/** Rolls a rarity, then draws evenly inside it, and removes the card from the list. */
function draw(cards: Card[], odds: Record<Rarity, number>, rng: () => number): Card | undefined {
  const tiers = [...new Set(cards.map((c) => c.rarity))].filter((r) => odds[r] > 0);
  let left = rng() * tiers.reduce((sum, r) => sum + odds[r], 0);
  const tier = tiers.find((r) => (left -= odds[r]) <= 0) ?? tiers.at(-1);
  if (!tier) return undefined;
  const inTier = cards.filter((c) => c.rarity === tier);
  const card = inTier[Math.floor(rng() * inTier.length)];
  cards.splice(cards.indexOf(card), 1);
  return card;
}

/** Endgame cards are not ranked against each other. */
const ENDGAME_ODDS: Record<Rarity, number> = { common: 0, rare: 0, epic: 0, broken: 1 };
const EPIC_ONLY: Record<Rarity, number> = { common: 0, rare: 0, epic: 1, broken: 0 };

/**
 * The cards for one pick. Never two of the same, and nothing shown in `recent` level ups.
 * A level up with ENDGAME_CARDS cards and the draft at boss arrival are endgame picks. Every
 * other pick takes from all cards but the endgame ones. Fallback cards stay out until the
 * other cards cannot fill the offer. An evolution card comes on top of the others.
 */
export function rollChoices(
  build: Build, source: PickSource, rng: () => number, recent: readonly (readonly string[])[] = [], count = CARDS_PER_PICK,
): Choice[] {
  const shown = new Set(recent.flat());
  const odds = RARITY_ODDS[build.boss || (build.level ?? 1) >= LATE_LEVEL ? 'late' : 'early'];
  const out: Choice[] = [];
  const open = (c: Card) => !shown.has(cardKey(c.choice)) && !out.some((o) => cardKey(o) === cardKey(c.choice));
  const take = (cards: Card[], by = odds) => {
    const pool = cards.filter(open);
    while (out.length < count) {
      const card = draw(pool, by, rng);
      if (!card) return;
      out.push(card.choice);
    }
  };

  const all = candidates(build);
  if (source === 'boss' || (source === 'level' && count === ENDGAME_CARDS)) {
    take(all.filter((c) => c.rarity === 'broken'), ENDGAME_ODDS);
    take(all.filter((c) => c.rarity === 'epic'), EPIC_ONLY);
  } else {
    take(all.filter((c) => !c.scaling && c.rarity !== 'broken'));
    // With this many upgrades in the draw, weapons and passives would otherwise starve.
    if (out.length && !out.some(isCore) && rng() < PICK_GUARANTEE.chance) {
      const core = draw(all.filter((c) => isCore(c.choice) && open(c)), odds, rng);
      if (core) out[out.length - 1] = core.choice;
    }
  }
  take(all.filter((c) => c.scaling));

  // A class weapon evolves at a level up once its task is done, a shared one from an Access Card.
  if (source === 'level' && build.evolution) out.push({ t: 'evolve', id: build.evolution });
  if (source === 'card') {
    const ready = build.weapons.find((w) => canEvolve(w, build.passives));
    if (ready) out.push({ t: 'evolve', id: ready.id });
  }
  return out;
}
