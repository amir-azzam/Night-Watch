import { HEROES } from '../../shared/data/heroes';
import { HERO_BODY } from '../../shared/data/map';
import type { BoonId } from '../../shared/data/cards';
import {
  DODGE, DOWNED_SECONDS, REVIVE_HP, REVIVE_INVULN, REVIVE_RADIUS, REVIVE_SECONDS, respawnSeconds,
} from '../../shared/data/rules';
import { signatureOf } from '../../shared/data/weapons';
import { DODGE_BIT } from '../../shared/data/abilityBar';
import type { AimMode, BoonSlot, Choice, HeroId, LifeState, PassiveSlot, Stats, WeaponId, WeaponSlot } from '../../shared/types';
import { dist2, slideMove } from './geometry';
import { computeStats, damageAfterArmor } from './stats';
import { forEachInCircle, hurtEnemy, stunEnemy } from './enemies';
import type { World } from './world';

/** A crab or a drone: a body of its own that a weapon sends out. */
export interface Minion { x: number; y: number; busy: number; bites: number; tx: number; ty: number }

export interface WeaponState extends WeaponSlot {
  cd: number;
  orbitLeft: number;
  angle: number;
  hitAt: Map<number, number>; // enemy id -> next time this weapon may hit it
  minions: Minion[];
  shots: number;
}

export interface Input { mx: number; my: number; ax: number; ay: number; am: AimMode; k: number; u?: boolean; s?: number }

/** A move the hero does not steer: straight legs, each striking what it passes. */
export interface Dash {
  path: { x: number; y: number }[];
  legSeconds: number;
  left: number; // seconds left on the current leg
  halfWidth: number;
  damage: number;
  hit: Set<number>; // enemy ids already struck on this leg
  dodge?: boolean;
  carry?: boolean; // ordinary zombies are swept along
  knock?: { x: number; y: number; by: number };
}

export interface Player {
  id: number;
  name: string;
  hero: HeroId;
  x: number; y: number;
  faceX: number; faceY: number;
  aim: number;
  aimDist: number;
  aimMode: AimMode;
  dodgeReadyAt: number; // world time
  hp: number;
  shield: number;
  shieldUntil: number;
  reflectUntil: number; // Dry pocket returns what its shield absorbs
  hasteUntil: number;
  hasteBonus: number;
  damageUntil: number; // quest reward
  hotUntil: number; // Hot barrel
  deadeyeUntil: number;
  stats: Stats;
  weapons: WeaponState[];
  passives: PassiveSlot[];
  boons: BoonSlot[];
  slot: number; // picks the player's colour
  cd: number[]; // one cooldown per ability slot
  queued: number; // ability keys pressed since the last step, as slotBit bits
  recent: string[][]; // card keys of the last level ups
  kills: number; // own kills, for the cards that count them
  volleys: number;
  orbs: number;
  ready: Record<string, number>; // card id -> world time it may trigger again
  travel: number; // distance walked, spent by Running stitch
  dash: Dash | null;
  dashFrom: { x: number; y: number; until: number } | null; // Unpick returns here
  past: { t: number; x: number; y: number; hp: number }[]; // Backwash rewinds through this
  beacon: { x: number; y: number; until: number; damage: number } | null; // Parallax
  life: LifeState;
  invulnUntil: number;
  deaths: number;
  choices: Choice[] | null;
  input: Input;
  trail: { x: number; y: number }[];
}

export const newWeapon = (id: WeaponId): WeaponState =>
  ({ id, level: 1, evolved: false, cd: 0.3, orbitLeft: 0, angle: 0, hitAt: new Map(), minions: [], shots: 0 });

export function newPlayer(id: number, name: string, hero: HeroId, x: number, y: number): Player {
  const stats = computeStats(hero, []);
  return {
    id, name, hero, x, y, faceX: 1, faceY: 0, aim: 0, aimDist: 300, aimMode: 'auto', dodgeReadyAt: 0,
    hp: stats.maxHp, shield: 0, shieldUntil: 0, reflectUntil: 0, hasteUntil: 0, hasteBonus: 0,
    damageUntil: 0, hotUntil: 0, deadeyeUntil: 0,
    stats, weapons: [newWeapon(signatureOf(hero))], passives: [], boons: [],
    slot: 0, cd: [0, 0, 0, 0], queued: 0, recent: [],
    kills: 0, volleys: 0, orbs: 0, ready: {}, travel: 0, dash: null, dashFrom: null, past: [], beacon: null,
    life: { kind: 'alive' }, invulnUntil: 0, deaths: 0, choices: null,
    input: { mx: 0, my: 0, ax: x, ay: y, am: 'auto', k: 0 },
    trail: [],
  };
}

export const isAlive = (p: Player) => p.life.kind === 'alive';
export const bodyRadius = (p: Player) => HEROES[p.hero].stats.hitboxRadius;
export const has = (p: Player, id: BoonId) => p.boons.some((b) => b.id === id);

/** True, and starts the wait, when a held card is off cooldown. */
export function trigger(world: World, p: Player, id: BoonId, wait: number): boolean {
  if (!has(p, id) || world.time < (p.ready[id] ?? 0)) return false;
  p.ready[id] = world.time + wait;
  return true;
}

export function refreshStats(p: Player) {
  const before = p.stats.maxHp;
  p.stats = computeStats(p.hero, p.passives, { haste: p.hasteBonus }, p.boons);
  if (p.stats.maxHp > before && isAlive(p)) p.hp += p.stats.maxHp - before;
  p.hp = Math.min(p.hp, p.stats.maxHp);
}

export function heal(world: World, p: Player, amount: number) {
  if (!isAlive(p) || p.hp >= p.stats.maxHp) return;
  p.hp = Math.min(p.stats.maxHp, p.hp + amount * p.stats.healing);
  world.fx.push({ k: 'heal', x: p.x, y: p.y, r: 60 });
}

export function addShield(world: World, p: Player, amount: number, seconds: number) {
  if (!isAlive(p)) return;
  p.shield = Math.max(p.shield, amount * p.stats.shieldPower);
  p.shieldUntil = world.time + seconds;
}

export interface Hit {
  enemy?: number; // pool slot of the attacker, for reflects and thorns
  contact?: boolean;
}

export function damagePlayer(world: World, p: Player, raw: number, hit: Hit = {}) {
  if (!isAlive(p) || world.time < p.invulnUntil) return;
  let reduction = 0;
  for (const z of world.zones) {
    if (z.dr && dist2(p.x, p.y, z.x, z.y) <= z.r * z.r) reduction = Math.max(reduction, z.dr);
  }
  const half = p.stats.maxHp / 2;
  const wasAbove = p.hp >= half;
  const armor = p.stats.armor + (has(p, 'last_stand') && p.hp < p.stats.maxHp * 0.35 ? 35 : 0);
  let amount = damageAfterArmor(raw, armor) * (1 - reduction);
  const absorbed = Math.min(p.shield, amount);
  p.shield -= absorbed;
  amount -= absorbed;
  p.hp -= amount;
  if (hit.enemy !== undefined) {
    const back = (world.time < p.reflectUntil ? absorbed : 0) + (hit.contact ? p.stats.thorns : 0);
    if (back > 0) hurtEnemy(world, hit.enemy, back, p, 'extra');
  }
  if (p.hp <= 0) {
    if (trigger(world, p, 'borrowed_time', 60)) {
      p.hp = p.stats.maxHp;
      p.invulnUntil = world.time + 4;
      world.fx.push({ k: 'ring', x: p.x, y: p.y, r: 200, o: p.id });
    } else knockDown(world, p);
    return;
  }
  if (amount <= 0) return;
  if (trigger(world, p, 'rescue_flare', 8)) {
    world.fx.push({ k: 'boom', x: p.x, y: p.y, r: 220, o: p.id });
    forEachInCircle(world, p.x, p.y, 220, (i) => hurtEnemy(world, i, 120, p, 'extra'));
  }
  if (wasAbove && p.hp < half && trigger(world, p, 'cold_snap', 25)) {
    world.fx.push({ k: 'ring', x: p.x, y: p.y, r: 300, o: p.id });
    forEachInCircle(world, p.x, p.y, 300, (i) => stunEnemy(world, i, 2));
  }
}

/** Shoves a hero, less for Steel toes, and never into a prop. */
export function knockBack(world: World, p: Player, dx: number, dy: number) {
  const k = Math.max(0, 1 - p.stats.knockResist);
  slideMove(world.map, p.x, p.y, dx * k, dy * k, HERO_BODY, p);
}

/** Solo play has no downed state: the death stands and the run is lost. */
export function knockDown(world: World, p: Player) {
  p.hp = 0;
  p.shield = 0;
  p.dash = null;
  if (world.players.length === 1) {
    p.deaths++;
    p.life = { kind: 'dead', respawnIn: respawnSeconds(p.deaths) };
  } else {
    p.life = { kind: 'downed', timeLeft: DOWNED_SECONDS, revive: 0 };
  }
}

function standUp(world: World, p: Player) {
  p.life = { kind: 'alive' };
  p.hp = p.stats.maxHp * REVIVE_HP;
  p.invulnUntil = world.time + REVIVE_INVULN;
}

export function updateLife(world: World, p: Player, dt: number) {
  const life = p.life;
  if (life.kind === 'downed') {
    const helped = world.players.some((o) => o !== p && isAlive(o) && dist2(o.x, o.y, p.x, p.y) <= REVIVE_RADIUS ** 2);
    if (helped) {
      life.revive += dt; // the countdown holds while someone is helping
      if (life.revive >= REVIVE_SECONDS) standUp(world, p);
    } else {
      life.revive = Math.max(0, life.revive - dt);
      life.timeLeft -= dt;
      if (life.timeLeft <= 0) {
        p.deaths++;
        p.life = { kind: 'dead', respawnIn: respawnSeconds(p.deaths) };
      }
    }
  } else if (life.kind === 'dead') {
    life.respawnIn -= dt;
    const buddy = world.players.find(isAlive);
    if (life.respawnIn <= 0 && buddy) {
      p.x = buddy.x;
      p.y = buddy.y;
      p.trail = [];
      p.past = [];
      standUp(world, p);
    }
  }
}

const TRAIL_STEP = 30;
const TRAIL_POINTS = 13; // 360 units
const PAST_EVERY = 0.1;
export const PAST_SECONDS = 3;

export function movePlayer(world: World, p: Player, dt: number) {
  if (!isAlive(p)) return;
  if (!p.past.length || world.time - p.past[p.past.length - 1].t >= PAST_EVERY - 1e-9) {
    p.past.push({ t: world.time, x: p.x, y: p.y, hp: p.hp });
    while (p.past[0].t < world.time - PAST_SECONDS - 1e-9) p.past.shift();
  }
  if (p.queued & DODGE_BIT) {
    p.queued &= ~DODGE_BIT;
    startDodge(world, p);
  }
  if (p.dash) return; // sim/abilities.ts moves a dashing hero
  const len = Math.hypot(p.input.mx, p.input.my);
  if (len < 0.01) return;
  const nx = p.input.mx / len, ny = p.input.my / len;
  p.faceX = nx;
  p.faceY = ny;
  let speed = p.stats.moveSpeed;
  if (world.quest?.carrier === p.id) speed *= 0.85;
  if (world.zones.some((z) => z.speed && inStrip(z, p.x, p.y))) speed *= 1.25;
  const step = speed * Math.min(1, len) * dt;
  p.travel += step;
  slideMove(world.map, p.x, p.y, nx * step, ny * step, HERO_BODY, p);
  const last = p.trail[p.trail.length - 1];
  if (!last || dist2(last.x, last.y, p.x, p.y) >= TRAIL_STEP ** 2) {
    p.trail.push({ x: p.x, y: p.y });
    if (p.trail.length > TRAIL_POINTS) p.trail.shift();
  }
}

/** The dodge is a short dash that strikes nothing. Damage passes through for a moment longer. */
function startDodge(world: World, p: Player) {
  if (p.dash || world.time < p.dodgeReadyAt) return;
  const len = Math.hypot(p.input.mx, p.input.my);
  if (len >= 0.01) {
    p.faceX = p.input.mx / len;
    p.faceY = p.input.my / len;
  }
  p.dash = {
    path: [{ x: p.x + p.faceX * DODGE.distance, y: p.y + p.faceY * DODGE.distance }],
    legSeconds: DODGE.seconds, left: DODGE.seconds, halfWidth: 0, damage: 0, hit: new Set(), dodge: true,
  };
  p.invulnUntil = Math.max(p.invulnUntil, world.time + DODGE.invuln);
  p.dodgeReadyAt = world.time + DODGE.cooldown;
}

/** Is a point inside a zone that is a strip: from x,y along `a` for `len`, half width r. */
export function inStrip(z: { x: number; y: number; r: number; a?: number; len?: number }, x: number, y: number, pad = 0) {
  const c = Math.cos(z.a ?? 0), s = Math.sin(z.a ?? 0);
  const along = (x - z.x) * c + (y - z.y) * s, side = -(x - z.x) * s + (y - z.y) * c;
  return along >= -pad && along <= (z.len ?? 0) + pad && Math.abs(side) <= z.r + pad;
}
