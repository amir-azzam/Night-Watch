import { describe, expect, it } from 'vitest';
import { MAPS, OPEN_MAP } from '../shared/data/map';
import { DODGE } from '../shared/data/rules';
import type { Snapshot } from '../shared/protocol';
import { snapshotDecoder, snapshotEncoder } from '../shared/wire';
import { dirOf, easeAngle, facesLeft } from '../client/anim/direction';
import { Interpolator, MAX_DELAY_MS, MIN_DELAY_MS } from '../client/interp';
import { Predictor } from '../client/predict';
import { sharedFrame, snapshotFor } from '../server/snapshot';
import { dropXp } from '../server/sim/pickups';
import { World } from '../server/sim/world';
import { DT } from './helpers';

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
      predictor.correct(now, { x: r.x, y: 1000, sentAt: inputs[r.ack - 1]?.at ?? now, dashing: r.dashing });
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
