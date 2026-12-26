import { describe, expect, it } from 'vitest';
import { dirOf } from '../client/anim/direction';
import { rowFor, sizedLike, type SheetDef } from '../client/anim/sheets';
import { SOUND_RULES, Throttle, cuesFor, musicFor } from '../client/audio/cues';
import { parseInvite } from '../client/invite';
import { DEFAULTS, parseSettings } from '../client/settings';
import { BOON_TABLE, cardFace, cardKey } from '../shared/data/cards';
import { PASSIVE_IDS } from '../shared/data/passives';
import {
  CARDS_PER_PICK, CARD_HISTORY, COUNTDOWN_SECONDS, ENDGAME_CARDS, FULL_RUN_SECONDS, PASSIVE_MAX, WEAPON_MAX, bruteStride, waveScale,
} from '../shared/data/rules';
import { SHARED_WEAPON_IDS, WEAPONS, signatureOf } from '../shared/data/weapons';
import { BOSS } from '../shared/data/boss';
import { WAVES } from '../shared/data/waves';
import { parseClientMsg, type ServerMsg, type Snapshot } from '../shared/protocol';
import { snapshotDecoder } from '../shared/wire';
import type { Choice, WeaponId } from '../shared/types';
import { PingTracker, smoothPing } from '../server/ping';
import { Room } from '../server/room';
import { snapshotFor, sharedFrame } from '../server/snapshot';
import { rollChoices, type Build } from '../server/sim/levelup';
import { dropXp } from '../server/sim/pickups';
import { spawnEnemy } from '../server/sim/enemies';
import { World } from '../server/sim/world';
import { runTime, tableSeconds } from '../server/sim/timeline';
import { xpToNext } from '../shared/data/rules';
import { arena, run, takePicks } from './helpers';

const rng = (seed = 1) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const sig = signatureOf('pella');

/** Takes picks the way the world does, remembering what was shown. */
function picks(build: Build, n: number, source: 'level' | 'card' = 'level') {
  const r = rng(7);
  let recent: string[][] = [];
  return Array.from({ length: n }, () => {
    const out = rollChoices(build, source, r, recent);
    recent = [...recent, out.map(cardKey)].slice(-CARD_HISTORY);
    return out;
  });
}

const fresh: Build = { weapons: [{ id: sig, level: 1, evolved: false }], passives: [] };
const maxed: Build = {
  weapons: ([sig, 'orbit_blades', 'mines', 'hook_blade', 'damage_aura'] as WeaponId[]).map((id) => ({ id, level: WEAPON_MAX, evolved: true })),
  passives: (['damage', 'area', 'haste'] as const).map((id) => ({ id, stacks: PASSIVE_MAX })),
  boons: Object.entries(BOON_TABLE).filter(([, b]) => !b.scaling).map(([id, b]) => ({ id, stacks: b.max })),
};
/** One weapon level away from dry: a single card left that is not a scaling card. */
const nearlyDry: Build = { ...maxed, weapons: maxed.weapons.map((w, i) => (i === 1 ? { ...w, level: 3, evolved: false } : w)) };

function expectNoRepeats(offers: Choice[][]) {
  offers.forEach((offer, i) => {
    const keys = offer.map(cardKey);
    expect(offer).toHaveLength(CARDS_PER_PICK);
    expect(new Set(keys).size).toBe(keys.length);
    const before = offers.slice(Math.max(0, i - CARD_HISTORY), i).flat().map(cardKey);
    for (const key of keys) expect(before).not.toContain(key);
  });
}

describe('the card offer', () => {
  it('offers three distinct cards and never one from the last two picks', () => {
    expect(CARDS_PER_PICK).toBe(3);
    expect(CARD_HISTORY).toBe(2);
    expectNoRepeats(picks(fresh, 400));
  });

  it('keeps the rule after the pool runs dry, using scaling cards', () => {
    const offers = picks(maxed, 200);
    expectNoRepeats(offers);
    expect(offers.flat().every((c) => c.t === 'boon' && BOON_TABLE[c.id].scaling === true)).toBe(true);
  });

  it('mixes the last real card with a scaling card', () => {
    const offers = picks(nearlyDry, 60);
    expectNoRepeats(offers);
    // The weapon level shows again as soon as it has left the history.
    offers.forEach((offer, i) => expect(offer.some((c) => c.t === 'weapon')).toBe(i % (CARD_HISTORY + 1) === 0));
  });

  it('has enough scaling cards that the history can never empty the offer', () => {
    const scaling = Object.values(BOON_TABLE).filter((b) => b.scaling);
    expect(scaling.length).toBeGreaterThanOrEqual(CARDS_PER_PICK * (CARD_HISTORY + 1));
    expect(scaling.every((b) => b.max === Infinity)).toBe(true);
  });

  it('takes a new card from the table with no other change, and endgame ones only in endgame picks', () => {
    BOON_TABLE.test_card = { name: 'Test card', kind: 'upgrade', tag: 'offense', rarity: 'broken', icon: 'star', summary: 'Test', details: 'Test', max: 1 };
    const r = rng(7);
    const seen = (build: Build, source: 'level' | 'boss' | 'card', count: number) =>
      Array.from({ length: 300 }, () => rollChoices(build, source, r, [], count)).flat().some((c) => c.id === 'test_card');
    expect(seen(maxed, 'level', CARDS_PER_PICK)).toBe(false);
    expect(seen(maxed, 'card', CARDS_PER_PICK)).toBe(false);
    expect(seen(maxed, 'level', ENDGAME_CARDS)).toBe(true);
    expect(seen(maxed, 'boss', ENDGAME_CARDS)).toBe(true);
    expect(seen({ ...maxed, boons: [...maxed.boons!, { id: 'test_card', stacks: 1 }] }, 'boss', ENDGAME_CARDS)).toBe(false);
    delete BOON_TABLE.test_card;
  });

  it('keeps the level up history when an Access Card is picked', () => {
    const world = arena();
    const p = world.players[0];
    dropXp(world, p.x, p.y, xpToNext(1));
    run(world, 0.1);
    const history = structuredClone(p.recent);
    world.choose(p.id, 1, 0);
    run(world, COUNTDOWN_SECONDS + 0.1);
    world.pickQueue.push('card');
    run(world, 0.1);
    expect(p.recent).toEqual(history);
    for (const c of p.choices!) expect(history.flat()).not.toContain(cardKey(c));
  });

  it('grows a scaling card with every pick', () => {
    const world = arena();
    const p = world.players[0];
    const base = p.stats.maxHp;
    for (const stacks of [1, 2]) {
      world.pickQueue.push('level');
      run(world, COUNTDOWN_SECONDS + 0.2);
      p.choices = [{ t: 'boon', id: 'padding', stacks }];
      world.choose(p.id, stacks, 0);
    }
    expect(p.stats.maxHp).toBe(base + 40 + 80);
    expect(cardFace({ t: 'boon', id: 'padding', stacks: 2 }).summary).toBe('+80 maximum HP.');
  });

  it('never repeats a card within two offers over 60 level ups', () => {
    const world = arena(['torven']);
    const [a] = world.players;
    const offers: Choice[][] = [];
    for (let round = 1; round <= 60; round++) {
      dropXp(world, a.x, a.y, xpToNext(world.team.level) - world.team.xp);
      run(world, 0.2);
      offers.push(a.choices!);
      world.choose(a.id, round, 0);
      run(world, COUNTDOWN_SECONDS + 0.1);
    }
    expect(world.team.level).toBe(61);
    expectNoRepeats(offers);
  });

  it('remembers what each player was offered across level ups', () => {
    const world = arena(['pella', 'sivra']);
    const [a] = world.players;
    const offers: Choice[][] = [];
    for (let round = 1; round <= 20; round++) {
      dropXp(world, a.x, a.y, xpToNext(world.team.level) - world.team.xp);
      run(world, 0.2);
      offers.push(a.choices!);
      for (const p of world.players) world.choose(p.id, round, 1);
      run(world, COUNTDOWN_SECONDS + 0.1);
    }
    expectNoRepeats(offers);
  });
});

describe('cards', () => {
  const every: Choice[] = [
    ...(Object.keys(WEAPONS) as WeaponId[]).flatMap((id) => [
      ...[1, 2, 3, 4, 5].map((level): Choice => ({ t: 'weapon', id, level })),
      // Only the weapons that have an evolution are ever offered one.
      ...(WEAPONS[id].evolution ? [{ t: 'evolve', id } as Choice] : []),
    ]),
    ...PASSIVE_IDS.map((id): Choice => ({ t: 'passive', id, stacks: 2 })),
    ...Object.keys(BOON_TABLE).map((id): Choice => ({ t: 'boon', id, stacks: 1 })),
  ];

  it('gives every card a rarity and a summary of at most twelve words', () => {
    for (const c of every) {
      const face = cardFace(c);
      expect(['common', 'rare', 'epic', 'broken']).toContain(face.rarity);
      expect(face.summary.split(/\s+/).length, face.name).toBeLessThanOrEqual(12);
      expect(face.details.length).toBeGreaterThan(0);
    }
    expect(SHARED_WEAPON_IDS.length).toBeGreaterThan(0);
  });

  it('applies a scaling card to the player who picks it', () => {
    const world = arena();
    const p = world.players[0];
    dropXp(world, p.x, p.y, xpToNext(1));
    run(world, 0.1);
    p.choices = [{ t: 'boon', id: 'plating', stacks: 1 }];
    const before = p.stats.armor;
    world.choose(p.id, 1, 0);
    expect(p.stats.armor).toBe(before + 2);
    expect(p.boons).toEqual([{ id: 'plating', stacks: 1 }]);
  });
});

describe('countdown after a pick', () => {
  const paused = () => {
    const world = arena(['pella', 'sivra']);
    const [a, b] = world.players;
    dropXp(world, a.x, a.y, xpToNext(1));
    run(world, 0.1);
    return { world, a, b };
  };
  const view = (world: World) => snapshotFor(world, 1, 1, sharedFrame(world), 0);

  it('names who is still choosing, then counts down with the sim paused', () => {
    const { world, a, b } = paused();
    expect(view(world).lu!.waiting).toEqual([a.id, b.id]);
    world.choose(a.id, 1, 0);
    expect(view(world).lu!.waiting).toEqual([b.id]);
    expect(view(world).cd).toBe(0);
    world.choose(b.id, 1, 0);
    expect(world.state).toMatchObject({ kind: 'countdown', resume: 'running', timeLeft: 3 });
    expect(view(world)).toMatchObject({ ph: 'countdown', cd: 3, lu: null });

    const time = world.time, x = a.x;
    a.input = { mx: 1, my: 0, ax: a.x + 100, ay: a.y, am: 'auto', k: 0, u: false };
    run(world, COUNTDOWN_SECONDS - 0.1);
    expect(world.state.kind).toBe('countdown');
    expect(world.time).toBe(time);
    expect(a.x).toBe(x);
    run(world, 0.2);
    expect(world.state.kind).toBe('running');
    expect(world.time).toBeGreaterThan(time);
  });

  it('counts down after the timer picks for an absent player', () => {
    const { world } = paused();
    run(world, 30.1);
    expect(world.state.kind).toBe('countdown');
  });
});

describe('run length', () => {
  it('squeezes the full run timeline into the chosen length', () => {
    expect(tableSeconds(300, 100)).toBe(300);
    expect(tableSeconds(900, 100)).toBe(100);
    expect(runTime(300, BOSS.enrageAfter)).toBeCloseTo(100);
  });

  it('brings the runner wave and the boss three times sooner in test mode', () => {
    const firstSpitter = WAVES.find((w) => w.mix[2] > 0)!.fromSec;
    const sawSpitter = (runSeconds: number, at: number) => {
      const world = arena(['pella', 'sivra', 'brontel', 'torven'], { runSeconds });
      world.spawning = true;
      for (const p of world.players) p.weapons = [];
      world.time = at;
      for (let i = 0; i < 240; i++) {
        for (const p of world.players) p.invulnUntil = Infinity;
        world.step(1 / 30);
      }
      return Array.from({ length: world.enemies.high }, (_, i) => i).some((i) => world.enemies.alive[i] && world.enemies.type[i] === 2);
    };
    expect(sawSpitter(300, firstSpitter / 3 + 1)).toBe(true);
    expect(sawSpitter(900, firstSpitter / 3 + 1)).toBe(false);

    const world = arena(['pella'], { runSeconds: 300 });
    world.time = 299.9;
    run(world, 0.2);
    takePicks(world);
    expect(world.state.kind).toBe('boss');
    expect(world.boss!.enrageAfter).toBeCloseTo(100);
  });

  it('lets only the host pick it, and the server override wins', () => {
    const start = (override: number) => {
      const got: ServerMsg[] = [];
      const room = new Room('ABCD', override);
      const host = room.join('a', collect(got));
      const guest = room.join('b', () => {});
      if (typeof host === 'string' || typeof guest === 'string') throw new Error('join failed');
      room.handle(guest.id, { t: 'length', id: 'test' });
      expect(room.length).toBe('full');
      room.handle(host.id, { t: 'length', id: 'test' });
      const lobby = got.filter((m) => m.t === 'lobby').at(-1)!;
      room.handle(guest.id, { t: 'ready', v: true });
      room.handle(host.id, { t: 'start' });
      return { lobby, bossAt: room.world!.bossAt };
    };
    expect(start(0)).toMatchObject({ lobby: { length: 'test', seconds: 300, fixed: false }, bossAt: 300 });
    expect(start(60)).toMatchObject({ lobby: { seconds: 60, fixed: true }, bossAt: 60 });
    expect(parseClientMsg('{"t":"length","id":"toString"}')).toBeNull();
  });
});

/** A room member's inbox, snapshots unpacked. */
function collect(got: ServerMsg[]) {
  const decode = snapshotDecoder();
  return (d: string | Uint8Array) => void got.push(typeof d === 'string' ? JSON.parse(d) : decode(d));
}

describe('ping', () => {
  it('starts at the first sample and then moves a quarter of the way to each new one', () => {
    expect(smoothPing(null, 80)).toBe(80);
    expect(smoothPing(80, 120)).toBe(90);
  });

  it('ignores replies it did not ask for', () => {
    const ping = new PingTracker();
    expect(ping.ms).toBe(-1);
    ping.reply(1, 500);
    expect(ping.ms).toBe(-1);
    const first = ping.send(1000);
    const second = ping.send(3000);
    ping.reply(first, 1040);
    ping.reply(first, 9999);
    expect(ping.ms).toBe(40);
    ping.reply(second, 3080);
    expect(ping.ms).toBe(50);
  });

  it('reaches the snapshot through the room', () => {
    const got: ServerMsg[] = [];
    const room = new Room('ABCD');
    const member = room.join('a', collect(got));
    if (typeof member === 'string') throw new Error(member);
    room.sendPings(performance.now() - 30);
    const sent = got.at(-1)!;
    expect(sent.t).toBe('ping');
    room.handle(member.id, { t: 'pong', n: (sent as { n: number }).n });
    room.handle(member.id, { t: 'start' });
    room.sendSnapshots(1);
    expect((got.at(-1) as Snapshot).ps[0].pg).toBeGreaterThanOrEqual(30);
  });
});

describe('four facings', () => {
  const deg = (d: number) => (d * Math.PI) / 180;

  it('splits the circle into four sectors with a diagonal reading sideways', () => {
    expect([0, 90, 180, -90].map((d) => dirOf(deg(d)))).toEqual(['right', 'down', 'left', 'up']);
    expect([45, -45, 135, -135].map((d) => dirOf(deg(d)))).toEqual(['right', 'right', 'left', 'left']);
  });

  it('holds a facing just past its sector', () => {
    expect(dirOf(deg(50), 'right')).toBe('right');
    expect(dirOf(deg(60), 'right')).toBe('down');
    expect(dirOf(deg(45), 'down')).toBe('down');
  });

  const sheet = (rows: string[], directional = true) =>
    ({ directional, rows: Object.fromEntries(rows.map((r) => [r, { row: 0, frames: 1 }])) }) as unknown as SheetDef;

  it('uses the row for the facing, then a single view row drawn facing right', () => {
    const enemy = sheet(['walk_down', 'walk_up', 'attack_up', 'spit', 'death']);
    expect(rowFor(enemy, 'walk', 'up')).toEqual({ row: 'walk_up', mirrored: false });
    expect(rowFor(enemy, 'spit', 'left')).toEqual({ row: 'spit', mirrored: true });
    expect(rowFor(enemy, 'slam', 'up')).toEqual({ row: 'attack_up', mirrored: false });
    expect(rowFor(enemy, 'idle', 'down')).toEqual({ row: 'walk_down', mirrored: false });
    expect(rowFor(sheet(['idle', 'walk'], false), 'attack', 'up')).toEqual({ row: 'walk', mirrored: true });
  });
});

describe('client helpers', () => {
  it('reads a room code from a code or an invite link', () => {
    expect(parseInvite(' abcd ')).toBe('ABCD');
    expect(parseInvite('https://x.example.com/?debug=1&room=wxyz')).toBe('WXYZ');
    for (const bad of ['', 'abc', 'abcde', 'https://x.example.com/', '?room=abcde']) expect(parseInvite(bad)).toBeNull();
  });

  it('keeps only well formed settings', () => {
    expect(parseSettings(null)).toEqual(DEFAULTS);
    expect(parseSettings('nonsense')).toEqual(DEFAULTS);
    expect(parseSettings('{"master":4,"music":"loud","aim":"cursor"}')).toEqual({ ...DEFAULTS, master: 1, aim: 'cursor' });
    // Settings saved before the third aim mode.
    expect(parseSettings('{"autoAim":false}')).toEqual({ ...DEFAULTS, aim: 'manual' });
  });

  it('rate limits a sound', () => {
    const t = new Throttle();
    expect([0, 0.02, SOUND_RULES.hit.gap].map((at) => t.ok('hit', at, SOUND_RULES.hit.gap))).toEqual([true, false, true]);
  });

  it('turns snapshot changes into sounds and music', () => {
    const world = arena(['pella', 'sivra']);
    const snap = () => snapshotFor(world, 1, 1, sharedFrame(world), 0);
    const a = snap();
    world.players[0].hp -= 10;
    const b = snap();
    expect(cuesFor(a, b, 1)).toEqual(['player_hurt']);
    dropXp(world, world.players[0].x, world.players[0].y, xpToNext(1));
    run(world, 0.1);
    const c = snap();
    expect(cuesFor(b, c, 1)).toEqual(expect.arrayContaining(['levelup', 'pickup_xp']));
    for (const p of world.players) world.choose(p.id, 1, 0);
    const d = snap();
    expect(cuesFor(c, d, 1)).toEqual(['countdown_tick']);
    run(world, COUNTDOWN_SECONDS + 0.1);
    expect(cuesFor(d, snap(), 1)).toContain('countdown_go');
    expect(musicFor(a)).toBe('run');
    world.time = world.bossAt;
    run(world, 0.1);
    const boss = snap();
    expect(musicFor(boss)).toBe('boss');
    expect(cuesFor(d, boss, 1)).toContain('boss_roar');
  });
});

describe('four facing sheet size', () => {
  const side: SheetDef = { path: 's', frameWidth: 96, frameHeight: 96, height: 154, originY: 0.62, rows: {} };
  const four: SheetDef = { path: 'f', frameWidth: 96, frameHeight: 96, directional: true, rows: {} };

  it('takes size and anchor from the side view sheet when it has none', () => {
    expect(sizedLike(four, side)).toMatchObject({ path: 'f', height: 154, originY: 0.62 });
  });

  it('keeps its own values and ignores a side sheet framed differently', () => {
    expect(sizedLike({ ...four, height: 90 }, side).height).toBe(90);
    expect(sizedLike(four, { ...side, frameHeight: 128 }).height).toBeUndefined();
    expect(sizedLike(four, null).height).toBeUndefined();
  });
});

describe('run length', () => {
  const bossHp = (runSeconds: number) => {
    const world = new World({ seed: 1, runSeconds });
    world.addPlayer(1, 'a', 'pella');
    world.start();
    const i = spawnEnemy(world, 'hive_mother', world.map.spawn.x, world.map.spawn.y);
    return world.enemies.maxHp[i];
  };

  it('gives the Hive Mother more health in a full run', () => {
    expect(bossHp(FULL_RUN_SECONDS)).toBe(BOSS.hp * BOSS.fullRunHp);
    expect(bossHp(300)).toBe(BOSS.hp * BOSS.testRunHp);
  });

  it('thins the crowd and the brutes in a short run only', () => {
    expect([waveScale(FULL_RUN_SECONDS), bruteStride(FULL_RUN_SECONDS)]).toEqual([1, 1]);
    expect(waveScale(300)).toBeLessThan(1);
    expect(bruteStride(300)).toBeGreaterThan(1);
  });
});
