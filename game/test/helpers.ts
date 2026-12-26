import { OPEN_MAP } from '../shared/data/map';
import type { HeroId } from '../shared/types';
import type { WorldOptions } from '../server/sim/world';
import { World } from '../server/sim/world';

export const DT = 1 / 30;

/** A started run with no waves and no props, so a test decides what is on the field. */
export function arena(heroes: HeroId[] = ['pella'], opts: WorldOptions = {}) {
  const world = new World({ seed: 3, map: OPEN_MAP, ...opts });
  heroes.forEach((hero, i) => world.addPlayer(i + 1, `p${i + 1}`, hero));
  world.spawning = false;
  world.start();
  return world;
}

export function run(world: World, seconds: number) {
  for (let i = 0; i < Math.round(seconds / DT); i++) world.step(DT);
}

/** Takes every open pick and sits out the countdown. */
export function takePicks(world: World) {
  let guard = 0;
  while (world.state.kind === 'levelup' && guard++ < 50) {
    const { round } = world.state;
    for (const p of world.players) world.choose(p.id, round, 0);
  }
  run(world, 3.1);
}
