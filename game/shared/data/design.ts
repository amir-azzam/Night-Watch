// The tables of docs/design-v3.md, typed. design.json is a copy of the JSON blocks in that file,
// and test/design.test.ts fails when the two differ.
import raw from './design.json';
import designV4 from './design-v4.json';
import type { HeroId, ItemId, Rarity, Stats } from '../types';
import type { MapId } from './map';

export type CardTag = 'offense' | 'defense' | 'utility' | 'build';

/** One change to a Stats record. 'mul' multiplies, 'add' adds. */
export interface StatOp { stat: keyof Stats; op: 'mul' | 'add'; value: number }

export function applyOps(s: Stats, ops: readonly StatOp[], times = 1) {
  for (const o of ops) {
    if (o.op === 'mul') s[o.stat] *= o.value ** times;
    else s[o.stat] += o.value * times;
  }
}

/** When a card can be offered. All its keys must hold. See `pickRules.needs` in docs/design-v4.md. */
export interface CardNeeds {
  weaponAny?: string[];
  notEvolved?: string[];
  otherWeapons?: number;
  heroAny?: string[];
  teamLevel?: number;
  before?: number;
  activeSets?: number;
  freeItemSlots?: number;
}

/** The numbers of a v4 card. A list is the total at rank 1, 2 and 3. */
export interface CardRule {
  classWeapon?: number; otherWeapons?: number;
  perWeapon?: { damage: number };
  afterSeconds?: number; damageBonus?: number | number[]; armor?: number;
  perMinute?: number; cap?: number; perMissingHp?: number;
  weaponRate?: number | number[];
  area?: number; push?: number; pierce?: number;
  weapons?: string[]; burnPerSecond?: number; seconds?: number;
  targets?: number; radius?: number; damage?: number; count?: number; drones?: number; every?: number; range?: number;
  charges?: number; cooldown?: number[]; size?: number[]; shield?: number; repeatAfter?: number; cutSeconds?: number; capPerCast?: number;
  strikes?: number; heal?: number; addSeconds?: number; reflect?: number;
  zone?: { radius: number; seconds: number; slow: number };
  damageTaken?: number; pull?: number; slow?: number; perRobot?: { damage: number };
  share?: number; aura?: number; moveSpeed?: number; damageFromAllies?: number; stun?: number;
  boss?: { slow: number; seconds: number };
  questCircleCount?: number;
  perActiveSet?: { damage: number; armor: number };
  perItem?: { damage: number; maxHp: number };
  perClassItem?: { damage: number; armor: number };
}

export interface CardRow {
  id: string;
  kind: 'weapon' | 'passive' | 'upgrade' | 'endgame' | 'fallback' | 'evolution';
  name: string;
  rarity: Rarity;
  tag: CardTag;
  max: number | null; // null never runs out
  effect: string;
  ranks?: string[];
  hero?: HeroId;
  stats?: StatOp[];
  rankStats?: StatOp[][];
  step?: number;
  minPlayers?: number;
  needsItems?: number;
  icon?: string; // v4 cards name theirs
  needs?: CardNeeds;
  notFor?: HeroId[];
  rule?: CardRule;
}

export interface ItemRow {
  id: ItemId;
  name: string;
  tag: CardTag;
  effect: string;
  stats?: StatOp[];
  notFor?: HeroId[];
}

export type ClassId = 'tank' | 'fighter' | 'assassin' | 'marksman' | 'mage' | 'support' | 'summoner' | 'controller';

export type SetId =
  | 'wall' | 'spikes' | 'bodyguard' | 'brawler' | 'heavyweight' | 'momentum' | 'executioner' | 'hit_and_run' | 'bleed_out'
  | 'long_sight' | 'suppression' | 'field_command' | 'firestorm' | 'quick_cast' | 'big_blast' | 'lifeline' | 'war_medic'
  | 'guardian' | 'full_crew' | 'explosive_crew' | 'handler' | 'deep_cold' | 'shatter' | 'time_thief';

export interface SetRow { id: SetId; class: ClassId; name: string; items: ItemId[]; need: number; bonus: string }

export interface UpgradeRow {
  id: string;
  name: string;
  ranks: number;
  effect: string;
  costs: number[];
  /** Ranks add up: n ranks of a mul of 1.02 give 1 + 0.02 n. */
  perRank?: { stat: keyof Stats | 'gold'; op: 'mul' | 'add'; value: number };
}

export interface LockedHero {
  id: HeroId;
  gold: number;
  /** Not in the data: every locked hero is bought. The current screens still print a line here. */
  task: string;
}

export interface EvolutionRow {
  hero: HeroId;
  weapon: string;
  counter: string;
  need: number;
  needTestRun: number;
  task: string;
  taskTemplate: string; // task with {need}, filled by evoTaskText()
  /** The goal changes by this share of `need` for each player past the first. It may be negative. */
  perExtraPlayer?: number;
  perExtraPlayerTestRun?: number; // the same for needTestRun
  name: string;
  effect: string;
  scale: { cooldown: number; damage: number; area: number; addCount: number };
  look: string;
}

export interface Point { x: number; y: number }

export interface QuestStep {
  kind: 'search' | 'hold' | 'carry' | 'destroy' | 'escort';
  label: string; // what the step counts or times, for the task list
  path?: Point[]; // escort: the circle rolls along this as it fills
  points?: Point[];
  from?: Point[];
  to?: Point[];
  radius?: number;
  seconds?: number;
  pickupRadius?: number;
  deliverRadius?: number;
  perTarget?: number;
  carrierSpeed?: number;
  every?: number;
  spawn?: 'shambler' | 'runner';
  perPlayer?: number;
  onDone?: { spawn: 'shambler' | 'runner'; perPlayer: number };
  hpPerPlayer?: number;
  healPerSecond?: number;
  healsAfter?: number;
  withinOfPlayer?: number;
}

export interface MapQuestRow {
  id: string;
  map: MapId;
  name: string;
  goal: string;
  goalTemplate: string; // goal with {count} and {seconds}, filled by mapQuestTargets()
  availableFrom: number;
  steps: QuestStep[];
  reward: {
    text: string;
    stats?: StatOp[];
    rule?: { dodgeCooldown?: number; every?: number; damage?: number; radius?: number; warnSeconds?: number; selfRevives?: number };
  };
  testRun: { points: number; timeScale: number };
}

interface Odds { common: number; rare: number; epic: number }

const data = raw as unknown as {
  rules: {
    picks: { rarityOdds: { early: Odds; late: Odds; lateFromLevel: number } };
    dodge: { minCooldownSeconds: number };
  };
  visuals: { heroVisuals: { id: HeroId; accent: string; silhouette: string }[]; classes: { id: ClassId; name: string; text: string }[] };
  cards: CardRow[];
  items: ItemRow[];
  buildSets: SetRow[];
  itemDrops: {
    slots: number;
    choices: number;
    sources: [
      { id: 'chest'; at: number[]; staysSeconds: number; openSeconds: number; openRadius: number; distanceFromTeam: [number, number] },
      { id: 'questCrate'; quests: number[] },
      { id: 'elite'; chance: number; guaranteedAfter: number },
      { id: 'levelCard'; chance: number },
    ];
    testRun: { at: number[]; eliteChance: number; guaranteedAfter: number };
  };
  shop: {
    saveNote: string;
    payout: { base: number; perMinuteBeforeBoss: number; killsPerGold: number; perCrateQuest: number; mapQuest: number; bossDamageFull: number; win: number; perGoldPickup: number };
    upgrades: UpgradeRow[];
    heroes: { freeFromStart: HeroId[]; locked: LockedHero[] };
  };
  evolutions: EvolutionRow[];
  mapQuests: MapQuestRow[];
};

/**
 * One thing full auto waits for before it casts. `within` narrows the ability's reach. See
 * `autoCast` in docs/design-v4.md.
 */
export type CastNeed =
  | { enemies: number; within?: number }
  | { allyBelowHp: number }
  | { enemiesOnTheWayBack: number }
  | { lostHpIn3s: number };

/** Per hero and ability key. A list means any one entry is enough. */
export const AUTO_CAST = {
  retrySeconds: designV4.autoCast.retrySeconds,
  byHero: Object.fromEntries(designV4.autoCast.byHero.map((row) => [row.hero, row])) as unknown as
    Record<HeroId, Record<'Q' | 'E' | 'F' | 'R', CastNeed | CastNeed[]>>,
};

export const RULES = data.rules;
export const VISUALS = data.visuals;
const NEW_CARDS = designV4.newCards as unknown as CardRow[];
export const CARD_ROWS = [...data.cards, ...NEW_CARDS];
export const CARD_RULES = Object.fromEntries(NEW_CARDS.map((c) => [c.id, c.rule ?? {}])) as Record<string, CardRule>;
export const PICK_GUARANTEE = designV4.pickRules.guarantee;
export const ITEMS: Record<ItemId, ItemRow> = Object.fromEntries(data.items.map((i) => [i.id, i]));
export const ITEM_IDS: ItemId[] = data.items.map((i) => i.id);
export const BUILD_SETS = data.buildSets;
export const ITEM_DROPS = data.itemDrops;
const LOCKED_LINE = 'Earn gold in runs';
export const SHOP = { ...data.shop, heroes: { ...data.shop.heroes, locked: data.shop.heroes.locked.map((h) => ({ ...h, task: LOCKED_LINE })) } };
export const EVOLUTIONS = Object.fromEntries(data.evolutions.map((e) => [e.hero, e])) as Record<HeroId, EvolutionRow>;
export const MAP_QUESTS = Object.fromEntries(
  [...data.mapQuests, ...(designV4.newMapQuests as unknown as MapQuestRow[])].map((q) => [q.map, q]),
) as Record<MapId, MapQuestRow>;

export function cardRow(kind: CardRow['kind'], id: string): CardRow {
  const row = CARD_ROWS.find((c) => c.kind === kind && c.id === id);
  if (!row) throw new Error(`design data has no ${kind} card "${id}"`);
  return row;
}
