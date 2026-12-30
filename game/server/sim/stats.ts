// The one place hero base numbers, passives and temporary buffs become a Stats record.
import { HEROES } from '../../shared/data/heroes';
import { BOON_TABLE, ruleOfCard } from '../../shared/data/cards';
import { BUILD_SETS, CARD_RULES, ITEMS, VISUALS, applyOps, type StatOp } from '../../shared/data/design';
import { PASSIVES } from '../../shared/data/passives';
import type { BoonSlot, HeroId, ItemId, PassiveSlot, Stats } from '../../shared/types';

export interface Buffs { haste: number }
/** Build items carried, and the lasting bonuses from the shop and the map quest. */
export interface Gear { items: readonly ItemId[]; bonus: readonly StatOp[]; sets?: number }

/** Items that belong to any of the sets of the hero's class. */
export function classItems(hero: HeroId, items: readonly ItemId[]) {
  const cls = VISUALS.classes.find((c) => c.name === HEROES[hero].class)!.id;
  const inSets = new Set(BUILD_SETS.filter((s) => s.class === cls).flatMap((s) => s.items));
  return items.filter((i) => inSets.has(i)).length;
}

export function computeStats(
  hero: HeroId, passives: readonly PassiveSlot[], buffs: Buffs = { haste: 0 }, boons: readonly BoonSlot[] = [],
  gear: Gear = { items: [], bonus: [] },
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
  for (const b of boons) if (b.id !== 'glass_cannon') BOON_TABLE[b.id].apply?.(s, b.stacks);
  for (const id of gear.items) applyOps(s, ITEMS[id].stats ?? []);
  if (boons.some((b) => b.id === 'loaded_kit')) {
    const per = ruleOfCard('loaded_kit').perItem!;
    s.damage *= 1 + per.damage * gear.items.length;
    s.maxHp += per.maxHp * gear.items.length;
  }
  if (boons.some((b) => b.id === 'matched_gear')) {
    const n = classItems(hero, gear.items);
    const per = ruleOfCard('matched_gear').perClassItem!;
    s.damage *= 1 + per.damage * n;
    s.armor += per.armor * n;
  }
  applyOps(s, gear.bonus);
  const mastery = boons.some((b) => b.id === 'set_mastery') ? gear.sets ?? 0 : 0;
  s.damage *= 1 + CARD_RULES.set_mastery.perActiveSet!.damage * mastery;
  s.armor += CARD_RULES.set_mastery.perActiveSet!.armor * mastery;
  // Glass cannon takes its share of HP after everything that adds to it.
  if (boons.some((b) => b.id === 'glass_cannon')) BOON_TABLE.glass_cannon.apply!(s, 1);
  s.haste += buffs.haste;
  return s;
}

export const cooldownFor = (base: number, s: Stats) => (base * 100) / (100 + s.haste);
export const damageAfterArmor = (amount: number, armor: number) => (amount * 100) / (100 + armor);
