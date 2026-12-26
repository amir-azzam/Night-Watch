// Every weapon is a row: a behaviour kind, five level rows and, for the older ones, an
// evolution with its paired passive.
import type { HeroId, PassiveId, Rarity, SharedWeaponId, WeaponId, WeaponKind } from '../types';
import type { ProjKind } from '../protocol';
import { CARD_ROWS, EVOLUTIONS, type EvolutionRow } from './design';
import { HEROES, type LevelRow } from './heroes';
import { HERO_IDS } from './heroIds';

export interface WeaponParams {
  proj?: ProjKind;
  speed?: number;
  pierce?: number; // foes one round can hit
  lob?: number; // flight seconds; explodes at the target point
  splash?: boolean; // area is a splash radius on contact
  arc?: number; // cone arc, radians
  knockback?: number;
  all?: boolean; // spread the volley over a full circle
  permanent?: boolean;
  stun?: number; // seconds; on a shot this is a root
  slow?: number;
  slowFor?: number;
  push?: number;
  heal?: boolean; // first impact of a volley heals (Orchard light)
  spark?: boolean; // delayed second blast (Festival freight)
  echo?: boolean; // full circle plus a delayed half-damage repeat (Double sluice)
  explode?: number; // foes killed by the pulse burst for this much
  hpBonus?: number; // share of maximum HP added to each pulse
  gust?: boolean; // each cut throws a piercing gust forward (Scissor wind)
  wave?: number; // damage of a second wave through the same arc (Harbor quake)
  critEvery?: number; // every nth shot is a certain crit
  pool?: boolean; // leave slowing pools (Borrowed tide)
  twice?: number; // every second bite repeats for this much (Ratchet colony)
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  desc: string;
  rarity: Rarity;
  kind: WeaponKind;
  range: number;
  color: number;
  levels: LevelRow[];
  /** For a class weapon this is level 5 evolved. Lower levels scale the same way, see evolvedRow. */
  evolution?: LevelRow & { name: string };
  /** The passive a shared weapon needs to evolve. Class weapons evolve through a task instead. */
  paired?: PassiveId;
  scale?: EvolutionRow['scale'];
  params: WeaponParams;
  evoParams: WeaponParams;
}

const TAU = Math.PI * 2;

const SIGNATURE: Record<HeroId, { kind: WeaponKind; color: number; params: WeaponParams; evo: WeaponParams }> = {
  pella: { kind: 'projectile', color: 0xffa040, params: { proj: 'shell', lob: 0.6, splash: true }, evo: { spark: true } },
  sivra: { kind: 'projectile', color: 0x8fe388, params: { proj: 'seed', speed: 800, pierce: 1, splash: true }, evo: { heal: true } },
  brontel: { kind: 'cone', color: 0x6fa8ff, params: { arc: Math.PI }, evo: { echo: true, arc: TAU } },
  torven: { kind: 'projectile', color: 0xffe9a8, params: { proj: 'round', speed: 1800, pierce: 1 }, evo: {} },
  ombru: { kind: 'nova', color: 0xff8a4a, params: { hpBonus: 0.015 }, evo: { hpBonus: 0.025, explode: 60 } },
  kestil: { kind: 'cone', color: 0xf06a6a, params: { arc: (100 * Math.PI) / 180 }, evo: { gust: true } },
  dorrum: { kind: 'cone', color: 0xd9a53a, params: { arc: (150 * Math.PI) / 180, knockback: 75 }, evo: { wave: 75 } },
  veskir: { kind: 'projectile', color: 0xc79bff, params: { proj: 'arrow', speed: 1600, pierce: 4 }, evo: { pierce: 999, critEvery: 3 } },
  nacreth: { kind: 'projectile', color: 0x6fe0d8, params: { proj: 'drop', lob: 0.45, splash: true, slow: 0.25, slowFor: 1.5 }, evo: { pool: true } },
  tullo: { kind: 'crab', color: 0xc6e05a, params: {}, evo: { twice: 18 } },
};

const rows = (cooldown: number[], count: number[], damage: number[], area: number[], duration?: number[]): LevelRow[] =>
  cooldown.map((c, i) => ({ cooldown: c, count: count[i], damage: damage[i], area: area[i], duration: duration?.[i] }));

/** A new weapon: rank one as written, each extra rank adds a quarter of the base damage. */
const ranked = (cooldown: number, count: number, damage: number, area: number, duration?: number): LevelRow[] =>
  [0, 1, 2, 3, 4].map((i) => ({ cooldown, count, damage: damage * (1 + 0.25 * i), area, duration }));

type Shared = Omit<WeaponDef, 'id' | 'name' | 'desc' | 'evoParams' | 'evolution'> & { evolution?: LevelRow; evoParams?: WeaponParams };

const SHARED: Record<SharedWeaponId, Shared> = {
  orbit_blades: {
    rarity: 'common', kind: 'orbit', range: 0, color: 0xd8e6ff,
    levels: rows([5, 4.8, 4.6, 4.4, 4.2], [2, 3, 3, 4, 5], [22, 26, 30, 34, 40], [150, 160, 170, 180, 190], [3, 3.5, 4, 4.5, 5]),
    evolution: { cooldown: 1, count: 6, damage: 55, area: 250, duration: 5 },
    paired: 'duration', params: {}, evoParams: { permanent: true },
  },
  chain_lightning: {
    rarity: 'rare', kind: 'chain', range: 600, color: 0x9ad8ff,
    levels: rows([3, 2.8, 2.6, 2.3, 2], [3, 4, 5, 6, 7], [35, 42, 50, 58, 68], [240, 250, 260, 270, 280]),
    evolution: { cooldown: 1.5, count: 14, damage: 100, area: 320 },
    paired: 'crit', params: {}, evoParams: { stun: 0.5 },
  },
  fire_arrows: {
    rarity: 'common', kind: 'zone', range: 650, color: 0xff7030,
    levels: rows([3.5, 3.3, 3, 2.8, 2.5], [1, 1, 2, 2, 3], [10, 13, 14, 17, 20], [90, 100, 110, 120, 130], [2.5, 2.75, 3, 3.25, 3.5]),
    evolution: { cooldown: 2.2, count: 5, damage: 30, area: 170, duration: 4 },
    paired: 'area', params: {}, evoParams: {},
  },
  hook_blade: {
    rarity: 'rare', kind: 'hook', range: 650, color: 0xf0d070,
    levels: rows([2.4, 2.2, 2.1, 1.9, 1.7], [1, 1, 2, 2, 3], [40, 54, 54, 66, 76], [35, 40, 45, 50, 55]),
    evolution: { cooldown: 1.5, count: 6, damage: 90, area: 65 },
    paired: 'haste', params: {}, evoParams: { all: true },
  },
  damage_aura: {
    rarity: 'common', kind: 'aura', range: 0, color: 0xfff0a0,
    levels: rows([0.8, 0.75, 0.7, 0.62, 0.55], [1, 1, 1, 1, 1], [8, 10, 13, 16, 20], [150, 170, 190, 210, 230]),
    evolution: { cooldown: 0.5, count: 1, damage: 32, area: 300 },
    paired: 'maxHp', params: {}, evoParams: { explode: 60 },
  },
  mines: {
    rarity: 'common', kind: 'mine', range: 0, color: 0xff6060,
    levels: rows([3, 2.8, 2.5, 2.3, 2], [1, 2, 2, 3, 3], [60, 75, 95, 115, 140], [110, 120, 130, 140, 150], [6, 6, 7, 7, 8]),
    evolution: { cooldown: 1.8, count: 6, damage: 220, area: 190, duration: 9 },
    paired: 'damage', params: {}, evoParams: {},
  },
  rivet_gun: {
    rarity: 'common', kind: 'projectile', range: 650, color: 0xc0c8d4,
    levels: ranked(1.4, 1, 48, 22), params: { proj: 'rivet', speed: 1400, pierce: 4, stun: 0.3 },
  },
  salt_spray: {
    rarity: 'common', kind: 'cone', range: 650, color: 0xe8f4ff,
    levels: ranked(2, 1, 65, 300), params: { arc: Math.PI / 2, slow: 0.3, slowFor: 2 },
  },
  tripwire: {
    rarity: 'rare', kind: 'wire', range: 650, color: 0xd8b060,
    levels: ranked(4, 1, 110, 360, 5), params: {},
  },
  scrap_drone: {
    rarity: 'rare', kind: 'drone', range: 600, color: 0x9ad8c0,
    levels: ranked(0.4, 1, 28, 24), params: {},
  },
  harbor_bell: {
    rarity: 'epic', kind: 'nova', range: 0, color: 0xd9b44a,
    levels: ranked(5, 1, 180, 340), params: { push: 160 },
  },
  rail_spike: {
    rarity: 'epic', kind: 'beam', range: 1000, color: 0xaab8ff,
    levels: ranked(3, 1, 220, 80), params: {},
  },
};

export const SHARED_WEAPON_IDS = Object.keys(SHARED) as SharedWeaponId[];

export const signatureOf = (hero: HeroId): WeaponId => `sig_${hero}`;

/** Weapon kinds that are one ring, pulse, beam or wire, so a projectile count does nothing. */
const ONE_SHOT: ReadonlySet<WeaponKind> = new Set(['aura', 'nova', 'beam', 'wire']);
export const usesProjectiles = (id: WeaponId) => !ONE_SHOT.has(WEAPONS[id].kind);

const cardOf = (kind: 'weapon' | 'evolution', id: string) => CARD_ROWS.find((c) => c.kind === kind && c.id === id);

/** A class weapon evolved at one level: the level's numbers times the hero's scale. */
export const evolvedRow = (row: LevelRow, scale: EvolutionRow['scale']): LevelRow => ({
  ...row,
  cooldown: row.cooldown * scale.cooldown,
  damage: row.damage * scale.damage,
  area: row.area * scale.area,
  count: row.count + scale.addCount,
});

export const WEAPONS: Record<WeaponId, WeaponDef> = Object.fromEntries([
  ...HERO_IDS.map((hero): [WeaponId, WeaponDef] => {
    const id = signatureOf(hero);
    const w = HEROES[hero].weapon;
    const s = SIGNATURE[hero];
    const card = cardOf('weapon', id)!;
    const { name, scale } = EVOLUTIONS[hero];
    return [id, {
      id, name: card.name, desc: card.effect, rarity: card.rarity, kind: s.kind, range: w.range, color: s.color,
      levels: w.levels, scale, evolution: { ...evolvedRow(w.levels[4], scale), name },
      params: s.params, evoParams: { ...s.params, ...s.evo },
    }];
  }),
  ...SHARED_WEAPON_IDS.map((id): [WeaponId, WeaponDef] => {
    const { evolution, ...rest } = SHARED[id];
    const card = cardOf('weapon', id)!;
    return [id, {
      ...rest, id, name: card.name, desc: card.effect, rarity: card.rarity,
      evolution: evolution && { ...evolution, name: cardOf('evolution', id)!.name },
      evoParams: { ...rest.params, ...rest.evoParams },
    }];
  }),
]) as Record<WeaponId, WeaponDef>;
