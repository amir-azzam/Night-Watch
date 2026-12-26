// The evolution task of each hero's class weapon: a counter that fills from the first second.
import { EVOLUTIONS } from '../../shared/data/design';
import { FULL_RUN_SECONDS } from '../../shared/data/rules';
import { signatureOf } from '../../shared/data/weapons';
import type { HeroId } from '../../shared/types';
import type { Player } from './players';
import type { World } from './world';

/** Short runs have their own goals, because kills lag there while healing and blocking do not. */
export const evoNeed = (world: World, hero: HeroId) =>
  world.bossAt < FULL_RUN_SECONDS ? EVOLUTIONS[hero].needTestRun : EVOLUTIONS[hero].need;

export const evolved = (p: Player) => p.weapons.some((w) => w.id === signatureOf(p.hero) && w.evolved);

/** True while the evolution card is waiting to be taken at a level up. */
export const evoReady = (world: World, p: Player) => !evolved(p) && p.evo >= evoNeed(world, p.hero) - 1e-6;

/** Adds to the task, when `counter` is the one this hero's task counts. */
export function progress(p: Player, counter: string, amount = 1) {
  if (EVOLUTIONS[p.hero].counter === counter) p.evo += amount;
}
