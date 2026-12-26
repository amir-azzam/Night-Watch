// The rules fixed after the council of judges on v3.
import { describe, expect, it } from 'vitest';
import { BOSS } from '../shared/data/boss';
import { newWeapon } from '../server/sim/players';
import { classSets, rollItems, setOfItem, setProgress } from '../server/sim/builds';
import { spawnBoss } from '../server/sim/boss';
import { spawnEnemy } from '../server/sim/enemies';
import { rollChoices } from '../server/sim/levelup';
import { ProfileStore } from '../server/profiles';
import { Room } from '../server/room';
import { snapshotFor, sharedFrame } from '../server/snapshot';
import { parseClientMsg, type ServerMsg } from '../shared/protocol';
import { snapshotDecoder } from '../shared/wire';
import { DT, arena, run } from './helpers';

const PID = 'test-profile-0000001';

function client(room: Room, name: string, pid = PID, seat = '') {
  const got: ServerMsg[] = [];
  const decode = snapshotDecoder();
  const send = (data: string | Uint8Array) => got.push(typeof data === 'string' ? JSON.parse(data) : decode(data));
  const member = room.join(name, send, () => false, pid, seat);
  if (typeof member === 'string') return { error: member, id: 0, got, send, seat: '', aim: undefined, of: () => [] as never[] };
  const of = <T extends ServerMsg['t']>(t: T) => got.filter((m): m is Extract<ServerMsg, { t: T }> => m.t === t);
  const [joined] = of('joined');
  return { error: '', id: member.id, got, send, seat: joined.seat!, aim: joined.aim, of };
}

describe('claw sweep', () => {
  it('hits a hero 45 degrees off the middle of the swing', () => {
    const world = arena(['pella']);
    spawnBoss(world);
    world.pickQueue = [];
    const b = world.boss!;
    Object.assign(b, { sweepIn: 0, chargeIn: 99, barrageIn: 99, wallIn: 99, nestIn: 99 });
    const p = world.players[0];
    p.weapons = [];
    world.step(DT);
    const cone = world.telegraphs.find((t) => t.arc > 0)!;
    expect(cone.arc).toBeCloseTo(BOSS.sweepArc);
    p.x = cone.x + Math.cos(cone.a + Math.PI / 4) * 450;
    p.y = cone.y + Math.sin(cone.a + Math.PI / 4) * 450;
    p.invulnUntil = 0;
    const hp = p.hp;
    run(world, BOSS.sweepWarn + 0.1);
    expect(p.hp).toBeLessThan(hp);
  });
});

describe('leaving early', () => {
  const started = (profiles = new ProfileStore()) => {
    const room = new Room('ABCD', 900, profiles);
    const a = client(room, 'a');
    room.handle(a.id, { t: 'start' });
    room.world!.spawning = false;
    return { room, a, profiles };
  };

  it('pays nothing before 30 s and under 10 kills', () => {
    const { room, a, profiles } = started();
    room.world!.time = 29;
    room.world!.team.kills = 9;
    room.leave(a.id);
    expect(a.of('payout')[0]).toMatchObject({ total: 0, gold: 0 });
    expect(profiles.view(PID).gold).toBe(0);
  });

  it('pays after 30 s, and after 10 kills', () => {
    for (const [time, kills] of [[30, 0], [5, 10]]) {
      const { room, a, profiles } = started();
      room.world!.time = time;
      room.world!.team.kills = kills;
      room.leave(a.id);
      expect(profiles.view(PID).gold).toBeGreaterThan(0);
    }
  });

  it('tops the first paid run up so it can buy the cheapest upgrade, once', () => {
    const profiles = new ProfileStore();
    const first = started(profiles);
    first.room.world!.time = 40;
    first.room.world!.state = { kind: 'lost', reason: 'wiped' };
    first.room.step(DT);
    const [paid] = first.a.of('payout');
    expect(paid.starter).toBeGreaterThan(0);
    expect(paid.gold).toBe(paid.total);
    expect(paid.gold).toBe(50);
    expect(profiles.buy(PID, 'pickup_range')).toBeNull();

    const second = started(profiles);
    second.room.world!.time = 40;
    second.room.world!.state = { kind: 'lost', reason: 'wiped' };
    second.room.step(DT);
    expect(second.a.of('payout')[0].starter).toBeUndefined();
    expect(second.a.of('payout')[0].total).toBeLessThan(50);
  });

  it('keeps the starter flag through the save file', async () => {
    const { mkdtempSync, rmSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const dir = mkdtempSync(join(tmpdir(), 'starter-'));
    const file = join(dir, 'profiles.json');
    expect(new ProfileStore(file).pay(PID, 12, []).starter).toBe(38);
    expect(new ProfileStore(file).pay(PID, 12, []).starter).toBe(0);
    rmSync(dir, { recursive: true });
  });
});

describe('a player who is away', () => {
  const picking = () => {
    const world = arena(['pella', 'sivra', 'brontel']);
    world.pickQueue.push('card');
    world.step(DT);
    expect(world.state.kind).toBe('levelup');
    return world;
  };

  it('keeps the cards while others are still picking', () => {
    const world = picking();
    world.players[0].away = true;
    world.step(DT);
    expect(world.players[0].choices).not.toBeNull();
    const { round } = world.state as { round: number };
    world.choose(world.players[1].id, round, 0);
    world.players[0].away = false;
    world.choose(world.players[2].id, round, 0);
    expect(world.state.kind).toBe('levelup');
    world.choose(world.players[0].id, round, 0);
    expect(world.state.kind).toBe('countdown');
  });

  it('gets the first card once everyone connected has picked', () => {
    const world = picking();
    world.players[0].away = true;
    const { round } = world.state as { round: number };
    world.choose(world.players[1].id, round, 0);
    world.choose(world.players[2].id, round, 0);
    expect(world.state.kind).toBe('countdown');
    expect(world.players[0].choices).toBeNull();
  });

  it('does not stall a pick that the connected players already made', () => {
    const world = picking();
    const { round } = world.state as { round: number };
    world.choose(world.players[1].id, round, 0);
    world.choose(world.players[2].id, round, 0);
    world.players[0].away = true;
    world.step(DT);
    expect(world.state.kind).toBe('countdown');
  });
});

describe('the seat', () => {
  /** Two tabs of one browser, so one profile holds two seats. */
  const twoTabs = () => {
    const room = new Room('ABCD', 900);
    const a = client(room, 'a');
    const b = client(room, 'b');
    room.handle(b.id, { t: 'ready', v: true });
    room.handle(a.id, { t: 'start' });
    return { room, a, b };
  };

  it('gives each member its own token and takes that member back', () => {
    const { room, a, b } = twoTabs();
    expect(a.seat).not.toBe(b.seat);
    room.disconnect(a.id, a.send);
    // The other tab refreshes before the server has seen it go.
    expect(client(room, 'b', PID, b.seat).id).toBe(b.id);
    expect(client(room, 'a', PID, a.seat).id).toBe(a.id);
  });

  it('refuses a token that is nobody\u2019s, and a bare profile id that two seats share', () => {
    const { room, a, b } = twoTabs();
    room.disconnect(a.id, a.send);
    expect(client(room, 'a', PID, 'ffffffffffffffffffff').error).toBe('That run has already started');
    expect(client(room, 'a').error).toBe('That run has already started');
    expect(client(room, 'a', 'another-profile-000001', a.seat).error).toBe('That run has already started');
    expect(client(room, 'b', PID, b.seat).id).toBe(b.id);
  });

  it('reads the token from the join message', () => {
    const seat = 'abcdefabcdefabcdef';
    expect(parseClientMsg(JSON.stringify({ t: 'join', room: 'ABCD', name: 'a', pid: PID, seat }))).toMatchObject({ seat });
    expect(parseClientMsg(JSON.stringify({ t: 'join', room: 'ABCD', name: 'a', seat: 'x' }))).not.toHaveProperty('seat');
  });

  it('keeps the aim mode through a refresh', () => {
    const { room, a } = twoTabs();
    room.handle(a.id, { t: 'in', s: 1, mx: 0, my: 0, ax: 0, ay: 0, am: 'cursor', k: 0, u: false });
    room.disconnect(a.id, a.send);
    expect(client(room, 'a', PID, a.seat).aim).toBe('cursor');
  });
});

describe('item offers', () => {
  const full = () => {
    const world = arena(['brontel']);
    const p = world.players[0];
    const [wall] = classSets('brontel');
    p.items.push(...wall.items.slice(0, 3));
    return { world, p, wall };
  };

  it('does not count a finished set as started', () => {
    const { p, wall } = full();
    for (let seed = 0; seed < 60; seed++) {
      let n = seed;
      const [first, second] = rollItems(p, () => ((n = (n * 31 + 7) % 101) / 101));
      expect(wall.items).not.toContain(first);
      expect(wall.items).not.toContain(second);
    }
  });

  it('never shows more items than the set needs', () => {
    const { p, wall } = full();
    expect(setOfItem(p, wall.items[3])).toMatchObject({ have: 3, need: 3 });
    p.items.push(wall.items[3]);
    expect(setProgress(p)[0]).toMatchObject({ have: 3, need: 3 });
  });
});

describe('extra projectile', () => {
  const offered = (weapons: string[], stacks = 0) => {
    const build = {
      weapons: weapons.map((id) => newWeapon(id as never)),
      passives: [{ id: 'projectiles' as const, stacks }, { id: 'armor' as const, stacks: 1 }, { id: 'area' as const, stacks: 1 }],
      level: 30,
    };
    const all = new Set<string>();
    for (let k = 0; k < 400; k++) {
      let n = k;
      for (const c of rollChoices({ ...build, weapons: build.weapons }, 'card', () => ((n = (n * 1103515245 + 12345) % 2147483648) / 2147483648), [], 3)) {
        if (c.t === 'passive') all.add(`${c.id}:${c.stacks}`);
      }
    }
    return all.has(`projectiles:${stacks + 1}`);
  };
  const filler = (w: string[]) => [...w, 'damage_aura', 'harbor_bell', 'tripwire', 'rail_spike'].slice(0, 5);

  it('is not offered when no weapon held gains a projectile', () => {
    expect(offered(filler(['sig_ombru']))).toBe(false);
  });

  it('is offered when one does, and for the damage ranks', () => {
    expect(offered(filler(['sig_pella']))).toBe(true);
    expect(offered(filler(['sig_ombru']), 1)).toBe(true);
  });

  it('names the weapons it does nothing for', () => {
    const world = arena(['pella']);
    const p = world.players[0];
    p.weapons.push(newWeapon('damage_aura'));
    world.pickQueue.push('card');
    world.step(DT);
    p.choices = [{ t: 'passive', id: 'projectiles', stacks: 1 }, { t: 'passive', id: 'projectiles', stacks: 2 }];
    const [count, damage] = snapshotFor(world, p.id, 1, sharedFrame(world), 0).lu!.choices!;
    expect(count.effect).toBe('+1 projectile, swing or robot per attack. No effect on Damage aura.');
    expect(damage.effect).toBe('+8% damage.');
  });
});

describe('Magnesium rain', () => {
  it('bursts the second time for the weapon\u2019s full damage', () => {
    const world = arena(['pella']);
    const p = world.players[0];
    Object.assign(p.weapons[0], { evolved: true, level: 5 });
    p.stats.crit = 0;
    p.aimMode = 'auto';
    const i = spawnEnemy(world, 'brute', p.x + 300, p.y);
    world.enemies.stunUntil[i] = Infinity;
    world.enemies.hp[i] = world.enemies.maxHp[i] = 1e6;
    const hits: number[] = [];
    let last = 1e6;
    for (let k = 0; k < 75; k++) {
      world.step(DT);
      if (world.projectiles.length) p.weapons[0].cd = 5; // one volley only
      const now = world.enemies.hp[i];
      if (now < last) hits.push(last - now);
      last = now;
    }
    expect(hits).toHaveLength(2);
    expect(hits[1]).toBeCloseTo(hits[0], 0);
  });
});
