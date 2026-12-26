// How every hero and zombie moves. Change numbers here; the animators only read these tables.
// A hero or enemy with a sprite sheet (see sheets.ts) plays frames instead.
import { BURST, SLAM, SPIT } from '../../shared/data/enemies';
import type { ProjKind } from '../../shared/protocol';
import type { EnemyTypeId, HeroId } from '../../shared/types';

export interface HeroAnimProfile {
  walk: { bob: number; tilt: number; cycle: number }; // world units, radians, distance per step
  breathe: { scale: number; hz: number };
  recoil: { distance: number; tilt: number; seconds: number };
  /** What tells the client this hero's signature weapon just fired. */
  fire: { proj: ProjKind } | { cone: true } | { ring: true };
  muzzle: { reach: number; size: number; color: number } | null;
  hit: { shake: number; flash: number; seconds: number };
  popIn: number; // seconds
}

const hero = (over: Pick<HeroAnimProfile, 'fire' | 'muzzle'> & Partial<HeroAnimProfile>): HeroAnimProfile => ({
  walk: { bob: 12, tilt: 0.07, cycle: 120 },
  breathe: { scale: 0.025, hz: 0.45 },
  recoil: { distance: 14, tilt: 0.08, seconds: 0.14 },
  hit: { shake: 9, flash: 0.08, seconds: 0.22 },
  popIn: 0.35,
  ...over,
});

export const HERO_ANIM: Record<HeroId, HeroAnimProfile> = {
  pella: hero({ fire: { proj: 'shell' }, muzzle: { reach: 80, size: 34, color: 0xffb04a }, recoil: { distance: 22, tilt: 0.14, seconds: 0.22 } }),
  sivra: hero({ fire: { proj: 'seed' }, muzzle: { reach: 70, size: 24, color: 0xb6ffa0 }, breathe: { scale: 0.03, hz: 0.4 } }),
  brontel: hero({
    fire: { cone: true }, muzzle: null,
    walk: { bob: 8, tilt: 0.05, cycle: 150 },
    breathe: { scale: 0.02, hz: 0.3 },
    recoil: { distance: -20, tilt: 0.16, seconds: 0.2 }, // lunges into the bash
    hit: { shake: 5, flash: 0.08, seconds: 0.18 },
  }),
  torven: hero({ fire: { proj: 'round' }, muzzle: { reach: 92, size: 20, color: 0xfff0b0 }, recoil: { distance: 7, tilt: 0.025, seconds: 0.09 } }),
  ombru: hero({ fire: { ring: true }, muzzle: null, walk: { bob: 8, tilt: 0.06, cycle: 140 } }),
  kestil: hero({ fire: { cone: true }, muzzle: null, walk: { bob: 14, tilt: 0.09, cycle: 130 }, recoil: { distance: -18, tilt: 0.14, seconds: 0.16 } }),
  dorrum: hero({ fire: { cone: true }, muzzle: null, walk: { bob: 8, tilt: 0.05, cycle: 150 }, recoil: { distance: -22, tilt: 0.18, seconds: 0.24 } }),
  veskir: hero({ fire: { proj: 'arrow' }, muzzle: null }),
  nacreth: hero({ fire: { proj: 'drop' }, muzzle: { reach: 66, size: 22, color: 0x8fece4 } }),
  // His crabs do the work, so nothing about Tullo recoils on a bite.
  tullo: hero({ fire: { proj: 'crab' }, muzzle: null }),
};

export type Motion = 'sway' | 'bob' | 'squash' | 'rear' | 'stomp' | 'pulse' | 'still';

export interface EnemyAnimProfile {
  idle: { motion: Motion; amp: number; hz: number };
  /** Which of its telegraphs this type winds up for, and how. `shake` is applied when it lands. */
  attack: { radius: number; anim: 'spit' | 'slam'; pose: 'rearBack' | 'raise'; amount: number; shake: number } | null;
  /** A death that goes off after a fuse, seen as a telegraph of this radius where it died. */
  fuse?: { radius: number; seconds: number };
  death: { seconds: number; splat: number; size: number }; // splat colour, decal radius (0 = none)
}

const still = { motion: 'still', amp: 0, hz: 0 } as const;

export const ENEMY_ANIM: Record<EnemyTypeId, EnemyAnimProfile> = {
  shambler: { idle: { motion: 'sway', amp: 0.22, hz: 1.1 }, attack: null, death: { seconds: 0.45, splat: 0x4f7a2a, size: 34 } },
  runner: { idle: { motion: 'bob', amp: 0.13, hz: 4.2 }, attack: null, death: { seconds: 0.35, splat: 0x6a7a2a, size: 30 } },
  spitter: {
    idle: { motion: 'sway', amp: 0.12, hz: 0.9 },
    attack: { radius: SPIT.radius, anim: 'spit', pose: 'rearBack', amount: 26, shake: 0 },
    death: { seconds: 0.45, splat: 0x8fd030, size: 40 },
  },
  bloater: {
    idle: { motion: 'squash', amp: 0.13, hz: 1.3 }, attack: null, death: { seconds: 0.25, splat: 0x9aa030, size: 80 },
    fuse: { radius: BURST.radius, seconds: BURST.swell },
  },
  brute: {
    idle: { motion: 'stomp', amp: 0.11, hz: 1.2 },
    attack: { radius: SLAM.radius, anim: 'slam', pose: 'raise', amount: 0.28, shake: 0.006 },
    death: { seconds: 0.8, splat: 0x3f6a30, size: 90 },
  },
  nest: { idle: { motion: 'pulse', amp: 0.08, hz: 0.9 }, attack: null, death: { seconds: 0.7, splat: 0x7a4660, size: 100 } },
  hive_mother: { idle: { motion: 'pulse', amp: 0.05, hz: 0.6 }, attack: null, death: { seconds: 1.6, splat: 0x6d4560, size: 260 } },
  pod: { idle: still, attack: null, death: { seconds: 0.3, splat: 0x8a6a3a, size: 0 } },
};

export const BOSS_ANIM = {
  windup: { crouch: 0.14, pullBack: 45, tremble: 0.05 },
  charge: { stretch: 0.22 },
  stagger: { seconds: 2, tilt: 0.3, shake: 22 },
  summon: { seconds: 1.5, swell: 0.2 },
};
