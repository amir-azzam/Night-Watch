// The evolution task of each hero's class weapon: a counter that fills from the first second.
import { EVOLUTIONS } from '../../shared/data/design';
import { evoNeedFor } from '../../shared/data/goals';
import { signatureOf } from '../../shared/data/weapons';
import type { HeroId } from '../../shared/types';
import type { Player } from './players';
import type { World } from './world';

/** Short runs have their own goals, and healing and blocking goals grow with the team. */
export const evoNeed = (world: World, hero: HeroId) => evoNeedFor(hero, world.bossAt, world.playerCount);

export const evolved = (p: Player) => p.weapons.some((w) => w.id === signatureOf(p.hero) && w.evolved);

/** True while the evolution card is waiting to be taken at a level up. */
export const evoReady = (world: World, p: Player) => !evolved(p) && p.evo >= evoNeed(world, p.hero) - 1e-6;

/** Adds to the task, when `counter` is the one this hero's task counts. */
export function progress(p: Player, counter: string, amount = 1) {
  if (EVOLUTIONS[p.hero].counter === counter) p.evo += amount;
}
