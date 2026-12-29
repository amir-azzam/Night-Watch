// The crate timetable and the four quests a crate can start.
import { MAP_SIZE, type EventZone } from '../../shared/data/map';
import { QUEST_CIRCLE, questFillRate, questScale } from '../../shared/data/rules';
import type { QuestKind } from '../../shared/types';
import { circleType } from '../../shared/protocol';
import { ringPoint, spawnEnemy } from './enemies';
import { ROLE } from './enemyPool';
import { collide, dist2 } from './geometry';
import { CRATE_ITEM_QUESTS } from './loot';
import { FlowField, pointAtWalk } from './nav';
import { addShield, circleCount, heal, isAlive, type Player } from './players';
import { runTime } from './timeline';
import type { World } from './world';

export interface Drop {
  at: number; // full-run seconds
  kind: QuestKind;
  limit: number; // seconds for the quest once opened
  reward: 'heal' | 'card' | 'shield' | 'damage';
}

export const DROPS: Drop[] = [
  { at: 90, kind: 'domination', limit: 75, reward: 'heal' },
  { at: 270, kind: 'flag', limit: 90, reward: 'card' },
  { at: 450, kind: 'defend', limit: 60, reward: 'shield' },
  { at: 630, kind: 'hunt', limit: 75, reward: 'card' },
  { at: 780, kind: 'domination', limit: 70, reward: 'damage' },
];

export const CRATE = { warn: 10, wait: 40, reach: 100, hold: 1 };
export const DOMINATION = { radius: 180 * QUEST_CIRCLE.scale, seconds: 10 };
export const FLAG = { touch: 80, deliver: 120, runners: 2, every: 6, recover: 12 };
export const DEFEND = { hp: 1200, hpPerPlayer: 400, every: 5, shamblers: 3, dps: 35, range: 90, from: 700 };
export const HUNT = { hp: 2400, walk: 700 };

export interface CapturePoint { x: number; y: number; r: number; progress: number; need: number; done: boolean }

export interface Quest {
  drop: Drop;
  kind: QuestKind;
  phase: 'marked' | 'waiting' | 'active';
  x: number; y: number; // the crate
  left: number; // seconds left in this phase
  hold: number; // seconds the crate has been worked on
  zones: CapturePoint[];
  flag: { x: number; y: number; dropLeft: number } | null; // dropLeft above 0 once dropped
  base: { x: number; y: number } | null;
  carrier: number; // player id, 0 = nobody
  generator: { x: number; y: number; hp: number; mhp: number } | null;
  hunt: { i: number; id: number } | null;
  field: FlowField; // the way to the crate, for zombies that go for the generator
  summons: [slot: number, id: number][];
  spawnIn: number;
}

export interface QuestStats { marked: number; started: number; succeeded: number; failed: number }

/** How the last opened quest ended, kept until `until` so the screen can say so. */
export interface QuestResult { kind: QuestKind; ok: boolean; reward: string; until: number }

const REWARD_TEXT: Record<Drop['reward'], string> = {
  heal: 'Team healed 25%', card: 'Access card', shield: '+300 shield', damage: '+20% damage',
};

const scaleOf = (world: World) => questScale(world.bossAt);

export function teamCentre(world: World) {
  const alive = world.players.filter(isAlive);
  const list = alive.length ? alive : world.players;
  if (!list.length) return world.map.spawn;
  return { x: list.reduce((s, p) => s + p.x, 0) / list.length, y: list.reduce((s, p) => s + p.y, 0) / list.length };
}

const zonesOf = (world: World, kind: EventZone['kind']) => world.map.zones.filter((z) => z.kind === kind);

const nearestTo = <T extends { x: number; y: number }>(list: T[], at: { x: number; y: number }) =>
  [...list].sort((a, b) => dist2(a.x, a.y, at.x, at.y) - dist2(b.x, b.y, at.x, at.y));

/** A walkable point that far along the paths from the crate. */
function sample(world: World, field: FlowField, walk: number, from: { x: number; y: number }) {
  const found = pointAtWalk(field, walk, world.rng);
  if (found) return found;
  const a = world.rng() * Math.PI * 2;
  const out = { x: from.x, y: from.y };
  collide(world.map, from.x + Math.cos(a) * walk, from.y + Math.sin(a) * walk, 40, out);
  return out;
}

/** The nearest crate spot nobody has used, that the team can walk to. */
function crateSpot(world: World) {
  const centre = teamCentre(world);
  const paths = new FlowField();
  paths.build(world.map, centre.x, centre.y);
  let spots = zonesOf(world, 'crate').filter((z) => paths.reaches(z.x, z.y));
  let fresh = spots.filter((z) => !world.usedCrates.has(z));
  if (!fresh.length) {
    world.usedCrates.clear();
    fresh = spots;
  }
  const [spot] = nearestTo(fresh, centre);
  if (!spot) return sample(world, paths, 600, centre);
  world.usedCrates.add(spot);
  return { x: spot.x, y: spot.y };
}

export function markCrate(world: World, drop: Drop) {
  const at = crateSpot(world);
  const field = new FlowField();
  field.build(world.map, at.x, at.y);
  world.quest = {
    drop, kind: drop.kind, phase: 'marked', x: at.x, y: at.y, left: CRATE.warn * scaleOf(world), hold: 0,
    zones: [], flag: null, base: null, carrier: 0, generator: null, hunt: null, field, summons: [], spawnIn: 0,
  };
  world.questStats.marked++;
  world.questResult = null;
}

/** Spawns a quest zombie: no XP, no drops, gone when the quest ends. */
function summon(world: World, q: Quest, type: 'shambler' | 'runner' | 'brute', x: number, y: number) {
  const i = spawnEnemy(world, type, x, y);
  if (i < 0) return -1;
  world.enemies.role[i] = ROLE.summon;
  q.summons.push([i, world.enemies.id[i]]);
  return i;
}

/** Opens the crate and sets the quest going. */
export function startQuest(world: World) {
  const q = world.quest!;
  const scale = scaleOf(world);
  const P = world.playerCount;
  q.phase = 'active';
  q.left = q.drop.limit * scale;
  world.questStats.started++;
  switch (q.kind) {
    case 'domination': {
      const spots: { x: number; y: number }[] = nearestTo(zonesOf(world, 'domination'), q).slice(0, P <= 2 ? 2 : 3);
      while (spots.length < (P <= 2 ? 2 : 3)) spots.push(sample(world, q.field, 600, q));
      q.zones = spots.map((z) => ({ x: z.x, y: z.y, r: DOMINATION.radius, progress: 0, need: DOMINATION.seconds * scale, done: false }));
      break;
    }
    case 'flag': {
      const [flag] = nearestTo(zonesOf(world, 'flag'), q);
      const at = flag ?? sample(world, q.field, 600, q);
      const [base] = nearestTo(zonesOf(world, 'flag_base'), at);
      q.flag = { x: at.x, y: at.y, dropLeft: 0 };
      q.base = base ? { x: base.x, y: base.y } : sample(world, q.field, 1200, q);
      break;
    }
    case 'defend': {
      const hp = Math.round((DEFEND.hp + DEFEND.hpPerPlayer * P) * scale);
      q.generator = { x: q.x, y: q.y, hp, mhp: hp };
      break;
    }
    case 'hunt': {
      const at = sample(world, q.field, HUNT.walk, q);
      const i = summon(world, q, 'brute', at.x, at.y);
      if (i < 0) break;
      const { hp, maxHp, role, id } = world.enemies;
      hp[i] = maxHp[i] = Math.round(HUNT.hp * P * scale);
      role[i] = ROLE.summon | ROLE.hunted;
      q.hunt = { i, id: id[i] };
      break;
    }
  }
}

/** Ends the quest, takes its zombies with it and pays out on success. */
export function endQuest(world: World, success: boolean) {
  const q = world.quest;
  if (!q) return;
  for (const [i, id] of q.summons) if (world.enemies.alive[i] && world.enemies.id[i] === id) world.enemies.release(i);
  world.quest = null;
  if (q.phase !== 'active') return;
  const item = CRATE_ITEM_QUESTS.includes(DROPS.indexOf(q.drop) + 1);
  const reward = success ? `${REWARD_TEXT[q.drop.reward]}${item ? ' + item' : ''}` : '';
  world.questResult = { kind: q.kind, ok: success, reward, until: world.time + (success ? 3 : 2) };
  if (!success) { world.questStats.failed++; return; }
  world.questStats.succeeded++;
  if (item) world.pickQueue.push('item');
  world.fx.push({ k: 'ring', x: q.x, y: q.y, r: 260, o: world.players[0]?.id ?? 0, ct: circleType('buff') });
  if (q.drop.reward === 'card') world.pickQueue.push('card');
  for (const p of world.players) {
    if (q.drop.reward === 'heal') heal(world, p, p.stats.maxHp * 0.25);
    else if (q.drop.reward === 'shield') addShield(world, p, 300, 45);
    else if (q.drop.reward === 'damage') p.damageUntil = world.time + 120 * scaleOf(world);
  }
}

const touching = (p: Player, at: { x: number; y: number }, r: number) => dist2(p.x, p.y, at.x, at.y) <= r * r;

function domination(world: World, q: Quest, players: Player[], dt: number) {
  for (const z of q.zones) {
    if (z.done) continue;
    // It waits while empty. Zombies inside do not hold it up.
    const inside = circleCount(players.filter((p) => touching(p, z, z.r)));
    if (!inside) continue;
    z.progress += dt * questFillRate(inside);
    z.done = z.progress >= z.need - 1e-9;
  }
  if (q.zones.every((z) => z.done)) endQuest(world, true);
}

function captureFlag(world: World, q: Quest, players: Player[], dt: number) {
  const flag = q.flag!;
  let carrier = players.find((p) => p.id === q.carrier);
  if (q.carrier && !carrier) {
    // The carrier went down. The flag stays where they fell.
    q.carrier = 0;
    flag.dropLeft = FLAG.recover * scaleOf(world);
  }
  if (!carrier) {
    carrier = players.find((p) => touching(p, flag, FLAG.touch));
    if (carrier) {
      q.carrier = carrier.id;
      flag.dropLeft = 0;
      for (const [i, id] of q.summons) if (world.enemies.id[i] === id) world.enemies.chase[i] = carrier.id;
    } else if (flag.dropLeft > 0) {
      flag.dropLeft -= dt;
      if (flag.dropLeft <= 0) endQuest(world, false);
      return;
    }
  }
  if (!carrier) return;
  flag.x = carrier.x;
  flag.y = carrier.y;
  if (touching(carrier, q.base!, FLAG.deliver)) return endQuest(world, true);
  q.spawnIn -= dt;
  if (q.spawnIn > 0) return;
  q.spawnIn = FLAG.every;
  for (let k = 0; k < FLAG.runners * world.playerCount; k++) {
    const at = ringPoint(world, carrier, world.rng() * Math.PI * 2);
    const i = summon(world, q, 'runner', at.x, at.y);
    if (i >= 0) world.enemies.chase[i] = carrier.id;
  }
}

function defend(world: World, q: Quest, dt: number) {
  const g = q.generator!;
  q.spawnIn -= dt;
  if (q.spawnIn <= 0) {
    q.spawnIn = DEFEND.every;
    const a = world.rng() * Math.PI * 2;
    const from = sample(world, q.field, DEFEND.from, { x: g.x + Math.cos(a) * DEFEND.from, y: g.y + Math.sin(a) * DEFEND.from });
    for (let k = 0; k < DEFEND.shamblers * world.playerCount; k++) {
      const x = Math.min(MAP_SIZE - 40, Math.max(40, from.x + (world.rng() - 0.5) * 120));
      const i = summon(world, q, 'shambler', x, from.y + (world.rng() - 0.5) * 120);
      if (i >= 0) world.enemies.role[i] = ROLE.summon | ROLE.siege;
    }
  }
  const { alive, id, x, y, stunUntil } = world.enemies;
  for (const [i, enemy] of q.summons) {
    if (!alive[i] || id[i] !== enemy || stunUntil[i] > world.time) continue;
    if (dist2(x[i], y[i], g.x, g.y) <= DEFEND.range ** 2) g.hp -= DEFEND.dps * dt;
  }
  if (g.hp <= 0) endQuest(world, false);
}

/** Marks the next crate when its time comes. A crate waits while a quest is still running. */
export function updateQuestSchedule(world: World) {
  const drop = DROPS[world.dropIndex];
  if (!drop || world.quest || world.boss) return;
  if (world.time < runTime(world.bossAt, drop.at) - CRATE.warn * scaleOf(world)) return;
  world.dropIndex++;
  markCrate(world, drop);
}

export function updateQuest(world: World, dt: number) {
  if (world.questResult && world.time >= world.questResult.until) world.questResult = null;
  const q = world.quest;
  if (!q) return;
  if (world.boss) return endQuest(world, false);
  const players = world.players.filter(isAlive);
  q.left -= dt;
  if (q.phase === 'marked') {
    if (q.left <= 0) {
      q.phase = 'waiting';
      q.left = CRATE.wait * scaleOf(world);
    }
    return;
  }
  if (q.phase === 'waiting') {
    const working = players.some((p) => touching(p, q, CRATE.reach));
    q.hold = working ? q.hold + dt : 0;
    if (q.hold >= CRATE.hold - 1e-9) startQuest(world);
    else if (q.left <= 0) endQuest(world, false);
    return;
  }
  if (q.kind === 'domination') domination(world, q, players, dt);
  else if (q.kind === 'flag') captureFlag(world, q, players, dt);
  else if (q.kind === 'defend') defend(world, q, dt);
  else if (!q.hunt || !world.enemies.alive[q.hunt.i] || world.enemies.id[q.hunt.i] !== q.hunt.id) endQuest(world, !!q.hunt);
  // Success is settled before the clock runs out on the same step. A generator that lasted is a success.
  if (world.quest === q && q.left <= 0) endQuest(world, q.kind === 'defend');
}
