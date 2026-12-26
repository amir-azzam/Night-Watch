import type { EnemyTypeId } from '../types';
import { BOSS } from './boss';

export type EnemyAi = 'chase' | 'ranged' | 'exploder' | 'slammer' | 'static' | 'boss';

export interface EnemyDef {
  name: string;
  ai: EnemyAi;
  hp: number;
  speed: number;
  radius: number;
  contact: number; // basic attack damage
  counts: boolean; // counts as a kill
}

export const ENEMIES: Record<EnemyTypeId, EnemyDef> = {
  shambler: { name: 'Shambler', ai: 'chase', hp: 30, speed: 200, radius: 30, contact: 14, counts: true },
  runner: { name: 'Runner', ai: 'chase', hp: 20, speed: 410, radius: 25, contact: 12, counts: true },
  spitter: { name: 'Spitter', ai: 'ranged', hp: 45, speed: 185, radius: 30, contact: 10, counts: true },
  bloater: { name: 'Bloater', ai: 'exploder', hp: 130, speed: 155, radius: 46, contact: 0, counts: true },
  brute: { name: 'Brute', ai: 'slammer', hp: 1400, speed: 175, radius: 62, contact: 30, counts: true },
  nest: { name: 'Infection nest', ai: 'static', hp: BOSS.nestHp, speed: 0, radius: 65, contact: 0, counts: false },
  hive_mother: { name: 'The Hive Mother', ai: 'boss', hp: BOSS.hp, speed: 135, radius: 150, contact: BOSS.contact, counts: true },
  pod: { name: 'Supply pod', ai: 'static', hp: 100, speed: 0, radius: 36, contact: 0, counts: false },
};

export const CONTACT_COOLDOWN = 0.8;
export const SPIT = { range: 520, cooldown: 3.5, warn: 0.8, radius: 90, damage: 45, puddle: 3, puddleDps: 25 };
export const BURST = { swell: 0.6, radius: 180, damage: 95, trigger: 40 };
export const SLAM = { range: 190, radius: 230, warn: 0.9, cooldown: 4, damage: 160 };
/** A runner close by crouches, then sprints along a marked line. */
export const RUSH = { every: 5, within: 500, crouch: 0.5, seconds: 0.8, speed: 560 };
