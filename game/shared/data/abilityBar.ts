// The four ability slots of a hero. The HUD, the cooldown rules and the sim all read this list.
// What each one does is in sim/abilities.ts.
import type { HeroId } from '../types';
import { HEROES, type AbilityData } from './heroes';

export const ABILITY_KEYS = ['Q', 'E', 'F', 'R'] as const;
export type AbilityKey = (typeof ABILITY_KEYS)[number];
/** Bit of each slot in InputMsg.k and Player.queued. */
export const slotBit = (slot: number) => 1 << slot;
/** Space. It sits above the four slot bits. */
export const DODGE_BIT = 1 << ABILITY_KEYS.length;

/** Always four entries, in ABILITY_KEYS order. */
export const abilityBar = (hero: HeroId): AbilityData[] => HEROES[hero].abilities;
