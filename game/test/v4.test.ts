// The rules of the v4 round: docs/plan-v4.md, package B, first wave.
import { describe, expect, it } from 'vitest';
import { ITEM_DROPS } from '../shared/data/design';
import design from '../shared/data/design.json';
import designV4 from '../shared/data/design-v4.json';
import { MAPS } from '../shared/data/map';
import { slotBit } from '../shared/data/abilityBar';
import { HERO_IDS } from '../shared/data/heroIds';
import { PAUSE } from '../shared/data/rules';
import { parseClientMsg, type ServerMsg, type Snapshot } from '../shared/protocol';
import { snapshotDecoder } from '../shared/wire';
import type { AimMode, HeroId } from '../shared/types';
import { ProfileStore } from '../server/profiles';
import { REJOIN_SECONDS, Room } from '../server/room';
import { sharedFrame, snapshotFor } from '../server/snapshot';
import { spawnBoss } from '../server/sim/boss';
import { addTelegraph } from '../server/sim/effects';
import { spawnEnemy } from '../server/sim/enemies';
import type { Player } from '../server/sim/players';
import { startMapQuest } from '../server/sim/mapQuest';
import { dropXp } from '../server/sim/pickups';
import { CRATE, DOMINATION, DROPS, markCrate, startQuest } from '../server/sim/quests';
import { xpToNext } from '../shared/data/rules';
import type { World } from '../server/sim/world';
import { DT, arena, run } from './helpers';

const press = (world: World, n: number, am: AimMode, k = 0, at?: { x: number; y: number }) => {
  const p = world.players[n];
  world.setInput(p.id, { mx: 0, my: 0, ax: at?.x ?? p.x + 300, ay: at?.y ?? p.y, am, k });
};

/** Zombies that stand still around a point and never die. */
function crowd(world: World, at: { x: number; y: number }, n: number, far = 180) {
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    const i = spawnEnemy(world, 'shambler', at.x + Math.cos(a) * far, at.y + Math.sin(a) * far);
    world.enemies.stunUntil[i] = 1e9;
    world.enemies.hp[i] = world.enemies.maxHp[i] = 1e9;
  }
}

function quiet(world: World) {
  for (const p of world.players) p.weapons = [];
  return world;
}

describe('full auto', () => {
  /** A level 6 hero on full auto with only one ability off cooldown. */
  function only(hero: HeroId, slot: number, allies: HeroId[] = []) {
    const world = quiet(arena([hero, ...allies]));
    const p = world.players[0];
    world.team.level = 6;
    p.invulnUntil = 1e9;
    p.cd = [0, 1, 2, 3].map((s) => (s === slot ? 0 : 999));
    press(world, 0, 'auto');
    return { world, p };
  }
  const cast = (p: Player, slot: number) => p.cd[slot] > 0;

  const rows = designV4.autoCast.byHero.flatMap((row) => (['Q', 'E', 'F', 'R'] as const).flatMap((key, slot) =>
    [row[key]].flat().flatMap((need) => ('enemies' in need
      ? [{ hero: row.hero as HeroId, key, slot, enemies: need.enemies as number }]
      : []))));

  it.each(rows)('$hero $key waits for $enemies', ({ hero, slot, enemies }) => {
    const { world, p } = only(hero, slot);
    crowd(world, p, enemies - 1, 150);
    run(world, 0.3);
    expect(cast(p, slot)).toBe(false);
    crowd(world, p, 1, 120);
    run(world, 0.3);
    expect(cast(p, slot)).toBe(true);
  });

  it('casts at the nearest zombie with no key pressed', () => {
    const { world, p } = only('pella', 0);
    crowd(world, { x: p.x - 400, y: p.y }, 2, 0);
    world.step(DT);
    expect(world.fx.find((f) => f.k === 'cast')).toMatchObject({ s: 0, x: Math.round(p.x - 400), y: Math.round(p.y) });
  });

  it('holds everything while no zombie is in range', () => {
    const world = quiet(arena(['pella']));
    world.team.level = 6;
    crowd(world, { x: world.players[0].x + 1900, y: world.players[0].y }, 8, 0);
    press(world, 0, 'auto');
    run(world, 0.5);
    expect(world.players[0].cd).toEqual([0, 0, 0, 0]);
  });

  it('counts the boss as enough on her own, for any ability', () => {
    for (const slot of [0, 3]) {
      const { world, p } = only('pella', slot);
      spawnBoss(world);
      world.state = { kind: 'boss' };
      p.invulnUntil = 1e9;
      world.step(DT);
      expect(cast(p, slot), `slot ${slot}`).toBe(true);
    }
  });

  it('will not dash into a warning', () => {
    const { world, p } = only('ombru', 1);
    crowd(world, { x: p.x + 200, y: p.y }, 3, 20);
    addTelegraph(world, { x: p.x + 320, y: p.y, r: 120, t: 5, owner: 0 });
    run(world, 0.3);
    expect(cast(p, 1)).toBe(false);
    world.telegraphs = [];
    run(world, 0.3);
    expect(cast(p, 1)).toBe(true);
  });

  it.each([
    ['the heal', 0, 0.75], ['the ring', 1, 0.75], ['the burst', 3, 0.4],
  ] as const)('gives Sivra %s for a hurt ally', (_name, slot, share) => {
    const { world, p } = only('sivra', slot, ['pella']);
    const ally = world.players[1];
    ally.hp = ally.stats.maxHp * (share + 0.05);
    run(world, 0.3);
    expect(cast(p, slot)).toBe(false);
    ally.hp = ally.stats.maxHp * (share - 0.05);
    run(world, 0.3);
    expect(cast(p, slot)).toBe(true);
  });

  it('takes Nacreth back only after she has lost a quarter of her health', () => {
    const { world, p } = only('nacreth', 2);
    run(world, 2);
    expect(cast(p, 2)).toBe(false);
    p.hp = p.stats.maxHp * 0.6;
    run(world, 0.3);
    expect(cast(p, 2)).toBe(true);
  });

  it('cuts Kestil back only with somebody on the way', () => {
    const { world, p } = only('kestil', 2);
    p.dashFrom = { x: p.x - 300, y: p.y, until: world.time + 3 };
    run(world, 0.3);
    expect(cast(p, 2)).toBe(false);
    crowd(world, { x: p.x - 150, y: p.y }, 1, 0);
    run(world, 0.3);
    expect(cast(p, 2)).toBe(true);
  });

  it('aims a pressed key at the zombie too, and ahead when there is none', () => {
    const world = quiet(arena(['dorrum']));
    const p = world.players[0];
    p.faceX = 0;
    p.faceY = 1;
    press(world, 0, 'auto', slotBit(0), { x: p.x + 300, y: p.y });
    world.step(DT);
    expect(world.fx.find((f) => f.k === 'cast')).toMatchObject({ a: Math.PI / 2 });
  });

  it('is off until the browser asks for it', () => {
    const world = quiet(arena(['pella']));
    crowd(world, world.players[0], 8);
    run(world, 0.5);
    expect(world.players[0].cd).toEqual([0, 0, 0, 0]);
  });

  it('does not steer a hero whose player has dropped', () => {
    const world = quiet(arena(['ombru', 'pella']));
    const p = world.players[0];
    world.team.level = 6;
    crowd(world, p, 8);
    press(world, 0, 'auto');
    p.away = true;
    run(world, 0.5);
    expect(p.cd).toEqual([0, 0, 0, 0]);
  });
});

describe('manual abilities', () => {
  it.each(['manual', 'cursor'] as const)('never cast by themselves on %s', (am) => {
    for (const hero of HERO_IDS) {
      const world = quiet(arena([hero]));
      const p = world.players[0];
      world.team.level = 6;
      p.invulnUntil = 1e9;
      crowd(world, p, 12, 150);
      press(world, 0, am);
      run(world, 1);
      expect(p.cd, hero).toEqual([0, 0, 0, 0]);
    }
  });
});

describe('quest circle', () => {
  function zones(players: number) {
    const world = quiet(arena(HERO_IDS.slice(0, players) as ['pella']));
    markCrate(world, DROPS[0]);
    startQuest(world);
    return world;
  }
  const stand = (world: World, at: { x: number; y: number }, n: number) => world.players.forEach((p, i) => {
    Object.assign(p, i < n ? { x: at.x, y: at.y } : { x: at.x + 2000, y: at.y });
    p.invulnUntil = 1e9;
  });

  it('is half as wide again', () => {
    expect(DOMINATION.radius).toBe(270);
    expect(zones(1).quest!.zones[0].r).toBe(270);
  });

  it.each([[1, 1], [2, 1.5], [3, 2], [4, 2.5]])('fills %i player(s) at %fx', (inside, rate) => {
    const world = zones(4);
    const zone = world.quest!.zones[0];
    stand(world, zone, inside);
    run(world, 2);
    expect(zone.progress).toBeCloseTo(2 * rate, 1);
  });

  it('keeps counting with zombies inside, and only pauses when it is empty', () => {
    const world = zones(1);
    const zone = world.quest!.zones[0];
    stand(world, zone, 1);
    crowd(world, zone, 8, 100);
    run(world, 3);
    expect(zone.progress).toBeCloseTo(3, 1);
    stand(world, zone, 0);
    run(world, 3);
    expect(zone.progress).toBeCloseTo(3, 1);
  });

  it('works the same on the map quest circle', () => {
    const world = quiet(arena(['pella', 'sivra'], { map: MAPS.camp }));
    world.spawning = true;
    startMapQuest(world);
    world.spawning = false;
    const q = world.mapQuest!;
    // Deliver the cans to reach the hold circle.
    q.count = q.need;
    q.cans = [];
    world.step(DT);
    expect(q.kind).toBe('hold');
    const point = q.points[0];
    expect(point.r).toBe(390);
    stand(world, point, 2);
    run(world, 2);
    expect(point.progress).toBeCloseTo(3, 1);
    stand(world, point, 0);
    run(world, 2);
    expect(point.progress).toBeCloseTo(3, 1);
  });
});

describe('chests', () => {
  function withChest() {
    const world = quiet(arena(['pella']));
    const p = world.players[0];
    world.chest = { x: p.x + 60, y: p.y, left: 60, hold: 0 };
    return world;
  }
  const shown = (world: World) => snapshotFor(world, 1, 1, sharedFrame(world, new Map()), 0).chest;

  it('opens after half a second of standing on it, with no key', () => {
    expect(ITEM_DROPS.sources[0].openSeconds).toBe(0.5);
    const world = withChest();
    press(world, 0, 'cursor');
    run(world, 0.3);
    expect(shown(world)!.hold).toBeCloseTo(0.6, 1);
    run(world, 0.25);
    expect(world.chest).toBeNull();
    expect(world.state).toMatchObject({ kind: 'levelup', source: 'item' });
  });

  it('starts over after stepping off', () => {
    const world = withChest();
    const p = world.players[0];
    run(world, 0.3);
    p.x -= 500;
    run(world, 0.1);
    expect(world.chest!.hold).toBe(0);
  });

  it('opens a quest crate without a key too', () => {
    const world = quiet(arena(['pella']));
    markCrate(world, DROPS[0]);
    run(world, CRATE.warn + 0.1);
    Object.assign(world.players[0], { x: world.quest!.x + 50, y: world.quest!.y });
    run(world, CRATE.hold + 0.1);
    expect(world.quest!.phase).toBe('active');
  });
});

describe('pause vote', () => {
  const vote = (world: World, n: number, yes = true) => world.vote(world.players[n].id, yes);

  it('pauses at once when playing alone, and freezes everything', () => {
    const world = arena(['pella']);
    const p = world.players[0];
    world.team.level = 6;
    crowd(world, p, 3, 300);
    press(world, 0, 'auto');
    run(world, 0.5);
    vote(world, 0);
    expect(world.pause.paused).toBe(true);
    const before = () => JSON.stringify({
      time: world.time, tick: world.tick, cd: p.cd, pr: world.projectiles, z: world.zones, tg: world.telegraphs,
      x: [...world.enemies.x.slice(0, world.enemies.high)], hp: [...world.enemies.hp.slice(0, world.enemies.high)],
    });
    const was = before();
    press(world, 0, 'auto');
    run(world, 30);
    expect(before()).toBe(was);
  });

  it('freezes the boss and the spawns', () => {
    const world = arena(['pella']);
    spawnBoss(world);
    world.state = { kind: 'boss' };
    world.spawning = true;
    run(world, 1);
    vote(world, 0);
    const boss = () => JSON.stringify([world.boss!.age, world.boss!.chargeIn, world.enemies.count, world.telegraphs]);
    const was = boss();
    run(world, 20);
    expect(boss()).toBe(was);
  });

  it('counts back in on resume', () => {
    const world = arena(['pella']);
    vote(world, 0);
    vote(world, 0);
    expect(world.pause.paused).toBe(false);
    expect(world.state.kind).toBe('countdown');
  });

  it('needs most of the team, and says who voted', () => {
    const world = arena(['pella', 'sivra', 'brontel']);
    vote(world, 0);
    expect(world.pause.paused).toBe(false);
    expect(snapshotFor(world, 1, 1, sharedFrame(world, new Map()), 0).pause)
      .toMatchObject({ paused: false, vote: { yes: [1], no: [], need: 2 } });
    vote(world, 2);
    expect(world.pause.paused).toBe(true);
    expect(snapshotFor(world, 2, 1, sharedFrame(world, new Map()), 0).pause)
      .toEqual({ paused: true, voted: [1, 3], vote: null });
  });

  it('needs the same vote to resume', () => {
    const world = arena(['pella', 'sivra']);
    vote(world, 0);
    vote(world, 1);
    vote(world, 0);
    expect(world.pause.paused).toBe(true);
    vote(world, 1);
    expect(world.pause.paused).toBe(false);
  });

  it('closes a vote that can no longer pass', () => {
    const world = arena(['pella', 'sivra']);
    vote(world, 0);
    vote(world, 1, false);
    expect(world.pause).toMatchObject({ paused: false, vote: null });
  });

  it('closes a vote after 10 seconds, with the run going on meanwhile', () => {
    const world = arena(['pella', 'sivra']);
    vote(world, 0);
    run(world, PAUSE.window - 0.5);
    expect(world.pause.vote).not.toBeNull();
    expect(world.time).toBeCloseTo(PAUSE.window - 0.5, 1);
    run(world, 1);
    expect(world.pause.vote).toBeNull();
    vote(world, 1);
    expect(world.pause.paused).toBe(false);
  });

  const meOf = (world: World) => snapshotFor(world, 1, 1, sharedFrame(world, new Map()), 0).me!;

  it('lets each player of a team call 3 pauses in a run, failed ones too', () => {
    const world = arena(['pella', 'sivra']);
    for (let n = 0; n < PAUSE.callsPerPlayer; n++) {
      vote(world, 0);
      vote(world, 1, false);
      expect(world.pause.vote).toBeNull();
    }
    vote(world, 0);
    expect(world.pause).toMatchObject({ paused: false, vote: null });
    expect(meOf(world).pauses).toBe(0);
    vote(world, 1);
    vote(world, 0);
    expect(world.pause.paused).toBe(true);
    // Resuming is free.
    vote(world, 0);
    vote(world, 1);
    expect(world.pause.paused).toBe(false);
  });

  it('has no limit for a player on their own', () => {
    const world = arena(['pella', 'sivra']);
    for (let n = 0; n < PAUSE.callsPerPlayer; n++) {
      vote(world, 0);
      vote(world, 1, false);
    }
    world.players[1].away = true;
    for (let n = 0; n < PAUSE.callsPerPlayer + 2; n++) {
      vote(world, 0);
      expect(world.pause.paused).toBe(true);
      vote(world, 0);
      expect(world.pause.paused).toBe(false);
    }
    expect(meOf(world).pauses).toBe(PAUSE.callsPerPlayer);
  });

  it('counts only connected players', () => {
    const world = arena(['pella', 'sivra', 'brontel']);
    world.players[1].away = true;
    world.players[2].away = true;
    vote(world, 1);
    expect(world.pause.paused).toBe(false);
    vote(world, 0);
    expect(world.pause.paused).toBe(true);
  });

  it('passes an open vote when the player holding it up leaves', () => {
    const world = arena(['pella', 'sivra']);
    vote(world, 0);
    world.removePlayer(2);
    world.step(DT);
    expect(world.pause.paused).toBe(true);
  });

  it('drops keys pressed while paused', () => {
    const world = quiet(arena(['pella']));
    const p = world.players[0];
    vote(world, 0);
    press(world, 0, 'cursor', slotBit(0) | 16);
    vote(world, 0);
    run(world, 4);
    expect(p.cd[0]).toBe(0);
    expect(p.dodgeReadyAt).toBe(0);
  });

  it('holds an open card pick, timer and all', () => {
    const world = arena(['pella']);
    dropXp(world, world.players[0].x, world.players[0].y, xpToNext(1));
    run(world, 0.1);
    const pick = () => (world.state.kind === 'levelup' ? [world.state.round, world.state.timeLeft] : null);
    vote(world, 0);
    const was = pick();
    world.choose(1, was![0], 0);
    run(world, 60);
    expect(pick()).toEqual(was);
  });

  it('keeps the predicting browser still', () => {
    const world = arena(['pella']);
    vote(world, 0);
    const me = snapshotFor(world, 1, 1, sharedFrame(world, new Map()), 0).me!;
    expect(me.speed).toBe(0);
    expect(me.dodge).toBeGreaterThan(0);
  });

  it('cannot be called once the run is over', () => {
    const world = arena(['pella']);
    world.state = { kind: 'won' };
    vote(world, 0);
    expect(world.pause).toMatchObject({ paused: false, vote: null });
  });

  it('comes over the wire and reaches every browser', () => {
    expect(parseClientMsg('{"t":"vote","v":true}')).toEqual({ t: 'vote', v: true });
    expect(parseClientMsg('{"t":"vote"}')).toEqual({ t: 'vote', v: false });
    const room = new Room('ABCD', 900);
    const got: ServerMsg[] = [];
    const decode = snapshotDecoder();
    const send = (data: string | Uint8Array) => got.push(typeof data === 'string' ? JSON.parse(data) : decode(data));
    const a = room.join('a', send, () => false, 'test-profile-0000001') as { id: number };
    const b = room.join('b', () => {}, () => false, 'test-profile-0000002') as { id: number };
    room.handle(b.id, { t: 'ready', v: true });
    room.handle(a.id, { t: 'start' });
    room.handle(a.id, { t: 'vote', v: true });
    room.handle(b.id, { t: 'vote', v: true });
    room.sendSnapshots(1);
    expect((got.at(-1) as Snapshot).pause).toMatchObject({ paused: true, voted: [a.id, b.id] });
    room.handle(a.id, { t: 'vote', v: true });
    room.handle(b.id, { t: 'vote', v: true });
    room.sendSnapshots(2);
    expect((got.at(-1) as Snapshot).pause).toBeNull();
  });

  it('keeps a dropped player’s seat for as long as the pause lasts', () => {
    const room = new Room('ABCD', 900);
    const sendA = () => {};
    const sendB = () => {};
    const a = room.join('a', sendA, () => false, 'test-profile-0000001') as { id: number };
    const b = room.join('b', sendB, () => false, 'test-profile-0000002') as { id: number };
    room.handle(b.id, { t: 'ready', v: true });
    room.handle(a.id, { t: 'start' });
    room.disconnect(b.id, sendB);
    room.handle(a.id, { t: 'vote', v: true });
    for (let i = 0; i < (REJOIN_SECONDS + 5) * 30; i++) room.step(DT);
    expect(room.members.has(b.id)).toBe(true);
  });
});

describe('locked heroes', () => {
  it('have no in-run task in the data', () => {
    for (const row of design.shop.heroes.locked) expect(Object.keys(row)).toEqual(['id', 'gold']);
  });

  it('are not unlocked by anything a run does', () => {
    const profiles = new ProfileStore();
    const room = new Room('ABCD', 900, profiles);
    const got: ServerMsg[] = [];
    const a = room.join('a', (d) => { if (typeof d === 'string') got.push(JSON.parse(d)); }, () => false, 'test-profile-0000001') as { id: number };
    room.handle(a.id, { t: 'start' });
    const world = room.world!;
    Object.assign(world.players[0].stats, { maxHp: 5000 });
    spawnBoss(world);
    world.state = { kind: 'won' };
    room.step(DT);
    expect(got.find((m) => m.t === 'payout')).toMatchObject({ unlocked: [] });
    expect(profiles.view('test-profile-0000001').unlocked).not.toContain('ombru');
  });
});
