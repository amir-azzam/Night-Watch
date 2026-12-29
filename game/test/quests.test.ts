import { describe, expect, it } from 'vitest';
import { spawnEnemy } from '../server/sim/enemies';
import { ROLE } from '../server/sim/enemyPool';
import { CRATE, DOMINATION, DROPS, endQuest, markCrate, startQuest } from '../server/sim/quests';
import { startMapQuest } from '../server/sim/mapQuest';
import { FlowField } from '../server/sim/nav';
import { World } from '../server/sim/world';
import { sharedFrame, snapshotFor } from '../server/snapshot';
import { snapshotDecoder, snapshotEncoder } from '../shared/wire';
import { MAPS } from '../shared/data/map';
import { damagePlayer } from '../server/sim/players';
import { payoutFor } from '../server/sim/payout';
import type { HeroId, QuestKind } from '../shared/types';
import { arena, DT, run, takePicks } from './helpers';

const dropOf = (kind: QuestKind) => DROPS.find((d) => d.kind === kind)!;

function opened(kind: QuestKind, heroes: Parameters<typeof arena>[0] = ['pella', 'sivra'], runSeconds = 900) {
  const world = arena(heroes, { runSeconds });
  for (const p of world.players) p.weapons = [];
  markCrate(world, dropOf(kind));
  startQuest(world);
  return world;
}

function play(world: World, seconds: number) {
  for (let t = 0; t < seconds - 1e-9; t += DT) {
    for (const p of world.players) p.invulnUntil = Infinity;
    world.step(DT);
  }
}

const put = (world: World, n: number, at: { x: number; y: number }) => {
  world.players[n].x = at.x;
  world.players[n].y = at.y;
};

describe('crates', () => {
  it('marks the first crate before 1:30, or 0:30 in a test run', () => {
    for (const [runSeconds, drop] of [[900, 90], [300, 30]] as const) {
      const world = arena(['pella'], { runSeconds });
      world.spawning = true;
      world.players[0].weapons = [];
      world.time = drop - CRATE.warn - 1;
      play(world, 0.5);
      expect(world.quest).toBeNull();
      play(world, CRATE.warn + 1);
      expect(world.quest?.kind).toBe('domination');
      play(world, 1);
      expect(world.quest?.phase).toBe('waiting');
    }
  });

  it('opens when a hero stands beside it for a second', () => {
    const world = arena();
    markCrate(world, dropOf('domination'));
    play(world, CRATE.warn + 0.1);
    const beside = { x: world.quest!.x + 50, y: world.quest!.y };
    put(world, 0, beside);
    play(world, 0.5);
    put(world, 0, { x: beside.x + 500, y: beside.y });
    play(world, 0.1);
    expect(world.quest!.hold).toBe(0);
    put(world, 0, beside);
    play(world, 1.1);
    expect(world.quest!.phase).toBe('active');
    expect(world.questStats.started).toBe(1);
  });

  it('goes away when nobody opens it', () => {
    const world = arena();
    markCrate(world, dropOf('hunt'));
    play(world, CRATE.warn + CRATE.wait + 0.5);
    expect(world.quest).toBeNull();
    expect(world.questStats).toMatchObject({ started: 0, succeeded: 0, failed: 0 });
  });
});

describe('the result of a quest', () => {
  it('is sent for a few seconds after an opened quest ends, then leaves the wire', () => {
    for (const [success, seconds, reward] of [[true, 3, 'Team healed 25% + item'], [false, 2, '']] as const) {
      const world = arena();
      markCrate(world, DROPS[0]);
      startQuest(world);
      const encode = snapshotEncoder(), decode = snapshotDecoder();
      const read = () => decode(encode(snapshotFor(world, 1, 1, sharedFrame(world), 0)));
      expect(read().qr).toBeNull();
      endQuest(world, success);
      expect(read().qr).toEqual({ k: 'domination', ok: success, r: reward });
      run(world, DT); // a success opens its item pick, and the clock stands still for that
      if (success) takePicks(world);
      run(world, seconds - 0.5);
      expect(read().qr).not.toBeNull();
      run(world, 0.6);
      expect(read().qr).toBeNull();
    }
  });

  it('is not sent for a crate nobody opened, and a new crate clears it', () => {
    const world = arena();
    markCrate(world, DROPS[0]);
    endQuest(world, false);
    expect(world.questResult).toBeNull();
    markCrate(world, DROPS[0]);
    startQuest(world);
    endQuest(world, false);
    markCrate(world, DROPS[1]);
    expect(world.questResult).toBeNull();
  });
});

describe('domination', () => {
  it('captures each zone in ten seconds, and keeps the count when left', () => {
    const world = opened('domination');
    const q = world.quest!;
    expect(q.zones).toHaveLength(2);
    put(world, 0, q.zones[0]);
    put(world, 1, { x: q.zones[0].x + 2000, y: q.zones[0].y });
    play(world, 4);
    expect(q.zones[0].progress).toBeCloseTo(4, 1);

    put(world, 0, { x: q.zones[0].x + 1000, y: q.zones[0].y });
    play(world, 1);
    expect(q.zones[0].progress).toBeCloseTo(4, 1);

    for (const z of q.zones) {
      put(world, 0, z);
      play(world, DOMINATION.seconds + 0.2);
    }
    expect(world.quest).toBeNull();
    expect(world.questStats.succeeded).toBe(1);
    // 20 gold for a crate quest, scaled by the 15 minute run. It is part of the payout.
    expect(payoutFor(world).parts.crates).toBe(20);
  });

  it('asks for three zones of a bigger team', () => {
    expect(opened('domination', ['pella', 'sivra', 'brontel']).quest!.zones).toHaveLength(3);
  });

  it('fails on time', () => {
    const world = opened('domination', ['pella'], 300);
    expect(world.quest!.left).toBeCloseTo(75 * 0.5);
    put(world, 0, { x: 100, y: 100 });
    play(world, 75 * 0.5 + 0.2);
    expect(world.quest).toBeNull();
    expect(world.questStats.failed).toBe(1);
  });
});

describe('capture the flag', () => {
  it('slows the carrier, sends runners after them and pays a card at the base', () => {
    const world = opened('flag');
    const q = world.quest!;
    const [a] = world.players;
    put(world, 1, { x: 100, y: 100 });
    put(world, 0, q.flag!);
    play(world, 0.1);
    expect(q.carrier).toBe(a.id);
    expect(q.summons).toHaveLength(4);
    for (const [i] of q.summons) expect(world.enemies.chase[i]).toBe(a.id);

    const x = a.x;
    world.setInput(a.id, { mx: 1, my: 0, ax: 0, ay: 0, am: 'auto' as const, k: 0, u: false });
    play(world, 1);
    expect(a.x - x).toBeCloseTo(a.stats.moveSpeed * 0.85, -1);

    world.setInput(a.id, { mx: 0, my: 0, ax: 0, ay: 0, am: 'auto' as const, k: 0, u: false });
    put(world, 0, q.base!);
    play(world, 0.1);
    expect(world.quest).toBeNull();
    expect(world.questStats.succeeded).toBe(1);
    expect(world.state).toMatchObject({ kind: 'levelup', source: 'card' });
  });

  it('drops with a downed carrier and fails if nobody picks it up', () => {
    const world = opened('flag');
    const q = world.quest!;
    put(world, 1, { x: 100, y: 100 });
    put(world, 0, q.flag!);
    run(world, 0.1);
    damagePlayer(world, world.players[0], 1e9);
    run(world, 0.1);
    expect(q.carrier).toBe(0);
    expect(q.flag!.dropLeft).toBeGreaterThan(11);
    for (let t = 0; t < 13; t += DT) {
      world.players[1].invulnUntil = Infinity;
      world.step(DT);
    }
    expect(world.quest).toBeNull();
    expect(world.questStats.failed).toBe(1);
  });
});

describe('defend', () => {
  it('has a generator only its own shamblers can break', () => {
    const world = opened('defend');
    const q = world.quest!;
    const g = q.generator!;
    expect(g.hp).toBe(2000);
    for (const p of world.players) p.x = p.y = 100;
    const stray = spawnEnemy(world, 'shambler', g.x + 40, g.y);
    play(world, 0.5);
    expect(g.hp).toBe(2000);
    world.enemies.release(stray);
    expect(q.summons).toHaveLength(6);
    expect(world.enemies.role[q.summons[0][0]]).toBe(ROLE.summon | ROLE.siege);
    play(world, 45);
    expect(world.quest).toBeNull();
    expect(world.questStats.failed).toBe(1);
  });

  it('succeeds when the generator outlasts the clock', () => {
    const world = opened('defend');
    const q = world.quest!;
    q.left = 0.5;
    play(world, 1);
    expect(world.questStats.succeeded).toBe(1);
    expect(world.players[0].shield).toBeGreaterThanOrEqual(300);
    expect(q.summons.every(([i]) => !world.enemies.alive[i])).toBe(true);
  });
});

describe('hunt', () => {
  it('marks one brute with its own health and pays when it dies', async () => {
    const { hurtEnemy } = await import('../server/sim/enemies');
    const world = opened('hunt');
    const { i } = world.quest!.hunt!;
    expect(world.enemies.maxHp[i]).toBe(2400 * 2);
    const cards = () => world.pickups.filter((p) => p.kind === 3).length;
    hurtEnemy(world, i, 1e9, world.players[0]);
    play(world, 0.1);
    expect(cards()).toBe(0);
    expect(world.questStats.succeeded).toBe(1);
  });
});

describe('rail yard switch 2', () => {
  const yard = (runSeconds: number) => {
    const world = new World({ seed: 3, map: MAPS.railyard, runSeconds });
    ['pella', 'sivra', 'brontel', 'kestil'].forEach((hero, i) => world.addPlayer(i + 1, `p${i + 1}`, hero as HeroId));
    world.spawning = false;
    world.start();
    for (const p of world.players) p.weapons = [];
    startMapQuest(world);
    return world;
  };

  it.each([['full', 900, 6], ['test', 300, 3]])('is left alone at spawn and thrown on purpose in a %s run', (_, runSeconds, seconds) => {
    const world = yard(runSeconds);
    const q = world.mapQuest!;
    const lever = q.points[1];
    expect([lever.x, lever.y, lever.r]).toEqual([2250, 1575, 285]);
    for (const p of world.players) expect(Math.hypot(p.x - lever.x, p.y - lever.y)).toBeGreaterThanOrEqual(450);
    play(world, 30);
    expect(q.points.map((s) => s.progress)).toEqual(q.points.map(() => 0));

    // One hero walks there from their seat, round whatever is in the way, and stands on it.
    const p = world.players[0];
    const paths = new FlowField();
    paths.build(world.map, lever.x, lever.y);
    const way = { x: 0, y: 0 };
    for (let t = 0; t < 20 && !lever.done; t += DT) {
      const near = Math.hypot(p.x - lever.x, p.y - lever.y) < 100;
      const found = !near && paths.step(p.x, p.y, way);
      p.input = { mx: found ? way.x : 0, my: found ? way.y : 0, ax: 0, ay: 0, am: 'cursor', k: 0 };
      p.invulnUntil = Infinity;
      world.step(DT);
    }
    expect(lever.done).toBe(true);
    expect(lever.progress).toBeGreaterThanOrEqual(seconds - 1e-6);
    expect(q.count).toBe(1);
  });
});
