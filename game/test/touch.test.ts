import { describe, expect, it, vi } from 'vitest';
import { OPEN_MAP } from '../shared/data/map';
import { ENEMY_TYPES, type HeroId } from '../shared/types';
import { movePlayer, moveSpeedOf } from '../server/sim/players';
import { Predictor } from '../client/predict';
import { abilityAim, cursorFor, dragAim, tapAim } from '../client/touch/aim';
import { TouchInput, type Surface } from '../client/touch/input';
import { decideTouch } from '../client/touch/mode';
import {
  BUTTONS, aimStep, castGate, edgeDistance, hitKey, plate, puckOffset, quantize, rangeShare, stickStart, stickStep,
  throwLength, type AimState, type View,
} from '../client/touch/math';
import { DT, arena } from './helpers';

const view = (w: number, h: number): View => ({ w, h, sl: 12, sr: 12, st: 12, sb: 12 });

describe('predicting a part push of the stick', () => {
  const walk = (mx: number, my: number) => {
    const world = arena(['pella']);
    const p = world.players[0];
    const from = { x: p.x, y: p.y };
    const speed = moveSpeedOf(world, p);
    world.setInput(1, { mx, my, ax: p.x, ay: p.y, am: 'cursor', k: 0 });
    movePlayer(world, p, DT);
    const predictor = new Predictor();
    const at = predictor.step(from, { now: 0, dt: DT, move: { x: mx, y: my }, speed, map: OPEN_MAP });
    return { server: { x: p.x - from.x, y: p.y - from.y }, client: { x: at.x - from.x, y: at.y - from.y }, full: speed * DT };
  };

  it.each([0.4, 0.7, 1])('walks as far as the server does at %s', (share) => {
    const { server, client, full } = walk(share * 0.6, share * 0.8);
    expect(client.x).toBeCloseTo(server.x, 6);
    expect(client.y).toBeCloseTo(server.y, 6);
    expect(Math.hypot(client.x, client.y)).toBeCloseTo(full * share, 6);
  });

  it('keeps the dead zone the server has', () => {
    const { server, client } = walk(0.006, 0.006);
    expect(client).toEqual({ x: 0, y: 0 });
    expect(server).toEqual({ x: 0, y: 0 });
  });

  it('still walks a keyboard diagonal at full speed', () => {
    const { server, client, full } = walk(1, 1);
    expect(client.x).toBeCloseTo(server.x, 6);
    expect(Math.hypot(client.x, client.y)).toBeCloseTo(full, 6);
  });
});

describe('the movement stick', () => {
  const start = stickStart({ x: 100, y: 200 });
  const at = (x: number, from = start) => stickStep(from, { x: 100 + x, y: 200 });

  it('starts at 8px and stops under 6px', () => {
    expect(at(7).move.x).toBe(0);
    const going = at(8);
    expect(going.move.x).toBeCloseTo(0.4, 2);
    expect(at(6.5, going).engaged).toBe(true);
    expect(at(6.5, going).move.x).toBeCloseTo(0.4, 2);
    expect(at(5.5, going).move).toEqual({ x: 0, y: 0 });
    // Back inside the band from rest it stays still.
    expect(at(7, at(5.5, going)).engaged).toBe(false);
  });

  it('ramps to full speed at 24px', () => {
    expect(at(16).move.x).toBeCloseTo(0.7, 2);
    expect(at(24).move.x).toBe(1);
    expect(at(40).move.x).toBe(1);
  });

  it('drags its ring after a thumb that goes past 56px, so turning back is short', () => {
    const far = at(200);
    expect(far.origin).toEqual({ x: 244, y: 200 });
    expect(puckOffset(far)).toEqual({ x: 40, y: 0 });
    expect(at(130, far).move.x).toBeLessThan(0);
  });

  it('quantizes to 1/128', () => {
    const s = stickStep(start, { x: 117, y: 213 });
    for (const v of [s.move.x, s.move.y]) expect(v * 128).toBe(Math.round(v * 128));
    expect(Object.is(quantize(-0.001), 0)).toBe(true);
  });
});

describe('drag aiming', () => {
  const walk = (distances: number[]) => distances.reduce<AimState[]>((seen, far) => [...seen, aimStep(seen.at(-1) ?? 'tap', far)], []);

  it('aims from 14px, cancels inside 8px and re-arms at 12px, never turning back into a tap', () => {
    expect(walk([13, 14, 9, 7, 11, 12, 0])).toEqual(['tap', 'aim', 'aim', 'cancel', 'cancel', 'aim', 'cancel']);
  });

  it('shortens the throw where the screen ends', () => {
    expect(throwLength(edgeDistance({ x: 400, y: 200 }, 1, 0, 844, 390))).toBe(64);
    expect(edgeDistance({ x: 820, y: 370 }, 1, 0, 844, 390)).toBe(24);
    expect(throwLength(24)).toBe(20);
    expect(throwLength(edgeDistance({ x: 800, y: 370 }, 0, 1, 844, 390))).toBe(20);
    expect(throwLength(44)).toBe(40);
    // Full range is still reached against the edge.
    expect(rangeShare(40, throwLength(44))).toBe(1);
    expect(rangeShare(14, 64)).toBe(0);
    expect(rangeShare(39, 64)).toBeCloseTo(0.5);
  });
});

describe('where the keys sit', () => {
  it('places them from the right thumb corner', () => {
    const { keys, rest, portrait } = plate(view(844, 390));
    expect(portrait).toBe(false);
    expect([keys.dodge.x, keys.dodge.y, keys.dodge.size]).toEqual([784, 334, 72]);
    expect([keys[3].x, keys[3].y]).toEqual([744, 194]);
    expect(rest).toEqual({ x: 88, y: 306 });
  });

  it('moves R aside on a short screen and raises everything in portrait', () => {
    expect(plate(view(740, 301)).keys[3].x).toBe(740 - 12 - 208);
    const upright = plate(view(390, 844));
    expect(upright.keys.dodge.y).toBe(844 - 12 - 44 - 56);
    expect(upright.rest.y).toBe(844 - 12 - 72 - 56);
  });

  it('takes the nearest key within half its size and 8', () => {
    const { keys } = plate(view(844, 390));
    for (const id of BUTTONS) expect(hitKey(keys, keys[id])).toBe(id);
    expect(hitKey(keys, { x: keys[0].x - 36, y: keys[0].y })).toBe(0);
    expect(hitKey(keys, { x: keys[0].x - 37, y: keys[0].y })).toBeNull();
  });
});

describe('who owns which finger', () => {
  const surface: Surface = { view: view(844, 390), plate: plate(view(844, 390)), keyKind: (b) => (b === 'dodge' ? 'instant' : 'aimed'), manual: false };
  const q = surface.plate.keys[0];
  const thumb = { x: 100, y: 300 };
  const walking = () => {
    const input = new TouchInput();
    input.down(1, thumb, surface);
    input.move(1, { x: 140, y: 300 }, surface);
    return input;
  };

  it('casts a tap on release and a dodge on the press', () => {
    const input = walking();
    expect(input.down(2, q, surface)).toBeNull();
    expect(input.up(2, q, surface)).toEqual({ button: 0, drag: null });
    expect(input.down(3, surface.plate.keys.dodge, surface)).toEqual({ button: 'dodge', drag: null });
    expect(input.move2d()).toEqual({ x: 1, y: 0 });
  });

  it('casts a drag the way it points, and nothing once it is brought back', () => {
    const input = walking();
    input.down(2, q, surface);
    input.move(2, { x: q.x - 40, y: q.y }, surface);
    expect(input.aiming()?.state).toBe('aim');
    expect(input.up(2, { x: q.x - 64, y: q.y }, surface)).toEqual({ button: 0, drag: { dx: -1, dy: 0, share: 1 } });
    input.down(3, q, surface);
    input.move(3, { x: q.x - 40, y: q.y }, surface);
    expect(input.up(3, q, surface)).toBeNull();
  });

  it('never casts on a cancelled pointer', () => {
    const input = walking();
    input.down(2, q, surface);
    input.move(2, { x: q.x - 40, y: q.y }, surface);
    input.cancel(2);
    expect(input.up(2, q, surface)).toBeNull();
    expect(input.aiming()).toBeNull();
    expect(input.move2d()).toEqual({ x: 1, y: 0 });
  });

  it('keeps the stick through a level up and lets go of the casts', () => {
    const input = walking();
    input.down(2, q, surface);
    input.block('actions');
    expect(input.move2d()).toEqual({ x: 1, y: 0 });
    expect(input.up(2, q, surface)).toBeNull();
    expect(input.down(3, surface.plate.keys.dodge, surface)).toBeNull();
    input.move(1, { x: 100, y: 260 }, surface);
    expect(input.move2d().y).toBeLessThan(0);
  });

  it('lets go of everything when the hero is down or the run is paused', () => {
    const input = walking();
    input.block('all');
    expect(input.move2d()).toEqual({ x: 0, y: 0 });
    input.down(4, thumb, surface);
    expect(input.owns(4)).toBe(false);
  });

  it('gives the stick to one finger, and leaves the right half alone unless aiming is manual', () => {
    const input = walking();
    input.down(5, { x: 200, y: 300 }, surface);
    expect(input.owns(5)).toBe(false);
    input.down(6, { x: 500, y: 150 }, surface);
    expect(input.owns(6)).toBe(false);
    const manual = { ...surface, manual: true };
    input.down(7, { x: 500, y: 150 }, manual);
    input.move(7, { x: 500, y: 110 }, manual);
    expect(input.weapon).toEqual({ x: 0, y: -1 });
  });
});

describe('what a cast points at', () => {
  const hero = { x: 1000, y: 1000 };
  const zombie = (type: (typeof ENEMY_TYPES)[number], x: number, y: number) => [1, ENEMY_TYPES.indexOf(type), x, y, 100, 0];
  const ctx = (enemies: number[], stick = { x: 0, y: 0 }) => ({ hero, enemies, facing: { x: 0, y: 1 }, stick });
  const slot = (id: HeroId, n: number) => abilityAim(id, n);

  it('fires at once what has nothing to aim, Mine trail and Cut back among them', () => {
    for (const [id, n] of [['pella', 1], ['kestil', 2], ['brontel', 0], ['brontel', 1], ['sivra', 0]] as const) {
      expect(slot(id, n).kind).toBe('instant');
    }
  });

  it('taps the nearest zombie in reach, past pods, and the boss first for R', () => {
    const enemies = [...zombie('pod', 1010, 1000), ...zombie('shambler', 1200, 1000), ...zombie('hive_mother', 1000, 600)];
    const q = tapAim(slot('pella', 0), 0, ctx(enemies));
    expect(q).toEqual({ spot: { x: 1200, y: 1000 } });
    expect(tapAim(slot('pella', 3), 3, ctx(enemies))).toEqual({ spot: { x: 1000, y: 600 } });
    // Nothing in reach: the way you face.
    expect(tapAim(slot('pella', 0), 0, ctx([]))).toEqual({ spot: { x: 1000, y: 1300 } });
  });

  it('sends a tapped dash where the stick points, and aims Blast jump the other way', () => {
    const near = zombie('shambler', 1200, 1000);
    expect(tapAim(slot('brontel', 2), 2, ctx(near, { x: -1, y: 0 }))).toEqual({ way: { x: -1, y: 0 } });
    expect(tapAim(slot('brontel', 2), 2, ctx(near))).toEqual({ way: { x: 0, y: 1 } });
    expect(tapAim(slot('pella', 2), 2, ctx(near, { x: -1, y: 0 }))).toEqual({ way: { x: 1, y: -0 } });
    expect(dragAim(slot('pella', 2), hero, { x: 1, y: 0 }, 1)).toEqual({ way: { x: -1, y: -0 } });
  });

  it('keeps a spot on the ground and lets a way follow the hero', () => {
    const spot = dragAim(slot('pella', 0), hero, { x: 1, y: 0 }, 0.5)!;
    expect(cursorFor(spot, { x: 0, y: 0 })).toEqual({ x: 1325, y: 1000 });
    expect(cursorFor({ way: { x: 0, y: -1 } }, hero)).toEqual({ x: 1000, y: -200 });
  });

  it('keeps a tap only for an ability that is nearly ready', () => {
    expect(castGate(0)).toBe('now');
    expect(castGate(0.4)).toBe('buffer');
    expect(castGate(0.5)).toBe('no');
    expect(castGate(3, 1)).toBe('now');
    expect(castGate(-1)).toBe('no');
  });
});

describe('what is sent', () => {
  async function controls() {
    vi.stubGlobal('window', new EventTarget());
    const { Controls } = await import('../client/controls');
    const sent: { mx: number; my: number; am: string; k: number; ax: number; ay: number }[] = [];
    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const made = new Controls({ net: { send: (m: object) => sent.push(m as typeof sent[number]) } as never, you: () => 1 });
    const frame = (ms = 1000 / 60) => {
      now += ms;
      made.send(ms, { x: 0, y: 0 });
    };
    return { made, sent, frame, at: () => now };
  }

  it('sends a start and a stop at once, and a drifting thumb 30 times a second', async () => {
    const { made, sent, frame } = await controls();
    frame();
    sent.length = 0;
    made.setStick({ x: 1, y: 0 });
    frame(1);
    expect(sent).toHaveLength(1);
    for (let i = 0; i < 60; i++) {
      made.setStick({ x: 1, y: (i % 5) / 128 });
      frame();
    }
    expect(sent.length).toBeLessThanOrEqual(31);
    expect(sent.length).toBeGreaterThanOrEqual(20);
    const before = sent.length;
    made.setStick({ x: 0, y: 0 });
    frame(1);
    expect(sent).toHaveLength(before + 1);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('takes the cursor from Full auto only while a dragged aim is held', async () => {
    const { made, sent, frame, at } = await controls();
    made.aim = 'auto';
    const hero = { x: 500, y: 500 };
    const cursor = { x: 0, y: 0 };
    made.holdAim(at(), { spot: { x: 900, y: 700 } }, true);
    made.cast(0);
    made.touchCursor(at(), hero, cursor);
    made.send(40, cursor);
    expect(sent.at(-1)).toMatchObject({ am: 'cursor', ax: 900, ay: 700, k: 1 });
    frame(200);
    made.touchCursor(at(), hero, cursor);
    expect(cursor).toEqual({ x: 900, y: 700 });
    frame(100);
    made.touchCursor(at(), hero, cursor);
    made.send(40, cursor);
    expect(sent.at(-1)).toMatchObject({ am: 'auto', k: 0 });
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
});

describe('choosing touch or keys', () => {
  it('lets the setting beat the device', () => {
    expect(decideTouch('auto', false, false)).toBe(false);
    expect(decideTouch('auto', false, true)).toBe(true);
    expect(decideTouch('auto', true, false)).toBe(true);
    expect(decideTouch('touch', false, false)).toBe(true);
    expect(decideTouch('keys', true, true)).toBe(false);
  });
});
