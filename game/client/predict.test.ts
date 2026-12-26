import { describe, expect, it } from 'vitest';
import { HERO_BODY, MAPS, blocked } from '../shared/data/map';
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
    predictor.correct(100, { ...east, sentAt: 0, dashing: false });
    const at = predictor.step(west, still(116));
    expect(at.x).toBeCloseTo(east.x);
    expect(at.y).toBeCloseTo(east.y);
  });

  it('eases toward the server when nothing is in between', () => {
    const predictor = new Predictor();
    predictor.step(west, still(0));
    predictor.correct(100, { x: west.x - 100, y: west.y, sentAt: 0, dashing: false });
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
