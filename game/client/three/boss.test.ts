import { describe, expect, it } from 'vitest';
import { BOSS } from '../../shared/data/boss';
import { Claw } from './boss';

const FPS = 60, TICK = 1 / 20;
type Warning = { id: number; o: number; a: number; arc: number; p: number };
interface Frame { t: number; at: number | null; out: number; lift: number; seen: number | null }

/**
 * Plays cones back to back, as server/sim/boss.ts starts them: the next one in the tick the last one lands.
 * The client only sees the newest snapshot, so its warnings change in steps. `skip` drops snapshots,
 * `until` calls everything off at that second.
 */
function play(cones: number[], { skip = [], until = Infinity, extra = 1 }: { skip?: number[]; until?: number; extra?: number } = {}) {
  const claw = new Claw(), frames: Frame[] = [], total = cones.length * BOSS.sweepWarn + extra;
  let held: Warning[] = [], last = -1;
  for (let f = 0; f / FPS < total; f++) {
    const t = f / FPS, tick = Math.floor(t / TICK + 1e-6);
    if (tick !== last && !skip.includes(tick)) {
      const now = tick * TICK, k = Math.floor(now / BOSS.sweepWarn + 1e-6);
      held = k < cones.length && now < until ? [{ id: 40 + k, o: 0, a: cones[k], arc: BOSS.sweepArc, p: now / BOSS.sweepWarn - k }] : [];
    }
    last = tick;
    claw.update(held, 1 / FPS);
    frames.push({ t, at: claw.pose?.at ?? null, out: claw.pose?.out ?? 0, lift: claw.pose?.lift ?? 0, seen: held[0]?.id ?? null });
  }
  return frames;
}
const drawn = (frames: Frame[]) => frames.filter((f): f is Frame & { at: number } => f.at !== null);
const steps = (frames: { at: number }[]) => frames.slice(1).map((f, i) => f.at - frames[i].at);

describe('the claw sweep', () => {
  const a = 0.7, edge = a + BOSS.sweepArc / 2, far = a - BOSS.sweepArc / 2;

  it('holds back for three quarters of the warning, then crosses the arc once in the last 0.3 s', () => {
    const frames = drawn(play([a]));
    const waiting = frames.filter((f) => f.t < BOSS.sweepWarn * 0.75 - 1 / FPS);
    expect(waiting.length).toBeGreaterThan(40);
    for (const f of waiting) expect(f.at).toBeCloseTo(edge, 5);
    // One way only, from one edge to the other.
    for (const d of steps(frames)) expect(d).toBeLessThanOrEqual(1e-9);
    expect(frames.at(-1)!.at).toBeCloseTo(far, 5);
    const begun = frames.find((f) => f.at < edge - 0.01)!.t, ended = frames.find((f) => f.at < far + 0.01)!.t;
    expect(begun).toBeGreaterThanOrEqual(BOSS.sweepWarn * 0.75 - 0.02);
    expect(ended - begun).toBeGreaterThan(0.2);
    expect(Math.abs(ended - BOSS.sweepWarn)).toBeLessThanOrEqual(0.06);
    expect(play([a]).at(-1)!.at).toBeNull();
  });

  it.each([['every snapshot', []], ['a snapshot lost at the handover', [24]], ['two lost before it', [22, 23]]] as const)('swings both ways in consecutive warnings with %s', (_, skip) => {
    const frames = drawn(play([a, a + Math.PI], { skip: [...skip] })), ids = new Set(frames.map((f) => f.seen));
    expect(ids).toContain(40);
    expect(ids).toContain(41);
    // Arc, the way round to the opposite cone, arc: half a turn and one arc, with nothing taken twice.
    for (const d of steps(frames)) {
      expect(d).toBeLessThanOrEqual(1e-9);
      expect(-d).toBeLessThan((BOSS.sweepArc / 0.3 / FPS) * 2.05);
    }
    expect(edge - frames.at(-1)!.at).toBeCloseTo(Math.PI + BOSS.sweepArc, 5);
    // The first arc is finished before the arm takes up the second, and the second waits for its own time.
    const first = frames.find((f) => f.at <= far + 1e-6)!, second = frames.find((f) => f.at < edge - Math.PI - 0.01)!;
    expect(Math.abs(first.t - BOSS.sweepWarn)).toBeLessThanOrEqual(0.16);
    expect(second.t).toBeGreaterThanOrEqual(BOSS.sweepWarn * 1.75 - 0.02);
    expect(Math.abs(frames.find((f) => f.at < far - Math.PI + 0.01)!.t - 2 * BOSS.sweepWarn)).toBeLessThanOrEqual(0.06);
  });

  it('draws back without a swing when the warning is called off early', () => {
    const frames = play([a], { until: 0.6 }), out = drawn(frames);
    for (const f of out) expect(f.at).toBeCloseTo(edge, 5);
    const called = frames.findIndex((f) => f.t >= 0.6 && f.seen === null);
    for (let i = called + 1; i < frames.length; i++) expect(frames[i].out).toBeLessThanOrEqual(frames[i - 1].out);
    expect(frames.find((f) => f.t > 1.25)!.at).toBeNull();
  });

  it('forgets everything when she dies, and still follows the next fight', () => {
    const claw = new Claw(), cone = (id: number, p: number) => [{ id, o: 0, a, arc: BOSS.sweepArc, p }];
    for (let i = 0; i < 66; i++) claw.update(cone(7, i / 72), 1 / FPS);
    expect(claw.pose!.at).toBeLessThan(edge);
    claw.reset();
    expect(claw.pose).toBeNull();
    claw.update([], 1 / FPS);
    expect(claw.pose).toBeNull();
    claw.update(cone(8, 0), 1 / FPS);
    expect(claw.pose!.at).toBeCloseTo(edge, 5);
  });

  it('leaves the team\'s own marks and round warnings alone', () => {
    const claw = new Claw();
    claw.update([{ id: 1, o: 2, a, arc: 1, p: 0.5 }, { id: 2, o: 0, a, arc: 0, p: 0.9 }], 1 / FPS);
    expect(claw.pose).toBeNull();
  });
});
