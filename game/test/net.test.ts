import { ackPacer } from '../client/net';
import { describe, expect, it } from 'vitest';
import { MAPS, OPEN_MAP } from '../shared/data/map';
import { DODGE } from '../shared/data/rules';
import { DODGE_BIT, slotBit } from '../shared/data/abilityBar';
import { EF, ENEMY_STRIDE, parseClientMsg, type Snapshot } from '../shared/protocol';
import { snapshotDecoder, snapshotEncoder } from '../shared/wire';
import { dirOf, easeAngle, facesLeft } from '../client/anim/direction';
import { Interpolator, MAX_DELAY_MS, MIN_DELAY_MS } from '../client/interp';
import { Predictor } from '../client/predict';
import { Room } from '../server/room';
import { sharedFrame, snapshotFor } from '../server/snapshot';
import { spawnBoss } from '../server/sim/boss';
import { spawnEnemy } from '../server/sim/enemies';
import { dropXp } from '../server/sim/pickups';
import { World } from '../server/sim/world';
import { arena, DT } from './helpers';

/** A snapshot as the old all-JSON wire would have delivered it, pickups in id order. */
const plain = (s: Snapshot) => {
  const copy = JSON.parse(JSON.stringify(s)) as Snapshot;
  copy.pk.sort((a, b) => a[0] - b[0]);
  return copy;
};

describe('snapshot wire', () => {
  it('delivers every frame of a run unchanged, in far fewer bytes', () => {
    const world = new World({ seed: 4, map: MAPS.farm });
    world.addPlayer(1, 'a', 'pella');
    world.addPlayer(2, 'b', 'torven');
    world.start();
    const encode = snapshotEncoder(), decode = snapshotDecoder();
    let sent = 0, json = 0;
    for (let tick = 0; tick < 1500; tick++) {
      for (const p of world.players) {
        p.invulnUntil = Infinity;
        world.setInput(p.id, { mx: Math.cos(tick / 60), my: Math.sin(tick / 60), ax: p.x + 100, ay: p.y, am: 'auto', k: tick % 90 === 0 ? 1 : 0 });
      }
      if (tick === 300) dropXp(world, world.players[0].x, world.players[0].y, 100);
      if (world.state.kind === 'levelup') {
        const { round } = world.state;
        for (const p of world.players) world.choose(p.id, round, 0);
      }
      world.step(DT);
      if (tick % 2) continue;
      const snap = snapshotFor(world, 1, 1, sharedFrame(world), tick * 33, 'farm');
      world.fx = [];
      const bytes = encode(snap);
      sent += bytes.length;
      json += JSON.stringify(snap).length;
      expect(plain(decode(bytes))).toEqual(plain(snap));
    }
    expect(world.team.level).toBeGreaterThan(1);
    expect(sent).toBeLessThan(json * 0.5);
  });

  it('starts over when the sender does', () => {
    const world = new World({ seed: 4 });
    world.addPlayer(1, 'a', 'pella');
    world.start();
    const decode = snapshotDecoder();
    const frame = () => snapshotFor(world, 1, 1, sharedFrame(world), 0);
    const first = snapshotEncoder();
    world.pickups.push({ id: 900, kind: 0, x: world.players[0].x, y: world.players[0].y, value: 1, to: 0 });
    expect(decode(first(frame())).pk).toHaveLength(1);
    world.pickups = [];
    expect(decode(snapshotEncoder()(frame())).pk).toHaveLength(0);
  });
});

/** A snapshot holding one zombie, for the interpolator. */
const zombieAt = (st: number, x: number) => ({ st, e: [1, 0, x, 100, 100, 0], pr: [], ps: [] }) as unknown as Snapshot;

describe('interpolation', () => {
  it('stays close to live on a steady link', () => {
    const interp = new Interpolator();
    for (let k = 0; k < 40; k++) interp.push(zombieAt(k * 50, k), k * 50 + 20);
    expect(interp.delay).toBe(MIN_DELAY_MS);
  });

  it('draws an even walk without stops or jumps when snapshots arrive unevenly', () => {
    const interp = new Interpolator();
    const speed = 0.2; // units per ms
    const arrivals: { at: number; st: number }[] = [];
    let last = 0;
    for (let k = 0; k < 200; k++) {
      // Sent every two ticks or so, held up by as much as 120 ms, never out of order.
      const st = Math.round(k * 50);
      last = Math.max(last, st + 40 + ((k * 37) % 13) * 10);
      arrivals.push({ at: last, st });
    }
    const steps: number[] = [];
    let previous: number | null = null;
    let next = 0;
    for (let now = 0; now < 9000; now += 1000 / 60) {
      while (next < arrivals.length && arrivals[next].at <= now) {
        interp.push(zombieAt(arrivals[next].st, arrivals[next].st * speed), arrivals[next].at);
        next++;
      }
      const x = interp.sample(now)?.enemies[0].x;
      if (x !== undefined && previous !== null && now > 3000) steps.push(x - previous);
      previous = x ?? null;
    }
    const even = speed * (1000 / 60);
    expect(Math.min(...steps)).toBeGreaterThan(even * 0.8);
    expect(Math.max(...steps)).toBeLessThan(even * 1.2);
    expect(interp.delay).toBeGreaterThan(MIN_DELAY_MS);
    expect(interp.delay).toBeLessThan(MAX_DELAY_MS);
  });
});

/** The server moves your hero with what you pressed, `lag` ms after, and reports it `lag` ms later. */
function walk(lag: number, dodgeAt = Infinity) {
  const predictor = new Predictor();
  const speed = 300, frame = 1000 / 60;
  const inputs: { at: number; mx: number; seq: number; dodge: boolean }[] = [];
  const reports: { at: number; x: number; ack: number; dashing: boolean }[] = [];
  let dash = 0, dodged = false;
  let server = 1000, ack = 0, held = 0, next = 0, sent = 0, nextTick = 0;
  const drawn: number[] = [];
  for (let n = 0; n < 240; n++) {
    const now = n * frame;
    const mx = now < 2000 ? 1 : 0;
    const press = !dodged && now >= dodgeAt;
    if (press) {
      dodged = true;
      predictor.dodge(now, { x: mx, y: 0 }, { x: 1, y: 0 });
    }
    if (n % 2 === 0 || press) inputs.push({ at: now, mx, seq: ++sent, dodge: press });
    while (now >= nextTick) {
      while (next < inputs.length && inputs[next].at + lag <= nextTick) {
        held = inputs[next].mx;
        ack = inputs[next].seq;
        if (inputs[next].dodge) dash = DODGE.seconds;
        next++;
      }
      const dashing = dash > 1e-9;
      if (dashing) {
        server += (DODGE.distance / DODGE.seconds) * Math.min(DT, dash);
        dash -= DT;
      } else server += held * speed * DT;
      reports.push({ at: nextTick + lag, x: server, ack, dashing });
      nextTick += 1000 / 30;
    }
    while (reports.length && reports[0].at <= now) {
      const r = reports.shift()!;
      predictor.correct(now, { x: r.x, y: 1000, sentAt: inputs[r.ack - 1]?.at ?? now, dashing: r.dashing, ack: r.ack, st: r.at - lag });
    }
    drawn.push(predictor.step({ x: 1000, y: 1000 }, { now, dt: frame / 1000, move: { x: mx, y: 0 }, speed, map: OPEN_MAP }).x);
  }
  return { drawn, server };
}

describe('prediction', () => {
  it('does not slide back when you stop, at any ping', () => {
    for (const lag of [10, 75, 150]) {
      const { drawn, server } = walk(lag);
      const peak = Math.max(...drawn);
      expect(peak - drawn.at(-1)!, `one way ${lag} ms`).toBeLessThan(12);
      expect(Math.abs(drawn.at(-1)! - server)).toBeLessThan(5);
      // Moves from the first frame, whatever the ping.
      expect(drawn[1]).toBeGreaterThan(drawn[0]);
    }
  });
});

describe('a predicted dodge', () => {
  it('goes out at once and never snaps back while the server catches up', () => {
    for (const lag of [10, 75, 150]) {
      const { drawn, server } = walk(lag, 500);
      const k = Math.ceil(500 / (1000 / 60));
      // Most of the dodge is on screen 0.2 s after the press.
      expect(drawn[k + 12] - drawn[k], `one way ${lag} ms`).toBeGreaterThan(180);
      const back = Math.max(...drawn.slice(1).map((x, i) => drawn[i] - x));
      expect(back, `one way ${lag} ms`).toBeLessThan(15);
      expect(Math.abs(drawn.at(-1)! - server)).toBeLessThan(10);
    }
  });
});

describe('facing', () => {
  it('turns the short way and part of the way each frame', () => {
    const a = easeAngle(Math.PI - 0.1, -Math.PI + 0.1, 1 / 60);
    expect(a).toBeGreaterThan(Math.PI - 0.1);
    expect(a).toBeLessThan(Math.PI + 0.1);
    let look = Math.PI / 2; // down
    look = easeAngle(look, -Math.PI / 2 + 0.01, 1 / 60);
    expect(dirOf(look, 'down')).toBe('down');
    for (let i = 0; i < 30; i++) look = easeAngle(look, -Math.PI / 2 + 0.01, 1 / 60);
    expect(dirOf(look, 'down')).toBe('up');
  });

  it('does not mirror back and forth when aimed almost straight up', () => {
    expect(facesLeft(-Math.PI / 2 - 0.05, false)).toBe(false);
    expect(facesLeft(-Math.PI / 2 + 0.05, true)).toBe(true);
    expect(facesLeft(Math.PI, false)).toBe(true);
    expect(facesLeft(0, true)).toBe(false);
  });
});

const frameOf = (world: World) => snapshotFor(world, 1, 1, sharedFrame(world), Math.round(world.time * 1000));

/** One sender and one reader, as one socket holds them. Every frame read back is checked against what was sent. */
function link() {
  const encode = snapshotEncoder(), decode = snapshotDecoder();
  return (snap: Snapshot) => {
    const read = decode(encode(snap));
    expect(plain(read)).toEqual(plain(snap));
    return read;
  };
}

describe('the dodge mark on the wire', () => {
  it('marks a dodge and no other dash, through consecutive moves, and clears it after each', () => {
    const world = arena(['ombru']);
    const [p] = world.players;
    world.team.level = 6;
    p.weapons = [];
    const read = link();
    const seen: string[] = [];
    const step = (k = 0) => {
      world.setInput(1, { mx: 1, my: 0, ax: p.x + 300, ay: p.y, am: 'cursor', k });
      world.step(DT);
      const snap = frameOf(world);
      const [hero] = read(snap).ps;
      expect('dodging' in snap.ps[0]).toBe(hero.dodging === true);
      expect('dodging' in JSON.parse(JSON.stringify(snap)).ps[0]).toBe(hero.dodging === true);
      const now = hero.dodging ? 'dodge' : hero.dsh ? 'dash' : 'none';
      if (seen.at(-1) !== now) seen.push(now);
    };
    for (const k of [DODGE_BIT, slotBit(1), DODGE_BIT]) {
      p.dodgeReadyAt = 0;
      p.cd = p.cd.map(() => 0);
      step(k);
      for (let t = 0; t < 30; t++) step();
    }
    expect(seen).toEqual(['dodge', 'none', 'dash', 'none', 'dodge', 'none']);
    expect(frameOf(world).me!.dodge).toBeTypeOf('number');
  });

  it('reaches a player who joins in the middle of a dodge, and the interpolator', () => {
    const world = arena(['pella']);
    const [p] = world.players;
    world.setInput(1, { mx: 1, my: 0, ax: p.x, ay: p.y, am: 'auto', k: DODGE_BIT });
    world.step(DT);
    const during = frameOf(world);
    expect(link()(during).ps[0]).toMatchObject({ dsh: true, dodging: true });
    for (let t = 0; t < 30; t++) world.step(DT);
    const after = frameOf(world);
    const interp = new Interpolator();
    interp.push({ ...during, st: 0 }, 0);
    interp.push({ ...after, st: 50 }, 50);
    // Between the two, the newer frame is the one that says what a hero is doing.
    const drawn = interp.sample(140)!.players[0];
    expect(drawn.dsh).toBe(false);
    expect('dodging' in drawn).toBe(false);
    interp.clear();
    interp.push({ ...during, st: 100 }, 100);
    expect(interp.sample(200)!.players[0].dodging).toBe(true);
  });
});

describe('the rush flag on the wire', () => {
  const flagsOf = (snap: Snapshot, id: number) => {
    for (let i = 0; i < snap.e.length; i += ENEMY_STRIDE) if (snap.e[i] === id) return snap.e[i + 5];
    return -1;
  };

  it('is set while a runner rushes and only then', () => {
    const world = arena(['pella']);
    const [p] = world.players;
    p.weapons = [];
    p.invulnUntil = 1e9;
    const pool = world.enemies;
    const i = spawnEnemy(world, 'runner', p.x + 300, p.y);
    const id = pool.id[i];
    pool.attackCd[i] = 0;
    const read = link();
    const seen: boolean[] = [];
    for (let t = 0; t < 600 && seen.length < 3; t++) {
      world.step(DT);
      const flags = flagsOf(read(frameOf(world)), id);
      const rushing = (flags & EF.rush) !== 0;
      expect(rushing).toBe(pool.rush[i] > 0);
      if (seen.at(-1) !== rushing) seen.push(rushing);
    }
    expect(seen).toEqual([false, true, false]);
  });

  it('is never set for another kind, and reaches a late joiner and the interpolator', () => {
    const world = arena(['pella']);
    const [p] = world.players;
    const pool = world.enemies;
    const runner = spawnEnemy(world, 'runner', p.x + 300, p.y);
    const other = spawnEnemy(world, 'shambler', p.x - 300, p.y);
    pool.rush[runner] = pool.rush[other] = 0.4;
    pool.stunUntil[runner] = 1e9;
    const rushing = frameOf(world);
    const read = link()(rushing);
    expect(flagsOf(read, pool.id[runner])).toBe(EF.rush | EF.stun);
    expect(flagsOf(read, pool.id[other]) & EF.rush).toBe(0);
    const interp = new Interpolator();
    interp.push(rushing, rushing.st);
    expect(interp.sample(rushing.st + 100)!.enemies.find((e) => e.id === pool.id[runner])!.flags & EF.rush).toBe(EF.rush);
    pool.rush[runner] = 0;
    expect(flagsOf(link()(frameOf(world)), pool.id[runner])).toBe(EF.stun);
  });
});

describe('claw warnings on the wire', () => {
  it('keeps one id for a cone and gives the reverse cone its own', () => {
    const world = arena(['pella']);
    const [p] = world.players;
    p.weapons = [];
    p.invulnUntil = 1e9;
    spawnBoss(world);
    const b = world.boss!;
    Object.assign(b, { phase2: true, sweepIn: 0, chargeIn: 1e9, barrageIn: 1e9, wallIn: 1e9, nestIn: 1e9, freeAt: 0 });
    // Her arrival owes a pick, which would hold the run still.
    world.pickQueue = [];
    const read = link();
    const cones: { id: number; a: number }[] = [];
    let frames = 0;
    for (let t = 0; t < 30 * 12 && !(cones.length === 2 && world.telegraphs.length === 0); t++) {
      world.step(DT);
      for (const tg of read(frameOf(world)).tg.filter((g) => g.arc > 0)) {
        frames++;
        if (!cones.some((c) => c.id === tg.id)) cones.push({ id: tg.id, a: tg.a });
      }
    }
    expect(cones).toHaveLength(2);
    expect(frames).toBeGreaterThan(cones.length * 5);
    expect(Math.abs(Math.cos(cones[1].a - cones[0].a) + 1)).toBeLessThan(0.01);
  });
});

describe('snapshot ack backpressure', () => {
  it('parses valid ack messages and rejects invalid ones', () => {
    expect(parseClientMsg(JSON.stringify({ t: 'ack', st: 12345 }))).toEqual({ t: 'ack', st: 12345 });
    expect(parseClientMsg(JSON.stringify({ t: 'ack', st: -1 }))).toEqual({ t: 'ack', st: 0 });
    expect(parseClientMsg(JSON.stringify({ t: 'ack', st: 'nope' }))).toBeNull();
  });

  it('caps unacked snapshots even when socket busy() is false, and resumes on ack', () => {
    const room = new Room('TEST');
    let binaryA = 0, binaryB = 0;
    const mA = room.join('A', (d) => { if (d instanceof Uint8Array) binaryA++; }, () => false);
    const mB = room.join('B', (d) => { if (d instanceof Uint8Array) binaryB++; }, () => false);
    if (typeof mA === 'string' || typeof mB === 'string') throw new Error('join failed');
    room.handle(mB.id, { t: 'ready', v: true });
    room.handle(mA.id, { t: 'start' });

    room.sendSnapshots(50, 50);
    room.handle(mA.id, { t: 'ack', st: 50 });

    for (let i = 2; i <= 20; i++) room.sendSnapshots(i * 50, i * 50);
    expect(binaryA).toBeLessThanOrEqual(7);
    expect(binaryB).toBe(20);

    const beforeResume = binaryA;
    room.handle(mA.id, { t: 'ack', st: 1000 });
    room.sendSnapshots(1050, 1050);
    expect(binaryA).toBe(beforeResume + 1);
  });

  it('tightens in-flight snapshots and slows pacing when a client ping spikes above 300ms', () => {
    const room = new Room('TEST');
    let sent = 0;
    const m = room.join('A', (d) => { if (d instanceof Uint8Array) sent++; }, () => false);
    if (typeof m === 'string') throw new Error('join failed');
    room.handle(m.id, { t: 'start' });
    const seq = m.ping.send(0);
    m.ping.reply(seq, 450);
    m.ping.reply(m.ping.send(0), 450);

    room.sendSnapshots(50, 50);
    room.handle(m.id, { t: 'ack', st: 50 });
    // Even with instant acks, high-ping clients pace at ~10Hz instead of flooding a congested link.
    room.sendSnapshots(100, 100);
    expect(sent).toBe(1);
    room.sendSnapshots(150, 150);
    expect(sent).toBe(2);
    // And unacked window shrinks to 2 so proxy/Wi-Fi queues drain instead of ballooning to 1000ms.
    room.sendSnapshots(250, 250);
    room.sendSnapshots(350, 350);
    room.sendSnapshots(450, 450);
    expect(sent).toBe(3);
  });
});

describe('snapshot flow at a normal ping', () => {
  it('delivers every snapshot at 70 ms round trip, even when acks bunch up', () => {
    const room = new Room('TEST');
    let got: number[] = [];
    let now = 0, sent = 0;
    const m = room.join('A', (d) => { if (d instanceof Uint8Array) { sent++; got.push(now); } }, () => false);
    if (typeof m === 'string') throw new Error('join failed');
    room.handle(m.id, { t: 'start' });
    m.ping.reply(m.ping.send(0), 70);
    const shouldAck = ackPacer();
    const acks: { at: number; st: number }[] = [];
    const arriving: { at: number; st: number }[] = [];
    for (now = 50; now <= 3000; now += 1) {
      while (acks.length && acks[0].at <= now) room.handle(m.id, { t: 'ack', st: acks.shift()!.st });
      if (now % 50 === 0) {
        room.sendSnapshots(now, now);
        // Every other second the link stalls for 100 ms.
        if (got.length) arriving.push({ at: now + 35 + (now % 1000 < 100 ? 100 : 0), st: now });
        got = [];
      }
      while (arriving.length && arriving[0].at <= now) {
        const { st } = arriving.shift()!;
        if (shouldAck(now)) acks.push({ at: now + 35, st });
      }
    }
    expect(sent).toBe(60);
  });

  it.each([70, 220])('delivers every snapshot sent 33 and 67 ms apart at %i ms round trip', (rtt) => {
    const room = new Room('TEST');
    const arriving: { at: number; st: number }[] = [];
    let now = 0, sent = 0, due = 50;
    const m = room.join('A', (d) => {
      if (!(d instanceof Uint8Array)) return;
      sent++;
      arriving.push({ at: now + rtt / 2, st: now });
    }, () => false);
    if (typeof m === 'string') throw new Error('join failed');
    room.handle(m.id, { t: 'start' });
    m.ping.reply(m.ping.send(0), rtt);
    const shouldAck = ackPacer();
    const acks: { at: number; st: number }[] = [];
    for (let snapshots = 0; now <= 3500; now++) {
      while (acks.length && acks[0].at <= now) room.handle(m.id, { t: 'ack', st: acks.shift()!.st });
      if (snapshots < 60 && now === due) {
        room.sendSnapshots(now, now);
        due += snapshots++ % 2 ? 67 : 33;
      }
      while (arriving.length && arriving[0].at <= now) {
        const { st } = arriving.shift()!;
        if (shouldAck(now)) acks.push({ at: now + rtt / 2, st });
      }
    }
    expect(sent).toBe(60);
  });
});
