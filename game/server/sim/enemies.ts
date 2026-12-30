// Zombie behaviour: spawning one, hurting one, killing one, and moving them all.
import { ENEMY_TYPES, type EnemyTypeId, type WeaponId } from '../../shared/types';
import { CARD_RULES } from '../../shared/data/design';
import { BURST, CONTACT_COOLDOWN, ENEMIES, RUSH, SLAM, SPIT, type EnemyAi } from '../../shared/data/enemies';
import { VIEW_HALF_H, VIEW_HALF_W, MAP_SIZE, blocked } from '../../shared/data/map';
import { BOSS } from '../../shared/data/boss';
import { DIFFICULTY, FULL_RUN_SECONDS, damageGrowth, hpGrowth } from '../../shared/data/rules';
import { circleType } from '../../shared/protocol';
import { onNestDestroyed } from './boss';
import { addTelegraph, addZone, later } from './effects';
import { ROLE } from './enemyPool';
import { angleDiff, collide, dist2, slideMove } from './geometry';
import { clearLine } from './nav';
import { damageBonus, onKillBuild, onRobotHit, onWeaponHit } from './builds';
import { progress } from './evolution';
import { dropBruteLoot } from './loot';
import { dropPodLoot, dropXp } from './pickups';
import { damagePlayer, has, hasSet, isAlive, type Player } from './players';
import { transition } from './state';
import { tableSeconds } from './timeline';
import type { World } from './world';

export const typeIndex = (t: EnemyTypeId) => ENEMY_TYPES.indexOf(t);
export const typeOf = (world: World, i: number): EnemyTypeId => ENEMY_TYPES[world.enemies.type[i]];
export const defOf = (world: World, i: number) => ENEMIES[ENEMY_TYPES[world.enemies.type[i]]];

/** Largest radius of anything kept in the spatial hash. The boss is checked on its own. */
const HASH_RADIUS = 70;
const BOSS_TYPE = typeIndex('hive_mother');
const CONTACT_REACH = 40; // player body, added to the enemy radius
/** Zombies walk closer to walls than they are drawn, so no doorway traps a big one. */
const WALL_BODY = 22;

/** Run minutes on the full-run clock, which drive HP and damage growth. */
/**
 * Zombies grow with the minutes actually played, not with the squeezed timetable. A five minute
 * team reaches the level a full run has at five minutes, so it meets five minute zombies.
 */
export const runMinutes = (world: World) => world.time / 60;

export function spawnEnemy(world: World, type: EnemyTypeId, x: number, y: number): number {
  const def = ENEMIES[type];
  let hp = def.hp * (type === 'pod' ? 1 : DIFFICULTY[world.difficulty].hp);
  if (type === 'hive_mother' || type === 'nest') hp *= BOSS.scale[world.playerCount - 1];
  if (type === 'hive_mother' && world.bossAt >= FULL_RUN_SECONDS) hp *= BOSS.fullRunHp;
  else if (def.ai !== 'static') hp = Math.round(hp * hpGrowth(runMinutes(world)) * (type === 'hive_mother' ? BOSS.testRunHp : 1));
  const i = world.enemies.spawn(typeIndex(type), world.newId(), x, y, hp);
  if (i >= 0 && type === 'runner') world.enemies.attackCd[i] = RUSH.every * (0.4 + world.rng() * 0.6);
  return i;
}

/** A point just outside the view of `p`, on the map and not inside a prop. */
export function ringPoint(world: World, p: { x: number; y: number }, angle: number) {
  const hw = VIEW_HALF_W + 80, hh = VIEW_HALF_H + 80;
  let x = p.x, y = p.y;
  for (let attempt = 0; attempt < 24; attempt++) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const k = Math.min(hw / Math.max(1e-6, Math.abs(c)), hh / Math.max(1e-6, Math.abs(s)));
    x = Math.min(MAP_SIZE - 40, Math.max(40, p.x + c * k));
    y = Math.min(MAP_SIZE - 40, Math.max(40, p.y + s * k));
    const offScreen = Math.abs(x - p.x) >= VIEW_HALF_W || Math.abs(y - p.y) >= VIEW_HALF_H;
    if (offScreen && !blocked(world.map, x, y, 40)) return { x, y };
    angle = world.rng() * Math.PI * 2;
  }
  const out = { x, y };
  collide(world.map, x, y, 40, out);
  return out;
}

const scratch: number[][] = [];
let depth = 0;

/** Calls `fn` for every live enemy whose body touches the circle. Safe to nest. */
export function forEachInCircle(world: World, x: number, y: number, r: number, fn: (i: number) => void) {
  const pool = world.enemies;
  const out = (scratch[depth] ??= []);
  out.length = 0;
  depth++;
  world.hash.query(x, y, r + HASH_RADIUS, out);
  const boss = world.boss;
  if (boss && pool.type[boss.idx] === BOSS_TYPE) out.push(boss.idx);
  for (let k = 0; k < out.length; k++) {
    const i = out[k];
    if (!pool.alive[i]) continue;
    const reach = r + ENEMIES[ENEMY_TYPES[pool.type[i]]].radius;
    if (dist2(x, y, pool.x[i], pool.y[i]) <= reach * reach) fn(i);
  }
  depth--;
}

/** Nearest live targets within `range`, closest first. Supply pods are never targeted. */
export function nearestEnemies(world: World, x: number, y: number, range: number, n: number): number[] {
  const pool = world.enemies;
  const found: [number, number][] = [];
  forEachInCircle(world, x, y, range, (i) => {
    if (typeOf(world, i) !== 'pod') found.push([dist2(x, y, pool.x[i], pool.y[i]), i]);
  });
  found.sort((a, b) => a[0] - b[0]);
  return found.slice(0, n).map((f) => f[1]);
}

/** The live enemy in range that scores highest, or -1. */
export function bestEnemy(world: World, x: number, y: number, range: number, score: (i: number) => number): number {
  let best = -1, most = -Infinity;
  forEachInCircle(world, x, y, range, (i) => {
    if (typeOf(world, i) === 'pod') return;
    const v = score(i);
    if (v > most) { most = v; best = i; }
  });
  return best;
}

/** Zombies whose body touches a cone of `arc` radians around `a`. */
export function forEachInCone(world: World, x: number, y: number, a: number, reach: number, arc: number, fn: (i: number) => void) {
  const pool = world.enemies;
  forEachInCircle(world, x, y, reach, (i) => {
    if (arc < Math.PI * 2 - 0.01) {
      const dx = pool.x[i] - x, dy = pool.y[i] - y;
      const slack = Math.atan2(defOf(world, i).radius, Math.hypot(dx, dy));
      if (angleDiff(Math.atan2(dy, dx), a) > arc / 2 + slack) return;
    }
    fn(i);
  });
}

/** Zombies whose body touches a strip from x,y toward `a`. `fn` also gets how far along it each one is. */
export function forEachInLane(
  world: World, x: number, y: number, a: number, len: number, width: number, fn: (i: number, along: number) => void,
) {
  const pool = world.enemies;
  const c = Math.cos(a), s = Math.sin(a);
  forEachInCircle(world, x + (c * len) / 2, y + (s * len) / 2, len / 2 + width / 2, (i) => {
    const r = defOf(world, i).radius;
    const dx = pool.x[i] - x, dy = pool.y[i] - y;
    const along = dx * c + dy * s;
    if (along >= -r && along <= len + r && Math.abs(dy * c - dx * s) <= width / 2 + r) fn(i, along);
  });
}

const isSturdy = (ai: EnemyAi) => ai === 'static' || ai === 'boss';
export const isElite = (world: World, i: number) => {
  const ai = defOf(world, i).ai;
  return ai === 'slammer' || ai === 'boss';
};
/** Zombies that can be shoved, dragged and taunted. */
export const isOrdinary = (world: World, i: number) => {
  const ai = defOf(world, i).ai;
  return ai === 'chase' || ai === 'ranged' || ai === 'exploder';
};

/** Deep cold: an enemy its holder slows or stuns takes more from everyone until it wears off. */
const chilled = (world: World, i: number, by: Player | null, until: number) => {
  if (by && hasSet(by, 'deep_cold')) world.enemies.chillUntil[i] = Math.max(world.enemies.chillUntil[i], until);
};

export function stunEnemy(world: World, i: number, seconds: number, by: Player | null = null) {
  if (isSturdy(defOf(world, i).ai)) return;
  world.enemies.stunUntil[i] = Math.max(world.enemies.stunUntil[i], world.time + seconds);
  world.enemies.rush[i] = 0;
  chilled(world, i, by, world.time + seconds);
  // Time thief: every stun cuts the cooldowns a little, up to 2 s for each cast.
  if (by && hasSet(by, 'time_thief') && (by.counters.thief ?? 0) < 20) {
    by.counters.thief = (by.counters.thief ?? 0) + 1;
    for (let slot = 0; slot < by.cd.length; slot++) by.cd[slot] = Math.max(0, by.cd[slot] - 0.1);
  }
}

export function slowEnemy(world: World, i: number, by: number, seconds: number, bossBy = 0, from: Player | null = null) {
  const ai = defOf(world, i).ai;
  if (ai === 'static') return;
  const amount = ai === 'boss' ? bossBy : by;
  if (amount <= 0) return;
  world.enemies.slowBy[i] = amount;
  world.enemies.slowUntil[i] = world.time + seconds;
  chilled(world, i, from, world.time + seconds);
}

/** Push an ordinary zombie away from a point (toward it when negative). Returns true when a prop stopped it. */
export function pushEnemy(world: World, i: number, fromX: number, fromY: number, amount: number): boolean {
  if (!isOrdinary(world, i)) return false;
  const pool = world.enemies;
  const d = Math.hypot(pool.x[i] - fromX, pool.y[i] - fromY) || 1;
  const move = amount < 0 ? Math.max(amount, -d) : amount;
  const dx = ((pool.x[i] - fromX) / d) * move, dy = ((pool.y[i] - fromY) / d) * move;
  return slide(world, i, dx, dy);
}

/** Moves a zombie by an offset in short steps, stopping at the first prop. */
export function slide(world: World, i: number, dx: number, dy: number): boolean {
  const pool = world.enemies;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 30));
  const at = { x: pool.x[i], y: pool.y[i] };
  let hit = false;
  for (let k = 0; k < steps && !hit; k++) hit = collide(world.map, at.x + dx / steps, at.y + dy / steps, WALL_BODY, at);
  pool.x[i] = at.x;
  pool.y[i] = at.y;
  return hit;
}

/** 'weapon' and 'ability' hits can set off cards. 'extra' hits came from a card and cannot. */
export type Source = 'weapon' | 'ability' | 'extra';

/** What a hit came from, for the cards, sets and tasks that care. */
export interface HitInfo {
  slot?: number; // ability slot, 0 to 3
  weapon?: WeaponId; // the weapon that dealt it
  classWeapon?: boolean;
  robot?: boolean; // one of Tullo's robots
}

/** `base` is the weapon or ability number. The attacker's damage, cards and crit apply here. */
export function hurtEnemy(
  world: World, i: number, base: number, by: Player | null, source: Source = 'ability', crit = false, info: HitInfo = {},
) {
  const pool = world.enemies;
  if (!pool.alive[i]) return;
  let amount = base;
  if (world.time < pool.markUntil[i]) amount *= 1.15;
  if (world.time < pool.chillUntil[i]) amount *= 1.15;
  let critical = false;
  if (by) {
    if (info.classWeapon && hasSet(by, 'heavyweight')) amount += by.stats.maxHp * 0.02;
    let bonus = by.stats.damage * (world.time < by.damageUntil ? 1.2 : 1) * damageBonus(world, by, i, info);
    if (world.time < pool.calledUntil[i] && pool.calledBy[i] !== by.id) bonus *= 1 + CARD_RULES.called_target.damageFromAllies!;
    const elite = isElite(world, i);
    if (elite) bonus *= 1 + by.stats.eliteDamage;
    amount *= bonus;
    const certain = crit || (source === 'weapon' && world.time < by.deadeyeUntil);
    if (certain || world.rng() < by.stats.crit) {
      critical = true;
      amount *= by.stats.critMult;
      if (source !== 'extra' && has(by, 'blood_trail')) {
        pool.bleedDps[i] = world.time < pool.bleedUntil[i] ? Math.max(25, pool.bleedDps[i]) : 25;
        pool.bleedUntil[i] = world.time + 3;
        pool.bleedBy[i] = by.id;
      }
    }
    if (elite && source !== 'extra' && world.time >= pool.giantUntil[i] && has(by, 'giant_killer')) {
      pool.giantUntil[i] = world.time + 1;
      // The Hive Mother gives up less: at 2% a second this one card ended her fight inside a minute.
      amount += pool.maxHp[i] * (typeOf(world, i) === 'hive_mother' ? BOSS.giantShare : 0.02);
    }
    if (has(by, 'life_steal')) by.lifeBank += Math.min(amount, pool.hp[i]) * 0.02;
  }
  pool.hp[i] -= amount;
  pool.hitUntil[i] = world.time + 0.1;
  const x = pool.x[i], y = pool.y[i];
  if (pool.hp[i] <= 0) killEnemy(world, i, by, source, { ...info, crit: critical });
  if (!by) return;
  if (source !== 'extra' && has(by, 'called_target')) {
    pool.calledUntil[i] = world.time + CARD_RULES.called_target.seconds!;
    pool.calledBy[i] = by.id;
  }
  if (source === 'weapon') onWeaponHit(world, i, by);
  if (info.robot && source !== 'extra') onRobotHit(world, by, x, y);
}

function burst(world: World, x: number, y: number, fuse: number) {
  addTelegraph(world, {
    x, y, r: BURST.radius, t: fuse,
    fire: () => {
      world.fx.push({ k: 'boom', x, y, r: BURST.radius, o: 0, ct: circleType('warnEnemy') });
      hurtPlayersIn(world, x, y, BURST.radius, BURST.damage);
    },
  });
}

/** A hostile spell lands: spell multiplier and minute growth apply at impact. */
export function hurtPlayersIn(world: World, x: number, y: number, r: number, damage: number) {
  const amount = damage * DIFFICULTY[world.difficulty].spell * damageGrowth(runMinutes(world));
  for (const p of world.players) if (dist2(p.x, p.y, x, y) <= r * r) damagePlayer(world, p, amount);
}

interface Kill { crit: boolean; stunned: boolean; slowed: boolean; distance: number; robot: boolean; slot?: number }

/** Every kill a hero caused counts toward their evolution task, burns and card blasts included. */
function countKill(world: World, p: Player, kill: Kill) {
  if (kill.distance <= 200) progress(p, 'closeKills');
  if (kill.distance > 350) progress(p, 'farKills');
  if (kill.stunned || kill.slowed) progress(p, 'heldKills');
  if (kill.robot) progress(p, 'robotKills');
  if (world.time - p.lastDashAt <= 1.5) progress(p, 'dashKills');
}

/** What a player's kill sets off. */
function onKill(world: World, p: Player, x: number, y: number, kill: Kill) {
  p.kills++;
  onKillBuild(world, p, x, y, kill);
  if (has(p, 'kill_charge') && p.kills % CARD_RULES.kill_charge.every! === 0) p.cd[3] = Math.max(0, p.cd[3] - CARD_RULES.kill_charge.cutSeconds!);
  if (has(p, 'dash_cut_kills') && kill.slot === 1 && (p.counters.cuts ?? 0) < CARD_RULES.dash_cut_kills.capPerCast!) {
    p.counters.cuts = (p.counters.cuts ?? 0) + 1;
    p.cd[1] = Math.max(0, p.cd[1] - CARD_RULES.dash_cut_kills.cutSeconds!);
  }
  if (has(p, 'hot_barrel') && p.kills % 10 === 0) p.hotUntil = world.time + 4;
  // Deferred so one kill cannot recurse through another.
  if (has(p, 'shrapnel') && p.kills % 5 === 0) {
    later(world, 0, () => {
      for (const j of nearestEnemies(world, x, y, 300, 5)) {
        world.fx.push({ k: 'chain', pts: [Math.round(x), Math.round(y), Math.round(world.enemies.x[j]), Math.round(world.enemies.y[j])], o: p.id });
        hurtEnemy(world, j, 50, p, 'extra');
      }
    });
  }
  if (has(p, 'chain_reaction')) {
    later(world, 0, () => {
      world.fx.push({ k: 'boom', x, y, r: 250, o: p.id, ct: circleType('damage') });
      forEachInCircle(world, x, y, 250, (j) => hurtEnemy(world, j, 350, p, 'extra'));
    });
  }
}

export function killEnemy(
  world: World, i: number, by: Player | null = null, source: Source = 'ability', info: HitInfo & { crit?: boolean } = {},
) {
  const pool = world.enemies;
  if (!pool.alive[i]) return;
  const type = typeOf(world, i);
  const def = ENEMIES[type];
  const x = pool.x[i], y = pool.y[i];
  const summoned = (pool.role[i] & ROLE.summon) !== 0;
  const root = (pool.role[i] & ROLE.root) !== 0;
  const kill: Kill | null = by && def.counts ? {
    crit: !!info.crit, robot: !!info.robot, slot: info.slot, distance: Math.hypot(by.x - x, by.y - y),
    stunned: pool.stunUntil[i] > world.time, slowed: pool.slowUntil[i] > world.time,
  } : null;
  pool.hp[i] = 0;
  pool.release(i);
  if (def.counts) world.team.kills++;
  if (pool.orb[i] > 0) dropXp(world, x, y, pool.orb[i]);
  if (def.ai === 'exploder' && pool.swell[i] < 0) burst(world, x, y, BURST.swell);
  if (type === 'brute' && !summoned) dropBruteLoot(world, x, y);
  else if (type === 'pod') dropPodLoot(world, x, y);
  else if (type === 'nest' && !root) onNestDestroyed(world);
  else if (type === 'hive_mother') world.state = transition(world.state, { type: 'bossDied' });
  if (by && kill) {
    countKill(world, by, kill);
    if (source !== 'extra') onKill(world, by, x, y, kill);
  }
}

function spit(world: World, x: number, y: number) {
  addTelegraph(world, {
    x, y, r: SPIT.radius, t: SPIT.warn, shot: true,
    fire: () => {
      hurtPlayersIn(world, x, y, SPIT.radius, SPIT.damage);
      addZone(world, 'acid', {
        owner: 0, x, y, r: SPIT.radius, ttl: SPIT.puddle, every: 0.5,
        tick: (z) => hurtPlayersIn(world, z.x, z.y, z.r, SPIT.puddleDps * 0.5),
      });
    },
  });
}

function slam(world: World, x: number, y: number) {
  addTelegraph(world, {
    x, y, r: SLAM.radius, t: SLAM.warn,
    fire: () => {
      world.fx.push({ k: 'boom', x, y, r: SLAM.radius, o: 0, ct: circleType('warnEnemy') });
      hurtPlayersIn(world, x, y, SLAM.radius, SLAM.damage);
    },
  });
}

interface Aim { x: number; y: number; p: Player | null }
const aim: Aim = { x: 0, y: 0, p: null };

/** Who or what a zombie walks at. */
function pickTarget(world: World, i: number): boolean {
  const pool = world.enemies;
  const x = pool.x[i], y = pool.y[i];
  if (pool.role[i] & ROLE.siege) {
    const g = world.quest?.generator;
    if (g) { aim.x = g.x; aim.y = g.y; aim.p = null; return true; }
  }
  // A lure or a Hold the lock ring pulls the ordinary zombies.
  if (isOrdinary(world, i)) {
    for (const z of world.zones) {
      if (z.lure && dist2(x, y, z.x, z.y) <= z.lure * z.lure) {
        aim.x = z.x; aim.y = z.y; aim.p = null;
        return true;
      }
      if (!z.taunt || dist2(x, y, z.x, z.y) > z.r * z.r) continue;
      const tank = world.players.find((p) => p.id === z.taunt);
      if (tank && isAlive(tank)) { aim.x = tank.x; aim.y = tank.y; aim.p = tank; return true; }
    }
  }
  let best = world.players.find((p) => p.id === pool.chase[i] && isAlive(p)) ?? null;
  if (!best) {
    let bestD = Infinity;
    for (const p of world.players) {
      if (!isAlive(p)) continue;
      const d = dist2(x, y, p.x, p.y);
      if (d < bestD) { bestD = d; best = p; }
    }
  }
  if (!best) return false;
  aim.x = best.x; aim.y = best.y; aim.p = best;
  pool.target[i] = best.id;
  return true;
}

const spot = { x: 0, y: 0 };
const way = { x: 0, y: 0 };
const near: number[] = [];

/** A bleed or a burn. It is flat damage that sets nothing off. */
function damageOverTime(world: World, i: number, amount: number, byId: number) {
  const pool = world.enemies;
  if (!pool.alive[i]) return;
  pool.hp[i] -= amount;
  if (pool.hp[i] <= 0) killEnemy(world, i, world.players.find((p) => p.id === byId) ?? null, 'extra');
}

export function updateEnemies(world: World, dt: number) {
  const pool = world.enemies;
  const growth = damageGrowth(runMinutes(world));
  for (let i = 0; i < pool.high; i++) {
    if (!pool.alive[i]) continue;
    const def = defOf(world, i);
    if (world.time < pool.bleedUntil[i]) damageOverTime(world, i, pool.bleedDps[i] * dt, pool.bleedBy[i]);
    if (world.time < pool.burnUntil[i]) damageOverTime(world, i, pool.burnDps[i] * dt, pool.burnBy[i]);
    if (!pool.alive[i]) continue;
    if (isSturdy(def.ai)) continue; // boss.ts drives the boss and its nests
    if (pool.stunUntil[i] > world.time) continue;
    pool.attackCd[i] -= dt;
    pool.contactCd[i] -= dt;

    if (pool.swell[i] >= 0) {
      pool.swell[i] -= dt;
      if (pool.swell[i] <= 0) {
        pool.swell[i] = 0; // the fuse telegraph already exists
        killEnemy(world, i);
      }
      continue;
    }

    if (!pickTarget(world, i)) continue;
    let x = pool.x[i], y = pool.y[i];
    const dx = aim.x - x, dy = aim.y - y;
    const d = Math.hypot(dx, dy) || 1;

    // Far behind the team: come back in from the edge of the screen.
    if (d > 2400 && aim.p && !pool.role[i]) {
      const at = ringPoint(world, aim.p, world.rng() * Math.PI * 2);
      pool.x[i] = at.x;
      pool.y[i] = at.y;
      continue;
    }
    // Looking for a straight way costs a walk along the line, so it is done a few ticks apart.
    if ((i + world.tick) % 6 === 0) pool.seen[i] = clearLine(world.map, x, y, aim.x, aim.y) ? 1 : 0;
    const seen = pool.seen[i] === 1;

    let walk = true;
    if (pool.windup[i] > 0) {
      pool.windup[i] -= dt;
      walk = false;
      if (pool.windup[i] <= 0 && def.ai === 'chase') pool.rush[i] = RUSH.seconds;
    } else if (pool.rush[i] > 0) {
      pool.rush[i] -= dt;
      walk = false;
      x += Math.cos(pool.rushA[i]) * RUSH.speed * dt;
      y += Math.sin(pool.rushA[i]) * RUSH.speed * dt;
    } else if (def.ai === 'ranged' && d <= SPIT.range && aim.p && seen) {
      walk = false;
      if (pool.attackCd[i] <= 0) {
        pool.attackCd[i] = SPIT.cooldown;
        spit(world, aim.x, aim.y);
      }
    } else if (def.ai === 'slammer' && d <= SLAM.range && pool.attackCd[i] <= 0 && aim.p) {
      pool.attackCd[i] = SLAM.cooldown;
      pool.windup[i] = SLAM.warn;
      walk = false;
      slam(world, x, y);
    } else if (def.ai === 'exploder' && aim.p && d <= def.radius + BURST.trigger + CONTACT_REACH) {
      pool.swell[i] = BURST.swell;
      burst(world, x, y, BURST.swell);
      continue;
    } else if (typeOf(world, i) === 'runner' && aim.p && seen && pool.attackCd[i] <= 0 && d <= RUSH.within && d > 120) {
      pool.attackCd[i] = RUSH.every;
      pool.windup[i] = RUSH.crouch;
      pool.rushA[i] = Math.atan2(dy, dx);
      walk = false;
      addTelegraph(world, { x, y, r: def.radius, len: RUSH.speed * RUSH.seconds, a: pool.rushA[i], t: RUSH.crouch });
    }

    const reach = aim.p ? def.radius + CONTACT_REACH * 0.6 : def.radius + 40;
    if (walk && d > reach) {
      const slow = pool.slowUntil[i] > world.time ? 1 - pool.slowBy[i] : 1;
      const speed = (pool.role[i] & ROLE.hunted ? 220 : def.speed) * slow;
      const step = Math.min(speed * dt, d);
      const field = seen ? null : aim.p ? world.fields.get(aim.p.id) : world.quest?.field;
      if (field?.step(x, y, way)) {
        x += way.x * step;
        y += way.y * step;
      } else {
        x += (dx / d) * step;
        y += (dy / d) * step;
      }
    }

    // Keep the crowd from stacking into one point. Half the pool each tick is enough.
    if (((i + world.tick) & 1) === 0) {
      near.length = 0;
      world.hash.query(x, y, def.radius, near);
      let checked = 0;
      for (let k = 0; k < near.length && checked < 8; k++) {
        const j = near[k];
        if (j === i || !pool.alive[j]) continue;
        const ox = x - pool.x[j], oy = y - pool.y[j];
        const min = (def.radius + defOf(world, j).radius) * 0.85;
        const od2 = ox * ox + oy * oy;
        if (od2 >= min * min) continue;
        checked++;
        const od = Math.sqrt(od2);
        const push = (min - od) * 0.3;
        x += od > 0.01 ? (ox / od) * push : (i & 1 ? push : -push);
        y += od > 0.01 ? (oy / od) * push : (i & 2 ? push : -push);
      }
    }

    const body = Math.min(def.radius * 0.6, WALL_BODY);
    if (slideMove(world.map, pool.x[i], pool.y[i], x - pool.x[i], y - pool.y[i], body, spot)) pool.seen[i] = 0;
    pool.x[i] = spot.x;
    pool.y[i] = spot.y;

    if (def.contact > 0 && pool.contactCd[i] <= 0 && aim.p && !(pool.role[i] & ROLE.siege)
      && dist2(spot.x, spot.y, aim.p.x, aim.p.y) <= (def.radius + CONTACT_REACH) ** 2) {
      pool.contactCd[i] = CONTACT_COOLDOWN;
      damagePlayer(world, aim.p, def.contact * DIFFICULTY[world.difficulty].attack * growth, { enemy: i, contact: true });
    }
  }
}
