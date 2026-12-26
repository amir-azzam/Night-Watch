import type { PassiveId, Rarity, Stats } from '../types';

export interface PassiveDef {
  name: string;
  rarity: Rarity;
  desc: string; // tooltip line, says more than the summary
  summary: string; // card face, ten words at most
  apply: (s: Stats, stacks: number) => void;
}

// Projectile count scales 1/1/2/2/3 over five picks.
const PROJECTILES_BY_STACK = [0, 1, 1, 2, 2, 3];

const row = (name: string, rarity: Rarity, summary: string, desc: string, apply: PassiveDef['apply']): PassiveDef =>
  ({ name, rarity, summary, desc, apply });

// Damage, area, duration, xp, move speed and pickup multiply. The rest add.
export const PASSIVES: Record<PassiveId, PassiveDef> = {
  damage: row('Damage', 'common', 'Increase all damage by 10%.', 'Each pick adds 10% damage', (s, n) => { s.damage *= 1.1 ** n; }),
  area: row('Area size', 'common', 'Widen attacks by 11%.', 'Each pick widens attacks by 11%', (s, n) => { s.area *= 1.11 ** n; }),
  projectiles: row('Projectile count', 'rare', 'Fire extra projectiles.', 'Extra projectiles after each pick: 1, 1, 2, 2, 3', (s, n) => { s.projectiles += PROJECTILES_BY_STACK[n]; }),
  duration: row('Duration', 'common', 'Timed effects last 12% longer.', 'Each pick makes effects last 12% longer', (s, n) => { s.duration *= 1.12 ** n; }),
  haste: row('Ability haste', 'common', 'Shorten cooldowns.', 'Each pick adds 10 haste, so cooldowns get shorter', (s, n) => { s.haste += 10 * n; }),
  crit: row('Crit chance', 'rare', 'Land more critical hits.', 'Each pick adds 8 percentage points of crit chance', (s, n) => { s.crit += 0.08 * n; }),
  armor: row('Armor', 'common', 'Reduce incoming damage.', 'Each pick adds 8 armor', (s, n) => { s.armor += 8 * n; }),
  maxHp: row('Max HP', 'common', 'Raise maximum health by 150.', 'Each pick adds 150 to your health bar', (s, n) => { s.maxHp += 150 * n; }),
  regen: row('Health regen', 'common', 'Recover 4 more HP each second.', 'Each pick heals 4 more HP every second', (s, n) => { s.regen += 4 * n; }),
  moveSpeed: row('Move speed', 'common', 'Move 9% faster.', 'Each pick makes you 9% faster', (s, n) => { s.moveSpeed *= 1.09 ** n; }),
  pickup: row('Pickup radius', 'common', 'Collect pickups farther away.', 'Each pick pulls gems from 35% farther away', (s, n) => { s.pickup *= 1.35 ** n; }),
  xp: row('Experience', 'rare', 'Your pickups give the team more XP.', 'Each pick makes your gems worth 10% more', (s, n) => { s.xp *= 1.1 ** n; }),
  field_kit: row('Field kit', 'common', 'Increase healing received.', 'Each rank adds 12% healing received', (s, n) => { s.healing += 0.12 * n; }),
  steel_toes: row('Steel toes', 'common', 'Resist knockback.', 'Each rank adds 15% knockback resistance', (s, n) => { s.knockResist += 0.15 * n; }),
  trophy_belt: row('Trophy belt', 'rare', 'Deal extra damage to elites and bosses.', 'Each rank adds 12% damage to elites and bosses', (s, n) => { s.eliteDamage += 0.12 * n; }),
  spare_parts: row('Spare parts', 'rare', 'Increase shield strength.', 'Each rank adds 15% shield strength', (s, n) => { s.shieldPower += 0.15 * n; }),
  heavy_rounds: row('Heavy rounds', 'rare', 'Increase critical hit damage.', 'Each rank adds 20 percentage points of crit damage', (s, n) => { s.critMult += 0.2 * n; }),
  sharp_edges: row('Sharp edges', 'common', 'Hurt enemies that touch you.', 'Each rank returns 25 damage per contact hit', (s, n) => { s.thorns += 25 * n; }),
};

export const PASSIVE_IDS = Object.keys(PASSIVES) as PassiveId[];
