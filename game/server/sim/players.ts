import { HEROES } from '../../shared/data/heroes';
import { HERO_BODY } from '../../shared/data/map';
import type { BoonId } from '../../shared/data/cards';
import { CARD_RULES, type SetId, type StatOp } from '../../shared/data/design';
import {
  DODGE, DOWNED_SECONDS, REVIVE_HP, REVIVE_INVULN, REVIVE_RADIUS, REVIVE_SECONDS, respawnSeconds, enemyDamageScale,
} from '../../shared/data/rules';
import { circleType } from '../../shared/protocol';
import { signatureOf } from '../../shared/data/weapons';
import { DODGE_BIT } from '../../shared/data/abilityBar';
import type { AimMode, BoonSlot, Choice, HeroId, ItemId, LifeState, PassiveSlot, Stats, WeaponId, WeaponSlot } from '../../shared/types';
import { activeSets, anyNear, dodgeCooldown, onDodge, robotsOf } from './builds';
import { progress } from './evolution';
import { collide, dist2, slideMove } from './geometry';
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
  slot?: number; // the ability that started it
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
  items: ItemId[];
  sets: Set<SetId>; // the item sets that are on, kept up to date by refreshStats
  bonus: StatOp[]; // from the shop and the map quest
  ranks: Record<string, number>; // shop upgrades bought, as the run started
  revives: number; // Second chance left
  rerolls: number; // pick rerolls left
  evo: number; // count toward the class weapon's evolution task
  counters: Record<string, number>; // every-nth cards and sets
  until: Record<string, number>; // timed buffs, by world time
  momentum: boolean; // the next weapon attack hits three times as hard
  crowd: number; // Crowd breaker's share, recounted a few times a second
  movingFor: number; // seconds of running without a stop
  stillFor: number; // seconds without a step
  qUses: number; // Q uses stored with Two Q charges
  qFilling: boolean; // cd[0] is refilling one of them
  wing: number; // seconds to the next volley of Drone wing
  lifeBank: number; // Life steal still to be paid out
  lastDashAt: number;
  shieldFrom: number; // player whose Q or E made the current shield, 0 = none
  away: boolean; // disconnected, the seat is held for a rejoin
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
    id, name, hero, x, y, faceX: 1, faceY: 0, aim: 0, aimDist: 300, aimMode: 'cursor', dodgeReadyAt: 0,
    hp: stats.maxHp, shield: 0, shieldUntil: 0, reflectUntil: 0, hasteUntil: 0, hasteBonus: 0,
    damageUntil: 0, hotUntil: 0, deadeyeUntil: 0,
    stats, weapons: [newWeapon(signatureOf(hero))], passives: [], boons: [],
    items: [], sets: new Set(), bonus: [], ranks: {}, revives: 0, rerolls: 0, evo: 0, counters: {}, until: {},
    momentum: false, crowd: 0, movingFor: 0, stillFor: 0, qUses: 0, qFilling: false, wing: 0, lifeBank: 0, lastDashAt: -10, shieldFrom: 0,
    away: false,
    slot: 0, cd: [0, 0, 0, 0], queued: 0, recent: [],
    kills: 0, volleys: 0, orbs: 0, ready: {}, travel: 0, dash: null, dashFrom: null, past: [], beacon: null,
    life: { kind: 'alive' }, invulnUntil: 0, deaths: 0, choices: null,
    input: { mx: 0, my: 0, ax: x, ay: y, am: 'cursor', k: 0 },
    trail: [],
  };
}

export const isAlive = (p: Player) => p.life.kind === 'alive';
export const bodyRadius = (p: Player) => HEROES[p.hero].stats.hitboxRadius;
export const has = (p: Player, id: BoonId) => p.boons.some((b) => b.id === id);
export const hasItem = (p: Player, id: ItemId) => p.items.includes(id);
export const hasSet = (p: Player, id: SetId) => p.sets.has(id);
export const rankOf = (p: Player, id: BoonId) => p.boons.find((b) => b.id === id)?.stacks ?? 0;
/** The value of a card rule that grows by rank, or `none` when the card is not held. */
export const byRank = (p: Player, id: BoonId, values: unknown, none: number) => (values as number[])[rankOf(p, id) - 1] ?? none;
/** How many heroes these count as in a quest circle: Circle keeper makes one count twice. */
export const circleCount = (inside: readonly Player[]) =>
  inside.reduce((n, p) => n + (has(p, 'circle_keeper') ? CARD_RULES.circle_keeper.questCircleCount! : 1), 0);

/** True, and starts the wait, when `key` is off cooldown. */
export function ready(world: World, p: Player, key: string, wait: number): boolean {
  if (world.time < (p.ready[key] ?? 0)) return false;
  p.ready[key] = world.time + wait;
  return true;
}

/** The same for a held card. */
export const trigger = (world: World, p: Player, id: BoonId, wait: number) => has(p, id) && ready(world, p, id, wait);

export function refreshStats(p: Player) {
  const before = p.stats.maxHp;
  p.sets = activeSets(p);
  p.stats = computeStats(p.hero, p.passives, { haste: p.hasteBonus }, p.boons, { items: p.items, bonus: p.bonus, sets: p.sets.size });
  if (p.stats.maxHp > before && isAlive(p)) p.hp += p.stats.maxHp - before;
  p.hp = Math.min(p.hp, p.stats.maxHp);
}

/** Shared healing passes a share of a heal on to allies near. A shared heal is not shared again. */
export function shareHeal(world: World, p: Player, amount: number, by: Player | null) {
  if (!has(p, 'shared_healing')) return;
  const { share, radius } = CARD_RULES.shared_healing;
  for (const o of world.players) {
    if (o !== p && dist2(o.x, o.y, p.x, p.y) <= radius! ** 2) heal(world, o, amount * share!, by, true);
  }
}

/** `by` is set for a heal from a hero's weapon or ability, which sets and tasks count. */
export function heal(world: World, p: Player, amount: number, by: Player | null = null, shared = false) {
  if (!isAlive(p)) return;
  const offered = amount * p.stats.healing;
  if (!shared) shareHeal(world, p, amount, by);
  if (has(p, 'overflow')) {
    // What does not fit in HP stays as a shield.
    const { cap, seconds } = CARD_RULES.overflow;
    const over = offered - (p.stats.maxHp - p.hp);
    if (over > 0 && p.shield < cap!) {
      p.shield = Math.min(cap!, p.shield + over);
      p.shieldUntil = Math.max(p.shieldUntil, world.time + seconds!);
      p.shieldFrom = 0;
    }
  }
  if (by) {
    if (hasSet(by, 'lifeline')) addShield(world, p, offered * 0.5, 5);
    if (hasSet(by, 'war_medic')) p.until.medic = world.time + 4;
  }
  if (p.hp >= p.stats.maxHp) return;
  const restored = Math.min(p.stats.maxHp - p.hp, offered);
  p.hp += restored;
  if (by) progress(by, 'healing', restored);
  world.fx.push({ k: 'heal', x: p.x, y: p.y, r: 60 });
}

/**
 * Shields do not add up, the larger one stays. `from` is the player whose Q or E made it.
 * `shared` is set for the half that Bodyguard passes on, so it cannot pass on again.
 */
export function addShield(world: World, p: Player, amount: number, seconds: number, from = 0, shared = false) {
  if (!isAlive(p)) return;
  const size = amount * p.stats.shieldPower;
  if (size >= p.shield) p.shieldFrom = from;
  p.shield = Math.max(p.shield, size);
  p.shieldUntil = Math.max(p.shield > size ? p.shieldUntil : 0, world.time + seconds);
  if (shared || !hasSet(p, 'bodyguard')) return;
  for (const o of world.players) {
    if (o !== p && dist2(o.x, o.y, p.x, p.y) <= 320 ** 2) addShield(world, o, amount * 0.5, seconds, from, true);
  }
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
  const armor = p.stats.armor + (has(p, 'last_stand') && p.hp < p.stats.maxHp * 0.35 ? 35 : 0)
    + (has(p, 'stand_ground') && p.stillFor >= CARD_RULES.stand_ground.afterSeconds! ? CARD_RULES.stand_ground.armor! : 0);
  let amount = damageAfterArmor(raw * enemyDamageScale(world.bossAt), armor) * (1 - reduction);
  if (anyNear(world, p.x, p.y, 300, (o) => hasSet(o, 'wall'))) amount *= 0.85;
  if (hasSet(p, 'handler')) amount *= 1 - Math.min(0.2, robotsOf(p) * 0.03);
  if (sideBySide(world, p)) amount *= CARD_RULES.side_by_side.damageTaken!;
  if (has(p, 'thick_skin')) amount = Math.min(amount, p.stats.maxHp * 0.35);
  const absorbed = Math.min(p.shield, amount);
  p.shield -= absorbed;
  amount -= absorbed;
  p.hp -= amount;
  const shielder = absorbed > 0 && p.shieldFrom ? world.players.find((o) => o.id === p.shieldFrom) : undefined;
  if (shielder) progress(shielder, 'blocked', absorbed);
  if (hit.enemy !== undefined) {
    const reflect = has(p, 'strong_brace') ? CARD_RULES.strong_brace.reflect! : 1;
    const back = (world.time < p.reflectUntil ? absorbed * reflect : 0) + (hit.contact ? p.stats.thorns : 0);
    if (back > 0) hurtEnemy(world, hit.enemy, back, p, 'extra');
  }
  if (hasSet(p, 'spikes') && ready(world, p, 'spikes', 1)) {
    world.fx.push({ k: 'ring', x: p.x, y: p.y, r: 220, o: p.id, ct: circleType('damage') });
    forEachInCircle(world, p.x, p.y, 220, (i) => hurtEnemy(world, i, 150, p, 'extra'));
  }
  if (p.hp <= 0) {
    if (trigger(world, p, 'borrowed_time', 60)) {
      p.hp = p.stats.maxHp;
      p.invulnUntil = world.time + 4;
      world.fx.push({ k: 'ring', x: p.x, y: p.y, r: 200, o: p.id, ct: circleType('shield') });
    } else if (saved(world, p)) {
      p.hp = 1;
      p.invulnUntil = world.time + 1;
      world.fx.push({ k: 'ring', x: p.x, y: p.y, r: 200, o: p.id, ct: circleType('shield') });
    } else knockDown(world, p);
    return;
  }
  if (amount <= 0) return;
  if (hasItem(p, 'adrenaline_shot') && p.hp < p.stats.maxHp * 0.35 && ready(world, p, 'adrenaline', 45)) {
    heal(world, p, p.stats.maxHp * 0.2);
  }
  if (trigger(world, p, 'rescue_flare', 8)) {
    world.fx.push({ k: 'boom', x: p.x, y: p.y, r: 220, o: p.id, ct: circleType('damage') });
    forEachInCircle(world, p.x, p.y, 220, (i) => hurtEnemy(world, i, 120, p, 'extra'));
  }
  if (wasAbove && p.hp < half && trigger(world, p, 'cold_snap', 25)) {
    world.fx.push({ k: 'ring', x: p.x, y: p.y, r: 300, o: p.id, ct: circleType('slow') });
    forEachInCircle(world, p.x, p.y, 300, (i) => stunEnemy(world, i, 2, p));
  }
}

/** Within reach of a holder, with somebody beside you, the holder included. Two do not add up. */
function sideBySide(world: World, p: Player) {
  const r = CARD_RULES.side_by_side.aura!;
  return anyNear(world, p.x, p.y, r, (o) => has(o, 'side_by_side') && (o !== p || anyNear(world, p.x, p.y, r, (m) => m !== p)));
}

/** Guardian: a holder within reach, the hero themself included, stops a killing blow. */
const saved = (world: World, p: Player) =>
  world.players.some((o) => isAlive(o) && hasSet(o, 'guardian') && dist2(o.x, o.y, p.x, p.y) <= 500 ** 2 && ready(world, o, 'guardian', 90));

/** Shoves a hero, less for Steel toes, and never into a prop. */
export function knockBack(world: World, p: Player, dx: number, dy: number) {
  const k = Math.max(0, 1 - p.stats.knockResist);
  slideMove(world.map, p.x, p.y, dx * k, dy * k, HERO_BODY, p);
}

const SELF_REVIVE = { after: 3, hp: 0.5, immunity: 4 };

/** Down, but getting up without help. The run is not lost while someone is. */
export const risingAlone = (p: Player) => p.life.kind === 'downed' && p.life.selfIn !== undefined;

/** Solo play has no downed state: the death stands and the run is lost. */
export function knockDown(world: World, p: Player) {
  p.hp = 0;
  p.shield = 0;
  p.dash = null;
  if (p.revives > 0) {
    // Second chance: they get up on their own, solo play included.
    p.revives--;
    p.life = { kind: 'downed', timeLeft: DOWNED_SECONDS, revive: 0, selfIn: SELF_REVIVE.after };
  } else if (world.players.length === 1) {
    p.deaths++;
    p.life = { kind: 'dead', respawnIn: respawnSeconds(p.deaths) };
  } else {
    p.life = { kind: 'downed', timeLeft: DOWNED_SECONDS, revive: 0 };
  }
}

function standUp(world: World, p: Player, share = REVIVE_HP, immunity = REVIVE_INVULN) {
  p.life = { kind: 'alive' };
  p.hp = p.stats.maxHp * share;
  p.invulnUntil = world.time + immunity;
}

/** Reviving an ally stuns what stands around them. */
function rescueBlast(world: World, by: Player, at: Player) {
  const { radius, stun } = CARD_RULES.rescue_blast;
  world.fx.push({ k: 'ring', x: at.x, y: at.y, r: radius!, o: by.id, ct: circleType('slow') });
  forEachInCircle(world, at.x, at.y, radius!, (i) => stunEnemy(world, i, stun!, by));
}

export function updateLife(world: World, p: Player, dt: number) {
  const life = p.life;
  if (life.kind === 'downed') {
    if (life.selfIn !== undefined && (life.selfIn -= dt) <= 1e-9) return standUp(world, p, SELF_REVIVE.hp, SELF_REVIVE.immunity);
    const helpers = world.players.filter((o) => o !== p && isAlive(o) && dist2(o.x, o.y, p.x, p.y) <= REVIVE_RADIUS ** 2);
    if (helpers.length) {
      const medic = helpers.some((o) => has(o, 'field_medic'));
      // The countdown holds while someone is helping. A field medic is done in 1.5 s.
      life.revive += medic ? (dt * REVIVE_SECONDS) / 1.5 : dt;
      if (life.revive >= REVIVE_SECONDS - 1e-9) {
        standUp(world, p, medic ? 0.8 : REVIVE_HP);
        for (const o of helpers) if (has(o, 'rescue_blast')) rescueBlast(world, o, p);
      }
    } else {
      life.revive = Math.max(0, life.revive - dt);
      if (life.selfIn === undefined) life.timeLeft -= dt;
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

/** How fast this hero walks right now. The client predicts with the same number. */
export function moveSpeedOf(world: World, p: Player) {
  let speed = p.stats.moveSpeed;
  if (world.quest?.carrier === p.id) speed *= 0.85;
  if (world.mapQuest?.cans.some((c) => c.carrier === p.id)) speed *= 0.85;
  if (world.zones.some((z) => z.speed && inStrip(z, p.x, p.y))) speed *= 1.25;
  if (world.time < (p.until.sprint ?? 0)) speed *= 1.15;
  if (has(p, 'avenger') && world.players.some((o) => o !== p && !isAlive(o))) speed *= CARD_RULES.avenger.moveSpeed!;
  return speed;
}

const TRAIL_STEP = 30;
const TRAIL_POINTS = 13; // 360 units
const PAST_EVERY = 0.1;
export const PAST_SECONDS = 3;

/** Moved less than this in a tick is standing: a wall pushed against, or no key held. */
const STEPPED = 0.01;

/**
 * Counts a tick as running or standing by how far the hero really got, which is what the
 * movement cards ask. Called once a tick: by the walk, or by the dash that steers them.
 */
export function tallyMotion(p: Player, moved: number, dt: number) {
  if (moved > STEPPED) { p.movingFor += dt; p.stillFor = 0; }
  else { p.stillFor += dt; p.movingFor = 0; }
}

export function movePlayer(world: World, p: Player, dt: number) {
  if (!isAlive(p)) { p.movingFor = p.stillFor = 0; return; }
  if (!p.past.length || world.time - p.past[p.past.length - 1].t >= PAST_EVERY - 1e-9) {
    p.past.push({ t: world.time, x: p.x, y: p.y, hp: p.hp });
    while (p.past[0].t < world.time - PAST_SECONDS - 1e-9) p.past.shift();
  }
  if (p.queued & DODGE_BIT) {
    p.queued &= ~DODGE_BIT;
    startDodge(world, p);
  }
  const len = Math.hypot(p.input.mx, p.input.my);
  if (p.dash) return; // sim/abilities.ts moves a dashing hero
  if (len < 0.01) return tallyMotion(p, 0, dt);
  const nx = p.input.mx / len, ny = p.input.my / len;
  p.faceX = nx;
  p.faceY = ny;
  const step = moveSpeedOf(world, p) * Math.min(1, len) * dt;
  // Out of any prop first, so that push is not counted as walking.
  collide(world.map, p.x, p.y, HERO_BODY, p);
  const fromX = p.x, fromY = p.y;
  slideMove(world.map, p.x, p.y, nx * step, ny * step, HERO_BODY, p, true);
  const moved = Math.min(step, Math.hypot(p.x - fromX, p.y - fromY));
  p.travel += moved;
  tallyMotion(p, moved, dt);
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
  p.dodgeReadyAt = world.time + dodgeCooldown(world, p);
  onDodge(world, p);
}

/** Is a point inside a zone that is a strip: from x,y along `a` for `len`, half width r. */
export function inStrip(z: { x: number; y: number; r: number; a?: number; len?: number }, x: number, y: number, pad = 0) {
  const c = Math.cos(z.a ?? 0), s = Math.sin(z.a ?? 0);
  const along = (x - z.x) * c + (y - z.y) * s, side = -(x - z.x) * s + (y - z.y) * c;
  return along >= -pad && along <= (z.len ?? 0) + pad && Math.abs(side) <= z.r + pad;
}
