export const BOSS = {
  // For one player, scaled by player count, as design-v2.md has it.
  hp: 28000,
  // A full run arrives with about level 21, thirty more drafts from brutes and crates and a
  // set of build items, so she has this many times the health. The number is from design-v3.md.
  fullRunHp: 55,
  /** The same for a short run, on top of the zombie HP growth it already gets. */
  testRunHp: 3.1,
  giantShare: 0.005, // of her max HP, once a second, from Giant killer
  scale: [1, 1.6, 2.2, 2.8], // by player count, 1 to 4
  contact: 65,
  /** How far from the arena center the team is held while she lives. */
  leash: 850,
  nestEvery: 25,
  nestCap: 4,
  nestOffset: 450, // from the arena center, two opposite
  nestHp: 1200,
  nestDamageFrac: 0.05, // of boss max HP, per nest destroyed
  nestStun: 1.5,
  nestPulseEvery: 3,
  nestPulseSize: 3,
  chargeEvery: 9,
  markTime: 1.5,
  chargeSpeed: 1500,
  chargeWidth: 240,
  chargeOvershoot: 300,
  chargeDamage: 300,
  knockback: 260,
  barrageEvery: 6,
  barrageEveryPhase2: 4,
  barrageMin: 6, // plus one per player
  barrageMax: 14,
  barrageGrowEvery: 20, // one more circle per this many seconds of fight
  barrageWarn: 1,
  barrageRadius: 120,
  barrageDamage: 135,
  sweepEvery: 13,
  sweepWarn: 1.2,
  sweepRange: 580,
  sweepArc: (120 * Math.PI) / 180,
  sweepDamage: 240,
  wallEvery: 17,
  wallWarn: 1.5,
  wallWidth: 90,
  wallSpeed: 330,
  wallGap: 320,
  wallDamage: 210,
  /** The wait after one warned hit lands before the next warning may start. */
  recover: 0.5,
  phase2At: 0.5,
  phase2Brutes: 1,
  phase2Runners: 5, // per player
  enrageAfter: 300, // full-run seconds, which a short run scales down with its length
  /**
   * She never waits longer than this to enrage. Health cannot make a full run's fight long enough
   * to matter, as each nest takes a share of it, so this is what lets a slow team lose to her.
   */
  enrageCap: 100,
  enrageDuration: 30,
  enrageMultiplier: 1.2,
};
