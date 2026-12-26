import { describe, expect, it } from 'vitest';
import { DODGE_BIT, slotBit } from '../shared/data/abilityBar';
import { CARDS_PER_PICK, DODGE, ENDGAME_CARDS, ENDGAME_FROM, cardsForPick, xpToNext } from '../shared/data/rules';
import { parseClientMsg } from '../shared/protocol';
import type { AimMode } from '../shared/types';
import { spawnEnemy } from '../server/sim/enemies';
import { dropXp } from '../server/sim/pickups';
import { damagePlayer } from '../server/sim/players';
import { sharedFrame, snapshotFor } from '../server/snapshot';
import type { World } from '../server/sim/world';
import { DT, arena, run } from './helpers';

const input = (world: World, over: { mx?: number; my?: number; ax?: number; ay?: number; am?: AimMode; k?: number }) => {
  const p = world.players[0];
  world.setInput(p.id, { mx: 0, my: 0, ax: p.x + 300, ay: p.y, am: 'auto', k: 0, ...over });
};

describe('dodge', () => {
  it('dashes 220 units in the move direction over 0.18 s', () => {
    const world = arena();
    const p = world.players[0];
    const { x, y } = p;
    input(world, { my: 1, k: DODGE_BIT });
    world.step(DT);
    input(world, {});
    run(world, DODGE.seconds);
    expect(p.y - y).toBeCloseTo(DODGE.distance, 0);
    expect(p.x).toBeCloseTo(x);
    expect(p.dash).toBeNull();
  });

  it('goes the way the hero faces when standing still', () => {
    const world = arena();
    const p = world.players[0];
    input(world, { mx: -1 });
    world.step(DT);
    const x = p.x;
    input(world, { k: DODGE_BIT });
    run(world, 0.3);
    expect(x - p.x).toBeCloseTo(DODGE.distance, 0);
  });

  it('cannot be hurt for 0.25 s, then can', () => {
    const world = arena();
    const p = world.players[0];
    const hp = p.hp;
    input(world, { k: DODGE_BIT });
    world.step(DT);
    input(world, {});
    run(world, 0.18);
    damagePlayer(world, p, 40);
    expect(p.hp).toBe(hp);
    run(world, 0.1);
    damagePlayer(world, p, 40);
    expect(p.hp).toBeLessThan(hp);
  });

  it('waits 4 s between dodges and reports the wait to its owner', () => {
    const world = arena();
    const p = world.players[0];
    input(world, { mx: 1, k: DODGE_BIT });
    world.step(DT);
    input(world, {});
    run(world, 1);
    const x = p.x;
    const view = () => snapshotFor(world, p.id, p.id, sharedFrame(world), 0).me!;
    expect(view().dodge).toBeCloseTo(DODGE.cooldown - 1, 1);
    input(world, { mx: 1, k: DODGE_BIT });
    world.step(DT);
    expect(p.dash).toBeNull();
    expect(p.x - x).toBeLessThan(30);
    input(world, {});
    run(world, DODGE.cooldown - 1);
    expect(view().dodge).toBe(0);
    input(world, { mx: 1, k: DODGE_BIT });
    world.step(DT);
    expect(p.dash?.dodge).toBe(true);
  });

  it('casts a key pressed mid dodge once it lands', () => {
    const world = arena();
    const p = world.players[0];
    input(world, { mx: 1, k: DODGE_BIT });
    world.step(DT);
    input(world, { k: slotBit(0) });
    world.step(DT);
    expect(p.cd[0]).toBe(0);
    run(world, 0.3);
    expect(p.cd[0]).toBeGreaterThan(0);
  });
});

describe('aim modes', () => {
  /** Pella's Q is a circle, so where it lands shows how it was aimed. */
  function castQ(am: AimMode) {
    const world = arena(['pella']);
    const p = world.players[0];
    p.weapons = [];
    p.faceX = 0;
    p.faceY = 1;
    const enemy = spawnEnemy(world, 'shambler', p.x - 300, p.y);
    world.enemies.stunUntil[enemy] = 1e9;
    input(world, { am, ax: p.x + 400, ay: p.y - 100, k: slotBit(0) });
    world.step(DT);
    const cast = world.fx.find((f) => f.k === 'cast')!;
    if (cast.k !== 'cast') throw new Error('no cast');
    return { dx: cast.x - Math.round(p.x), dy: cast.y - Math.round(p.y) };
  }

  it('casts at the point the client sent on manual and on mouse aim', () => {
    for (const am of ['manual', 'cursor'] as const) {
      const { dx, dy } = castQ(am);
      expect(dx).toBeCloseTo(400, -1);
      expect(dy).toBeCloseTo(-100, -1);
    }
  });

  it('casts the way the hero faces on full auto, whatever is near or under the mouse', () => {
    const { dx, dy } = castQ('auto');
    expect(dx).toBeCloseTo(0, -1);
    expect(dy).toBeCloseTo(300, -1);
  });

  it('fires the weapon by itself at the nearest zombie on mouse aim', () => {
    const world = arena(['torven']);
    const p = world.players[0];
    const enemy = spawnEnemy(world, 'shambler', p.x - 300, p.y);
    world.enemies.stunUntil[enemy] = 1e9;
    input(world, { am: 'cursor', ax: p.x + 400 });
    run(world, 0.5);
    expect(Math.abs(p.aim)).toBeCloseTo(Math.PI);
  });

  it('never casts on its own', () => {
    const world = arena(['pella']);
    spawnEnemy(world, 'shambler', world.players[0].x + 200, world.players[0].y);
    for (const am of ['manual', 'auto', 'cursor'] as const) {
      input(world, { am });
      run(world, 0.5);
    }
    expect(world.players[0].cd).toEqual([0, 0, 0, 0]);
  });

  it('refuses an input with an unknown mode', () => {
    expect(parseClientMsg('{"t":"in","s":1,"mx":0,"my":0,"ax":0,"ay":0,"am":"sometimes","k":0}')).toBeNull();
    expect(parseClientMsg(`{"t":"in","s":1,"mx":0,"my":0,"ax":0,"ay":0,"am":"cursor","k":${DODGE_BIT}}`)).toMatchObject({ am: 'cursor', k: 16 });
  });
});

describe('cards per pick', () => {
  function offerAt(share: number) {
    const world = arena(['pella', 'sivra'], { runSeconds: 300 });
    const [a] = world.players;
    world.time = 300 * share;
    dropXp(world, a.x, a.y, xpToNext(1));
    run(world, 0.1);
    return world.players.map((p) => p.choices!.length);
  }

  it('offers 3 cards for a normal pick', () => {
    expect(offerAt(0)).toEqual([CARDS_PER_PICK, CARDS_PER_PICK]);
    expect(offerAt(ENDGAME_FROM - 0.01)).toEqual([3, 3]);
  });

  it('offers 2 cards in the last 20% of the run', () => {
    expect(offerAt(ENDGAME_FROM)).toEqual([ENDGAME_CARDS, ENDGAME_CARDS]);
    expect(cardsForPick(720, 900)).toBe(2);
    expect(cardsForPick(719, 900)).toBe(3);
  });
});
