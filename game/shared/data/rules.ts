// Numbers from docs/design-v2.md unless a comment says otherwise.
export const TICK_HZ = 30;
export const SNAP_HZ = 20;
/** Every timed table is written for a full run and squeezed to the chosen length. */
export const FULL_RUN_SECONDS = 900;
export const RUN_LENGTHS = {
  test: { label: 'Test', seconds: 300 },
  full: { label: 'Full', seconds: FULL_RUN_SECONDS },
} as const;
export type RunLength = keyof typeof RUN_LENGTHS;
export const DEFAULT_RUN_LENGTH: RunLength = 'full';
export const MAX_PLAYERS = 4;

export const WEAPON_SLOTS = 5;
export const PASSIVE_SLOTS = 3;
export const WEAPON_MAX = 5;
export const PASSIVE_MAX = 5;
export const LEVEL_CAP = 99;
export const PICK_SECONDS = 30;
export const COUNTDOWN_SECONDS = 3; // after the last pick, before the run resumes
export const CARDS_PER_PICK = 3;
export const ENDGAME_CARDS = 2;
/** The most cards one pick can hold: 3 and an evolution card, or 4 items. */
export const MAX_CHOICES = 4;
/** Picks from this share of the run on are endgame picks. */
export const ENDGAME_FROM = 0.8;
export const cardsForPick = (time: number, bossAt: number) => (time >= bossAt * ENDGAME_FROM ? ENDGAME_CARDS : CARDS_PER_PICK);

/** A dash in the move direction, or the facing one when standing still. `invuln` outlasts it. */
export const DODGE = { distance: 220, seconds: 0.18, invuln: 0.25, cooldown: 4 };
export const DODGE_MIN_COOLDOWN = 1.5; // cards and items cannot push it lower
export const CARD_HISTORY = 2; // a card offered in this many past level ups is not offered again
export const PING_EVERY_MS = 2000;

export const DOWNED_SECONDS = 10;
export const REVIVE_RADIUS = 160;
export const REVIVE_SECONDS = 2.5; // teammate presence needed
export const REVIVE_HP = 0.5;
export const REVIVE_INVULN = 4;
export const respawnSeconds = (deaths: number) => Math.min(60, 15 + 9 * (deaths - 1));

export const ENEMY_SOFT_CAP = 400;

/**
 * How zombies toughen. `hpLate` and `damageLate` start after `lateFrom` run minutes, so the
 * opening of a run stays as it is.
 */
export const GROWTH = { lateFrom: 5, hpLate: 0.07, damage: 0.08, damageLate: 0.35 };

/** Zombie HP after `m` run minutes, m capped at 15. */
export const hpGrowth = (m: number) => {
  const k = Math.min(15, m);
  return 1 + 0.25 * k + 0.01 * k * k + GROWTH.hpLate * Math.max(0, k - GROWTH.lateFrom) ** 2;
};
/** Zombie contact and spell damage after `m` run minutes. */
export const damageGrowth = (m: number) => {
  const k = Math.min(15, m);
  return 1 + GROWTH.damage * k + GROWTH.damageLate * Math.max(0, k - GROWTH.lateFrom);
};

export const DIFFICULTY = {
  story: { hp: 1, attack: 1, spell: 1, gold: 1 },
  hard: { hp: 3, attack: 2, spell: 1.5, gold: 1.5 },
  extreme: { hp: 7, attack: 3, spell: 2, gold: 2.25 },
} as const;
export type Difficulty = keyof typeof DIFFICULTY;

/** Shared XP needed to go from `level` to `level + 1`. */
export const xpToNext = (level: number) => 70 + 20 * (level - 1);

/** XP in one orb of a regular wave zombie, for a team of `players`. */
export const orbXp = (players: number) => 4 / Math.max(1, players);

/**
 * design-v2.md budgets XP for a team that picks up 40% of it, and says to scale the orbs by
 * 0.40 / c once the real share c is known. The bots pick up about 90%, which is this. It gives
 * about level 8 at the boss of a five minute run.
 */
export const XP_SCALE = 0.45;

/**
 * A short run squeezes the timetable, so every wave and brute still shows up, but a team that
 * levels in real time cannot take the full crowd. It gets this share of the zombies, which is
 * about what a full run has sent by five minutes, and one brute in three.
 */
/** A short run ends before zombie damage has grown much, so everything hits harder in it. */
export const TEST_RUN_DAMAGE = 1.55;
export const enemyDamageScale = (runSeconds: number) => (runSeconds >= FULL_RUN_SECONDS ? 1 : TEST_RUN_DAMAGE);
export const waveScale = (runSeconds: number) => (runSeconds >= FULL_RUN_SECONDS ? 1 : 0.6);
export const bruteStride = (runSeconds: number) => (runSeconds >= FULL_RUN_SECONDS ? 1 : 3);

/** Quest clocks and goals in a short run. Movement is not sped up, so they shrink by half at most. */
export const questScale = (runSeconds: number) => Math.max(0.5, Math.min(1, (runSeconds * 1.5) / FULL_RUN_SECONDS));

/** A quest circle is this many times the width in the data, and fills faster with more heroes in it. */
export const QUEST_CIRCLE = { scale: 1.5, perExtraHero: 0.5 };
export const questFillRate = (inside: number) => 1 + (inside - 1) * QUEST_CIRCLE.perExtraHero;

/** A pause takes a majority of connected players within the window. Resuming takes the same. */
export const PAUSE = { window: 10, callsPerPlayer: 3 };
