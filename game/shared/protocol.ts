// Wire protocol. JSON with short keys. Client messages are parsed at the server boundary.
import { AIM_MODES, type AimMode, type Choice, type HeroId, type ItemId, type Phase, type PickSource, type QuestKind, type Rarity, type Team } from './types';
import type { CardKind } from './data/cards';
import type { CardTag, ClassId, QuestStep } from './data/design';
import { HERO_IDS } from './data/heroIds';
import { MAP_IDS, type MapId } from './data/map';
import type { Shape } from './data/heroes';
import { DIFFICULTY, MAX_CHOICES, RUN_LENGTHS, type Difficulty, type RunLength } from './data/rules';

export type { CardKind, CardTag, ClassId, Difficulty };

export interface InputMsg {
  t: 'in';
  s: number; // sequence
  mx: number; my: number; // move, -1..1
  ax: number; ay: number; // the cursor, world units
  am: AimMode;
  k: number; // ability keys pressed, as slotBit bits, and DODGE_BIT
  u: boolean; // interact key held. Unused since v4: chests and crates open by standing on them
}

/**
 * The meta shop works outside rooms: profile, buy, refund and unlock may be sent before join.
 * `pid` is a random id the browser makes once (crypto.randomUUID) and keeps in localStorage.
 * Each of them is answered with a 'profile' message.
 */
export type ProfileMsg =
  | { t: 'profile'; pid: string }
  | { t: 'buy'; pid: string; id: string } // one rank of a shop upgrade
  | { t: 'refund'; pid: string } // refund all upgrades, hero unlocks stay
  | { t: 'unlock'; pid: string; hero: HeroId }; // buy a locked hero

export type ClientMsg =
  | ProfileMsg
  // pid makes the seat survive a page refresh: join the same room with the same pid to take it back.
  // Without a pid there is no profile: no shop upgrades, no payout and no rejoin.
  // seat is the token from 'joined', kept per tab. It picks the right seat when two tabs share a pid.
  | { t: 'join'; room: string; name: string; pid?: string; seat?: string }
  | { t: 'leave' } // quit on purpose: pays out now and frees the seat
  | { t: 'reroll'; r: number } // replace the cards of this pick, when me.rerolls is above 0
  | { t: 'hero'; id: HeroId }
  | { t: 'ready'; v: boolean }
  | { t: 'start' }
  | { t: 'length'; id: RunLength } // host only
  | { t: 'map'; id: MapId } // host only
  | { t: 'difficulty'; id: Difficulty } // host only
  | { t: 'pong'; n: number }
  | { t: 'ack'; st: number }
  | InputMsg
  // A yes or no on pausing, or on resuming while paused. A yes with no vote open calls one.
  | { t: 'vote'; v: boolean }
  | { t: 'choose'; r: number; i: number } // r: pick round, so a late double click cannot spill over. i: 0 to 3
  | { t: 'again' };

export interface LobbyPlayer { id: number; name: string; hero: HeroId; ready: boolean; away: boolean } // away: disconnected, seat held

// ---------------------------------------------------------------- cards, items and sets

export interface SetProgress {
  id: string;
  name: string; // "Wall"
  have: number; // items of this set the player carries
  need: number; // 3, or 2 with Set expert
  bonus: string; // the bonus text
}

/**
 * One card of a pick. It is a Choice with everything a card shows, so the client needs no lookup.
 * Show rarity 'broken' as "Endgame".
 */
export type CardOffer = Choice & {
  key: string; // `${kind}:${id}`. An evolution card shares its id with its weapon, so never key on id alone
  kind: CardKind; // weapon, passive, upgrade, endgame, fallback, evolution or item
  name: string;
  effect: string; // final player text for this level
  rarity: Rarity;
  tag: CardTag; // offense, defense, utility or build
  rank: number; // the level or rank held after picking, 1 for a card taken once
  maxRank: number; // 0 = no limit
  endgame: boolean;
  evolution: boolean;
  set: SetProgress | null; // item cards: the set of the player's class, with have counted after picking
  pairing: string; // what this weapon or passive evolves with, '' for none
  now: string; // what a scaling card is worth to this player now, '' for other cards
};

/** The lasting result of a run, paid into the profile. The parts add up to total. */
export interface PayoutParts {
  base: number; time: number; kills: number; pickups: number;
  crates: number; mapQuest: number; boss: number; win: number;
  difficulty: number; // the extra a harder tier pays
  bonus: number; // from the Better pay upgrade
}

export interface ProfileView {
  gold: number;
  ranks: Record<string, number>; // shop upgrade id -> ranks owned
  unlocked: HeroId[]; // heroes this profile may pick, the free ones included
}

/** What hero select shows. Static data: build it with heroInfo() from data/heroInfo.ts. */
export interface HeroSelectInfo {
  id: HeroId;
  name: string;
  classId: ClassId;
  className: string;
  classText: string;
  weaponType: string;
  weaponName: string;
  range: 'melee' | 'ranged';
  difficulty: 'easy' | 'medium' | 'hard';
  tagline: string;
  accent: string; // css colour
  abilities: { key: string; name: string; effect: string; unlockLevel: number; cooldown: number }[];
  backstory: string; // paragraphs split by a blank line
  // task holds the numbers of a full solo run. For the chosen run use
  // evoTaskText(id, evoNeedFor(id, seconds, players)) from data/goals.ts.
  evolution: { name: string; effect: string; task: string; taskTemplate: string };
  sets: { id: string; name: string; items: ItemId[]; bonus: string }[];
  locked: { gold: number; task: string } | null; // null for the heroes free from the start. task is a stock line, not a task
}

export interface PlayerSnap {
  id: number; n: string; h: HeroId;
  x: number; y: number;
  hp: number; mhp: number; sh: number; // shield
  ls: 0 | 1 | 2; // alive, downed, dead
  lt: number; // downed time left or respawn countdown
  rv: number; // revive progress 0..1
  inv: boolean;
  aim: number;
  aura: number; // aura weapon radius, 0 if none
  c: number; // colour slot
  pg: number; // round trip in ms, -1 until measured
  dsh: boolean; // mid dash, so the client does not predict
  dodging?: true; // only while the dash is a dodge, omitted otherwise
  ev: boolean; // the class weapon has evolved, for the evolved look
  away: boolean; // disconnected, seat held for a rejoin
  au: number; // rings this hero carries, one bit per entry of AURAS
}

export interface SelfSnap {
  w: [id: string, level: number, evolved: 0 | 1][];
  p: [id: string, stacks: number][];
  ab: number[]; // one per ability slot: cooldown left, -1 when locked or empty
  qUses: number; // Q uses stored, 0 to 2, with the card Two Q charges. -1 without it
  speed: number; // for client prediction
  pick: number; // pickup range, in units
  dodge: number; // seconds until the next dodge, 0 = ready
  ack: number; // the last input this position includes
  items: ItemId[]; // build items carried, in the order taken
  slots: number; // item slots, 6 or 7
  sets: SetProgress[]; // the 3 sets of the hero's class. have >= need means the bonus is on
  // The class weapon's evolution task. 'ready' means the card comes at the next level up.
  // need is the goal of this run and team, and evoTaskText(hero, need) is its text.
  // The map quest's text for this run is mapQuestTargets(map, bossAt).goal.
  evo: { n: number; need: number; state: 'working' | 'ready' | 'evolved' };
  rerolls: number; // pick rerolls left
  revives: number; // self revives left, from Second chance
  pauses: number; // pause votes you may still call this run. Playing alone there is no limit, and this stays full
}

export interface BossSnap {
  hp: number; mhp: number;
  enraged: boolean;
  enrageIn: number; // seconds to enrage, or to the wipe nova once enraged
  stunned: boolean;
  mark: number; // player id under the reticle, 0 if none
  arena: [x: number, y: number, r: number]; // heroes cannot leave this circle
}

export interface QuestSnap {
  kind: QuestKind;
  phase: 'marked' | 'waiting' | 'active';
  x: number; y: number; // the crate
  left: number; // seconds left in this phase
  hold: number; // crate opening, 0..1
  zones: [x: number, y: number, r: number, pct: number][];
  flag: [x: number, y: number, carrier: number, dropLeft: number] | null;
  base: [x: number, y: number] | null;
  gen: [x: number, y: number, hp: number, mhp: number] | null;
  hunt: [x: number, y: number, hp: number, mhp: number] | null;
}

/** How the last crate quest ended, sent for a few seconds. r is the reward in words, empty on failure. */
export interface QuestResultSnap { k: QuestKind; ok: boolean; r: string }

/** The map's own quest. It runs next to the crate quest and ends when the boss arrives. */
export interface MapQuestSnap {
  id: string; // key of MAP_QUESTS data: name, goal and reward text come from there
  phase: 'active' | 'done' | 'failed';
  step: number; // index of the current step
  kind: QuestStep['kind'];
  count: number; // finished parts of this step: points searched, cans delivered, clusters destroyed
  need: number;
  // search spots, the hold circle, delivery targets, root clusters or the car of an escort step.
  // pct is 0..1: search, hold or escort progress, cans delivered to a target, or health left on a
  // cluster. An escort's x,y is where the car is now, and r its circle
  points: [x: number, y: number, r: number, pct: number, done: 0 | 1][];
  cans: [x: number, y: number, carrier: number][]; // carry step: cans not delivered yet. carrier 0 = on the ground
  // Escort step: the route of the car from start to end. It rolls while somebody stands in its
  // circle, and `points[0]` is at `pct` of the way. null in every other step.
  path: [x: number, y: number][] | null;
}

/**
 * Set while the run is paused or a vote is open. A vote asks to pause, or to resume when paused.
 * It passes at `need` yes votes and closes by itself after `left` seconds.
 */
export interface PauseSnap {
  paused: boolean;
  voted: number[]; // player ids who voted for the pause in force
  vote: { yes: number[]; no: number[]; need: number; left: number } | null;
}

/** The item chest. Stand on it to open it: `hold` fills the ring. */
export interface ChestSnap {
  x: number; y: number;
  left: number; // seconds before it is gone
  hold: number; // opening, 0..1
}

/**
 * What a circular effect does, which decides how it looks: the `circleTypes` of
 * docs/design-v4.md, in their order. `ct` on an effect is an index in this list.
 */
export const CIRCLE_TYPES = [
  'heal', 'damage', 'hazard', 'slow', 'shield', 'pull', 'warnEnemy', 'warnBoss', 'quest', 'chest', 'pickup', 'revive', 'buff', 'arena',
] as const;
export type CircleType = (typeof CIRCLE_TYPES)[number];
export const circleType = (id: CircleType) => CIRCLE_TYPES.indexOf(id);

export type Fx =
  // o is the player who caused it, 0 for the enemy. ct is an index in CIRCLE_TYPES.
  | { k: 'boom'; x: number; y: number; r: number; o: number; ct: number }
  | { k: 'cone'; x: number; y: number; r: number; a: number; arc: number; o: number; ct: number }
  | { k: 'chain'; pts: number[]; o: number }
  | { k: 'heal'; x: number; y: number; r: number }
  | { k: 'ring'; x: number; y: number; r: number; o: number; ct: number }
  | { k: 'beam'; x: number; y: number; a: number; len: number; w: number; o: number; ct: number }
  // The shape of an ability as it is cast. s is the slot, 0 to 3.
  | { k: 'cast'; sh: Shape; s: number; x: number; y: number; a: number; len: number; w: number; r: number; arc: number; o: number; ct: number }
  | { k: 'nova' };

/**
 * The bits of PlayerSnap.au, and the radius of each ring. Side by side is only set while an ally
 * is inside its ring.
 */
export const AURAS = ['wall', 'bodyguard', 'field_command', 'field_radio', 'side_by_side', 'shared_healing', 'shared_power'] as const;
export type AuraId = (typeof AURAS)[number];
export const AURA_RADIUS: Record<AuraId, number> = {
  wall: 300, bodyguard: 320, field_command: 350, field_radio: 350, side_by_side: 250, shared_healing: 300, shared_power: 400,
};

/** [id, typeIndex, x, y, hpPct, flags] */
export const ENEMY_STRIDE = 6;
/** root marks a map quest root cluster, which travels as a 'nest'. rush marks a Runner mid sprint. */
export const EF = { swell: 1, slow: 2, stun: 4, hit: 8, root: 16, rush: 32 } as const;

export const PROJ_KINDS = ['shell', 'seed', 'round', 'hook', 'blade', 'arrow', 'rivet', 'drop', 'crab', 'drone'] as const;
export type ProjKind = (typeof PROJ_KINDS)[number];
/** [id, kindIndex, x, y, angle, radius, owner] */
export const PROJ_STRIDE = 7;

export const ZONE_KINDS = [
  'fire', 'acid', 'garden', 'lock', 'rally', 'mine', 'wire', 'coal', 'seam', 'basin', 'lure', 'cog', 'beacon', 'wall', 'pool',
  'broken', // Broken ground: slows
] as const;
export type ZoneKind = (typeof ZONE_KINDS)[number];

export const PICKUP_KINDS = ['xp1', 'xp2', 'xp3', 'card', 'heal', 'vacuum', 'gold', 'item'] as const; // item: a brute's build item drop
export type PickupKind = (typeof PICKUP_KINDS)[number];

export interface TelegraphSnap {
  id: number; x: number; y: number;
  r: number; // circle radius, or rect half width
  len: number; // 0 for a circle
  a: number;
  p: number; // progress 0..1
  o: number; // player who caused it, 0 for the enemy
  arc: number; // a cone of this many radians when above 0
  gap: number; // for a wall, the middle of its safe gap measured along it, -1 = none
  ct: number; // index in CIRCLE_TYPES: warnEnemy, warnBoss, or a hero's own mark
}

export interface Snapshot {
  t: 's';
  st: number; // server clock in ms, for interpolation
  ph: Phase;
  time: number;
  bossAt: number;
  difficulty: Difficulty;
  team: Team & { next: number }; // gold: what the run would pay if it ended now, before Better pay
  ps: PlayerSnap[];
  me: SelfSnap | null;
  e: number[];
  pr: number[];
  z: [kind: number, x: number, y: number, r: number, owner: number, a: number, len: number, gap: number][];
  tg: TelegraphSnap[];
  pk: [id: number, kind: number, x: number, y: number][];
  fx: Fx[];
  boss: BossSnap | null;
  // waiting: player ids. source 'item' is a pick of 3 or 4 build items. choices holds 2 to 4 cards
  lu: { r: number; source: PickSource; left: number; choices: CardOffer[] | null; waiting: number[] } | null;
  cd: number; // seconds left of the countdown, 0 outside it
  q: QuestSnap | null;
  qr?: QuestResultSnap | null;
  mq: MapQuestSnap | null;
  chest: ChestSnap | null;
  pause: PauseSnap | null;
  map: MapId;
  lost: 'wiped' | 'enrage' | null;
  host: number;
}

export type ServerMsg =
  // seat: send it back with 'join' to reclaim this seat. aim: the aim mode this seat last used,
  // sent on a rejoin so a reload can keep it.
  | { t: 'joined'; you: number; room: string; seat: string; aim?: AimMode }
  // seconds is what the run will last. fixed means the server set it and the host cannot change it.
  | { t: 'lobby'; host: number; players: LobbyPlayer[]; running: boolean; length: RunLength; seconds: number; fixed: boolean; map: MapId; difficulty: Difficulty }
  | { t: 'ping'; n: number }
  | { t: 'profile'; profile: ProfileView; error?: string } // error says why a buy or unlock was refused
  // Sent once when the run ends, or on leaving. gold is the new balance. total is the sum of parts
  // and starter, the one-time top up of a profile's first paid run. unlocked is always empty since
  // v4: heroes are only bought.
  | { t: 'payout'; parts: PayoutParts; total: number; gold: number; unlocked: HeroId[]; starter?: number }
  | Snapshot
  | { t: 'err'; msg: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const num = (v: unknown, lo: number, hi: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null;

export const ROOM_CODE = /^[A-Z]{4}$/;
/** A browser's profile id. crypto.randomUUID() fits. */
export const PROFILE_ID = /^[A-Za-z0-9-]{16,64}$/;

const pidOf = (v: unknown) => (typeof v === 'string' && PROFILE_ID.test(v) ? v : null);

/** Returns null for anything that is not a well formed client message. */
export function parseClientMsg(raw: string): ClientMsg | null {
  let m: unknown;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObj(m)) return null;
  switch (m.t) {
    case 'join': {
      if (typeof m.room !== 'string' || !ROOM_CODE.test(m.room)) return null;
      const name = typeof m.name === 'string' ? m.name.replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 14) : '';
      const pid = pidOf(m.pid);
      const seat = pidOf(m.seat);
      return { t: 'join', room: m.room, name: name || 'Keeper', ...(pid ? { pid } : {}), ...(seat ? { seat } : {}) };
    }
    case 'profile':
    case 'refund': {
      const pid = pidOf(m.pid);
      return pid ? { t: m.t, pid } : null;
    }
    case 'buy': {
      const pid = pidOf(m.pid);
      return pid && typeof m.id === 'string' && m.id.length <= 32 ? { t: 'buy', pid, id: m.id } : null;
    }
    case 'unlock': {
      const pid = pidOf(m.pid);
      return pid && HERO_IDS.includes(m.hero as HeroId) ? { t: 'unlock', pid, hero: m.hero as HeroId } : null;
    }
    case 'leave':
      return { t: 'leave' };
    case 'vote':
      return { t: 'vote', v: m.v === true };
    case 'reroll': {
      const r = num(m.r, 0, 1e9);
      return r === null ? null : { t: 'reroll', r };
    }
    case 'hero':
      return HERO_IDS.includes(m.id as HeroId) ? { t: 'hero', id: m.id as HeroId } : null;
    case 'ready':
      return { t: 'ready', v: m.v === true };
    case 'start':
      return { t: 'start' };
    case 'again':
      return { t: 'again' };
    case 'length':
      return typeof m.id === 'string' && Object.hasOwn(RUN_LENGTHS, m.id) ? { t: 'length', id: m.id as RunLength } : null;
    case 'map':
      return MAP_IDS.includes(m.id as MapId) ? { t: 'map', id: m.id as MapId } : null;
    case 'difficulty':
      return typeof m.id === 'string' && Object.hasOwn(DIFFICULTY, m.id) ? { t: 'difficulty', id: m.id as Difficulty } : null;
    case 'pong': {
      const n = num(m.n, 0, 1e12);
      return n === null ? null : { t: 'pong', n };
    }
    case 'ack': {
      const st = num(m.st, 0, 1e15);
      return st === null ? null : { t: 'ack', st };
    }
    case 'choose': {
      const r = num(m.r, 0, 1e9);
      const i = m.i;
      return r === null || typeof i !== 'number' || !Number.isInteger(i) || i < 0 || i >= MAX_CHOICES ? null : { t: 'choose', r, i };
    }
    case 'in': {
      const s = num(m.s, 0, 1e12);
      const mx = num(m.mx, -1, 1);
      const my = num(m.my, -1, 1);
      const ax = num(m.ax, -3000, 8000);
      const ay = num(m.ay, -3000, 8000);
      const am = AIM_MODES.find((mode) => mode === m.am);
      const k = num(m.k, 0, 31);
      if (s === null || mx === null || my === null || ax === null || ay === null || !am || k === null || !Number.isInteger(k)) return null;
      return { t: 'in', s, mx, my, ax, ay, am, k, u: m.u === true };
    }
    default:
      return null;
  }
}
