import { describe, expect, it } from 'vitest';
import { EVOLUTIONS } from '../shared/data/design';
import { MAPS } from '../shared/data/map';
import { CARDS_PER_PICK, DODGE_MIN_COOLDOWN, ENDGAME_CARDS, ENDGAME_FROM, xpToNext } from '../shared/data/rules';
import { signatureOf } from '../shared/data/weapons';
import { PICKUP_KINDS, type Snapshot } from '../shared/protocol';
import { snapshotDecoder, snapshotEncoder } from '../shared/wire';
import { sharedFrame, snapshotFor } from '../server/snapshot';
import { activeSets, dodgeCooldown, setOfItem } from '../server/sim/builds';
import { killEnemy, spawnEnemy } from '../server/sim/enemies';
import { chestTimes, dropBruteLoot } from '../server/sim/loot';
import { startMapQuest, updateMapQuest } from '../server/sim/mapQuest';
import { payoutFor } from '../server/sim/payout';
import { dropXp } from '../server/sim/pickups';
import { damagePlayer } from '../server/sim/players';
import type { World } from '../server/sim/world';
import { arena, run } from './helpers';

const levelUp = (world: World) => {
  const p = world.players[0];
  dropXp(world, p.x, p.y, xpToNext(world.team.level) - world.team.xp);
  run(world, 0.2);
};
const still = (world: World) => {
  for (const p of world.players) p.weapons = [];
};

describe('build items and sets', () => {
  const wall = ['plate_carrier', 'riot_padding', 'ration_box'] as const;

  it('turns a set bonus on at the third item, not the second', () => {
    const world = arena(['brontel', 'sivra']);
    const [tank, ally] = world.players;
    const hit = () => {
      ally.hp = ally.stats.maxHp;
      damagePlayer(world, ally, 100);
      return ally.stats.maxHp - ally.hp;
    };
    const alone = hit();
    world.giveItem(tank, wall[0]);
    world.giveItem(tank, wall[1]);
    expect(activeSets(tank).has('wall')).toBe(false);
    expect(hit()).toBeCloseTo(alone);
    expect(setOfItem(tank, wall[2])).toMatchObject({ id: 'wall', have: 3, need: 3 });
    world.giveItem(tank, wall[2]);
    expect(activeSets(tank).has('wall')).toBe(true);
    expect(hit()).toBeCloseTo(alone * 0.85);
  });

  it('needs only two with Set expert', () => {
    const world = arena(['brontel']);
    const [tank] = world.players;
    tank.boons = [{ id: 'set_expert', stacks: 1 }];
    world.giveItem(tank, wall[0]);
    world.giveItem(tank, wall[1]);
    expect(activeSets(tank).has('wall')).toBe(true);
  });

  it('holds one of each item, up to six', () => {
    const world = arena();
    const [p] = world.players;
    const items = ['plate_carrier', 'riot_padding', 'ration_box', 'trauma_kit', 'spiked_guard', 'whetstone', 'fuel_can'] as const;
    expect(items.map((id) => world.giveItem(p, id))).toEqual([true, true, true, true, true, true, false]);
    expect(world.giveItem(p, items[0])).toBe(false);
  });

  it('gives every living player an item pick when a chest is opened', () => {
    const world = arena(['pella', 'sivra']);
    world.pickQueue.push('item');
    run(world, 0.05);
    expect(world.state).toMatchObject({ kind: 'levelup', source: 'item' });
    for (const p of world.players) {
      expect(p.choices).toHaveLength(3);
      expect(p.choices!.every((c) => c.t === 'item')).toBe(true);
    }
    const [a] = world.players;
    const first = a.choices![0];
    world.choose(a.id, 1, 0);
    expect(a.items).toEqual([first.id]);
  });

  it('puts the first chest at 3:30 of a full run and 1:10 of a test run', () => {
    expect(chestTimes(arena(['pella'], { runSeconds: 900 }))).toEqual([210, 420, 660]);
    expect(chestTimes(arena(['pella'], { runSeconds: 300 }))).toEqual([70, 140, 220]);
  });

  it('never goes more than nine brutes without an item', () => {
    const world = arena();
    for (let i = 0; i < 100; i++) dropBruteLoot(world, 100, 100);
    let dry = 0, items = 0;
    for (const drop of world.pickups) {
      const item = PICKUP_KINDS[drop.kind] === 'item';
      dry = item ? 0 : dry + 1;
      items += item ? 1 : 0;
      expect(dry).toBeLessThanOrEqual(9);
    }
    expect(items).toBeGreaterThanOrEqual(10);
  });
});

describe('evolution', () => {
  const need = EVOLUTIONS.brontel.need;

  it('puts the card on top of the next level up once the task is done', () => {
    const world = arena(['brontel']);
    const [p] = world.players;
    p.evo = need - 1;
    levelUp(world);
    expect(p.choices!.some((c) => c.t === 'evolve')).toBe(false);
    world.choose(p.id, 1, 0);
    run(world, 3.1);
    p.evo = need;
    levelUp(world);
    expect(p.choices).toHaveLength(CARDS_PER_PICK + 1);
    const i = p.choices!.findIndex((c) => c.t === 'evolve');
    world.choose(p.id, 2, i);
    expect(p.weapons.find((w) => w.id === signatureOf('brontel'))!.evolved).toBe(true);
    const snap = snapshotFor(world, p.id, p.id, sharedFrame(world), 0);
    expect(snap.me!.evo).toEqual({ n: need, need, state: 'evolved' });
    expect(snap.ps[0].ev).toBe(true);
  });

  it('counts the damage a shield blocks toward the task', () => {
    const world = arena(['brontel']);
    const [p] = world.players;
    p.shield = 500;
    p.shieldFrom = p.id;
    p.shieldUntil = 100;
    damagePlayer(world, p, 100);
    expect(p.evo).toBeGreaterThan(50);
  });

  it('shows the card on top of an endgame pick of two', () => {
    const world = arena(['brontel'], { runSeconds: 900 });
    const [p] = world.players;
    still(world);
    p.evo = need;
    world.time = 900 * ENDGAME_FROM;
    levelUp(world);
    expect(p.choices).toHaveLength(ENDGAME_CARDS + 1);
    expect(p.choices!.filter((c) => c.t === 'evolve')).toHaveLength(1);
  });
});

describe('dodge cooldown', () => {
  it('never drops under its floor', () => {
    const world = arena();
    const [p] = world.players;
    p.boons = [{ id: 'fast_dodge', stacks: 3 }];
    world.dodgeScale = 0.1;
    expect(dodgeCooldown(world, p)).toBe(DODGE_MIN_COOLDOWN);
  });
});

describe('cards on the wire', () => {
  it('sends the full card and keeps it through the encoder', () => {
    const world = arena();
    const [p] = world.players;
    levelUp(world);
    const snap = snapshotFor(world, p.id, p.id, sharedFrame(world), 0);
    for (const c of snap.lu!.choices!) {
      expect(c.key).toBe(`${c.kind}:${c.id}`);
      expect(c.name.length * c.effect.length * c.tag.length).toBeGreaterThan(0);
    }
    const encode = snapshotEncoder();
    const decode = snapshotDecoder();
    const roundTrip = (s: Snapshot) => decode(encode(s));
    expect(roundTrip(snap)).toEqual(snap);
    // The second frame carries no card text, and still decodes whole.
    const next = { ...snap, lu: { ...snap.lu!, left: snap.lu!.left - 1 } };
    expect(roundTrip(next)).toEqual(next);
  });
});

describe('what a snapshot carries for the screens', () => {
  it('has the items, set progress, map quest, chest, evolution task and card flags', () => {
    const world = arena(['brontel'], { map: MAPS.city, runSeconds: 900 });
    const [p] = world.players;
    still(world);
    startMapQuest(world);
    world.chest = { x: 900, y: 900, left: 42.3, hold: 0 };
    world.giveItem(p, 'plate_carrier');
    p.evo = EVOLUTIONS.brontel.need;
    world.time = 900 * ENDGAME_FROM;
    levelUp(world);
    // A chest nobody is working on loses its hold, so set it after the steps.
    world.chest!.hold = 0.75;
    const snap = snapshotFor(world, p.id, p.id, sharedFrame(world), 0);
    expect(snap.me!.items).toEqual(['plate_carrier']);
    expect(snap.me!.slots).toBe(6);
    expect(snap.me!.sets.find((set) => set.id === 'wall')).toMatchObject({ have: 1, need: 3 });
    expect(snap.me!.evo.state).toBe('ready');
    expect(snap.mq).toMatchObject({ id: 'route_nine', phase: 'active', kind: 'search', need: 5 });
    expect(snap.mq!.points).toHaveLength(5);
    expect(snap.chest).toEqual({ x: 900, y: 900, left: 43, hold: 0.5 });
    const cards = snap.lu!.choices!;
    expect(cards.filter((c) => c.endgame)).toHaveLength(ENDGAME_CARDS);
    expect(cards.filter((c) => c.evolution)).toHaveLength(1);
  });
});

describe('map quests', () => {
  const quest = (map: keyof typeof MAPS, runSeconds = 900) => {
    const world = arena(['pella', 'sivra'], { map: MAPS[map], runSeconds });
    startMapQuest(world);
    for (const p of world.players) {
      p.weapons = [];
      p.invulnUntil = Infinity;
    }
    return world;
  };
  const stand = (world: World, at: { x: number; y: number }, seconds: number) => {
    for (const p of world.players) Object.assign(p, { x: at.x, y: at.y });
    run(world, seconds);
  };

  it('city: search the points, then hold one, for faster feet and dodges', () => {
    const world = quest('city');
    const q = world.mapQuest!;
    const speed = world.players[0].stats.moveSpeed;
    expect(q.points).toHaveLength(5);
    for (const point of [...q.points]) stand(world, point, point.need + 0.2);
    expect(q.kind).toBe('hold');
    stand(world, q.points[0], q.points[0].need + 0.2);
    expect(q.phase).toBe('done');
    expect(world.players[0].stats.moveSpeed).toBeCloseTo(speed * 1.1);
    expect(world.dodgeScale).toBeCloseTo(0.8);
    expect(payoutFor(world).parts.mapQuest).toBe(40);
  });

  it('asks for fewer points in a test run', () => {
    expect(quest('city', 300).mapQuest!.points).toHaveLength(3);
  });

  it('camp: carry the cans to the battery', () => {
    const world = quest('camp', 300);
    const q = world.mapQuest!;
    for (const can of [...q.cans]) {
      stand(world, can, 0.1);
      stand(world, q.points.find((t) => !t.done)!, 0.1);
    }
    expect(q.kind).toBe('hold');
  });

  it('farm: destroy the root clusters', () => {
    const world = quest('farm', 300);
    const q = world.mapQuest!;
    for (const point of q.points) killEnemy(world, point.root!.i);
    run(world, 0.1);
    expect(q.phase).toBe('done');
  });

  it('fails when the boss arrives', () => {
    const world = quest('farm');
    const before = world.enemies.count;
    world.boss = { idx: spawnEnemy(world, 'brute', 100, 100) } as World['boss'];
    updateMapQuest(world, 1 / 30);
    expect(world.mapQuest!.phase).toBe('failed');
    expect(world.enemies.count).toBeLessThanOrEqual(before);
  });
});
