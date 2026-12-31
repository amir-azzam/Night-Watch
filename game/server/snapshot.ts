// Turns the world into what one player needs to draw. Pure, no sockets.
import { cardOffer, type LiveState } from '../shared/data/cards';
import { classItems } from './sim/stats';
import { WEAPONS } from '../shared/data/weapons';
import { abilityBar } from '../shared/data/abilityBar';
import { REVIVE_SECONDS, xpToNext } from '../shared/data/rules';
import {
  AURAS, AURA_RADIUS, EF, PICKUP_KINDS, PROJ_KINDS,
  type AuraId, type BossSnap, type Fx, type MapQuestSnap, type PauseSnap, type PlayerSnap, type QuestSnap, type SelfSnap, type Snapshot,
} from '../shared/protocol';
import { BOSS } from '../shared/data/boss';
import { ENEMY_TYPES } from '../shared/types';
import type { MapId } from '../shared/data/map';
import { CRATE } from './sim/quests';
import { enrageCountdown } from './sim/boss';
import { has, hasItem, hasSet, isAlive, moveSpeedOf, type Player } from './sim/players';
import { anyNear, setOfItem, setProgress, slotsOf, wingPositions } from './sim/builds';
import { ROLE } from './sim/enemyPool';
import { evoNeed, evoReady, evolved } from './sim/evolution';
import { chestOpenSeconds } from './sim/loot';
import { isKept } from './sim/pickups';
import { bladePositions, rowOf } from './sim/weapons';
import type { World } from './sim/world';
import { pausesLeft, votesNeeded } from './sim/pause';

// Half extents of what a client can see, plus a margin so nothing pops in at the edge.
const CULL_X = 1300;
const CULL_Y = 800;

const RUNNER = ENEMY_TYPES.indexOf('runner');

const r = Math.round;
const r2 = (v: number) => Math.round(v * 100) / 100;

/** The rings a hero carries, as bits in the order of AURAS. A hero who is down carries none. */
function aurasOf(world: World, p: Player): number {
  if (!isAlive(p)) return 0;
  const on: Record<AuraId, boolean> = {
    wall: hasSet(p, 'wall'),
    bodyguard: hasSet(p, 'bodyguard'),
    field_command: hasSet(p, 'field_command'),
    field_radio: hasItem(p, 'field_radio'),
    side_by_side: has(p, 'side_by_side') && anyNear(world, p.x, p.y, AURA_RADIUS.side_by_side, (o) => o !== p),
    shared_healing: has(p, 'shared_healing'),
    shared_power: has(p, 'shared_power'),
  };
  return AURAS.reduce((bits, id, i) => bits | (on[id] ? 1 << i : 0), 0);
}

function playerSnap(world: World, p: Player, ping: number): PlayerSnap {
  const life = p.life;
  const aura = p.weapons.find((w) => WEAPONS[w.id].kind === 'aura');
  return {
    id: p.id, n: p.name, h: p.hero,
    // To the hundredth: the browser predicts from this, and half a unit can decide which way round a prop.
    x: r2(p.x), y: r2(p.y),
    hp: r(p.hp), mhp: r(p.stats.maxHp), sh: r(p.shield),
    ls: life.kind === 'alive' ? 0 : life.kind === 'downed' ? 1 : 2,
    lt: life.kind === 'downed' ? r2(life.timeLeft) : life.kind === 'dead' ? r2(Math.max(0, life.respawnIn)) : 0,
    rv: life.kind === 'downed' ? r2(life.revive / REVIVE_SECONDS) : 0,
    inv: world.time < p.invulnUntil,
    aim: r2(p.aim),
    aura: aura ? r(rowOf(WEAPONS[aura.id], aura).area * p.stats.area) : 0,
    c: p.slot,
    pg: ping,
    dsh: p.dash !== null,
    ...(p.dash?.dodge === true ? { dodging: true as const } : {}),
    ev: evolved(p),
    away: p.away,
    au: aurasOf(world, p),
  };
}

/** Everything that is the same for every viewer in this frame. Build once, reuse per player. */
export function sharedFrame(world: World, pings: ReadonlyMap<number, number> = new Map()) {
  const projectiles: { x: number; y: number; row: number[] }[] = [];
  for (const q of world.projectiles) {
    const angle = Math.atan2(q.vy, q.vx);
    projectiles.push({ x: q.x, y: q.y, row: [q.id, q.kind, r(q.x), r(q.y), r2(angle), r(q.r), q.owner] });
  }
  const blade = PROJ_KINDS.indexOf('blade');
  for (const p of world.players) {
    if (!isAlive(p)) continue;
    let n = 0;
    for (const ws of p.weapons) {
      if (WEAPONS[ws.id].kind !== 'orbit' || ws.orbitLeft <= 0) continue;
      for (const b of bladePositions(p, ws)) {
        // Negative ids keep blades apart from projectile ids.
        projectiles.push({ x: b.x, y: b.y, row: [-(p.id * 100 + n++), blade, r(b.x), r(b.y), r2(b.a), ws.evolved ? 60 : 34, p.id] });
      }
    }
  }

  const crab = PROJ_KINDS.indexOf('crab'), drone = PROJ_KINDS.indexOf('drone');
  for (const p of world.players) {
    if (!isAlive(p)) continue;
    let n = 0;
    for (const ws of p.weapons) {
      const kind = WEAPONS[ws.id].kind;
      if (kind !== 'crab' && kind !== 'drone') continue;
      for (const m of ws.minions) {
        const a = Math.atan2(m.ty - m.y, m.tx - m.x);
        projectiles.push({ x: m.x, y: m.y, row: [-(p.id * 100 + 50 + n++), kind === 'crab' ? crab : drone, r(m.x), r(m.y), r2(a), ws.evolved ? 30 : 24, p.id] });
      }
    }
  }

  for (const p of world.players) {
    if (!isAlive(p) || !has(p, 'drone_wing')) continue;
    for (const [n, m] of wingPositions(world, p).entries()) {
      projectiles.push({ x: m.x, y: m.y, row: [-(p.id * 100 + 80 + n), drone, r(m.x), r(m.y), r2(m.a), 24, p.id] });
    }
  }

  const b = world.boss;
  const boss: BossSnap | null = b && world.enemies.alive[b.idx]
    ? {
        hp: r(world.enemies.hp[b.idx]), mhp: r(world.enemies.maxHp[b.idx]),
        enraged: b.enraged, enrageIn: r2(enrageCountdown(b)), stunned: b.stun > 0,
        mark: b.mode.k === 'mark' ? b.mode.target : 0,
        arena: [r(b.arena.x), r(b.arena.y), BOSS.leash],
      }
    : null;

  return { players: world.players.map((p) => playerSnap(world, p, pings.get(p.id) ?? -1)), projectiles, boss, fx: world.fx as Fx[] };
}

export type SharedFrame = ReturnType<typeof sharedFrame>;

function questSnap(world: World): QuestSnap | null {
  const q = world.quest;
  if (!q) return null;
  const e = world.enemies;
  const hunted = q.hunt && e.alive[q.hunt.i] && e.id[q.hunt.i] === q.hunt.id ? q.hunt.i : -1;
  return {
    kind: q.kind, phase: q.phase, x: r(q.x), y: r(q.y), left: r2(Math.max(0, q.left)), hold: r2(Math.min(1, q.hold / CRATE.hold)),
    zones: q.zones.map((z) => [r(z.x), r(z.y), z.r, r2(Math.min(1, z.progress / z.need))]),
    flag: q.flag ? [r(q.flag.x), r(q.flag.y), q.carrier, r2(Math.max(0, q.flag.dropLeft))] : null,
    base: q.base ? [r(q.base.x), r(q.base.y)] : null,
    gen: q.generator ? [r(q.generator.x), r(q.generator.y), r(Math.max(0, q.generator.hp)), q.generator.mhp] : null,
    hunt: hunted >= 0 ? [r(e.x[hunted]), r(e.y[hunted]), r(e.hp[hunted]), r(e.maxHp[hunted])] : null,
  };
}

function evoSnap(world: World, p: Player): SelfSnap['evo'] {
  const need = evoNeed(world, p.hero);
  return { n: Math.min(need, Math.floor(p.evo + 1e-6)), need, state: evolved(p) ? 'evolved' : evoReady(world, p) ? 'ready' : 'working' };
}

function mapQuestSnap(world: World): MapQuestSnap | null {
  const q = world.mapQuest;
  if (!q) return null;
  const e = world.enemies;
  const done = q.phase === 'done';
  return {
    id: q.row.id, phase: q.phase, step: q.step, kind: q.kind, count: q.count, need: q.need,
    points: q.points.map((p) => {
      const root = p.root && e.alive[p.root.i] && e.id[p.root.i] === p.root.id ? p.root.i : -1;
      // A root cluster shows the health left, everything else how far along it is.
      const share = q.kind === 'destroy' ? (root < 0 ? 0 : e.hp[root] / e.maxHp[root]) : p.progress / p.need;
      return [r(p.x), r(p.y), p.r, r2(Math.min(1, share)), p.done || done ? 1 : 0];
    }),
    cans: q.cans.map((c) => [r(c.x), r(c.y), c.carrier]),
    path: q.kind === 'escort' ? q.row.steps[q.step].path!.map((p) => [p.x, p.y]) : null,
  };
}

const chestSnap = (world: World): Snapshot['chest'] => (world.chest
  ? { x: r(world.chest.x), y: r(world.chest.y), left: Math.ceil(world.chest.left), hold: r2(Math.min(1, world.chest.hold / chestOpenSeconds)) }
  : null);

function pauseSnap(world: World): PauseSnap | null {
  const { paused, voted, vote } = world.pause;
  if (!paused && !vote) return null;
  return {
    paused,
    voted,
    vote: vote ? { yes: [...vote.yes], no: [...vote.no], need: votesNeeded(world), left: Math.ceil(vote.left) } : null,
  };
}

/** Effects with a length are kept while any part of them could be on screen. */
const fxReach = (f: Extract<Fx, { x: number }>) => (f.k === 'beam' ? f.len : f.k === 'cast' ? Math.max(f.r, f.len) : f.r);

const liveState = (p: Player): LiveState => ({
  items: p.items.length,
  classItems: classItems(p.hero, p.items),
  weapons: p.weapons.length,
  sets: p.sets.size,
  hpShare: p.hp / p.stats.maxHp,
  glassCannon: has(p, 'glass_cannon'),
});

export function snapshotFor(
  world: World, viewerId: number, host: number, shared: SharedFrame, serverMs: number, map: MapId = 'city',
): Snapshot {
  const me = world.players.find((p) => p.id === viewerId) ?? null;
  // The camera follows the viewer, or a teammate while the viewer is dead. The client does the same.
  const focus = me && me.life.kind !== 'dead' ? me : (world.players.find(isAlive) ?? me ?? world.players[0]);
  const fx = focus?.x ?? 0, fy = focus?.y ?? 0;
  const seen = (x: number, y: number, pad = 0) => Math.abs(x - fx) < CULL_X + pad && Math.abs(y - fy) < CULL_Y + pad;

  const pool = world.enemies;
  const e: number[] = [];
  for (let i = 0; i < pool.high; i++) {
    if (!pool.alive[i] || !seen(pool.x[i], pool.y[i])) continue;
    let flags = 0;
    if (pool.swell[i] > 0) flags |= EF.swell;
    if (pool.slowUntil[i] > world.time) flags |= EF.slow;
    if (pool.stunUntil[i] > world.time) flags |= EF.stun;
    if (pool.hitUntil[i] > world.time) flags |= EF.hit;
    if (pool.role[i] & ROLE.root) flags |= EF.root;
    if (pool.type[i] === RUNNER && pool.rush[i] > 0) flags |= EF.rush;
    e.push(pool.id[i], pool.type[i], r(pool.x[i]), r(pool.y[i]), Math.max(0, r((pool.hp[i] / pool.maxHp[i]) * 100)), flags);
  }

  const s = world.state;
  const pr: number[] = [];
  for (const q of shared.projectiles) if (seen(q.x, q.y)) pr.push(...q.row);

  return {
    t: 's',
    st: serverMs,
    ph: s.kind,
    time: r2(world.time),
    bossAt: world.bossAt,
    difficulty: world.difficulty,
    team: {
      xp: r(world.team.xp), level: world.team.level, gold: r(world.team.gold), kills: world.team.kills,
      next: xpToNext(world.team.level),
    },
    ps: shared.players,
    me: me
      ? {
          w: me.weapons.map((w) => [w.id, w.level, w.evolved ? 1 : 0]),
          p: me.passives.map((x) => [x.id, x.stacks]),
          // A stored Q use reads as ready, whatever the timer of the next one says.
          ab: abilityBar(me.hero).map((slot, i) => (slot && world.team.level >= slot.unlockLevel
            ? r2(i === 0 && has(me, 'two_charges') && me.qUses > 0 ? 0 : me.cd[i]) : -1)),
          qUses: has(me, 'two_charges') ? me.qUses : -1,
          // What the client predicts with: carrying the flag is slower, a slip seam faster.
          // While paused: no speed and no dodge, so the browser does not predict a walk.
          speed: world.pause.paused ? 0 : r2(moveSpeedOf(world, me)),
          pick: r(me.stats.pickup),
          dodge: r2(Math.max(world.pause.paused ? 0.1 : 0, me.dodgeReadyAt - world.time)),
          ack: me.input.s ?? 0,
          items: me.items,
          slots: slotsOf(me),
          sets: setProgress(me),
          evo: evoSnap(world, me),
          rerolls: me.rerolls,
          revives: me.revives,
          pauses: pausesLeft(world, me.id),
        }
      : null,
    e,
    pr,
    z: world.zones
      .filter((z) => seen(z.x, z.y, z.r + (z.len ?? 0)))
      .map((z) => [z.kind, r(z.x), r(z.y), r(z.r), z.owner, r2(z.a ?? 0), r(z.len ?? 0), r(z.gap ?? -1)]),
    tg: world.telegraphs
      .filter((t) => seen(t.x, t.y, t.len + t.r))
      .map((t) => ({ id: t.id, x: r(t.x), y: r(t.y), r: r(t.r), len: r(t.len), a: r2(t.a), p: r2(1 - t.t / t.dur), o: t.owner, arc: r2(t.arc), gap: r(t.gap), ct: t.ct })),
    pk: world.pickups
      .filter((k) => seen(k.x, k.y) || isKept(k.kind))
      .map((k) => [k.id, k.kind, r(k.x), r(k.y)]),
    fx: shared.fx.filter((f) => f.k === 'nova' || (f.k === 'chain' ? seen(f.pts[0], f.pts[1], 600) : seen(f.x, f.y, fxReach(f)))),
    boss: shared.boss,
    lu: s.kind === 'levelup'
      ? {
          r: s.round, source: s.source, left: r2(Math.max(0, s.timeLeft)),
          choices: me?.choices?.map((c) => cardOffer(c, c.t === 'item' ? setOfItem(me, c.id) : null, me.weapons.map((w) => w.id), liveState(me))) ?? null,
          waiting: world.players.filter((p) => p.choices).map((p) => p.id),
        }
      : null,
    cd: s.kind === 'countdown' ? r2(s.timeLeft) : 0,
    q: questSnap(world),
    // null, not absent: the wire only sends keys that changed, so a gone one would linger.
    qr: world.questResult ? { k: world.questResult.kind, ok: world.questResult.ok, r: world.questResult.reward } : null,
    mq: mapQuestSnap(world),
    chest: chestSnap(world),
    pause: pauseSnap(world),
    map,
    lost: s.kind === 'lost' ? s.reason : null,
    host,
  };
}
