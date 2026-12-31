// The Hive Mother: nests, charge, barrage, claw sweep, spore wall, phase 2, enrage and wipe.
import { BOSS } from '../../shared/data/boss';
import { MAP_SIZE } from '../../shared/data/map';
import { ENEMIES } from '../../shared/data/enemies';
import { DIFFICULTY, ENEMY_SOFT_CAP } from '../../shared/data/rules';
import { circleType } from '../../shared/protocol';
import { addTelegraph, addZone, type Telegraph } from './effects';
import { spawnEnemy, typeIndex, typeOf } from './enemies';
import { ROLE } from './enemyPool';
import { angleDiff, collide, dist2 } from './geometry';
import { isKept } from './pickups';
import { damagePlayer, inStrip, isAlive, knockBack, knockDown, type Player } from './players';
import { transition } from './state';
import { runTime } from './timeline';
import type { World } from './world';

export type BossMode =
  | { k: 'walk' }
  | { k: 'mark'; target: number; left: number; lane: Telegraph }
  | { k: 'charge'; dx: number; dy: number; left: number; hit: Set<number> };

export interface BossState {
  idx: number; // slot in the enemy pool
  arena: { x: number; y: number };
  age: number; // seconds since it arrived
  nestIn: number;
  chargeIn: number;
  barrageIn: number;
  sweepIn: number;
  wallIn: number;
  freeAt: number; // age at which the next warning may start
  stun: number;
  phase2: boolean;
  enraged: boolean;
  enrageAfter: number; // seconds of this run
  enrageDuration: number;
  mode: BossMode;
}

const AIM_LOCK = 0.5; // the charge lane stops tracking this long before the charge
const BODY = 30; // a hero's body, for hit tests

export function spawnBoss(world: World) {
  const { x, y } = world.map.bossArena;
  const idx = spawnEnemy(world, 'hive_mother', x, y - 150);
  if (idx < 0) throw new Error('no free enemy slot for the boss');
  world.boss = {
    idx, arena: { x, y }, age: 0,
    nestIn: BOSS.nestEvery, chargeIn: BOSS.chargeEvery, barrageIn: BOSS.barrageEvery, sweepIn: BOSS.sweepEvery, wallIn: BOSS.wallEvery,
    freeAt: 0, stun: 0, phase2: false, enraged: false,
    enrageAfter: Math.min(runTime(world.bossAt, BOSS.enrageAfter), BOSS.enrageCap),
    enrageDuration: runTime(world.bossAt, BOSS.enrageDuration),
    mode: { k: 'walk' },
  };
  // The team is pulled into the arena with her.
  for (const [n, p] of world.players.entries()) {
    collide(world.map, x + (n - (world.players.length - 1) / 2) * 140, y + 420, BODY, p);
    p.trail = [];
    p.past = [];
    p.dash = null;
    p.dashFrom = null;
  }
  // Access cards and item drops left behind come along.
  const buddy = world.players.find(isAlive);
  if (buddy) for (const item of world.pickups) if (isKept(item.kind)) item.to = buddy.id;
  world.pickQueue.push('boss');
}

/** Seconds until enrage, or until the wipe nova once enraged. */
export const enrageCountdown = (b: BossState) =>
  Math.max(0, (b.enraged ? b.enrageAfter + b.enrageDuration : b.enrageAfter) - b.age);

const damageFor = (world: World, b: BossState, base: number) =>
  base * (b.enraged ? BOSS.enrageMultiplier : 1) * DIFFICULTY[world.difficulty].spell;

export function onNestDestroyed(world: World) {
  const b = world.boss;
  if (!b) return;
  const pool = world.enemies;
  if (!pool.alive[b.idx]) return;
  b.stun = BOSS.nestStun;
  cancelMove(world, b);
  pool.hp[b.idx] -= pool.maxHp[b.idx] * BOSS.nestDamageFrac;
  if (pool.hp[b.idx] <= 0) {
    pool.release(b.idx);
    world.team.kills++;
    world.state = transition(world.state, { type: 'bossDied' });
  }
}

function cancelMove(world: World, b: BossState) {
  if (b.mode.k === 'mark') {
    const lane = b.mode.lane;
    world.telegraphs = world.telegraphs.filter((t) => t !== lane);
  }
  b.mode = { k: 'walk' };
}

function summon(world: World, type: 'runner' | 'brute', x: number, y: number) {
  const at = { x, y };
  collide(world.map, x, y, 30, at);
  const i = spawnEnemy(world, type, at.x, at.y);
  if (i >= 0) world.enemies.role[i] = ROLE.summon;
}

/** Two nests on opposite sides of the arena. */
function plantNests(world: World, b: BossState) {
  const nests = typeIndex('nest');
  const pool = world.enemies;
  let standing = 0;
  for (let i = 0; i < pool.high; i++) if (pool.alive[i] && pool.type[i] === nests) standing++;
  const a = world.rng() * Math.PI * 2;
  for (let n = 0; n < 2 && standing + n < BOSS.nestCap; n++) {
    const at = { x: 0, y: 0 };
    const side = a + n * Math.PI;
    collide(world.map, b.arena.x + Math.cos(side) * BOSS.nestOffset, b.arena.y + Math.sin(side) * BOSS.nestOffset, 80, at);
    const i = spawnEnemy(world, 'nest', at.x, at.y);
    if (i >= 0) pool.attackCd[i] = BOSS.nestPulseEvery;
  }
}

function pulseNests(world: World, dt: number) {
  const pool = world.enemies;
  const end = pool.high;
  for (let i = 0; i < end; i++) {
    if (!pool.alive[i] || typeOf(world, i) !== 'nest') continue;
    pool.attackCd[i] -= dt;
    if (pool.attackCd[i] > 0) continue;
    pool.attackCd[i] = BOSS.nestPulseEvery;
    for (let k = 0; k < BOSS.nestPulseSize && pool.count < ENEMY_SOFT_CAP; k++) {
      const a = (k / BOSS.nestPulseSize) * Math.PI * 2;
      summon(world, 'runner', pool.x[i] + Math.cos(a) * 90, pool.y[i] + Math.sin(a) * 90);
    }
  }
}

/** Marks circles. The first on each player is aimed at them, the rest box them in. */
function barrage(world: World, b: BossState, players: Player[]) {
  const count = Math.min(BOSS.barrageMax, BOSS.barrageMin + world.playerCount + Math.floor(b.age / BOSS.barrageGrowEvery));
  for (let k = 0; k < count; k++) {
    const p = players[k % players.length];
    const spread = k < players.length ? 0 : 130 + world.rng() * 340;
    const a = world.rng() * Math.PI * 2;
    const x = p.x + Math.cos(a) * spread, y = p.y + Math.sin(a) * spread;
    addTelegraph(world, {
      x, y, r: BOSS.barrageRadius, t: BOSS.barrageWarn, ct: circleType('warnBoss'),
      fire: () => {
        world.fx.push({ k: 'boom', x, y, r: BOSS.barrageRadius, o: 0, ct: circleType('warnBoss') });
        for (const o of world.players) {
          if (dist2(o.x, o.y, x, y) <= BOSS.barrageRadius ** 2) damagePlayer(world, o, damageFor(world, b, BOSS.barrageDamage));
        }
      },
    });
  }
  return BOSS.barrageWarn;
}

/** A cone in front of her. At half health she swings again the other way. */
function sweepClaw(world: World, b: BossState, players: Player[]) {
  const target = players[Math.floor(world.rng() * players.length)];
  const { x, y } = world.enemies;
  const arc = BOSS.sweepArc;
  const swipe = (a: number, again: boolean) => {
    const bx = x[b.idx], by = y[b.idx];
    addTelegraph(world, {
      x: bx, y: by, r: BOSS.sweepRange, a, arc, t: BOSS.sweepWarn, ct: circleType('warnBoss'),
      fire: () => {
        world.fx.push({ k: 'cone', x: bx, y: by, r: BOSS.sweepRange, a, arc, o: 0, ct: circleType('warnBoss') });
        for (const o of world.players) {
          if (dist2(o.x, o.y, bx, by) > (BOSS.sweepRange + BODY) ** 2) continue;
          if (angleDiff(Math.atan2(o.y - by, o.x - bx), a) <= arc / 2) damagePlayer(world, o, damageFor(world, b, BOSS.sweepDamage));
        }
        if (again) swipe(a + Math.PI, false);
      },
    });
  };
  swipe(Math.atan2(target.y - y[b.idx], target.x - x[b.idx]), b.phase2);
  return BOSS.sweepWarn * (b.phase2 ? 2 : 1);
}

/** A wall of spores crosses the arena. The gap in it is the only way through. */
function sporeWall(world: World, b: BossState) {
  const travel = Math.floor(world.rng() * 4) * (Math.PI / 2);
  const line = travel + Math.PI / 2;
  const reach = BOSS.leash;
  const start = {
    x: b.arena.x - Math.cos(travel) * reach - Math.cos(line) * reach,
    y: b.arena.y - Math.sin(travel) * reach - Math.sin(line) * reach,
  };
  const gap = reach + (world.rng() - 0.5) * 600;
  const shape = { a: line, len: reach * 2, gap };
  addTelegraph(world, {
    ...start, ...shape, r: BOSS.wallWidth / 2, t: BOSS.wallWarn, ct: circleType('warnBoss'),
    fire: () => {
      const crossed = new Set<number>();
      let last = world.time;
      addZone(world, 'wall', {
        owner: 0, ...start, ...shape, r: BOSS.wallWidth / 2, ttl: (reach * 2) / BOSS.wallSpeed, every: 0,
        tick: (z) => {
          const step = (world.time - last) * BOSS.wallSpeed;
          last = world.time;
          z.x += Math.cos(travel) * step;
          z.y += Math.sin(travel) * step;
          for (const o of world.players) {
            if (crossed.has(o.id) || !inStrip(z, o.x, o.y, BODY)) continue;
            const along = (o.x - z.x) * Math.cos(line) + (o.y - z.y) * Math.sin(line);
            if (Math.abs(along - gap) <= BOSS.wallGap / 2) continue;
            crossed.add(o.id);
            damagePlayer(world, o, damageFor(world, b, BOSS.wallDamage));
          }
        },
      });
    },
  });
  return BOSS.wallWarn;
}

function enterPhase2(world: World, b: BossState) {
  b.phase2 = true;
  b.wallIn = BOSS.wallEvery;
  b.barrageIn = Math.min(b.barrageIn, BOSS.barrageEveryPhase2);
  const { x, y } = world.enemies;
  const bx = x[b.idx], by = y[b.idx];
  for (let k = 0; k < BOSS.phase2Brutes; k++) summon(world, 'brute', bx + 220, by + 100 * k);
  const runners = BOSS.phase2Runners * world.playerCount;
  for (let k = 0; k < runners; k++) {
    const a = (k / runners) * Math.PI * 2;
    summon(world, 'runner', bx + Math.cos(a) * 320, by + Math.sin(a) * 320);
  }
}

/** Marks the farthest player and then runs them down. */
function charge(world: World, b: BossState, players: Player[]) {
  const { x, y } = world.enemies;
  let target = players[0];
  for (const p of players) {
    if (dist2(x[b.idx], y[b.idx], p.x, p.y) > dist2(x[b.idx], y[b.idx], target.x, target.y)) target = p;
  }
  const lane = addTelegraph(world, { x: x[b.idx], y: y[b.idx], r: BOSS.chargeWidth / 2, len: 1, t: BOSS.markTime, ct: circleType('warnBoss') });
  b.mode = { k: 'mark', target: target.id, left: BOSS.markTime, lane };
  aimLane(world, b, lane, target);
  return BOSS.markTime + lane.len / BOSS.chargeSpeed;
}

function aimLane(world: World, b: BossState, lane: Telegraph, target: Player) {
  const x = world.enemies.x[b.idx], y = world.enemies.y[b.idx];
  lane.x = x;
  lane.y = y;
  lane.a = Math.atan2(target.y - y, target.x - x);
  lane.len = Math.hypot(target.x - x, target.y - y) + BOSS.chargeOvershoot;
}

/** Heroes cannot leave the arena while she stands. A prop on the edge wins over the leash. */
export function leash(world: World, b: BossState, players: readonly { x: number; y: number }[]) {
  for (const p of players) {
    const dx = p.x - b.arena.x, dy = p.y - b.arena.y;
    const d = Math.hypot(dx, dy);
    if (d <= BOSS.leash) continue;
    p.x = b.arena.x + (dx / d) * BOSS.leash;
    p.y = b.arena.y + (dy / d) * BOSS.leash;
    collide(world.map, p.x, p.y, BODY, p);
  }
}

/** Starts the attack that has been waiting longest, one warning at a time. */
function nextAttack(world: World, b: BossState, players: Player[]) {
  if (b.age < b.freeAt) return;
  const due = [
    { left: b.chargeIn, run: () => { b.chargeIn = BOSS.chargeEvery; return charge(world, b, players); } },
    {
      left: b.barrageIn,
      run: () => { b.barrageIn = b.phase2 ? BOSS.barrageEveryPhase2 : BOSS.barrageEvery; return barrage(world, b, players); },
    },
    { left: b.sweepIn, run: () => { b.sweepIn = BOSS.sweepEvery; return sweepClaw(world, b, players); } },
    { left: b.phase2 ? b.wallIn : 1, run: () => { b.wallIn = BOSS.wallEvery; return sporeWall(world, b); } },
  ].filter((a) => a.left <= 0).sort((a, z) => a.left - z.left)[0];
  if (due) b.freeAt = b.age + due.run() + BOSS.recover;
}

export function updateBoss(world: World, dt: number) {
  const b = world.boss;
  const pool = world.enemies;
  if (!b || !pool.alive[b.idx]) return;
  const players = world.players.filter(isAlive);
  b.age += dt;
  leash(world, b, players);

  if (!b.enraged && b.age >= b.enrageAfter) b.enraged = true;
  if (b.age >= b.enrageAfter + b.enrageDuration) {
    world.fx.push({ k: 'nova' });
    for (const p of world.players) {
      if (isAlive(p)) knockDown(world, p);
    }
    world.state = transition(world.state, { type: 'enrageNova' });
    return;
  }

  pulseNests(world, dt);
  if (players.length === 0) return;

  b.nestIn -= dt;
  if (b.nestIn <= 0) {
    b.nestIn = BOSS.nestEvery;
    plantNests(world, b);
  }
  if (!b.phase2 && pool.hp[b.idx] <= pool.maxHp[b.idx] * BOSS.phase2At) enterPhase2(world, b);

  if (b.stun > 0) {
    b.stun -= dt;
    return;
  }
  b.chargeIn -= dt;
  b.barrageIn -= dt;
  b.sweepIn -= dt;
  b.wallIn -= dt;

  const x = pool.x[b.idx], y = pool.y[b.idx];
  const mode = b.mode;
  if (mode.k === 'mark') {
    const target = players.find((p) => p.id === mode.target);
    mode.left -= dt;
    if (target && mode.left > AIM_LOCK) aimLane(world, b, mode.lane, target);
    if (mode.left <= 0) {
      const { a, len } = mode.lane;
      b.mode = { k: 'charge', dx: Math.cos(a), dy: Math.sin(a), left: len, hit: new Set() };
    }
    return;
  }
  if (mode.k === 'charge') {
    const step = Math.min(mode.left, BOSS.chargeSpeed * dt);
    const nx = Math.min(MAP_SIZE - 150, Math.max(150, x + mode.dx * step));
    const ny = Math.min(MAP_SIZE - 150, Math.max(150, y + mode.dy * step));
    pool.x[b.idx] = nx;
    pool.y[b.idx] = ny;
    for (const p of players) {
      if (mode.hit.has(p.id)) continue;
      // Distance from the player to the stretch covered this tick.
      const sx = nx - x, sy = ny - y;
      const t = Math.max(0, Math.min(1, ((p.x - x) * sx + (p.y - y) * sy) / (sx * sx + sy * sy || 1)));
      if (Math.hypot(p.x - (x + sx * t), p.y - (y + sy * t)) > BOSS.chargeWidth / 2 + BODY) continue;
      mode.hit.add(p.id);
      damagePlayer(world, p, damageFor(world, b, BOSS.chargeDamage));
      const side = (p.x - nx) * -mode.dy + (p.y - ny) * mode.dx >= 0 ? 1 : -1;
      knockBack(world, p, (mode.dx * 0.5 - mode.dy * side) * BOSS.knockback, (mode.dy * 0.5 + mode.dx * side) * BOSS.knockback);
    }
    mode.left -= step;
    if (mode.left <= 0 || step <= 0) b.mode = { k: 'walk' };
    return;
  }

  let best = players[0];
  for (const p of players) if (dist2(x, y, p.x, p.y) < dist2(x, y, best.x, best.y)) best = p;
  const d = Math.hypot(best.x - x, best.y - y) || 1;
  if (d > 160) {
    const slow = pool.slowUntil[b.idx] > world.time ? 1 - pool.slowBy[b.idx] : 1;
    const step = ENEMIES.hive_mother.speed * slow * dt;
    pool.x[b.idx] = x + ((best.x - x) / d) * step;
    pool.y[b.idx] = y + ((best.y - y) / d) * step;
  }
  pool.contactCd[b.idx] -= dt;
  if (pool.contactCd[b.idx] <= 0 && d <= 190) {
    pool.contactCd[b.idx] = 0.8;
    const amount = BOSS.contact * (b.enraged ? BOSS.enrageMultiplier : 1) * DIFFICULTY[world.difficulty].attack;
    damagePlayer(world, best, amount, { enemy: b.idx, contact: true });
  }
  nextAttack(world, b, players);
}
