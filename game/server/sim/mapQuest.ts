// The quest of the map itself: open from the first seconds until the boss arrives, next to the
// crate quests, with a reward that lasts the rest of the run.
import { MAP_QUESTS, type MapQuestRow, type Point, type QuestStep } from '../../shared/data/design';
import { ENEMY_SOFT_CAP, FULL_RUN_SECONDS, QUEST_CIRCLE, hpGrowth, questFillRate } from '../../shared/data/rules';
import { circleType } from '../../shared/protocol';
import { addTelegraph } from './effects';
import { forEachInCircle, hurtEnemy, isOrdinary, ringPoint, runMinutes, spawnEnemy } from './enemies';
import { ROLE } from './enemyPool';
import { dist2 } from './geometry';
import { circleCount, isAlive, refreshStats } from './players';
import type { World } from './world';

export interface QuestPoint {
  x: number; y: number; r: number;
  progress: number; // seconds searched or held, cans delivered
  need: number;
  done: boolean;
  /** A root cluster: its enemy slot and id, the HP last seen and when it was last hurt. */
  root?: { i: number; id: number; hp: number; hurtAt: number };
}

export interface Can { x: number; y: number; carrier: number }

export interface MapQuest {
  row: MapQuestRow;
  phase: 'active' | 'done' | 'failed';
  step: number;
  kind: QuestStep['kind'];
  points: QuestPoint[];
  cans: Can[];
  count: number;
  need: number;
  spawnIn: number;
}

const isShort = (world: World) => world.bossAt < FULL_RUN_SECONDS;
const secondsOf = (world: World, q: MapQuestRow, s: number) => s * (isShort(world) ? q.testRun.timeScale : 1);

function crowd(world: World, type: 'shambler' | 'runner', near: Point, count: number) {
  for (let k = 0; k < count && world.enemies.count < ENEMY_SOFT_CAP; k++) {
    const at = ringPoint(world, near, world.rng() * Math.PI * 2);
    const i = spawnEnemy(world, type, at.x, at.y);
    if (i >= 0) world.enemies.role[i] = ROLE.summon; // no XP, like other quest zombies
  }
}

const rootHp = (world: World, step: QuestStep) => step.hpPerPlayer! * world.playerCount * hpGrowth(runMinutes(world));

function startStep(world: World, q: MapQuest, index: number) {
  const step = q.row.steps[index];
  // A short run does fewer of the first step's parts.
  const take = <T>(list: T[]) => (isShort(world) && index === 0 ? list.slice(0, q.row.testRun.points) : list);
  const points = take(step.points ?? []);
  Object.assign(q, { step: index, kind: step.kind, count: 0, spawnIn: 0, cans: [], points: [] });
  const point = (p: Point, r: number, need: number): QuestPoint => ({ x: p.x, y: p.y, r, need, progress: 0, done: false });
  if (step.kind === 'search' || step.kind === 'hold' || step.kind === 'escort') {
    const spots = step.kind === 'escort' ? [step.path![0]] : points;
    q.points = spots.map((p) => point(p, step.radius! * QUEST_CIRCLE.scale, secondsOf(world, q.row, step.seconds!)));
    q.need = q.points.length;
  } else if (step.kind === 'carry') {
    q.cans = take(step.from!).map((c) => ({ x: c.x, y: c.y, carrier: 0 }));
    q.need = q.cans.length;
    const each = Math.min(step.perTarget!, Math.ceil(q.cans.length / step.to!.length));
    q.points = step.to!.map((p) => point(p, step.deliverRadius!, each));
  } else {
    q.points = points.map((p) => {
      const at = point(p, step.radius!, 1);
      const i = spawnEnemy(world, 'nest', p.x, p.y);
      if (i < 0) return { ...at, done: true };
      const { role, hp, maxHp, id } = world.enemies;
      role[i] = ROLE.root;
      hp[i] = maxHp[i] = rootHp(world, step);
      at.root = { i, id: id[i], hp: hp[i], hurtAt: world.time };
      return at;
    });
    q.need = q.points.length;
  }
}

export function startMapQuest(world: World) {
  const row = MAP_QUESTS[world.map.id];
  world.mapQuest = { row, phase: 'active', step: 0, kind: row.steps[0].kind, points: [], cans: [], count: 0, need: 0, spawnIn: 0 };
  startStep(world, world.mapQuest, 0);
}

function reward(world: World, q: MapQuest) {
  q.phase = 'done';
  const { stats, rule } = q.row.reward;
  if (rule?.dodgeCooldown) world.dodgeScale *= rule.dodgeCooldown;
  if (rule?.every) world.mortarIn = rule.every;
  for (const p of world.players) {
    p.revives += rule?.selfRevives ?? 0;
    p.bonus.push(...(stats ?? []));
    refreshStats(p);
  }
  const first = world.players[0];
  if (first) world.fx.push({ k: 'ring', x: first.x, y: first.y, r: 400, o: first.id, ct: circleType('buff') });
}

function alive(world: World, root: NonNullable<QuestPoint['root']>) {
  return world.enemies.alive[root.i] === 1 && world.enemies.id[root.i] === root.id;
}

function destroyStep(world: World, q: MapQuest, step: QuestStep, dt: number) {
  const { hp, maxHp } = world.enemies;
  q.spawnIn -= dt;
  const pulse = q.spawnIn <= 0;
  if (pulse) q.spawnIn = step.every!;
  for (const p of q.points) {
    const root = p.root;
    if (p.done || !root) continue;
    if (!alive(world, root)) {
      p.done = true;
      q.count++;
      continue;
    }
    const i = root.i;
    if (hp[i] < root.hp) root.hurtAt = world.time;
    // Its health follows the zombies' growth and keeps the same share.
    const max = rootHp(world, step);
    hp[i] *= max / maxHp[i];
    maxHp[i] = max;
    if (world.time - root.hurtAt >= step.healsAfter!) hp[i] = Math.min(max, hp[i] + max * step.healPerSecond! * dt);
    root.hp = hp[i];
    if (pulse && world.players.some((o) => isAlive(o) && dist2(o.x, o.y, p.x, p.y) <= step.withinOfPlayer! ** 2)) {
      crowd(world, step.spawn!, p, step.perPlayer! * world.playerCount);
    }
  }
}

function carryStep(world: World, q: MapQuest, step: QuestStep) {
  const players = world.players.filter(isAlive);
  q.cans = q.cans.filter((can) => {
    let carrier = players.find((p) => p.id === can.carrier);
    if (!carrier) {
      can.carrier = 0; // dropped where they fell
      carrier = players.find((p) => !q.cans.some((c) => c.carrier === p.id) && dist2(p.x, p.y, can.x, can.y) <= step.pickupRadius! ** 2);
      if (!carrier) return true;
      can.carrier = carrier.id;
    }
    can.x = carrier.x;
    can.y = carrier.y;
    const at = q.points.find((t) => !t.done && dist2(can.x, can.y, t.x, t.y) <= t.r ** 2);
    if (!at) return true;
    at.progress++;
    at.done = at.progress >= at.need;
    q.count++;
    return false;
  });
}

/** The point a share of the way along a route. */
export function pointAlong(path: readonly Point[], share: number): Point {
  const legs = path.slice(1).map((to, k) => Math.hypot(to.x - path[k].x, to.y - path[k].y));
  let left = Math.min(1, Math.max(0, share)) * legs.reduce((a, b) => a + b, 0);
  let k = 0;
  while (k < legs.length - 1 && left > legs[k]) left -= legs[k++];
  const t = legs[k] ? left / legs[k] : 0;
  return { x: path[k].x + (path[k + 1].x - path[k].x) * t, y: path[k].y + (path[k + 1].y - path[k].y) * t };
}

function timedStep(world: World, q: MapQuest, step: QuestStep, dt: number) {
  for (const p of q.points) {
    if (p.done) continue;
    const inside = circleCount(world.players.filter((o) => isAlive(o) && dist2(o.x, o.y, p.x, p.y) <= p.r ** 2));
    if (!inside) continue;
    p.progress += dt * questFillRate(inside);
    if (step.path) Object.assign(p, pointAlong(step.path, p.progress / p.need));
    if (p.progress >= p.need - 1e-9) {
      p.done = true;
      q.count++;
      continue;
    }
    if (step.every) {
      q.spawnIn -= dt;
      if (q.spawnIn <= 0) {
        q.spawnIn = step.every;
        crowd(world, step.spawn!, p, step.perPlayer! * world.playerCount);
      }
    }
  }
}

/** The camp's reward: a shell on the largest crowd, every so often, for the rest of the run. */
function mortar(world: World, dt: number) {
  if (world.mortarIn === null || (world.mortarIn -= dt) > 0) return;
  const rule = MAP_QUESTS.camp.reward.rule!;
  const { alive: live, x, y } = world.enemies;
  let best = -1, most = 0;
  for (let i = 0; i < world.enemies.high; i++) {
    if (!live[i] || !isOrdinary(world, i)) continue;
    let n = 0;
    forEachInCircle(world, x[i], y[i], rule.radius!, () => n++);
    if (n > most) { most = n; best = i; }
  }
  // Nothing to shell: look again in a moment.
  if (best < 0) { world.mortarIn = 1; return; }
  world.mortarIn = rule.every!;
  const at = { x: x[best], y: y[best] };
  addTelegraph(world, {
    ...at, r: rule.radius!, t: rule.warnSeconds!, owner: world.players[0]?.id ?? 0,
    fire: () => {
      world.fx.push({ k: 'boom', ...at, r: rule.radius!, o: world.players[0]?.id ?? 0, ct: circleType('damage') });
      forEachInCircle(world, at.x, at.y, rule.radius!, (i) => hurtEnemy(world, i, rule.damage!, null));
    },
  });
}

export function updateMapQuest(world: World, dt: number) {
  mortar(world, dt);
  const q = world.mapQuest;
  if (!q) {
    if (world.spawning && !world.boss && world.time >= MAP_QUESTS[world.map.id].availableFrom) startMapQuest(world);
    return;
  }
  if (q.phase !== 'active') return;
  if (world.boss) {
    q.phase = 'failed';
    for (const p of q.points) if (p.root && alive(world, p.root)) world.enemies.release(p.root.i);
    q.cans = [];
    return;
  }
  const step = q.row.steps[q.step];
  if (step.kind === 'destroy') destroyStep(world, q, step, dt);
  else if (step.kind === 'carry') carryStep(world, q, step);
  else timedStep(world, q, step, dt);
  if (q.count < q.need) return;
  const done = step.onDone;
  const anchor = q.points[q.points.length - 1];
  if (done && anchor) crowd(world, done.spawn, anchor, done.perPlayer * world.playerCount);
  if (q.step + 1 < q.row.steps.length) startStep(world, q, q.step + 1);
  else reward(world, q);
}
