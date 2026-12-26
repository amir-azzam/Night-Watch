// Hero stats, signature weapons and the four abilities come from characters/heroes.json.
// Numbers the JSON only states in an ability's effect text live with that cast, in sim/abilities.ts.
import raw from '../../../characters/heroes.json';
import type { HeroId, PassiveId } from '../types';
import { HERO_IDS } from './heroIds';

export type Shape = 'circle' | 'line' | 'dash' | 'cone' | 'zone' | 'self' | 'ally';

export interface AbilityData {
  name: string; effect: string; unlockLevel: number; cooldown: number;
  damage: number; perLevel: number; duration: number; shape: Shape;
  radius: number; range: number; length: number; width: number; angle: number;
}

export interface LevelRow { cooldown: number; count: number; damage: number; area: number; duration?: number }

export interface HeroData {
  id: HeroId;
  name: string;
  role: string;
  concept: string;
  stats: { maxHp: number; armor: number; moveSpeed: number; pickupRadius: number; critChance: number; critMultiplier: number; hitboxRadius: number };
  weapon: { name: string; range: number; behavior: string; levels: LevelRow[]; evolution: LevelRow & { name: string; pairedPassive: PassiveId; effect: string } };
  abilities: AbilityData[];
}

const PASSIVE_BY_NAME: Record<string, PassiveId> = {
  'Projectile Count': 'projectiles',
  'Health Regen': 'regen',
  Armor: 'armor',
  'Max HP': 'maxHp',
  'Move Speed': 'moveSpeed',
  'Area Size': 'area',
  Crit: 'crit',
  Duration: 'duration',
  'Ability Haste': 'haste',
};

/** "Whistle Pots" reads as "Whistle pots" everywhere a player sees it. */
const sentence = (name: string) => name.charAt(0) + name.slice(1).toLowerCase();

const SHAPES: readonly string[] = ['circle', 'line', 'dash', 'cone', 'zone', 'self', 'ally'];

function load(id: HeroId): HeroData {
  const h = raw.find((r) => r.id === id);
  if (!h) throw new Error(`heroes.json has no hero "${id}"`);
  const paired = PASSIVE_BY_NAME[h.weapon.evolution.pairedPassive];
  if (!paired) throw new Error(`${id}: unknown paired passive "${h.weapon.evolution.pairedPassive}"`);
  if (h.weapon.levels.length !== 5) throw new Error(`${id}: expected 5 weapon levels`);
  if (h.abilities.length !== 4) throw new Error(`${id}: expected 4 abilities`);
  return {
    ...h,
    id,
    weapon: {
      ...h.weapon, name: sentence(h.weapon.name),
      evolution: { ...h.weapon.evolution, name: sentence(h.weapon.evolution.name), pairedPassive: paired },
    },
    abilities: h.abilities.map((a) => {
      if (!SHAPES.includes(a.shape)) throw new Error(`${id}: unknown shape "${a.shape}"`);
      const row = a as Partial<AbilityData> & typeof a;
      return { ...row, shape: a.shape as Shape, radius: row.radius ?? 0, range: row.range ?? 0, length: row.length ?? 0, width: row.width ?? 0, angle: row.angle ?? 0 };
    }),
  };
}

export const HEROES: Record<HeroId, HeroData> = Object.fromEntries(
  HERO_IDS.map((id) => [id, load(id)]),
) as Record<HeroId, HeroData>;
