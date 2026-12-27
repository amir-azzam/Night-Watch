import { describe, expect, it } from 'vitest';
import { DODGE_BIT } from '../shared/data/abilityBar';
import { CARD_RULES } from '../shared/data/design';
import { HERO_BODY, OPEN_MAP } from '../shared/data/map';
import { WEAPONS } from '../shared/data/weapons';
import { cast } from '../server/sim/abilities';
import { damageBonus } from '../server/sim/builds';
import type { WeaponId } from '../shared/types';
import { spawnEnemy, typeOf } from '../server/sim/enemies';
import { knockDown, newWeapon, refreshStats } from '../server/sim/players';
import type { World } from '../server/sim/world';
import { arena, DT } from './helpers';

/** Tough dummies in a ring around the first player. */
function crowd(world: World, n = 24, distance = 130) {
  const p = world.players[0];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    const i = spawnEnemy(world, 'shambler', p.x + Math.cos(a) * distance, p.y + Math.sin(a) * distance);
    world.enemies.hp[i] = world.enemies.maxHp[i] = 1e6;
    world.enemies.stunUntil[i] = 1e9;
  }
}

const damageDealt = (world: World) => {
  let total = 0;
  const { alive, hp, maxHp, high } = world.enemies;
  for (let i = 0; i < high; i++) if (alive[i] && typeOf(world, i) === 'shambler') total += maxHp[i] - hp[i];
  return total;
};

const fight = (world: World, seconds: number) => {
  const p = world.players[0];
  for (let t = 0; t < seconds; t += DT) {
    p.invulnUntil = Infinity;
    world.step(DT);
  }
};

describe('weapons', () => {
  for (const id of Object.keys(WEAPONS) as WeaponId[]) {
    for (const evolved of [false, true]) {
      it(`${id}${evolved ? ' evolved' : ''} damages zombies`, () => {
        const world = arena([id.startsWith('sig_') ? (id.slice(4) as 'pella') : 'pella']);
        world.players[0].weapons = [{ ...newWeapon(id), level: 5, evolved, cd: 0 }];
        world.players[0].cd[0] = 1e9;
        // Mines sit where they are dropped, so put the dummies on top of the player.
        crowd(world, 24, WEAPONS[id].kind === 'mine' ? 60 : 180);
        fight(world, 6);
        expect(damageDealt(world)).toBeGreaterThan(0);
      });
    }
  }
});


describe('movement rewards count the ground really covered', () => {
  const wall = { x0: OPEN_MAP.spawn.x - 20, y0: 0, x1: OPEN_MAP.spawn.x + 20, y1: 4800 };
  const map = { ...OPEN_MAP, solids: [wall], buckets: OPEN_MAP.buckets.map(() => [wall]) };

  /** A hero flush against the west side of a wall that runs north and south. */
  function setup(hero: 'pella' | 'kestil' = 'pella') {
    const world = arena([hero], { map });
    const p = world.players[0];
    p.weapons = [];
    p.x = wall.x0 - HERO_BODY;
    for (const id of ['keep_moving', 'stand_ground'] as const) p.boons.push({ id, stacks: 1 });
    refreshStats(p);
    const press = (mx: number, my: number, ticks: number, k = 0) => {
      world.setInput(p.id, { mx, my, ax: p.x, ay: p.y, am: 'cursor', k });
      for (let t = 0; t < ticks; t++) world.step(DT);
    };
    const target = () => {
      const i = spawnEnemy(world, 'shambler', p.x - 400, p.y);
      world.enemies.stunUntil[i] = 1e9;
      return damageBonus(world, p, i, {});
    };
    return { world, p, press, target };
  }
  const second = 30;
  const keepMoving = CARD_RULES.keep_moving, standGround = CARD_RULES.stand_ground;

  it('counts a push against a wall as standing', () => {
    const { p, press, target } = setup();
    press(1, 0, 2 * second);
    expect([p.travel, p.movingFor]).toEqual([0, 0]);
    expect(p.stillFor).toBeCloseTo(2);
    expect(target()).toBeCloseTo(1 + (standGround.damageBonus as number));
  });

  it('counts a slide along the wall by how far it gets', () => {
    const { p, press, target } = setup();
    press(1, 1, 2 * second);
    // Half of a diagonal is left once the wall takes the other half.
    expect(p.travel).toBeCloseTo(p.stats.moveSpeed * Math.SQRT1_2 * 2, 0);
    expect(p.movingFor).toBeCloseTo(2);
    expect(p.stillFor).toBe(0);
    expect(target()).toBeCloseTo(1 + (keepMoving.damageBonus as number));
  });

  it('counts no input as standing', () => {
    const { p, press } = setup();
    press(0, 0, second);
    expect([p.travel, p.movingFor]).toEqual([0, 0]);
    expect(p.stillFor).toBeCloseTo(1);
  });

  it('counts a dodge by what it covers: nothing into the wall, all of it away', () => {
    const blockedDodge = setup();
    blockedDodge.press(1, 0, 1, DODGE_BIT);
    blockedDodge.press(1, 0, 4);
    expect(blockedDodge.p.movingFor).toBe(0);
    expect(blockedDodge.p.stillFor).toBeGreaterThan(0.15);
    const free = setup();
    free.press(-1, 0, 1, DODGE_BIT);
    free.press(0, 0, 4);
    expect(free.p.movingFor).toBeCloseTo(5 * DT);
    expect(free.p.stillFor).toBe(0);
  });

  it('gives nothing to the dead', () => {
    const { world, p, press } = setup();
    press(-1, 0, second);
    knockDown(world, p);
    press(-1, 0, 2);
    expect([p.movingFor, p.stillFor]).toEqual([0, 0]);
  });

  it('spins Running stitch only after ground is covered, not after running into a wall', () => {
    for (const [mx, spins] of [[1, false], [-1, true]] as const) {
      const { world, p, press } = setup('kestil');
      press(mx, 0, 4 * second);
      world.fx = [];
      cast(world, p, 0);
      const swing = world.fx.find((f) => f.k === 'cone')!;
      expect(swing.k === 'cone' && swing.arc > 6).toBe(spins);
    }
  });
});
