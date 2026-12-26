// Wire protocol. JSON with short keys. Client messages are parsed at the server boundary.
import { AIM_MODES, type AimMode, type Choice, type HeroId, type Phase, type PickSource, type QuestKind, type Team } from './types';
import { HERO_IDS } from './data/heroIds';
import { MAP_IDS, type MapId } from './data/map';
import type { Shape } from './data/heroes';
import { CARDS_PER_PICK, RUN_LENGTHS, type RunLength } from './data/rules';

export interface InputMsg {
  t: 'in';
  s: number; // sequence
  mx: number; my: number; // move, -1..1
  ax: number; ay: number; // the cursor, world units
  am: AimMode;
  k: number; // ability keys pressed, as slotBit bits, and DODGE_BIT
  u: boolean; // interact key held
}

export type ClientMsg =
  | { t: 'join'; room: string; name: string }
  | { t: 'hero'; id: HeroId }
  | { t: 'ready'; v: boolean }
  | { t: 'start' }
  | { t: 'length'; id: RunLength } // host only
  | { t: 'map'; id: MapId } // host only
  | { t: 'pong'; n: number } // answer to ping
  | InputMsg
  | { t: 'choose'; r: number; i: number } // r: pick round, so a late double click cannot spill over
  | { t: 'again' };

export interface LobbyPlayer { id: number; name: string; hero: HeroId; ready: boolean }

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
}

export interface SelfSnap {
  w: [id: string, level: number, evolved: 0 | 1][];
  p: [id: string, stacks: number][];
  ab: number[]; // one per ability slot: cooldown left, -1 when locked or empty
  speed: number; // for client prediction
  dodge: number; // seconds until the next dodge, 0 = ready
  ack: number; // the last input this position includes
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

export type Fx =
  // o is the player who caused it, 0 for the enemy.
  | { k: 'boom'; x: number; y: number; r: number; o: number }
  | { k: 'cone'; x: number; y: number; r: number; a: number; arc: number; o: number }
  | { k: 'chain'; pts: number[]; o: number }
  | { k: 'heal'; x: number; y: number; r: number }
  | { k: 'ring'; x: number; y: number; r: number; o: number }
  | { k: 'beam'; x: number; y: number; a: number; len: number; w: number; o: number }
  // The shape of an ability as it is cast. s is the slot, 0 to 3.
  | { k: 'cast'; sh: Shape; s: number; x: number; y: number; a: number; len: number; w: number; r: number; arc: number; o: number }
  | { k: 'nova' };

/** [id, typeIndex, x, y, hpPct, flags] */
export const ENEMY_STRIDE = 6;
export const EF = { swell: 1, slow: 2, stun: 4, hit: 8 } as const;

export const PROJ_KINDS = ['shell', 'seed', 'round', 'hook', 'blade', 'arrow', 'rivet', 'drop', 'crab', 'drone'] as const;
export type ProjKind = (typeof PROJ_KINDS)[number];
/** [id, kindIndex, x, y, angle, radius, owner] */
export const PROJ_STRIDE = 7;

export const ZONE_KINDS = [
  'fire', 'acid', 'garden', 'lock', 'rally', 'mine', 'wire', 'coal', 'seam', 'basin', 'lure', 'cog', 'beacon', 'wall', 'pool',
] as const;
export type ZoneKind = (typeof ZONE_KINDS)[number];

export const PICKUP_KINDS = ['xp1', 'xp2', 'xp3', 'card', 'heal', 'vacuum', 'gold'] as const;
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
}

export interface Snapshot {
  t: 's';
  st: number; // server clock in ms, for interpolation
  ph: Phase;
  time: number;
  bossAt: number;
  team: Team & { next: number };
  ps: PlayerSnap[];
  me: SelfSnap | null;
  e: number[];
  pr: number[];
  z: [kind: number, x: number, y: number, r: number, owner: number, a: number, len: number, gap: number][];
  tg: TelegraphSnap[];
  pk: [id: number, kind: number, x: number, y: number][];
  fx: Fx[];
  boss: BossSnap | null;
  lu: { r: number; source: PickSource; left: number; choices: Choice[] | null; waiting: number[] } | null; // waiting: player ids
  cd: number; // seconds left of the countdown, 0 outside it
  q: QuestSnap | null;
  map: MapId;
  lost: 'wiped' | 'enrage' | null;
  host: number;
}

export type ServerMsg =
  | { t: 'joined'; you: number; room: string }
  // seconds is what the run will last. fixed means the server set it and the host cannot change it.
  | { t: 'lobby'; host: number; players: LobbyPlayer[]; running: boolean; length: RunLength; seconds: number; fixed: boolean; map: MapId }
  | { t: 'ping'; n: number }
  | Snapshot
  | { t: 'err'; msg: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const num = (v: unknown, lo: number, hi: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null;

export const ROOM_CODE = /^[A-Z]{4}$/;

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
      return { t: 'join', room: m.room, name: name || 'Keeper' };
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
    case 'pong': {
      const n = num(m.n, 0, 1e12);
      return n === null ? null : { t: 'pong', n };
    }
    case 'choose': {
      const r = num(m.r, 0, 1e9);
      const i = m.i;
      return r === null || typeof i !== 'number' || !Number.isInteger(i) || i < 0 || i >= CARDS_PER_PICK ? null : { t: 'choose', r, i };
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
