import { describe, expect, it } from 'vitest';
import { difficultyBadge, difficultySummary } from '../client/difficultyText';
import { BOSS } from '../shared/data/boss';
import { BURST, ENEMIES } from '../shared/data/enemies';
import { DIFFICULTY, type Difficulty } from '../shared/data/rules';
import { parseClientMsg, type ServerMsg } from '../shared/protocol';
import { snapshotDecoder } from '../shared/wire';
import { Room } from '../server/room';
import { spawnBoss, updateBoss } from '../server/sim/boss';
import { updateEffects } from '../server/sim/effects';
import { hurtPlayersIn, spawnEnemy, updateEnemies } from '../server/sim/enemies';
import { payoutFor } from '../server/sim/payout';
import type { WorldOptions } from '../server/sim/world';
import { arena, DT } from './helpers';

const TIERS: Difficulty[] = ['story', 'hard', 'extreme'];

const scene = (difficulty?: Difficulty, opts: WorldOptions = {}) => arena(['pella'], { difficulty, ...opts });

function hero(world: ReturnType<typeof scene>) {
  const [p] = world.players;
  p.stats.maxHp = 100_000;
  p.hp = p.stats.maxHp;
  return p;
}

function member(room: Room, name: string) {
  const got: ServerMsg[] = [];
  const decode = snapshotDecoder();
  const joined = room.join(name, (d) => void got.push(typeof d === 'string' ? JSON.parse(d) : decode(d)));
  if (typeof joined === 'string') throw new Error(joined);
  const last = <T extends ServerMsg['t']>(t: T) => got.filter((m): m is Extract<ServerMsg, { t: T }> => m.t === t).at(-1)!;
  return { id: joined.id, last };
}

describe('difficulty protocol', () => {
  it('reads every tier', () => {
    for (const id of TIERS) expect(parseClientMsg(JSON.stringify({ t: 'difficulty', id }))).toEqual({ t: 'difficulty', id });
  });

  it('refuses anything else', () => {
    for (const id of ['easy', 'Story', 'toString', 2, null, undefined]) {
      expect(parseClientMsg(JSON.stringify({ t: 'difficulty', id }))).toBeNull();
    }
  });
});

describe('difficulty in the room', () => {
  it('starts on story in the lobby and in the world', () => {
    const room = new Room('ABCD', 900);
    const host = member(room, 'a');
    expect(host.last('lobby').difficulty).toBe('story');
    room.handle(host.id, { t: 'start' });
    expect(room.world!.difficulty).toBe('story');
    expect(scene().difficulty).toBe('story');
  });

  it('lets only the host change it, and only before the run', () => {
    const room = new Room('ABCD', 900);
    const host = member(room, 'a');
    const guest = member(room, 'b');
    room.handle(guest.id, { t: 'difficulty', id: 'extreme' });
    expect(room.difficulty).toBe('story');
    room.handle(host.id, { t: 'difficulty', id: 'hard' });
    expect(guest.last('lobby').difficulty).toBe('hard');
    room.handle(guest.id, { t: 'ready', v: true });
    room.handle(host.id, { t: 'start' });
    room.handle(host.id, { t: 'difficulty', id: 'extreme' });
    expect(room.difficulty).toBe('hard');
    expect(room.world!.difficulty).toBe('hard');
    room.step(DT);
    room.sendSnapshots(1);
    expect(guest.last('s').difficulty).toBe('hard');
  });

  it('keeps the tier when the team goes back to the lobby', () => {
    const room = new Room('ABCD', 900);
    const host = member(room, 'a');
    room.handle(host.id, { t: 'difficulty', id: 'extreme' });
    room.handle(host.id, { t: 'start' });
    room.world!.state = { kind: 'won' };
    room.handle(host.id, { t: 'again' });
    expect(room.world).toBeNull();
    expect(host.last('lobby').running).toBe(false);
    expect(host.last('lobby').difficulty).toBe('extreme');
    room.handle(host.id, { t: 'start' });
    expect(room.world!.difficulty).toBe('extreme');
  });
});

describe('difficulty scaling', () => {
  const spawned = (difficulty: Difficulty, type: 'shambler' | 'brute' | 'nest' | 'hive_mother' | 'pod') => {
    const world = scene(difficulty);
    return world.enemies.maxHp[spawnEnemy(world, type, 2000, 2000)];
  };

  it('multiplies the HP of zombies, brutes, nests and the boss', () => {
    for (const type of ['shambler', 'brute', 'nest', 'hive_mother'] as const) {
      const story = spawned('story', type);
      expect(spawned('hard', type) / story, type).toBeCloseTo(DIFFICULTY.hard.hp, 1);
      expect(spawned('extreme', type) / story, type).toBeCloseTo(DIFFICULTY.extreme.hp, 1);
    }
    expect(spawned('story', 'shambler')).toBe(ENEMIES.shambler.hp);
  });

  it('leaves supply pods at normal HP on every tier', () => {
    for (const id of TIERS) expect(spawned(id, 'pod'), id).toBe(100);
  });

  const contact = (difficulty: Difficulty) => {
    const world = scene(difficulty);
    const p = hero(world);
    spawnEnemy(world, 'shambler', p.x + 30, p.y);
    world.rehash();
    updateEnemies(world, DT);
    return p.stats.maxHp - p.hp;
  };

  const spell = (difficulty: Difficulty) => {
    const world = scene(difficulty);
    const p = hero(world);
    hurtPlayersIn(world, p.x, p.y, 100, BURST.damage);
    return p.stats.maxHp - p.hp;
  };

  const bossContact = (difficulty: Difficulty) => {
    const world = scene(difficulty);
    spawnBoss(world);
    const p = hero(world);
    world.enemies.x[world.boss!.idx] = p.x + 100;
    world.enemies.y[world.boss!.idx] = p.y;
    updateBoss(world, DT);
    return p.stats.maxHp - p.hp;
  };

  const bossSpell = (difficulty: Difficulty) => {
    const world = scene(difficulty);
    spawnBoss(world);
    const p = hero(world);
    const b = world.boss!;
    Object.assign(b, { nestIn: 1e9, chargeIn: 1e9, sweepIn: 1e9, wallIn: 1e9, barrageIn: 0 });
    world.enemies.x[b.idx] = p.x + 600;
    world.enemies.y[b.idx] = p.y;
    updateBoss(world, DT);
    b.barrageIn = 1e9;
    for (let t = 0; t < BOSS.barrageWarn + 0.2; t += DT) updateEffects(world, DT);
    return p.stats.maxHp - p.hp;
  };

  for (const [name, hit, stat] of [
    ['zombie contact', contact, 'attack'],
    ['zombie spells', spell, 'spell'],
    ['boss contact', bossContact, 'attack'],
    ['boss spells', bossSpell, 'spell'],
  ] as const) {
    it(`multiplies ${name} by the ${stat} number`, () => {
      const story = hit('story');
      expect(story).toBeGreaterThan(0);
      expect(hit('hard') / story).toBeCloseTo(DIFFICULTY.hard[stat]);
      expect(hit('extreme') / story).toBeCloseTo(DIFFICULTY.extreme[stat]);
    });
  }
});

describe('difficulty pay', () => {
  const paid = (difficulty: Difficulty | undefined, goldRank = 0) => {
    const world = scene(difficulty);
    world.goldPickups = 100;
    world.time = 600;
    return payoutFor(world, goldRank);
  };
  const sum = (parts: object) => Object.values(parts).reduce((a: number, b) => a + (b as number), 0);

  it('pays story as before, with no difficulty line', () => {
    expect(paid(undefined)).toEqual(paid('story'));
    expect(paid('story').parts.difficulty).toBe(0);
  });

  it('pays 1.5 times on hard and 2.25 times on extreme', () => {
    const story = paid('story').total;
    expect(paid('hard').total).toBe(Math.floor(story * 1.5));
    expect(paid('extreme').total).toBe(Math.floor(story * 2.25));
  });

  it('rounds fractional gold down once for the difficulty line and once for Better pay', () => {
    const fractional = (difficulty: Difficulty) => {
      const world = scene(difficulty);
      world.goldPickups = 1;
      world.time = 607;
      const { parts, total } = payoutFor(world, 3);
      return { difficulty: parts.difficulty, bonus: parts.bonus, total };
    };
    expect(fractional('story')).toEqual({ difficulty: 0, bonus: 15, total: 110 });
    expect(fractional('hard')).toEqual({ difficulty: 48, bonus: 22, total: 165 });
    expect(fractional('extreme')).toEqual({ difficulty: 120, bonus: 33, total: 248 });
  });

  it('shows the extra as its own line, with Better pay on top', () => {
    for (const id of TIERS) {
      for (const rank of [0, 3]) {
        const { parts, total } = paid(id, rank);
        expect(sum(parts), `${id} ${rank}`).toBe(total);
      }
    }
    const story = paid('story'), hard = paid('hard', 3);
    expect(hard.parts.difficulty).toBe(Math.floor(story.total * 1.5) - story.total);
    expect(hard.parts.bonus).toBeGreaterThan(0);
  });
});

describe('difficulty text', () => {
  it('sums each tier up in one line', () => {
    expect(TIERS.map(difficultySummary)).toEqual(['1x HP · 1x gold', '3x HP · 1.5x gold', '7x HP · 2.25x gold']);
  });

  it('badges only the harder tiers', () => {
    expect(TIERS.map(difficultyBadge)).toEqual([null, 'Hard', 'Extreme']);
  });
});
