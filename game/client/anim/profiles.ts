// What the client needs to know about how heroes and the boss move.
import type { ProjKind } from '../../shared/protocol';
import type { HeroId } from '../../shared/types';

/** What tells the client a hero's signature weapon just fired. */
export const HERO_FIRE: Record<HeroId, { proj: ProjKind } | { cone: true } | { ring: true }> = {
  pella: { proj: 'shell' },
  sivra: { proj: 'seed' },
  brontel: { cone: true },
  torven: { proj: 'round' },
  ombru: { ring: true },
  kestil: { cone: true },
  dorrum: { cone: true },
  veskir: { proj: 'arrow' },
  nacreth: { proj: 'drop' },
  tullo: { proj: 'crab' },
};

export const BOSS_ANIM = {
  windup: { crouch: 0.14, pullBack: 45, tremble: 0.05 },
  charge: { stretch: 0.22 },
  stagger: { seconds: 2, tilt: 0.3, shake: 22 },
  summon: { seconds: 1.5, swell: 0.2 },
};
