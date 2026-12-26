// Passive cards. Names, text and numbers come from the design data.
import type { PassiveId, Rarity, Stats } from '../types';
import { CARD_ROWS, applyOps } from './design';

export interface PassiveDef {
  name: string;
  rarity: Rarity;
  desc: string; // tooltip line
  summary: string; // card face, twelve words at most
  apply: (s: Stats, stacks: number) => void;
}

export const PASSIVES = Object.fromEntries(CARD_ROWS.filter((c) => c.kind === 'passive').map((c) => [c.id, {
  name: c.name,
  rarity: c.rarity,
  desc: c.effect,
  summary: c.effect,
  apply: (s: Stats, stacks: number) => {
    if (!c.rankStats) return applyOps(s, c.stats ?? [], stacks);
    for (let rank = 0; rank < stacks; rank++) applyOps(s, c.rankStats[rank]);
  },
}])) as Record<PassiveId, PassiveDef>;

export const PASSIVE_IDS = Object.keys(PASSIVES) as PassiveId[];
