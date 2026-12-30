import { describe, expect, it } from 'vitest';
import { HERO_BODY, MAPS, blocked, type MapDef } from '../shared/data/map';
import { Predictor, type Step } from './predict';

const map = MAPS.farm;
const rock = map.props.find((p) => p.collide && p.collide[2] < 60)!;
const [x, y, w, h] = rock.collide!;
const west = { x: x - HERO_BODY - 20, y: y + h / 2 };
const east = { x: x + w + HERO_BODY + 20, y: y + h / 2 };
const still = (now: number, extra: Partial<Step> = {}): Step => ({ now, dt: 0, move: { x: 0, y: 0 }, speed: 0, map, ...extra });

describe('predicting your own hero', () => {
  it('snaps when the server is on the other side of a prop', () => {
    const predictor = new Predictor();
    predictor.step(west, still(0));
    predictor.correct(100, { ...east, sentAt: 0, dashing: false, ack: 1, st: 0 });
    const at = predictor.step(west, still(116));
    expect(at.x).toBeCloseTo(east.x);
    expect(at.y).toBeCloseTo(east.y);
  });

  it('eases toward the server when nothing is in between', () => {
    const predictor = new Predictor();
    predictor.step(west, still(0));
    predictor.correct(100, { x: west.x - 100, y: west.y, sentAt: 0, dashing: false, ack: 1, st: 0 });
    expect(predictor.step(west, still(116)).x).toBeCloseTo(west.x - 30);
  });

  it('never ends in a prop when the arena puts it back on its circle', () => {
    const predictor = new Predictor();
    const middle = { x: x + w / 2, y: y + h / 2 };
    // A circle whose edge runs through the middle of the rock.
    const arena: [number, number, number] = [middle.x - 400, middle.y, 400];
    predictor.step({ x: middle.x + 200, y: middle.y }, still(0));
    const at = predictor.step(west, still(16, { arena }));
    expect(blocked(map, at.x, at.y, HERO_BODY - 0.01)).toBe(false);
  });
});

const farm = MAPS.farm;
const open_: MapDef = { ...farm, props: [] };

describe('snapshots that repeat one input', () => {
  /** Walks east at a steady pace at 70 ms ping: inputs every 100 ms, snapshots every 50 ms. */
  function steady(speed: number) {
    const predictor = new Predictor();
    const lag = 35, frame = 5, start = { x: 1000, y: 1000 };
    let worst = 0;
    for (let now = 0; now <= 2000; now += frame) {
      const st = now - lag;
      if (st >= 100 && st % 50 === 0) {
        const ack = Math.floor((st - lag) / 100) + 1;
        const walked = (speed * (st - lag)) / 1000;
        predictor.correct(now, { x: start.x + walked, y: start.y, sentAt: (ack - 1) * 100, dashing: false, ack, st });
      }
      const at = predictor.step(start, { now, dt: now === 0 ? 0 : frame / 1000, move: { x: 1, y: 0 }, speed, map: open_ });
      worst = Math.max(worst, Math.abs(at.x - start.x - (speed * now) / 1000));
    }
    return worst;
  }

  it('does not drift ahead while the same input is reported again', () => {
    expect(steady(300)).toBeLessThan(6);
  });

  it('does not snap when the walk since that input bent round a prop', () => {
    const predictor = new Predictor();
    const up = h / 2 + HERO_BODY + 30, across = east.x - west.x;
    const speed = (2 * up + across) / 0.2;
    const legs: [number, number, number][] = [[0, -1, up], [1, 0, across], [0, 1, up]];
    let now = 0, at = predictor.step(west, still(0));
    for (const [mx, my, length] of legs) {
      for (let left = length; left > 1e-6;) {
        const d = Math.min(left, 5);
        left -= d;
        now += (d / speed) * 1000;
        at = predictor.step(west, still(now, { dt: d / speed, move: { x: mx, y: my }, speed }));
      }
    }
    const end = { x: at.x, y: at.y };
    predictor.correct(now, { ...west, sentAt: -16, dashing: false, ack: 7, st: 1000 });
    predictor.correct(now, { ...end, sentAt: -16, dashing: false, ack: 7, st: 1200 });
    const after = predictor.step(west, still(now));
    expect(after.x).toBeCloseTo(end.x, 0);
    expect(after.y).toBeCloseTo(end.y, 0);
  });
});
