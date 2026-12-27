// What each hero's Q, E, F and R do. Cooldown, damage, size and unlock level come from
// characters/heroes.json through HEROES. Numbers that file only states in an effect text are here.
import { ABILITY_KEYS, abilityBar, slotBit } from '../../shared/data/abilityBar';
import { AUTO_CAST, CARD_RULES, type CastNeed } from '../../shared/data/design';
import type { AbilityData } from '../../shared/data/heroes';
import { BOSS } from '../../shared/data/boss';
import { MAP_SIZE } from '../../shared/data/map';
import { TICK_HZ } from '../../shared/data/rules';
import { WEAPONS } from '../../shared/data/weapons';
import type { HeroId } from '../../shared/types';
import { ZONE_KINDS, circleType, type CircleType } from '../../shared/protocol';
import { leash } from './boss';
import { blastBonus } from './builds';
import { addTelegraph, addZone, later, type Zone } from './effects';
import {
  defOf, forEachInCircle, forEachInCone, forEachInLane, hurtEnemy, isOrdinary, nearestEnemies,
  pushEnemy, slide, slowEnemy, stunEnemy, typeOf,
} from './enemies';
import { progress } from './evolution';
import { angleDiff, collide, dist2, slideMove } from './geometry';
import { openCell, cellX, cellY } from './nav';
import { grabPickups, orbWithin } from './pickups';
import {
  addShield, byRank, has, hasSet, heal, inStrip, isAlive, ready, refreshStats, tallyMotion, trigger, PAST_SECONDS, type Player,
} from './players';
import { cooldownFor } from './stats';
import { dropMine } from './weapons';
import type { World } from './world';

/** One cast, already aimed and sized. */
interface Cast {
  world: World;
  p: Player;
  slot: number;
  a: AbilityData;
  power: number; // damage + perLevel × team level
  level: number;
  dir: number; // where the hero is casting, radians
  x: number; y: number; // centre of a circle or zone, otherwise the hero
  radius: number;
  range: number; // reach of a cone
  length: number;
  width: number;
  arc: number; // radians
  duration: number;
  size: number; // Wider abilities, for the radii a kit fixes itself
  echo?: boolean; // Q echo's repeat: it hurts and pushes, sets nothing off and heals nobody
}

/** Returns false when there is nothing to do, so the cooldown is kept. */
type CastFn = (c: Cast) => boolean;

type Point = { x: number; y: number };

const TAU = Math.PI * 2;
const DASH_BODY = 30;
const TICK = 1 / TICK_HZ;

// ---------------------------------------------------------------- shared pieces

const alliesIn = (world: World, x: number, y: number, r: number) =>
  world.players.filter((o) => isAlive(o) && dist2(x, y, o.x, o.y) <= r * r);

/** One ability hit. Tullo's F and R are his robots. */
const hit = (c: Cast, i: number, damage = c.power) =>
  hurtEnemy(c.world, i, damage, c.p, c.echo ? 'extra' : 'ability', false, { slot: c.slot, robot: c.p.hero === 'tullo' && c.slot >= 2 });

/** Damage everything in a circle once. Returns how many it hit. */
function strike(c: Cast, x: number, y: number, r: number, damage: number, stun = 0, push = 0): number {
  const caught: number[] = [];
  forEachInCircle(c.world, x, y, r, (i) => caught.push(i));
  const bonus = blastBonus(c.p, caught.length);
  for (const i of caught) {
    if (!c.world.enemies.alive[i]) continue;
    if (stun) stunEnemy(c.world, i, stun, c.p);
    if (push) pushEnemy(c.world, i, x, y, push);
    hit(c, i, damage * bonus);
  }
  return caught.length;
}

/** What each ability does, Q, E, F and R, for the look of its circles. */
const LOOKS: Record<HeroId, [CircleType, CircleType, CircleType, CircleType]> = {
  pella: ['damage', 'damage', 'damage', 'damage'],
  sivra: ['heal', 'heal', 'slow', 'heal'],
  brontel: ['shield', 'shield', 'damage', 'shield'],
  ombru: ['damage', 'damage', 'damage', 'damage'],
  kestil: ['damage', 'buff', 'damage', 'damage'],
  dorrum: ['damage', 'damage', 'pull', 'damage'],
  veskir: ['damage', 'damage', 'buff', 'damage'],
  nacreth: ['slow', 'pull', 'buff', 'slow'],
  tullo: ['damage', 'pull', 'damage', 'damage'],
  torven: ['slow', 'slow', 'damage', 'shield'],
};
const look = (c: Cast) => circleType(LOOKS[c.p.hero][c.slot]);

const boom = (c: Cast, x: number, y: number, r: number, ct = look(c)) => c.world.fx.push({ k: 'boom', x, y, r, o: c.p.id, ct });

function lane(c: Cast, x: number, y: number, a: number, len: number, width: number, damage: number, each?: (i: number) => void) {
  c.world.fx.push({ k: 'beam', x, y, a, len, w: width, o: c.p.id, ct: look(c) });
  forEachInLane(c.world, x, y, a, len, width, (i) => {
    each?.(i);
    hit(c, i, damage);
  });
}

/** Runs `fn` after a delay, unless the hero has gone down by then. */
const after = (c: Cast, seconds: number, fn: () => void) => later(c.world, seconds, () => { if (isAlive(c.p)) fn(); });

/** The mark a player's own delayed strike leaves on the ground. */
const warn = (c: Cast, t: number, shape: { x: number; y: number; r: number; len?: number; a?: number; ct?: number }) =>
  addTelegraph(c.world, { ...shape, t, owner: c.p.id });

/** A zone that acts at time zero and then every `every` seconds, stopping before it expires. */
function field(
  c: Cast, kind: Parameters<typeof addZone>[1], init: Omit<Zone, 'id' | 'kind' | 'next' | 'tick' | 'ttl' | 'every' | 'owner'>,
  every: number, pulse?: (z: Zone) => void, seconds = c.duration,
): Zone {
  let left = Math.ceil(seconds / every - 1e-6);
  const z = addZone(c.world, kind, {
    owner: c.p.id, ...init, ttl: seconds, every,
    tick: (zone) => { if (left-- > 0) pulse?.(zone); },
  });
  z.next = 0;
  return z;
}

interface DashSpec { damage: number; carry?: boolean; knock?: { x: number; y: number } }

function startDash(c: Cast, d: DashSpec) {
  const way = dashWay(c);
  c.p.dash = {
    ...way, left: way.legSeconds, halfWidth: c.width / 2, damage: d.damage, hit: new Set(),
    slot: c.slot, carry: d.carry, knock: d.knock ? { ...d.knock, by: 150 } : undefined,
  };
}

/** One tick of a dash toward the end of its leg. The full auto preview walks the same steps. */
function dashStep(world: World, at: Point, goal: Point, left: number, dt: number) {
  const share = Math.min(1, dt / left);
  slideMove(world.map, at.x, at.y, (goal.x - at.x) * share, (goal.y - at.y) * share, DASH_BODY, at);
}

/** Moves a dashing hero along the path, striking what the body passes. */
function updateDash(world: World, p: Player, dt: number) {
  const dash = p.dash!;
  const fromX = p.x, fromY = p.y;
  dashStep(world, p, dash.path[0], dash.left, dt);
  const dx = p.x - fromX, dy = p.y - fromY;
  const moved = Math.hypot(dx, dy);
  tallyMotion(p, moved, dt);
  const a = Math.atan2(dy, dx);
  if (dash.damage > 0 || dash.carry) {
    forEachInLane(world, fromX, fromY, a, moved, dash.halfWidth * 2, (i) => {
      if (dash.carry && isOrdinary(world, i)) slide(world, i, dx, dy);
      const id = world.enemies.id[i];
      if (dash.hit.has(id) || dash.damage <= 0) return;
      dash.hit.add(id);
      if (dash.knock && isOrdinary(world, i)) slide(world, i, dash.knock.x * dash.knock.by, dash.knock.y * dash.knock.by);
      hurtEnemy(world, i, dash.damage, p, 'ability', false, { slot: dash.slot });
    });
  }
  // Floodgate knocks thrown spit out of the air.
  if (dash.carry) {
    world.telegraphs = world.telegraphs.filter((t) => !(t.shot && !t.owner && dist2(t.x, t.y, p.x, p.y) <= (dash.halfWidth + t.r) ** 2));
  }
  // Rolling across his own coals gives Ombru the vent back.
  if (p.hero === 'ombru' && !dash.dodge && world.zones.some((z) => z.coals && z.owner === p.id && dist2(p.x, p.y, z.x, z.y) <= z.r * z.r)) p.cd[0] = 0;
  dash.left -= dt;
  if (dash.left > 1e-9) return;
  dash.path.shift();
  if (!dash.path.length) { p.dash = null; return; }
  dash.left = dash.legSeconds;
  dash.hit.clear();
}

/** The nearest spot to a point that a hero can stand on. */
function standable(world: World, x: number, y: number) {
  const cell = openCell(world.map, x, y);
  const out = { x, y };
  if (collide(world.map, x, y, DASH_BODY, out)) return { x: cellX(cell), y: cellY(cell) };
  return out;
}

/** The ways of a dash still to come: one straight leg each, or Kestil's crossings and home. */
interface Way { path: Point[]; legSeconds: number }

/** Sail pattern: five crossings of the circle, then home. */
function sailWay(c: Cast, home: Point): Way {
  const path = Array.from({ length: 5 }, (_, k) => {
    const a = c.dir + ((k * 4 + 2) * Math.PI) / 5;
    return { x: home.x + Math.cos(a) * c.radius, y: home.y + Math.sin(a) * c.radius };
  });
  path.push(home);
  return { path, legSeconds: c.duration / path.length };
}

/** A straight dash from where the hero stands. Signal kick throws her backward. */
function dashWay(c: Cast): Way {
  const { p } = c;
  const way = p.hero === 'pella' ? c.dir + Math.PI : c.dir;
  return { path: [{ x: p.x + Math.cos(way) * c.length, y: p.y + Math.sin(way) * c.length }], legSeconds: c.a.duration };
}

const crabs = (p: Player) => p.weapons.find((w) => WEAPONS[w.id].kind === 'crab')?.minions ?? [];

// ---------------------------------------------------------------- the ten kits

const pella: CastFn[] = [
  // Loose powder: a second blast when four are caught.
  (c) => {
    boom(c, c.x, c.y, c.radius);
    if (strike(c, c.x, c.y, c.radius, c.power) >= 4) {
      if (!c.echo) progress(c.p, 'fourInOneQ');
      after(c, 0.15, () => { boom(c, c.x, c.y, c.radius); strike(c, c.x, c.y, c.radius, c.power); });
    }
    return true;
  },
  // Backstep bangers: a mine every 60 units back along the trail.
  (c) => {
    const { world, p } = c;
    const path = [{ x: p.x, y: p.y }, ...[...p.trail].reverse()];
    let seg = 0, walked = 0;
    for (let k = 1; k <= 6; k++) {
      const want = (k * c.length) / 6;
      while (seg < path.length - 1) {
        const len = Math.hypot(path[seg + 1].x - path[seg].x, path[seg + 1].y - path[seg].y);
        if (walked + len >= want) break;
        walked += len;
        seg++;
      }
      const from = path[seg], to = path[seg + 1];
      let at: { x: number; y: number };
      if (to) {
        const t = (want - walked) / (Math.hypot(to.x - from.x, to.y - from.y) || 1);
        at = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
      } else {
        // Not walked far enough yet: carry on straight behind.
        at = { x: from.x - p.faceX * (want - walked), y: from.y - p.faceY * (want - walked) };
      }
      dropMine(world, p, at.x, at.y, c.power, 105 * p.stats.area * c.size, c.duration, { slot: c.slot });
    }
    return true;
  },
  // Signal kick: blast backward, throwing what it passes toward the aim.
  (c) => {
    boom(c, c.p.x, c.p.y, c.width / 2);
    startDash(c, { damage: c.power, knock: { x: Math.cos(c.dir), y: Math.sin(c.dir) } });
    return true;
  },
  // Red sky order: three hits, one second apart.
  (c) => {
    const strikes = has(c.p, 'longer_red_sky') ? CARD_RULES.longer_red_sky.strikes! : 3;
    warn(c, strikes - 1, { x: c.x, y: c.y, r: c.radius });
    const hit = () => { boom(c, c.x, c.y, c.radius); strike(c, c.x, c.y, c.radius, c.power); };
    hit();
    for (let k = 1; k < strikes; k++) later(c.world, k, hit);
    return true;
  },
];

const sivra: CastFn[] = [
  // Soft landing: the ally with the least health. Double beside an XP orb.
  (c) => {
    const { world, p } = c;
    const patch = has(p, 'second_patch') ? CARD_RULES.second_patch : null;
    const share = (o: Player) => o.hp / o.stats.maxHp;
    const [patient, second] = alliesIn(world, p.x, p.y, c.a.range).filter((o) => o.hp < o.stats.maxHp).sort((a, b) => share(a) - share(b));
    if (!patient) return false;
    for (const o of patch && second ? [patient, second] : [patient]) {
      const amount = (48 + 4 * c.level) * (orbWithin(world, o.x, o.y, 120) ? 2 : 1) * (patch?.heal ?? 1);
      heal(world, o, amount, p);
      if (o !== p) world.fx.push({ k: 'chain', pts: [Math.round(p.x), Math.round(p.y), Math.round(o.x), Math.round(o.y)], o: p.id });
    }
    c.x = patient.x;
    c.y = patient.y;
    return true;
  },
  // Kelp nursery.
  (c) => {
    field(c, 'garden', { x: c.x, y: c.y, r: c.radius }, 1, (z) => {
      strike(c, z.x, z.y, z.r, c.power);
      for (const o of alliesIn(c.world, z.x, z.y, z.r)) heal(c.world, o, 30 + 3 * c.level, c.p);
    });
    return true;
  },
  // Tangle net: root, and reel the loot in.
  (c) => {
    const { world, p } = c;
    forEachInCone(world, p.x, p.y, c.dir, c.range, c.arc, (i) => {
      stunEnemy(world, i, c.duration, p);
      hit(c, i);
    });
    grabPickups(world, p, (x, y) => {
      const off = Math.atan2(y - p.y, x - p.x) - c.dir;
      return dist2(p.x, p.y, x, y) <= c.range ** 2 && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) <= c.arc / 2;
    }, false);
    return true;
  },
  // Bloom watch.
  (c) => {
    const { world, p } = c;
    boom(c, p.x, p.y, c.radius);
    strike(c, p.x, p.y, c.radius, c.power);
    for (const o of alliesIn(world, p.x, p.y, c.radius)) {
      heal(world, o, 180 + 15 * c.level, p);
      o.hasteBonus = 25;
      o.hasteUntil = world.time + c.duration;
      refreshStats(o);
    }
    return true;
  },
];

const brontel: CastFn[] = [
  // Dry pocket: a shield that gives back what it soaks.
  (c) => {
    const seconds = c.duration + (has(c.p, 'strong_brace') ? CARD_RULES.strong_brace.addSeconds! : 0);
    addShield(c.world, c.p, 55 + 5 * c.level + c.p.stats.armor, seconds, c.p.id);
    c.p.reflectUntil = c.world.time + seconds;
    c.world.fx.push({ k: 'ring', x: c.p.x, y: c.p.y, r: 130, o: c.p.id, ct: look(c) });
    return true;
  },
  // Gate crew.
  (c) => {
    const { world, p } = c;
    boom(c, p.x, p.y, c.radius);
    strike(c, p.x, p.y, c.radius, c.power);
    for (const o of alliesIn(world, p.x, p.y, c.radius)) addShield(world, o, 90 + 8 * c.level + 2 * p.stats.armor, c.duration, p.id);
    return true;
  },
  // Floodgate.
  (c) => {
    startDash(c, { damage: c.power, carry: true });
    return true;
  },
  // Hold the lock: slam, taunt and shelter.
  (c) => {
    boom(c, c.x, c.y, c.radius);
    strike(c, c.x, c.y, c.radius, c.power);
    addZone(c.world, 'lock', {
      owner: c.p.id, x: c.x, y: c.y, r: c.radius, ttl: c.duration, every: 0, dr: 0.4, taunt: c.p.id, tick: () => {},
    });
    return true;
  },
];

const ombru: CastFn[] = [
  // Stoked clay.
  (c) => {
    const { world, p } = c;
    boom(c, p.x, p.y, c.radius);
    if (strike(c, p.x, p.y, c.radius, c.power) >= 5 && !c.echo) heal(world, p, p.stats.maxHp * 0.02);
    return true;
  },
  // Firebox roll.
  (c) => {
    startDash(c, { damage: c.power + c.p.stats.maxHp * 0.08 });
    return true;
  },
  // Coal bed.
  (c) => {
    const hot = has(c.p, 'hot_steps') ? CARD_RULES.hot_steps : null;
    field(c, 'coal', { x: c.x, y: c.y, r: c.radius, coals: true, follow: hot ? c.p.id : undefined }, 1,
      (z) => strike(c, z.x, z.y, z.r, c.power), c.duration + (hot?.addSeconds ?? 0));
    return true;
  },
  // Long firing: six pulses that walk with him.
  (c) => {
    const { p } = c;
    for (let k = 0; k < Math.ceil(c.duration); k++) {
      const pulse = () => {
        c.world.fx.push({ k: 'ring', x: p.x, y: p.y, r: c.radius, o: p.id, ct: look(c) });
        strike(c, p.x, p.y, c.radius, c.power + p.stats.maxHp * 0.02, 0, -45);
      };
      if (k === 0) pulse();
      else after(c, k, pulse);
    }
    return true;
  },
];

const kestil: CastFn[] = [
  // Running stitch: a slash, a full spin after 750 units of running.
  (c) => {
    const { world, p } = c;
    const spin = !c.echo && p.travel >= 750;
    if (spin) p.travel = 0;
    const arc = spin ? TAU : c.arc;
    world.fx.push({ k: 'cone', x: p.x, y: p.y, r: c.range, a: c.dir, arc, o: p.id, ct: look(c) });
    forEachInCone(world, p.x, p.y, c.dir, c.range, arc, (i) => hit(c, i));
    return true;
  },
  // Slip seam: dash unharmed and leave a fast lane behind.
  (c) => {
    const { world, p } = c;
    p.dashFrom = { x: p.x, y: p.y, until: world.time + 3 };
    p.lastDashAt = world.time;
    p.invulnUntil = Math.max(p.invulnUntil, world.time + c.a.duration);
    addZone(world, 'seam', {
      owner: p.id, x: p.x, y: p.y, r: c.width / 2, a: c.dir, len: c.length, ttl: 3 * p.stats.duration, every: 0, speed: true, tick: () => {},
    });
    startDash(c, { damage: c.power });
    return true;
  },
  // Unpick: back to where the last dash started.
  (c) => {
    const { world, p } = c;
    const from = p.dashFrom;
    if (!from || world.time > from.until) return false;
    const a = Math.atan2(from.y - p.y, from.x - p.x);
    const len = Math.min(c.length, Math.hypot(from.x - p.x, from.y - p.y));
    lane(c, p.x, p.y, a, len, c.width, c.power);
    c.dir = a;
    p.x = from.x;
    p.y = from.y;
    p.trail = [];
    p.dashFrom = null;
    return true;
  },
  // Sail pattern: five crossings of the circle, then home.
  (c) => {
    const { p } = c;
    const home = { x: p.x, y: p.y };
    const way = sailWay(c, home);
    const leg = way.legSeconds;
    p.dash = { ...way, left: leg, halfWidth: 0, damage: 0, hit: new Set() };
    p.invulnUntil = Math.max(p.invulnUntil, c.world.time + c.duration);
    for (let k = 0; k < 5; k++) {
      const cross = () => {
        c.world.fx.push({ k: 'ring', x: home.x, y: home.y, r: c.radius, o: p.id, ct: look(c) });
        strike(c, home.x, home.y, c.radius, c.power);
      };
      if (k === 0) cross();
      else after(c, k * leg, cross);
    }
    return true;
  },
];

const dorrum: CastFn[] = [
  // Hard berth: what hits a wall is stunned and takes it again, with its neighbours.
  (c) => {
    const { world, p } = c;
    world.fx.push({ k: 'cone', x: p.x, y: p.y, r: c.range, a: c.dir, arc: c.arc, o: p.id, ct: look(c) });
    const walls: { x: number; y: number; i: number }[] = [];
    forEachInCone(world, p.x, p.y, c.dir, c.range, c.arc, (i) => {
      const stopped = pushEnemy(world, i, p.x, p.y, 260);
      hit(c, i);
      if (stopped && world.enemies.alive[i]) walls.push({ x: world.enemies.x[i], y: world.enemies.y[i], i });
    });
    for (const wall of walls) {
      boom(c, wall.x, wall.y, 90 * c.size);
      stunEnemy(world, wall.i, c.duration, p);
      strike(c, wall.x, wall.y, 90 * c.size, c.power);
    }
    return true;
  },
  // Deck sweep.
  (c) => {
    boom(c, c.p.x, c.p.y, c.radius);
    strike(c, c.p.x, c.p.y, c.radius, c.power, c.duration, 240);
    return true;
  },
  // Tow chain: hook the first one and haul it home through the rest.
  (c) => {
    const { world, p } = c;
    const pool = world.enemies;
    let hooked = -1, nearest = Infinity;
    forEachInLane(world, p.x, p.y, c.dir, c.length, c.width, (i, along) => {
      if (along < nearest) { nearest = along; hooked = i; }
    });
    const end = hooked < 0 ? c.length : Math.max(0, nearest);
    world.fx.push({ k: 'chain', pts: [Math.round(p.x), Math.round(p.y), Math.round(p.x + Math.cos(c.dir) * end), Math.round(p.y + Math.sin(c.dir) * end)], o: p.id });
    if (hooked < 0) return true;
    const id = pool.id[hooked];
    const haul = isOrdinary(world, hooked);
    hit(c, hooked);
    if (!haul) return true;
    const done = new Set<number>([id]);
    const steps = 8;
    for (let k = 1; k <= steps; k++) {
      later(world, (c.a.duration * k) / steps, () => {
        if (!pool.alive[hooked] || pool.id[hooked] !== id) return;
        const dx = p.x - pool.x[hooked], dy = p.y - pool.y[hooked];
        const d = Math.hypot(dx, dy);
        const move = Math.max(0, d - 110) / (steps - k + 1);
        if (move > 0) slide(world, hooked, (dx / d) * move, (dy / d) * move);
        forEachInCircle(world, pool.x[hooked], pool.y[hooked], c.width / 2, (i) => {
          if (done.has(pool.id[i])) return;
          done.add(pool.id[i]);
          hit(c, i);
        });
      });
    }
    return true;
  },
  // Drop the pier.
  (c) => {
    boom(c, c.x, c.y, c.radius);
    strike(c, c.x, c.y, c.radius, c.power, c.duration, 150);
    if (has(c.p, 'broken_ground')) {
      const { seconds, slow } = CARD_RULES.broken_ground.zone!;
      field(c, 'broken', { x: c.x, y: c.y, r: c.radius }, 0.25,
        (z) => forEachInCircle(c.world, z.x, z.y, z.r, (i) => slowEnemy(c.world, i, slow, 0.35, 0, c.p)), seconds);
    }
    return true;
  },
];

const still = (p: Player) => !p.input.mx && !p.input.my;

const veskir: CastFn[] = [
  // Still sight: a charged piercing shot.
  (c) => {
    const { p } = c;
    const braced = still(p);
    warn(c, c.a.duration, { x: p.x, y: p.y, r: c.width / 2, len: c.length, a: c.dir });
    after(c, c.a.duration, () => {
      const crit = p.stats.crit;
      if (braced && still(p)) p.stats.crit = crit + 0.25;
      lane(c, p.x, p.y, c.dir, c.length, c.width, c.power);
      p.stats.crit = crit;
    });
    return true;
  },
  // Survey pin: the first one struck takes more from everyone.
  (c) => {
    const { world, p } = c;
    let first = -1, nearest = Infinity;
    forEachInLane(world, p.x, p.y, c.dir, c.length, c.width, (i, along) => {
      if (along < nearest) { nearest = along; first = i; }
    });
    const all = has(p, 'full_marks') ? CARD_RULES.full_marks : null;
    lane(c, p.x, p.y, c.dir, c.length, c.width, c.power, all
      ? (i) => { world.enemies.markUntil[i] = world.time + all.seconds! * p.stats.duration; } : undefined);
    if (first >= 0 && world.enemies.alive[first]) world.enemies.markUntil[first] = world.time + c.duration;
    return true;
  },
  // Parallax: a beacon that shoots the next arrow with her.
  (c) => {
    const { world, p } = c;
    const beacon = { x: c.x, y: c.y, until: world.time + c.duration, damage: c.power };
    p.beacon = beacon;
    addZone(world, 'beacon', {
      owner: p.id, x: c.x, y: c.y, r: c.radius, ttl: c.duration, every: 0, tick: () => p.beacon !== beacon,
    });
    return true;
  },
  // Far lantern.
  (c) => {
    const { p } = c;
    warn(c, c.a.duration, { x: p.x, y: p.y, r: c.width / 2, len: c.length, a: c.dir });
    after(c, c.a.duration, () => lane(c, p.x, p.y, c.dir, c.length, c.width, c.power));
    return true;
  },
];

const nacreth: CastFn[] = [
  // Lost second: three strikes down one line, the third stuns.
  (c) => {
    const { p } = c;
    const x = p.x, y = p.y;
    const hit = (stun: number) => lane(c, x, y, c.dir, c.length, c.width, c.power, stun ? (i) => stunEnemy(c.world, i, stun, c.p) : undefined);
    hit(0);
    later(c.world, 0.4, () => hit(0));
    later(c.world, 0.8, () => hit(c.a.duration));
    return true;
  },
  // Ebb basin.
  (c) => {
    const sink = has(c.p, 'stronger_sink') ? CARD_RULES.stronger_sink : null;
    field(c, 'basin', { x: c.x, y: c.y, r: c.radius }, 1, (z) => {
      if (sink) forEachInCircle(c.world, z.x, z.y, z.r, (i) => slowEnemy(c.world, i, sink.slow!, 1.1, 0, c.p));
      strike(c, z.x, z.y, z.r, c.power, 0, -70 * (sink?.pull ?? 1));
    });
    return true;
  },
  // Backwash: where she stood three seconds ago, with half the harm undone.
  (c) => {
    const { world, p } = c;
    const then = p.past[0];
    if (!then || world.time - then.t < PAST_SECONDS / 2) return false;
    const to = standable(world, then.x, then.y);
    world.fx.push({ k: 'chain', pts: [Math.round(p.x), Math.round(p.y), Math.round(to.x), Math.round(to.y)], o: p.id });
    const lost = Math.max(0, then.hp - p.hp);
    p.x = to.x;
    p.y = to.y;
    p.trail = [];
    p.past = [];
    if (lost > 0) heal(world, p, lost / 2);
    return true;
  },
  // Bottled noon: freeze, then shatter.
  (c) => {
    const { world, p } = c;
    const pool = world.enemies;
    const caught: [number, number][] = [];
    forEachInCircle(world, p.x, p.y, c.radius, (i) => {
      stunEnemy(world, i, c.duration, p);
      caught.push([i, pool.id[i]]);
    });
    warn(c, c.duration, { x: p.x, y: p.y, r: c.radius, ct: look(c) });
    later(world, c.duration, () => {
      for (const [i, id] of caught) {
        if (!pool.alive[i] || pool.id[i] !== id) continue;
        boom(c, pool.x[i], pool.y[i], 60, circleType('damage'));
        hit(c, i);
      }
    });
    return true;
  },
];

const tullo: CastFn[] = [
  // Beachcomber: rake, gather the orbs and patch up.
  (c) => {
    const { world, p } = c;
    world.fx.push({ k: 'cone', x: p.x, y: p.y, r: c.range, a: c.dir, arc: c.arc, o: p.id, ct: look(c) });
    forEachInCone(world, p.x, p.y, c.dir, c.range, c.arc, (i) => hit(c, i));
    const orbs = grabPickups(world, p, (x, y) => {
      const off = Math.atan2(y - p.y, x - p.x) - c.dir;
      return dist2(p.x, p.y, x, y) <= c.range ** 2 && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) <= c.arc / 2;
    }, true);
    if (orbs && !c.echo) heal(world, p, (12 + c.level) * Math.min(5, orbs));
    return true;
  },
  // Key whistle.
  (c) => {
    field(c, 'lure', { x: c.x, y: c.y, r: c.radius, lure: 340 }, 1, (z) => {
      boom(c, z.x, z.y, z.r);
      strike(c, z.x, z.y, z.r, c.power);
    });
    return true;
  },
  // Ratchet rush: every crab runs the lane once.
  (c) => {
    const { p } = c;
    const x = p.x, y = p.y;
    const tx = x + Math.cos(c.dir) * c.length, ty = y + Math.sin(c.dir) * c.length;
    const squad = crabs(p);
    const runs = Math.max(1, squad.length);
    for (let k = 0; k < runs; k++) {
      const m = squad[k];
      if (m) Object.assign(m, { x, y, tx, ty, busy: c.a.duration + k * 0.08 });
      later(c.world, k * 0.08, () => lane(c, x, y, c.dir, c.length, c.width, c.power));
    }
    if (has(p, 'crew_blast')) {
      const rule = CARD_RULES.crew_blast;
      later(c.world, c.a.duration + runs * 0.08, () => {
        boom(c, tx, ty, rule.radius! * c.size);
        strike(c, tx, ty, rule.radius! * c.size, rule.perRobot!.damage * runs);
      });
    }
    return true;
  },
  // Mother cog: a giant crab that hunts for eight seconds.
  (c) => {
    const { world, p } = c;
    let pulseIn = 0, pulses = Math.ceil(c.duration);
    addZone(world, 'cog', {
      owner: p.id, x: p.x, y: p.y, r: c.radius, ttl: c.duration, every: 0,
      tick: (z) => {
        const dt = 1 / 30;
        const [i] = nearestEnemies(world, z.x, z.y, 900, 1);
        if (i !== undefined) {
          const dx = world.enemies.x[i] - z.x, dy = world.enemies.y[i] - z.y;
          const d = Math.hypot(dx, dy);
          if (d > 40) collide(world.map, z.x + (dx / d) * 390 * dt, z.y + (dy / d) * 390 * dt, 40, z);
        }
        pulseIn -= dt;
        if (pulseIn <= 1e-9 && pulses-- > 0) {
          pulseIn += 1;
          world.fx.push({ k: 'ring', x: z.x, y: z.y, r: z.r, o: p.id, ct: look(c) });
          strike(c, z.x, z.y, z.r, c.power);
        }
      },
    });
    return true;
  },
];

const torven: CastFn[] = [
  // Pinning fire: three volleys down a cone.
  (c) => {
    const { world, p } = c;
    const volley = () => {
      world.fx.push({ k: 'cone', x: p.x, y: p.y, r: c.range, a: c.dir, arc: c.arc, o: p.id, ct: look(c) });
      forEachInCone(world, p.x, p.y, c.dir, c.range, c.arc, (i) => {
        slowEnemy(world, i, 0.35, c.duration, 0.1, p);
        hit(c, i);
      });
    };
    volley();
    after(c, 0.5, volley);
    after(c, 1, volley);
    return true;
  },
  // Fog flash: thrown, so it lands a moment later.
  (c) => {
    warn(c, 0.35, { x: c.x, y: c.y, r: c.radius });
    later(c.world, 0.35, () => { boom(c, c.x, c.y, c.radius); strike(c, c.x, c.y, c.radius, c.power, c.duration); });
    return true;
  },
  // Covering fire: the lane keeps its angle and follows him.
  (c) => {
    const { p } = c;
    const shots = Math.ceil(c.duration / 0.5 - 1e-6);
    const fire = () => lane(c, p.x, p.y, c.dir, c.length, c.width, c.power);
    fire();
    for (let k = 1; k < shots; k++) after(c, k * 0.5, fire);
    return true;
  },
  // Wolf call: shelter, and carbine rounds that pin.
  (c) => {
    const lead = has(c.p, 'lead_the_pack');
    addZone(c.world, 'rally', {
      owner: c.p.id, x: c.x, y: c.y, r: c.radius, ttl: c.duration, every: 0, dr: 0.25, rally: true,
      follow: lead ? c.p.id : undefined, weaponRate: lead, tick: () => {},
    });
    return true;
  },
];

export const KITS: Record<HeroId, CastFn[]> = { pella, sivra, brontel, ombru, kestil, dorrum, veskir, nacreth, tullo, torven };

// ---------------------------------------------------------------- aiming and casting

/** How far ahead a circle or zone lands when it is aimed by facing alone. */
const FACING_REACH = 300;

// ---------------------------------------------------------------- full auto

/** The reach of an ability that has none of its own. */
const SELF_REACH = 250;

/** How far out an ability can hit, from the hero. */
function reachOf(p: Player, a: AbilityData): number {
  const area = p.stats.area;
  if (a.shape === 'line' || a.shape === 'dash') return a.length;
  if (a.shape === 'cone') return a.range * area;
  if (a.shape === 'ally') return a.range;
  return a.range + a.radius * area || SELF_REACH;
}

/** The zombies and the boss within a circle. Pods are not counted. */
function crowdAt(world: World, p: Player, reach: number) {
  let near = -1, best = Infinity, crowd = 0, boss = -1;
  const { x, y } = world.enemies;
  forEachInCircle(world, p.x, p.y, reach, (i) => {
    if (typeOf(world, i) === 'pod') return;
    crowd++;
    if (i === world.boss?.idx) boss = i;
    const d = dist2(p.x, p.y, x[i], y[i]);
    if (d < best) { best = d; near = i; }
  });
  return { near, boss, crowd };
}

/** What a cast is pointed at: the nearest zombie in reach, or the boss first for the ultimate. */
function targetOf(world: World, p: Player, slot: number): number {
  const { near, boss } = crowdAt(world, p, reachOf(p, abilityBar(p.hero)[slot]));
  return slot === 3 && boss >= 0 ? boss : near;
}

function met(world: World, p: Player, a: AbilityData, need: CastNeed): boolean {
  if ('enemies' in need) {
    const { boss, crowd } = crowdAt(world, p, need.within ?? reachOf(p, a));
    return boss >= 0 || crowd >= need.enemies; // the boss is always enough on her own
  }
  if ('allyBelowHp' in need) return alliesIn(world, p.x, p.y, reachOf(p, a)).some((o) => o.hp < o.stats.maxHp * need.allyBelowHp);
  if ('lostHpIn3s' in need) return !!p.past[0] && p.past[0].hp - p.hp >= p.stats.maxHp * need.lostHpIn3s;
  const from = p.dashFrom;
  if (!from || world.time > from.until) return false;
  let caught = 0;
  const len = Math.min(a.length, Math.hypot(from.x - p.x, from.y - p.y));
  forEachInLane(world, p.x, p.y, Math.atan2(from.y - p.y, from.x - p.x), len, a.width * p.stats.area, () => { caught++; });
  return caught >= need.enemiesOnTheWayBack;
}

/** A hostile shape on the ground, a warning or the spore wall itself. */
interface Threat { x: number; y: number; r: number; len?: number; a?: number; arc?: number; gap?: number }

/** Whether the blow would hurt a hero at this spot, by the rule its attack uses. */
function threatens(t: Threat, x: number, y: number): boolean {
  if (t.len) {
    const ux = Math.cos(t.a ?? 0), uy = Math.sin(t.a ?? 0);
    const along = (x - t.x) * ux + (y - t.y) * uy;
    // A wall hurts across its whole strip but for the gap. A lane is rounded at both ends.
    if ((t.gap ?? -1) >= 0) return inStrip(t, x, y, DASH_BODY) && Math.abs(along - t.gap!) > BOSS.wallGap / 2;
    const near = Math.max(0, Math.min(t.len, along));
    return Math.hypot(x - t.x - ux * near, y - t.y - uy * near) <= t.r + DASH_BODY;
  }
  const d = Math.hypot(x - t.x, y - t.y);
  // A disc takes a hero by their centre, a cone by their body.
  if (!t.arc) return d <= t.r;
  return d <= t.r + DASH_BODY && angleDiff(Math.atan2(y - t.y, x - t.x), t.a ?? 0) <= t.arc / 2;
}

const WALL = ZONE_KINDS.indexOf('wall');

/** Whether a hero standing here is inside an enemy or boss warning. */
const marked = (world: World, { x, y }: Point) =>
  world.telegraphs.some((t) => !t.owner && threatens(t, x, y))
  || world.zones.some((z) => !z.owner && z.kind === WALL && threatens(z, x, y));

/** The boss holds heroes on her arena every tick, so a preview is held there too. */
function held(world: World, at: Point): Point {
  if (world.boss && world.enemies.alive[world.boss.idx]) leash(world, world.boss, [at]);
  return at;
}

/** Where a dash would leave the hero, walked tick by tick on scratch coordinates. */
function landing(world: World, p: Player, way: Way): Point {
  const at = { x: p.x, y: p.y };
  for (const goal of way.path) {
    for (let left = way.legSeconds; left > 1e-9; left -= TICK) {
      dashStep(world, at, goal, left, TICK);
      held(world, at);
    }
  }
  return at;
}

/** Full auto does not move a hero into a warning. */
function dashesIntoDanger(world: World, p: Player, slot: number): boolean {
  const a = abilityBar(p.hero)[slot];
  // Unpick is a dash in all but name: it lands where the last one started.
  if (p.hero === 'kestil' && slot === 2) return !!p.dashFrom && marked(world, held(world, { x: p.dashFrom.x, y: p.dashFrom.y }));
  const sail = p.hero === 'kestil' && slot === 3;
  if (a.shape !== 'dash' && !sail) return false;
  const c = aim(world, p, slot);
  return marked(world, landing(world, p, sail ? sailWay(c, { x: p.x, y: p.y }) : dashWay(c)));
}

/** Full auto: R, F, E, then Q, so a dash does not get in the way of the ultimate. */
function autoCast(world: World, p: Player) {
  if (!ready(world, p, 'autoCast', AUTO_CAST.retrySeconds)) return;
  for (let slot = p.cd.length - 1; slot >= 0 && !p.dash; slot--) {
    const data = abilityBar(p.hero)[slot];
    if (world.team.level < data.unlockLevel || !hasUse(p, slot)) continue;
    const need = AUTO_CAST.byHero[p.hero][ABILITY_KEYS[slot]];
    if ([need].flat().some((n) => met(world, p, data, n)) && !dashesIntoDanger(world, p, slot)) cast(world, p, slot);
  }
}

/** Aims and sizes a cast. */
function aim(world: World, p: Player, slot: number): Cast {
  const a = abilityBar(p.hero)[slot];
  const level = world.team.level;
  const area = p.stats.area;
  const lasting = a.shape === 'dash' ? 1 : p.stats.duration * (slot === 3 && has(p, 'permanent_watch') ? 1.5 : 1);
  const size = byRank(p, 'wider_abilities', CARD_RULES.wider_abilities.size, 1);
  const c: Cast = {
    world, p, slot, a, level, size, power: a.damage + a.perLevel * level,
    dir: p.aim, x: p.x, y: p.y,
    radius: a.radius * area * size, range: a.shape === 'cone' ? a.range * area * size : a.range,
    length: a.length, width: a.width * area * size,
    arc: (a.angle * Math.PI) / 180, duration: a.duration * lasting,
  };
  if (a.shape === 'self' || a.shape === 'ally') return c;
  const circle = a.shape === 'circle' || a.shape === 'zone';
  if (circle && a.range === 0) return c;
  // Where the cast is pointed: the cursor, or on full auto the nearest zombie, else straight ahead.
  let distance = Math.min(a.range, FACING_REACH);
  if (p.aimMode === 'auto') {
    const i = targetOf(world, p, slot);
    c.dir = Math.atan2(p.faceY, p.faceX);
    if (i >= 0) {
      const { x, y } = world.enemies;
      c.dir = Math.atan2(y[i] - p.y, x[i] - p.x);
      distance = Math.min(a.range, Math.hypot(x[i] - p.x, y[i] - p.y));
    }
  } else {
    const dx = p.input.ax - p.x, dy = p.input.ay - p.y;
    if (p.aimMode === 'cursor') c.dir = Math.atan2(dy, dx);
    distance = Math.min(a.range, p.aimMode === 'cursor' ? Math.hypot(dx, dy) : p.aimDist);
  }
  if (circle) {
    c.x = p.x + Math.cos(c.dir) * distance;
    c.y = p.y + Math.sin(c.dir) * distance;
  }
  return c;
}

/** Casts one slot if it is unlocked, ready and has something to do. */
export function cast(world: World, p: Player, slot: number): boolean {
  const data = abilityBar(p.hero)[slot];
  if (world.team.level < data.unlockLevel || !hasUse(p, slot) || p.dash) return false;
  const c = aim(world, p, slot);
  const from = { x: p.x, y: p.y };
  p.counters.thief = 0;
  if (slot === 1) p.counters.cuts = 0; // Dash cut kills counts for each cast
  if (!KITS[p.hero][slot](c)) return false;
  if (has(p, 'casting_shield')) addShield(world, p, CARD_RULES.casting_shield.shield!, CARD_RULES.casting_shield.seconds!);
  if (slot === 0 && has(p, 'q_echo')) echo(c, from);

  // The shape of the cast, drawn in the player's colour.
  const centre = data.shape === 'circle' || data.shape === 'zone' || data.shape === 'ally' ? { x: c.x, y: c.y } : from;
  world.fx.push({
    k: 'cast', sh: data.shape, s: slot, x: Math.round(centre.x), y: Math.round(centre.y),
    a: data.shape === 'dash' && p.hero === 'pella' ? c.dir + Math.PI : c.dir,
    len: c.length, w: c.width,
    r: data.shape === 'cone' ? c.range : data.shape === 'self' ? 140 : data.shape === 'ally' ? 80 : c.radius,
    arc: c.arc, o: p.id, ct: look(c),
  });

  let wait = cooldownFor(data.cooldown, p.stats);
  if (slot === 1 || slot === 2) wait *= byRank(p, 'quick_e_f', CARD_RULES.quick_e_f.cooldown, 1);
  if (slot === 0 && has(p, 'quick_draw')) wait *= 0.75;
  if (slot === 3 && has(p, 'permanent_watch')) wait *= 0.4;
  if (slot < 3 && has(p, 'rapid_abilities')) wait *= 0.5;
  // Quick cast: every 4th Q, E or F is ready again at once.
  if (slot < 3 && hasSet(p, 'quick_cast') && (p.counters.casts = (p.counters.casts ?? 0) + 1) % 4 === 0) wait = 0;
  if (slot === 0 && has(p, 'two_charges')) {
    // The timer refills one use at a time.
    p.qUses--;
    if (!p.qFilling) p.cd[0] = wait;
    else if (wait === 0) p.cd[0] = 0;
    p.qFilling = true;
  } else p.cd[slot] = wait;
  if (slot === 1 && trigger(world, p, 'second_wind', 8)) heal(world, p, p.stats.maxHp * 0.06);
  if (slot === 2 && trigger(world, p, 'fuse_box', 12)) p.cd[0] = 0;
  if (slot === 3 && has(p, 'deadeye')) p.deadeyeUntil = world.time + 4;
  return true;
}

/** Q again, from the spot and with the aim of the first cast, for half the damage. */
function echo(first: Cast, from: { x: number; y: number }) {
  const { repeatAfter, damage } = CARD_RULES.q_echo;
  const { p } = first;
  after(first, repeatAfter!, () => {
    const now = { x: p.x, y: p.y };
    Object.assign(p, from);
    KITS[p.hero][0]({ ...first, power: first.power * (damage as number), echo: true });
    Object.assign(p, now);
  });
}

const hasUse = (p: Player, slot: number) => (slot === 0 && has(p, 'two_charges') ? p.qUses > 0 : p.cd[slot] <= 0);

/** Two Q charges: while a use is missing, the timer runs and each time it ends one comes back. */
function refill(p: Player) {
  const { charges } = CARD_RULES.two_charges;
  if (p.cd[0] > 0) { p.qFilling = true; return; }
  if (p.qFilling || p.qUses === 0) p.qUses = Math.min(charges!, p.qUses + 1);
  p.qFilling = p.qUses < charges!;
  if (p.qFilling) p.cd[0] = cooldownFor(abilityBar(p.hero)[0].cooldown, p.stats) * (has(p, 'quick_draw') ? 0.75 : 1);
}

export function updateAbilities(world: World, p: Player, dt: number) {
  for (let slot = 0; slot < p.cd.length; slot++) p.cd[slot] = Math.max(0, p.cd[slot] - dt);
  if (has(p, 'two_charges')) refill(p);
  if (p.dash) updateDash(world, p, dt);
  if (p.dash?.dodge) return; // a key pressed mid dodge is cast when it lands
  const pressed = p.queued;
  p.queued = 0;
  for (let slot = 0; slot < p.cd.length; slot++) if (pressed & slotBit(slot)) cast(world, p, slot);
  // Somebody who has dropped is not dashed about while they are gone.
  if (p.aimMode === 'auto' && !p.away) autoCast(world, p);
}
