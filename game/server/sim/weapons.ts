// One function per weapon kind. A weapon row says how hard, how often and how big.
import { WEAPONS, evolvedRow, signatureOf, usesProjectiles, type WeaponDef, type WeaponParams } from '../../shared/data/weapons';
import type { LevelRow } from '../../shared/data/heroes';
import type { WeaponId, WeaponKind } from '../../shared/types';
import { CARD_RULES } from '../../shared/data/design';
import { circleType } from '../../shared/protocol';
import { attackHits, auraRate, blastBonus, ignite } from './builds';
import { addZone, later, spawnProjectile, type Projectile } from './effects';
import {
  bestEnemy, forEachInCircle, forEachInCone, forEachInLane, hurtEnemy, nearestEnemies, pushEnemy, slowEnemy, stunEnemy,
  type HitInfo,
} from './enemies';
import { progress } from './evolution';
import { dist2 } from './geometry';
import { has, hasItem, hasSet, heal, isAlive, type Minion, type Player, type WeaponState } from './players';
import { cooldownFor } from './stats';
import type { World } from './world';

export interface Shot {
  world: World;
  p: Player;
  ws: WeaponState;
  def: WeaponDef;
  row: LevelRow;
  params: WeaponParams;
  area: number; // row area after stats
  count: number; // row count after stats
  signature: boolean;
}

interface Volley { hit: Set<number>; healed: boolean }
const newVolley = (): Volley => ({ hit: new Set(), healed: false });

/** A class weapon keeps its level when it evolves. A shared one has a single evolved row. */
export const rowOf = (def: WeaponDef, ws: { level: number; evolved: boolean }): LevelRow => {
  if (!ws.evolved || !def.evolution) return def.levels[ws.level - 1];
  return def.scale ? evolvedRow(def.levels[ws.level - 1], def.scale) : def.evolution;
};

/** A hit by one of the shot's own bodies, blades or blasts. */
const wound = (shot: Shot, i: number, amount: number, crit = false, info: HitInfo = {}) =>
  hurtEnemy(shot.world, i, amount, shot.p, 'weapon', crit, {
    weapon: shot.def.id, classWeapon: shot.signature, robot: shot.def.kind === 'crab', ...info,
  });

/** The nearest other enemy takes a share of a shot. A bounce sets nothing off. */
function ricochet(shot: Shot, from: number, damage: number, hit?: Set<number>) {
  const { world, p, def } = shot;
  const rule = CARD_RULES.ricochet;
  if (!has(p, 'ricochet') || !rule.weapons!.includes(def.id)) return;
  const { x, y, id } = world.enemies;
  const fx = x[from], fy = y[from];
  const skip = id[from];
  const next = nearestEnemies(world, fx, fy, rule.radius!, 8).find((i) => id[i] !== skip && !hit?.has(id[i]));
  if (next === undefined) return;
  hit?.add(id[next]);
  world.fx.push({ k: 'chain', pts: [Math.round(fx), Math.round(fy), Math.round(x[next]), Math.round(y[next])], o: p.id });
  hurtEnemy(world, next, damage * (rule.damage!), p, 'extra', false, { weapon: def.id, classWeapon: shot.signature });
}

/** Burning blasts: what a weapon blast catches keeps burning. */
function scorch(world: World, p: Player, weapon: WeaponId, i: number) {
  const rule = CARD_RULES.burning_blasts;
  if (world.enemies.alive[i] && has(p, 'burning_blasts') && rule.weapons!.includes(weapon)) ignite(world, i, p, rule.burnPerSecond!, rule.seconds!);
}

/** Where a shot is heading: the nearest zombie on auto-aim, the cursor otherwise. */
export function aimPoint(world: World, p: Player, range: number): { x: number; y: number } | null {
  if (p.aimMode !== 'manual') {
    const [i] = nearestEnemies(world, p.x, p.y, range, 1);
    return i === undefined ? null : { x: world.enemies.x[i], y: world.enemies.y[i] };
  }
  const d = Math.min(range, Math.max(60, p.aimDist));
  return { x: p.x + Math.cos(p.aim) * d, y: p.y + Math.sin(p.aim) * d };
}

/** One point per projectile, spread over distinct foes first. Empty when auto-aim has no target. */
function volleyPoints(world: World, p: Player, range: number, count: number): { x: number; y: number }[] {
  if (p.aimMode !== 'manual') {
    const found = nearestEnemies(world, p.x, p.y, range, count);
    if (found.length === 0) return [];
    return Array.from({ length: count }, (_, k) => {
      const i = found[k % found.length];
      return { x: world.enemies.x[i], y: world.enemies.y[i] };
    });
  }
  const c = aimPoint(world, p, range)!;
  return Array.from({ length: count }, (_, k) => {
    if (k === 0) return c;
    const a = k * 2.4; // golden angle spread around the cursor
    const r = 45 * Math.sqrt(k);
    return { x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r };
  });
}

/** Damage everything in the circle once. Repeat hits inside a volley deal `again` of the damage. */
function blast(shot: Shot, volley: Volley, x: number, y: number, damage: number, again: number) {
  const { world, p, def, area, params } = shot;
  world.fx.push({ k: 'boom', x, y, r: area, o: p.id, ct: circleType(def.id === 'sig_nacreth' ? 'slow' : 'damage') });
  const caught: number[] = [];
  forEachInCircle(world, x, y, area, (i) => caught.push(i));
  const bonus = blastBonus(p, caught.length);
  attackHits(world, p, caught.length);
  for (const i of caught) {
    if (!world.enemies.alive[i]) continue;
    const id = world.enemies.id[i];
    const repeat = volley.hit.has(id);
    volley.hit.add(id);
    if (repeat && again <= 0) continue;
    if (params.slow) slowEnemy(world, i, params.slow, params.slowFor ?? 1, 0, p);
    wound(shot, i, (repeat ? damage * again : damage) * bonus);
    scorch(world, p, shot.def.id, i);
  }
}

/** Borrowed tide: pools slow and hurt once a second. Standing in two does nothing extra. */
function leavePool(shot: Shot, x: number, y: number) {
  const { world, p, ws, area, params } = shot;
  const pool = addZone(world, 'pool', {
    owner: p.id, x, y, r: area, ttl: 2 * p.stats.duration, every: 0.25,
    tick: (z) => forEachInCircle(world, z.x, z.y, z.r, (i) => {
      const id = world.enemies.id[i];
      if ((ws.hitAt.get(id) ?? 0) > world.time) return;
      ws.hitAt.set(id, world.time + 1);
      slowEnemy(world, i, params.slow ?? 0.25, 1.1, 0, p);
      wound(shot, i, 18);
    }),
  });
  pool.next = 0;
}

function fireLobbed(shot: Shot): boolean {
  const { world, p, def, row, params, count } = shot;
  const points = volleyPoints(world, p, def.range, count);
  if (points.length === 0) return false;
  const volley = newVolley();
  const sparks = newVolley();
  const flight = params.lob!;
  // Trapped seawater hits a foe once a volley. Flares overlap for a share.
  const again = params.slow ? 0 : 0.3;
  for (const to of points) {
    spawnProjectile(world, params.proj!, {
      owner: p.id, x: p.x, y: p.y, vx: (to.x - p.x) / flight, vy: (to.y - p.y) / flight, ttl: flight, r: 18, lob: true,
      onEnd: () => {
        blast(shot, volley, to.x, to.y, row.damage, again);
        if (params.pool) leavePool(shot, to.x, to.y);
        if (params.spark) later(world, 0.6, () => blast(shot, sparks, to.x, to.y, row.damage, 0.3));
      },
    });
  }
  return true;
}

const inRally = (world: World, p: Player) =>
  world.zones.some((z) => z.rally && dist2(p.x, p.y, z.x, z.y) <= z.r * z.r);

interface Line { x: number; y: number; a: number; damage: number; crit?: boolean }

const PIERCING: readonly string[] = ['arrow', 'round', 'rivet'];

function shootLine(shot: Shot, volley: Volley, hits: Map<Projectile, number>, line: Line) {
  const { world, p, ws, def, params, area, signature } = shot;
  const speed = params.speed ?? 900;
  spawnProjectile(world, params.proj!, {
    owner: p.id, x: line.x, y: line.y, vx: Math.cos(line.a) * speed, vy: Math.sin(line.a) * speed,
    ttl: (def.range || 450) / speed,
    r: params.splash ? 20 : area,
    onHit: (i, proj) => {
      const { x, y, slowUntil } = world.enemies;
      if (params.splash) {
        const bx = x[i], by = y[i];
        blast(shot, volley, bx, by, line.damage, 1);
        if (params.heal && !volley.healed) {
          volley.healed = true;
          healLowest(world, bx, by, 300, 12, p);
        }
        return true;
      }
      const slowed = slowUntil[i] > world.time;
      if (params.stun) stunEnemy(world, i, params.stun, p);
      if (signature && p.hero === 'torven' && inRally(world, p)) slowEnemy(world, i, 0.35, 1.5, 0.1, p);
      wound(shot, i, line.damage, line.crit);
      const n = (hits.get(proj) ?? 0) + 1;
      // Every shot bounces once, off the first thing it hits.
      if (n === 1) ricochet(shot, i, line.damage, proj.hit);
      hits.set(proj, n);
      if (signature && n === 3) progress(p, 'lineShots');
      if (n === 4) attackHits(world, p, n);
      // Hard target: a round keeps going through foes that were already slowed.
      const extra = has(p, 'piercing_shots') && PIERCING.includes(params.proj!) ? CARD_RULES.piercing_shots.pierce! : 0;
      const pierce = (signature && p.hero === 'torven' && ws.evolved && slowed ? 3 : (params.pierce ?? 1)) + extra;
      return n >= pierce;
    },
  });
}

function fireStraight(shot: Shot): boolean {
  const { world, p, ws, def, row, params, count, signature } = shot;
  const to = aimPoint(world, p, def.range);
  if (!to) return false;
  const a = Math.atan2(to.y - p.y, to.x - p.x);
  if (p.aimMode !== 'manual') p.aim = a;
  const volley = newVolley();
  const hits = new Map<Projectile, number>();
  if (signature) ws.shots++;
  const crit = !!params.critEvery && ws.shots % params.critEvery === 0;
  for (let k = 0; k < count; k++) {
    shootLine(shot, volley, hits, { x: p.x, y: p.y, a: a + (k - (count - 1) / 2) * 0.12, damage: row.damage, crit });
  }
  // Parallax: the beacon fires one copy of the next arrow.
  if (signature && p.beacon && world.time < p.beacon.until) {
    const b = p.beacon;
    shootLine(shot, volley, hits, { x: b.x, y: b.y, a: Math.atan2(to.y - b.y, to.x - b.x), damage: b.damage });
    p.beacon = null;
  }
  return true;
}

export function healLowest(world: World, x: number, y: number, r: number, amount: number, by: Player | null = null) {
  let best: Player | null = null;
  for (const o of world.players) {
    if (!isAlive(o) || o.hp >= o.stats.maxHp || dist2(x, y, o.x, o.y) > r * r) continue;
    if (!best || o.hp / o.stats.maxHp < best.hp / best.stats.maxHp) best = o;
  }
  if (best) heal(world, best, amount, by);
}

export interface Swing { knockback?: number; slow?: number; slowFor?: number }

/** A swing around the player: `arc` radians centred on `angle`. Returns how many it hit. */
function swing(shot: Shot, angle: number, arc: number, reach: number, damage: number, opts: Swing = {}): number {
  const { world, p } = shot;
  world.fx.push({ k: 'cone', x: p.x, y: p.y, r: reach, a: angle, arc, o: p.id, ct: circleType(shot.def.id === 'salt_spray' ? 'slow' : 'damage') });
  let hits = 0;
  forEachInCone(world, p.x, p.y, angle, reach, arc, (i) => {
    hits++;
    if (opts.knockback) pushEnemy(world, i, p.x, p.y, opts.knockback);
    if (has(p, 'wider_swings')) pushEnemy(world, i, p.x, p.y, CARD_RULES.wider_swings.push!);
    if (opts.slow) slowEnemy(world, i, opts.slow, opts.slowFor ?? 1, 0, p);
    wound(shot, i, damage);
  });
  attackHits(world, p, hits);
  return hits;
}

/** Scissor wind: a half damage gust flies on past the end of a cut. */
function gust(shot: Shot, a: number, reach: number, damage: number) {
  const { world, p } = shot;
  const speed = 1100;
  spawnProjectile(world, 'blade', {
    owner: p.id, x: p.x + Math.cos(a) * reach, y: p.y + Math.sin(a) * reach,
    vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, ttl: 220 / speed, r: 40,
    onHit: (i) => { wound(shot, i, damage); return false; },
  });
}

/** A ring around the hero. A kill burst from it does not chain. */
function pulse(shot: Shot, damage: number) {
  const { world, p, params, area } = shot;
  const { x, y, alive } = world.enemies;
  let hits = 0;
  forEachInCircle(world, p.x, p.y, area, (i) => {
    hits++;
    const ex = x[i], ey = y[i];
    if (params.push) pushEnemy(world, i, p.x, p.y, params.push);
    wound(shot, i, damage);
    if (params.explode && !alive[i]) {
      world.fx.push({ k: 'boom', x: ex, y: ey, r: 100, o: p.id, ct: circleType('damage') });
      forEachInCircle(world, ex, ey, 100, (j) => hurtEnemy(world, j, params.explode!, p, 'extra'));
    }
  });
  attackHits(world, p, hits);
}

function hookBlade(shot: Shot, a: number) {
  const { world, p, row, area } = shot;
  const ox = p.x, oy = p.y, c = Math.cos(a), s = Math.sin(a);
  let out = 0, back = false;
  spawnProjectile(world, 'hook', {
    owner: p.id, x: ox, y: oy, vx: c * 800, vy: s * 800, ttl: 2, r: area,
    move: (q, dt) => {
      let nx: number, ny: number;
      if (!back) {
        out = Math.min(480, out + 800 * dt);
        const off = 90 * Math.sin((Math.PI * out) / 480);
        nx = ox + c * out - s * off;
        ny = oy + s * out + c * off;
        if (out >= 480) {
          back = true;
          q.hit.clear();
        }
      } else {
        const d = Math.hypot(p.x - q.x, p.y - q.y);
        if (d <= Math.max(35, 1100 * dt)) return true;
        nx = q.x + ((p.x - q.x) / d) * 1100 * dt;
        ny = q.y + ((p.y - q.y) / d) * 1100 * dt;
      }
      q.vx = (nx - q.x) / dt;
      q.vy = (ny - q.y) / dt;
      q.x = nx;
      q.y = ny;
      return false;
    },
    onHit: (i) => {
      wound(shot, i, row.damage * (back ? 1.5 : 1));
      return false;
    },
  });
}

/** The toughest zombies in range, one per caller. */
function toughest(world: World, p: Player, range: number, n: number): number[] {
  const out: number[] = [];
  for (let k = 0; k < n; k++) {
    const i = bestEnemy(world, p.x, p.y, range, (j) => (out.includes(j) ? -1 : world.enemies.hp[j]));
    if (i >= 0 && !out.includes(i)) out.push(i);
  }
  return out;
}

const newMinion = (p: Player): Minion => ({ x: p.x, y: p.y, busy: 0, bites: 0, tx: p.x, ty: p.y });

function musterMinions(p: Player, ws: WeaponState, n: number) {
  while (ws.minions.length < n) ws.minions.push(newMinion(p));
  ws.minions.length = n;
}

/** Latchlings bite when they arrive and walk home between bites. */
function moveCrabs(shot: Shot, dt: number) {
  const { world, p, ws, row, params, area } = shot;
  for (const [k, m] of ws.minions.entries()) {
    if (m.busy > 0) {
      const share = Math.min(1, dt / m.busy);
      m.x += (m.tx - m.x) * share;
      m.y += (m.ty - m.y) * share;
      m.busy -= dt;
      if (m.busy > 0) continue;
      world.fx.push({ k: 'boom', x: m.tx, y: m.ty, r: area, o: p.id, ct: circleType('damage') });
      m.bites++;
      const repeat = !!params.twice && m.bites % 2 === 0;
      const twice = has(p, 'double_shift');
      forEachInCircle(world, m.tx, m.ty, area, (i) => {
        const id = world.enemies.id[i];
        const again = (amount: number) => later(world, 0.2, () => {
          if (world.enemies.alive[i] && world.enemies.id[i] === id) wound(shot, i, amount);
        });
        wound(shot, i, row.damage);
        if (repeat) again(params.twice!);
        if (twice) again(row.damage);
      });
    } else {
      const a = (k / ws.minions.length) * Math.PI * 2 + 1;
      const hx = p.x + Math.cos(a) * 95, hy = p.y + Math.sin(a) * 95;
      const d = Math.hypot(hx - m.x, hy - m.y);
      const share = d > 0 ? Math.min(1, (900 * dt) / d) : 0;
      m.x += (hx - m.x) * share;
      m.y += (hy - m.y) * share;
      m.tx = hx;
      m.ty = hy;
    }
  }
}

function moveDrones(p: Player, ws: WeaponState, dt: number) {
  for (const m of ws.minions) {
    const d = Math.hypot(m.tx - m.x, m.ty - m.y);
    if (d < 1) continue;
    const share = Math.min(1, (700 * dt) / d);
    m.x += (m.tx - m.x) * share;
    m.y += (m.ty - m.y) * share;
  }
}

const KINDS: Record<Exclude<WeaponKind, 'orbit'>, (shot: Shot) => boolean> = {
  projectile: (shot) => (shot.params.lob ? fireLobbed(shot) : fireStraight(shot)),

  cone: (shot) => {
    const { world, p, def, row, params, area, count, signature } = shot;
    const to = aimPoint(world, p, area);
    if (!to) return false;
    const a = Math.atan2(to.y - p.y, to.x - p.x);
    p.aim = a;
    const damage = row.damage + (signature && p.hero === 'brontel' ? 0.6 * p.stats.armor : 0);
    const arc = params.arc ?? Math.PI;
    const once = () => {
      const hits = swing(shot, a, arc, area, damage, params);
      if (signature && hits >= 3) progress(p, 'wideSwings');
      if (params.gust) gust(shot, a, area, damage / 2);
      if (params.echo) later(world, 0.3, () => { if (isAlive(p)) swing(shot, a + Math.PI, Math.PI, area, damage / 2); });
      if (params.wave) later(world, 0.4, () => { if (isAlive(p)) swing(shot, a, arc, area, params.wave!); });
    };
    once();
    for (let k = 1; k < count; k++) later(world, 0.12 * k, () => { if (isAlive(p)) once(); });
    return true;
  },

  zone: (shot) => {
    const { world, p, def, row, params, area, count } = shot;
    const points = volleyPoints(world, p, def.range, count);
    if (points.length === 0) return false;
    const flight = 0.35;
    const duration = (row.duration ?? 3) * p.stats.duration;
    for (const to of points) {
      spawnProjectile(world, params.proj ?? 'arrow', {
        owner: p.id, x: p.x, y: p.y, vx: (to.x - p.x) / flight, vy: (to.y - p.y) / flight, ttl: flight, r: 16, lob: true,
        onEnd: () => {
          addZone(world, 'fire', {
            owner: p.id, x: to.x, y: to.y, r: area, ttl: duration, every: 0.5,
            tick: (z) => forEachInCircle(world, z.x, z.y, z.r, (i) => wound(shot, i, row.damage)),
          });
        },
      });
    }
    return true;
  },

  chain: (shot) => {
    const { world, p, def, row, params, area, count } = shot;
    const { x, y, id } = world.enemies;
    const [first = -1] = toughest(world, p, def.range, 1);
    if (first < 0) return false;
    const used = new Set<number>();
    const pts = [Math.round(p.x), Math.round(p.y)];
    let at = first;
    while (at >= 0 && used.size < count) {
      const ax = x[at], ay = y[at];
      used.add(id[at]);
      pts.push(Math.round(ax), Math.round(ay));
      if (params.stun) stunEnemy(world, at, params.stun, p);
      wound(shot, at, row.damage);
      let next = -1;
      let nextD = Infinity;
      forEachInCircle(world, ax, ay, area, (i) => {
        const d = dist2(ax, ay, x[i], y[i]);
        if (!used.has(id[i]) && d < nextD) { nextD = d; next = i; }
      });
      at = next;
    }
    world.fx.push({ k: 'chain', pts, o: p.id });
    attackHits(world, p, used.size);
    return true;
  },

  aura: (shot) => {
    pulse(shot, shot.row.damage);
    return true;
  },

  nova: (shot) => {
    const { world, p, row, params, area } = shot;
    if (nearestEnemies(world, p.x, p.y, area, 1).length === 0) return false;
    world.fx.push({ k: 'ring', x: p.x, y: p.y, r: area, o: p.id, ct: circleType('damage') });
    pulse(shot, row.damage + (params.hpBonus ?? 0) * p.stats.maxHp);
    return true;
  },

  beam: (shot) => {
    const { world, p, def, row, area } = shot;
    const { x, y } = world.enemies;
    const far = bestEnemy(world, p.x, p.y, def.range, (i) => dist2(p.x, p.y, x[i], y[i]));
    if (far < 0) return false;
    const a = p.aimMode !== 'manual' ? Math.atan2(y[far] - p.y, x[far] - p.x) : p.aim;
    world.fx.push({ k: 'beam', x: p.x, y: p.y, a, len: def.range, w: area, o: p.id, ct: circleType('damage') });
    let hits = 0;
    forEachInLane(world, p.x, p.y, a, def.range, area, (i) => { hits++; wound(shot, i, row.damage); });
    attackHits(world, p, hits);
    return true;
  },

  wire: (shot) => {
    const { world, p, row, area } = shot;
    const a = Math.atan2(p.faceY, p.faceX) + Math.PI / 2;
    const done = new Set<number>();
    addZone(world, 'wire', {
      owner: p.id, x: p.x - (Math.cos(a) * area) / 2, y: p.y - (Math.sin(a) * area) / 2, r: 12,
      a, len: area, ttl: (row.duration ?? 5) * p.stats.duration, every: 0.1,
      tick: (z) => forEachInLane(world, z.x, z.y, a, area, z.r * 2, (i) => {
        const id = world.enemies.id[i];
        if (done.has(id)) return;
        done.add(id);
        wound(shot, i, row.damage);
      }),
    });
    return true;
  },

  drone: (shot) => {
    const { world, p, ws, def, row, count } = shot;
    const { x, y } = world.enemies;
    const targets = toughest(world, p, def.range, count);
    let fired = false;
    for (const [k, m] of ws.minions.entries()) {
      const i = targets[k % (targets.length || 1)];
      if (i !== undefined && !world.enemies.alive[i]) continue;
      if (i === undefined) { m.tx = p.x; m.ty = p.y - 90; continue; }
      m.tx = x[i];
      m.ty = y[i] - 90;
      if (dist2(m.x, m.y, m.tx, m.ty) > 160 ** 2) continue;
      fired = true;
      world.fx.push({ k: 'chain', pts: [Math.round(m.x), Math.round(m.y), Math.round(x[i]), Math.round(y[i])], o: p.id });
      const share = k >= count ? CARD_RULES.twin_drone.damage! : 1; // the second drone is weaker
      wound(shot, i, row.damage * share);
      ricochet(shot, i, row.damage * share);
    }
    return fired;
  },

  crab: (shot) => {
    const { world, p, ws, def } = shot;
    const { x, y, id } = world.enemies;
    const lured = world.zones.filter((z) => z.lure && z.owner === p.id);
    const inLure = (i: number) => lured.some((z) => dist2(x[i], y[i], z.x, z.y) <= (z.r + 60) ** 2);
    const found = nearestEnemies(world, p.x, p.y, def.range, 24).sort((a, b) => Number(inLure(b)) - Number(inLure(a)));
    if (!found.length) return false;
    const taken = new Set<number>();
    let fired = false;
    for (const m of ws.minions) {
      if (m.busy > 0) continue;
      const i = found.find((j) => !taken.has(id[j])) ?? found[0];
      taken.add(id[i]);
      m.tx = x[i];
      m.ty = y[i];
      m.busy = 0.22;
      fired = true;
    }
    return fired;
  },

  hook: (shot) => {
    const { world, p, def, params, count } = shot;
    if (params.all) {
      if (nearestEnemies(world, p.x, p.y, def.range, 1).length === 0) return false;
      for (let k = 0; k < count; k++) hookBlade(shot, p.aim + (k / count) * Math.PI * 2);
      return true;
    }
    const to = aimPoint(world, p, def.range);
    if (!to) return false;
    const a = Math.atan2(to.y - p.y, to.x - p.x);
    for (let k = 0; k < count; k++) hookBlade(shot, a + (k - (count - 1) / 2) * ((18 * Math.PI) / 180));
    return true;
  },

  mine: (shot) => {
    const { world, p, row, area, count } = shot;
    for (let k = 0; k < count; k++) {
      const spread = count > 1 ? 70 : 0;
      const a = (k / count) * Math.PI * 2 + world.rng();
      dropMine(world, p, p.x + Math.cos(a) * spread, p.y + Math.sin(a) * spread, row.damage, area, (row.duration ?? 6) * p.stats.duration,
        { weapon: 'mines' });
    }
    return true;
  },
};

/** Arms after 0.4 s, then goes off on contact or when it expires. */
export function dropMine(
  world: World, owner: Player, x: number, y: number, damage: number, radius: number, seconds: number, info: HitInfo = {},
) {
  let armedIn = 0.4;
  addZone(world, 'mine', {
    owner: owner.id, x, y, r: 26, ttl: seconds, every: 0.1,
    tick: (z) => {
      armedIn -= 0.1;
      if (armedIn > 0) return false;
      let touched = z.ttl <= 0.1;
      if (!touched) forEachInCircle(world, x, y, 40, () => { touched = true; });
      if (!touched) return false;
      world.fx.push({ k: 'boom', x, y, r: radius, o: owner.id, ct: circleType('damage') });
      let caught = 0;
      forEachInCircle(world, x, y, radius, () => caught++);
      const bonus = blastBonus(owner, caught);
      forEachInCircle(world, x, y, radius, (i) => {
        hurtEnemy(world, i, damage * bonus, owner, 'ability', false, info);
        if (info.weapon) scorch(world, owner, info.weapon, i);
      });
      return true;
    },
  });
}

export const bladeCount = (p: Player, ws: WeaponState) => rowOf(WEAPONS[ws.id], ws).count + p.stats.projectiles;
export const bladeRadius = (p: Player, ws: WeaponState) => rowOf(WEAPONS[ws.id], ws).area * p.stats.area;

export function bladePositions(p: Player, ws: WeaponState): { x: number; y: number; a: number }[] {
  const n = bladeCount(p, ws);
  const r = bladeRadius(p, ws);
  return Array.from({ length: n }, (_, k) => {
    const a = ws.angle + (k / n) * Math.PI * 2;
    return { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r, a };
  });
}

function updateOrbit(world: World, p: Player, ws: WeaponState, dt: number) {
  const shot = shotFor(world, p, ws);
  const { def, row } = shot;
  const permanent = ws.evolved && def.evoParams.permanent;
  if (permanent) {
    ws.orbitLeft = 1;
  } else if (ws.orbitLeft > 0) {
    ws.orbitLeft -= dt;
    if (ws.orbitLeft <= 0) ws.cd = cooldownFor(row.cooldown, p.stats) / auraRate(world, p);
  } else {
    ws.cd -= dt;
    if (ws.cd <= 0) ws.orbitLeft = (row.duration ?? 3) * p.stats.duration;
  }
  if (ws.orbitLeft <= 0) return;
  ws.angle += 3.6 * dt;
  const size = (ws.evolved ? 70 : 36) * p.stats.area;
  const { id, alive } = world.enemies;
  for (const blade of bladePositions(p, ws)) {
    forEachInCircle(world, blade.x, blade.y, size, (i) => {
      const enemy = id[i];
      if ((ws.hitAt.get(enemy) ?? 0) > world.time) return;
      ws.hitAt.set(enemy, world.time + 0.5);
      wound(shot, i, row.damage);
      if (has(p, 'double_shift')) {
        later(world, 0.2, () => { if (alive[i] && id[i] === enemy) wound(shot, i, row.damage); });
      }
    });
  }
  if (ws.hitAt.size > 600) {
    for (const [enemy, at] of ws.hitAt) if (at <= world.time) ws.hitAt.delete(enemy);
  }
}

/** Wider swings and Bigger blasts. */
function areaBonus(p: Player, def: WeaponDef) {
  if (def.kind === 'cone' && has(p, 'wider_swings')) return CARD_RULES.wider_swings.area!;
  return has(p, 'bigger_blasts') && CARD_RULES.bigger_blasts.weapons!.includes(def.id) ? CARD_RULES.bigger_blasts.area! : 1;
}

function shotFor(world: World, p: Player, ws: WeaponState): Shot {
  const def = WEAPONS[ws.id];
  const row = rowOf(def, ws);
  return {
    world, p, ws, def, row,
    params: ws.evolved ? def.evoParams : def.params,
    area: row.area * p.stats.area * areaBonus(p, def),
    count: row.count + (usesProjectiles(ws.id) ? p.stats.projectiles : 0)
      + (def.kind === 'crab' && hasSet(p, 'full_crew') ? 2 : 0)
      + (def.kind === 'chain' && has(p, 'extra_jumps') ? CARD_RULES.extra_jumps.count! : 0),
    signature: ws.id === signatureOf(p.hero),
  };
}

export function updateWeapons(world: World, p: Player, dt: number) {
  for (const ws of p.weapons) {
    const def = WEAPONS[ws.id];
    if (def.kind === 'orbit') { updateOrbit(world, p, ws, dt); continue; }
    const kind = def.kind;
    const shot = shotFor(world, p, ws);
    if (kind === 'crab' || kind === 'drone') {
      musterMinions(p, ws, shot.count + (kind === 'drone' && has(p, 'twin_drone') ? CARD_RULES.twin_drone.drones! : 0));
    }
    if (kind === 'crab') moveCrabs(shot, dt);
    if (kind === 'drone') moveDrones(p, ws, dt);
    ws.cd -= dt;
    if (ws.cd > 0) continue;
    // Momentum: the first attack after a dodge hits three times as hard.
    const charged = p.momentum ? { ...shot, row: { ...shot.row, damage: shot.row.damage * 3 } } : shot;
    if (!KINDS[kind](charged)) { ws.cd = 0.1; continue; }
    p.momentum = false;

    const haste = p.stats.haste + (shot.signature && world.time < p.hotUntil ? 30 : 0);
    let wait = (shot.row.cooldown * 100) / (100 + haste) / auraRate(world, p);
    if (shot.signature && hasItem(p, 'extended_mag')) wait /= 1.15;
    if (shot.signature && has(p, 'bottomless_magazine')) wait /= 3;
    ws.cd = Math.max(ws.cd, -dt) + wait;

    const repeat = (delay: number) => later(world, delay, () => { if (isAlive(p)) KINDS[kind](shotFor(world, p, ws)); });
    // A crab cannot leap twice at once, so it repeats its bite instead.
    if (kind !== 'crab' && has(p, 'double_shift')) repeat(0.2);
    if (shot.signature && ++p.volleys % 5 === 0 && kind !== 'crab' && has(p, 'overdrive')) repeat(0.15);
  }
}
