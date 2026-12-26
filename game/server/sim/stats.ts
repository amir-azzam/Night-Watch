// The one place hero base numbers, passives and temporary buffs become a Stats record.
import { HEROES } from '../../shared/data/heroes';
import { BOON_TABLE } from '../../shared/data/cards';
import { PASSIVES } from '../../shared/data/passives';
import type { BoonSlot, HeroId, PassiveSlot, Stats } from '../../shared/types';

export interface Buffs { haste: number }

export function computeStats(
  hero: HeroId, passives: readonly PassiveSlot[], buffs: Buffs = { haste: 0 }, boons: readonly BoonSlot[] = [],
): Stats {
  const base = HEROES[hero].stats;
  const s: Stats = {
    damage: 1, area: 1, projectiles: 0, duration: 1, haste: 0,
    crit: base.critChance, critMult: base.critMultiplier,
    armor: base.armor, maxHp: base.maxHp, regen: 0,
    moveSpeed: base.moveSpeed, pickup: base.pickupRadius, xp: 1,
    healing: 1, knockResist: 0, eliteDamage: 0, shieldPower: 1, thorns: 0,
  };
  for (const p of passives) PASSIVES[p.id].apply(s, p.stacks);
  for (const b of boons) BOON_TABLE[b.id].apply?.(s, b.stacks);
  s.haste += buffs.haste;
  return s;
}

export const cooldownFor = (base: number, s: Stats) => (base * 100) / (100 + s.haste);
export const damageAfterArmor = (amount: number, armor: number) => (amount * 100) / (100 + armor);
