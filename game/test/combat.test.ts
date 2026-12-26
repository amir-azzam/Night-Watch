import { describe, expect, it } from 'vitest';
import { WEAPONS } from '../shared/data/weapons';
import type { WeaponId } from '../shared/types';
import { spawnEnemy, typeOf } from '../server/sim/enemies';
import { newWeapon } from '../server/sim/players';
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

