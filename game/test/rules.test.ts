import { describe, expect, it } from 'vitest';
import { BOSS } from '../shared/data/boss';
import { BOON_TABLE } from '../shared/data/cards';
import { HEROES } from '../shared/data/heroes';
import { CARDS_PER_PICK, PASSIVE_SLOTS, WEAPON_MAX, WEAPON_SLOTS, respawnSeconds, xpToNext } from '../shared/data/rules';
import { signatureOf } from '../shared/data/weapons';
import { parseClientMsg } from '../shared/protocol';
import type { Choice, Team } from '../shared/types';
import { gainXp, rollChoices, type Build } from '../server/sim/levelup';
import { damagePlayer } from '../server/sim/players';
import { dropXp, spawnPickup } from '../server/sim/pickups';
import { transition } from '../server/sim/state';
import { computeStats, cooldownFor, damageAfterArmor } from '../server/sim/stats';
import { arena, run, takePicks } from './helpers';

const rng = (seed = 1) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const rollMany = (build: Build, source: 'level' | 'card') => {
  const r = rng(5);
  return Array.from({ length: 300 }, () => rollChoices(build, source, r)).flat();
};

describe('XP curve and level-up queue', () => {
  it('follows the design curve: 70 plus 20 per level', () => {
    const total = (level: number) => Array.from({ length: level - 1 }, (_, i) => xpToNext(i + 1)).reduce((a, b) => a + b, 0);
    expect([2, 6, 8, 15, 20, 21].map(total)).toEqual([70, 550, 910, 2800, 4750, 5200]);
  });

  it('carries XP over several levels and leaves gold to the end of the run', () => {
    const team: Team = { xp: 0, level: 1, gold: 0, kills: 0 };
    const gained = gainXp(team, xpToNext(1) + xpToNext(2) + 3);
    expect(gained).toBe(2);
    expect(team).toMatchObject({ level: 3, xp: 3, gold: 0 });
  });

  it('pauses for each queued level and resumes after the last pick', () => {
    const world = arena(['pella', 'sivra']);
    const [a, b] = world.players;
    dropXp(world, a.x, a.y, xpToNext(1) + xpToNext(2));
    run(world, 0.1);
    expect(world.state.kind).toBe('levelup');
    const time = world.time;

    for (const round of [1, 2]) {
      expect(world.state).toMatchObject({ kind: 'levelup', round });
      world.choose(a.id, round, 0);
      expect(world.state.kind).toBe('levelup'); // still waiting for the second player
      world.choose(b.id, round, 0);
    }
    expect(world.state.kind).toBe('countdown');
    run(world, 3.1);
    expect(world.state.kind).toBe('running');
    expect(world.time).toBeLessThan(time + 0.2);
  });

  it('flies XP from across the map to the nearest living player, who does not move', () => {
    const world = arena(['pella', 'sivra']);
    const [a, b] = world.players;
    Object.assign(a, { x: 500, y: 500 });
    Object.assign(b, { x: 2500, y: 500 });
    dropXp(world, a.x + 1500, a.y + 40, 5); // 1500 from a, 500 from b
    run(world, 1 / 30);
    expect(world.pickups[0].to).toBe(b.id);
    run(world, 1);
    expect(world.pickups).toHaveLength(0);
    expect(world.xpGathered).toBe(5);
    expect([a.x, a.y, b.x, b.y]).toEqual([500, 500, 2500, 500]);
  });

  it('still waits for a player to come near other loot', () => {
    const world = arena();
    const p = world.players[0];
    spawnPickup(world, 'gold', p.x + 1500, p.y);
    run(world, 1);
    expect(world.pickups[0]).toMatchObject({ to: 0, x: p.x + 1500 });
  });

  it('ignores a pick made for an earlier round', () => {
    const world = arena();
    dropXp(world, world.players[0].x, world.players[0].y, xpToNext(1) + xpToNext(2));
    run(world, 0.1);
    world.choose(1, 1, 0);
    world.choose(1, 1, 0);
    expect(world.state).toMatchObject({ kind: 'levelup', round: 2 });
  });

  it('picks the first option after 30 seconds', () => {
    const world = arena();
    const p = world.players[0];
    dropXp(world, p.x, p.y, xpToNext(1));
    run(world, 0.1);
    const first = p.choices![0];
    run(world, 30.1);
    expect(world.state.kind).toBe('countdown');
    expect(p.choices).toBeNull();
    if (first.t === 'weapon') expect(p.weapons.some((w) => w.id === first.id && w.level === first.level)).toBe(true);
    if (first.t === 'passive') expect(p.passives).toContainEqual({ id: first.id, stacks: first.stacks });
  });
});

describe('choice generation', () => {
  const sig = signatureOf('pella');

  it('offers no new weapon or passive once the slots are full', () => {
    const build: Build = {
      weapons: [sig, 'orbit_blades', 'mines', 'hook_blade', 'damage_aura'].map((id) => ({ id: id as typeof sig, level: 2, evolved: false })),
      passives: (['damage', 'area', 'haste'] as const).map((id) => ({ id, stacks: 1 })),
    };
    expect(build.weapons).toHaveLength(WEAPON_SLOTS);
    expect(build.passives).toHaveLength(PASSIVE_SLOTS);
    for (const c of rollMany(build, 'level')) {
      if (c.t === 'weapon') expect(build.weapons.map((w) => w.id)).toContain(c.id);
      if (c.t === 'passive') expect(build.passives.map((p) => p.id)).toContain(c.id);
    }
  });

  const held = Object.entries(BOON_TABLE).filter(([, b]) => !b.scaling).map(([id, b]) => ({ id, stacks: b.max }));

  it('falls back to scaling cards when everything is maxed', () => {
    const build: Build = {
      weapons: [sig, 'orbit_blades', 'mines', 'hook_blade', 'damage_aura'].map((id) => ({ id: id as typeof sig, level: WEAPON_MAX, evolved: true })),
      passives: (['damage', 'area', 'haste'] as const).map((id) => ({ id, stacks: 5 })),
      boons: held,
    };
    const out = rollChoices(build, 'card', rng());
    expect(out.map((c) => c.t)).toEqual(['boon', 'boon', 'boon']);
    expect(out.every((c) => c.t === 'boon' && BOON_TABLE[c.id].scaling)).toBe(true);
  });

  const evolves = (c: Choice) => c.t === 'evolve';
  const ready: Build = { weapons: [{ id: 'orbit_blades', level: 5, evolved: false }], passives: [{ id: 'duration', stacks: 1 }] };

  it('offers a shared evolution from an Access Card only, at level 5 with the paired passive', () => {
    expect(rollChoices(ready, 'card', rng()).filter(evolves)).toEqual([{ t: 'evolve', id: 'orbit_blades' }]);
    expect(rollMany(ready, 'level').some(evolves)).toBe(false);
    expect(rollMany({ ...ready, weapons: [{ id: 'orbit_blades', level: 4, evolved: false }] }, 'card').some(evolves)).toBe(false);
    expect(rollMany({ ...ready, passives: [{ id: 'damage', stacks: 5 }] }, 'card').some(evolves)).toBe(false);
    expect(rollMany({ ...ready, weapons: [{ id: 'orbit_blades', level: 5, evolved: true }] }, 'card').some(evolves)).toBe(false);
  });

  it('gives every player a pick when an Access Card is collected', () => {
    const world = arena(['pella', 'sivra']);
    const [a, b] = world.players;
    world.pickQueue.push('card');
    run(world, 0.05);
    expect(world.state).toMatchObject({ kind: 'levelup', source: 'card' });
    expect(a.choices).toHaveLength(CARDS_PER_PICK);
    expect(b.choices).toHaveLength(CARDS_PER_PICK);
  });
});

describe('Stats', () => {
  it('starts from the hero JSON', () => {
    const base = HEROES.brontel.stats;
    expect(computeStats('brontel', [])).toMatchObject({
      maxHp: base.maxHp, armor: base.armor, moveSpeed: base.moveSpeed, crit: base.critChance, damage: 1,
    });
  });

  it('multiplies damage, area and speed, and adds haste, armor and max HP', () => {
    const s = computeStats('pella', [
      { id: 'damage', stacks: 2 }, { id: 'moveSpeed', stacks: 1 }, { id: 'haste', stacks: 3 }, { id: 'maxHp', stacks: 2 },
    ], { haste: 25 });
    expect(s.damage).toBeCloseTo(1.21);
    expect(s.moveSpeed).toBeCloseTo(HEROES.pella.stats.moveSpeed * 1.09);
    expect(s.haste).toBe(55);
    expect(s.maxHp).toBe(HEROES.pella.stats.maxHp + 300);
  });

  it('scales projectiles 1/1/2/2/3', () => {
    expect([1, 2, 3, 4, 5].map((n) => computeStats('pella', [{ id: 'projectiles', stacks: n }]).projectiles)).toEqual([1, 1, 2, 2, 3]);
  });

  it('turns haste into shorter cooldowns and armor into less damage', () => {
    expect(cooldownFor(10, { ...computeStats('pella', []), haste: 100 })).toBe(5);
    expect(damageAfterArmor(100, 25)).toBe(80);
  });
});

describe('downed, revive and respawn', () => {
  const downed = () => {
    const world = arena(['pella', 'sivra']);
    const [a, b] = world.players;
    b.x = a.x + 2000;
    damagePlayer(world, a, 1e6);
    expect(a.life.kind).toBe('downed');
    return { world, a, b };
  };

  it('revives at half HP with 4 seconds of invulnerability when a teammate stands close', () => {
    const { world, a, b } = downed();
    b.x = a.x + 50;
    run(world, 2.6);
    expect(a.life.kind).toBe('alive');
    expect(a.hp).toBe(a.stats.maxHp * 0.5);
    expect(a.invulnUntil - world.time).toBeGreaterThan(3.8);
    damagePlayer(world, a, 500);
    expect(a.hp).toBe(a.stats.maxHp * 0.5);
  });

  it('dies after 10 seconds alone, then respawns after 15', () => {
    const { world, a } = downed();
    run(world, 9.8);
    expect(a.life.kind).toBe('downed');
    run(world, 0.4);
    expect(a.life.kind).toBe('dead');
    run(world, 14.6);
    expect(a.life.kind).toBe('dead');
    run(world, 0.5);
    expect(a.life.kind).toBe('alive');
  });

  it('waits 9 seconds longer per death, up to 60', () => {
    expect([1, 2, 3, 6, 7].map(respawnSeconds)).toEqual([15, 24, 33, 60, 60]);
  });

  it('loses when everyone is down', () => {
    const { world, b } = downed();
    damagePlayer(world, b, 1e6);
    run(world, 0.05);
    expect(world.state).toEqual({ kind: 'lost', reason: 'wiped' });
  });

  it('has no downed state solo: death is defeat', () => {
    const world = arena();
    damagePlayer(world, world.players[0], 1e6);
    expect(world.players[0].life.kind).toBe('dead');
    run(world, 0.05);
    expect(world.state).toEqual({ kind: 'lost', reason: 'wiped' });
  });
});

describe('run state machine', () => {
  it('walks lobby, running, levelup, boss, won', () => {
    let s = transition({ kind: 'lobby' }, { type: 'start' });
    expect(s.kind).toBe('running');
    s = transition(s, { type: 'pickNeeded', source: 'level', timeLeft: 30, round: 1 });
    expect(s.kind).toBe('levelup');
    expect(transition(s, { type: 'bossTime' })).toBe(s); // paused
    s = transition(s, { type: 'picksDone', countdown: 3 });
    expect(s.kind).toBe('countdown');
    s = transition(s, { type: 'countdownDone' });
    s = transition(s, { type: 'bossTime' });
    expect(s.kind).toBe('boss');
    const picking = transition(s, { type: 'pickNeeded', source: 'card', timeLeft: 30, round: 2 });
    const counting = transition(picking, { type: 'picksDone', countdown: 3 });
    expect(transition(counting, { type: 'countdownDone' }).kind).toBe('boss');
    expect(transition(s, { type: 'bossDied' }).kind).toBe('won');
  });

  it('keeps a finished run finished', () => {
    const won = { kind: 'won' } as const;
    for (const type of ['start', 'bossTime', 'wiped', 'enrageNova'] as const) expect(transition(won, { type })).toBe(won);
  });

  it('enters the boss state at run time', () => {
    const world = arena(['pella'], { runSeconds: 2 });
    run(world, 1.9);
    expect(world.state.kind).toBe('running');
    run(world, 0.2);
    takePicks(world);
    expect(world.state.kind).toBe('boss');
    expect(world.boss).not.toBeNull();
  });
});

describe('boss', () => {
  const bossFight = () => {
    const world = arena(['pella', 'sivra']);
    world.time = world.bossAt - 0.05;
    run(world, 0.1);
    // The boss draft opens as she arrives.
    expect(world.state).toMatchObject({ kind: 'levelup', source: 'boss' });
    takePicks(world);
    // Nobody dies to the boss itself while the clock is being checked.
    const keepAlive = () => { for (const p of world.players) { p.invulnUntil = Infinity; p.weapons = []; p.cd[0] = 1e9; } };
    keepAlive();
    return world;
  };

  it('pulls the team into the arena and keeps it there', () => {
    const world = bossFight();
    const p = world.players[0];
    const { arena: at } = world.boss!;
    expect(Math.hypot(p.x - at.x, p.y - at.y)).toBeLessThan(BOSS.leash);
    p.x = at.x + 3000;
    run(world, 0.1);
    expect(Math.hypot(p.x - at.x, p.y - at.y)).toBeLessThanOrEqual(BOSS.leash + 1);
  });

  it('enrages after 100 seconds in a full run and wipes the team 30 seconds later', () => {
    const world = bossFight();
    expect([world.boss!.enrageAfter, world.boss!.enrageDuration]).toEqual([100, 30]);
    // Skip to just before the enrage rather than simulating the fight.
    world.boss!.age = world.boss!.enrageAfter - 2;
    run(world, 1);
    expect(world.boss!.enraged).toBe(false);
    run(world, 2);
    expect(world.boss!.enraged).toBe(true);
    expect(world.state.kind).toBe('boss');
    run(world, BOSS.enrageDuration + 1);
    expect(world.state).toEqual({ kind: 'lost', reason: 'enrage' });
    expect(world.players.every((p) => p.life.kind !== 'alive')).toBe(true);
  });

  it('plants nests, and loses HP and is stunned when one dies', async () => {
    const { killEnemy, typeOf } = await import('../server/sim/enemies');
    const world = bossFight();
    world.boss!.nestIn = 0.1;
    run(world, 0.5);
    const nests = () => Array.from({ length: world.enemies.high }, (_, i) => i).filter((i) => world.enemies.alive[i] && typeOf(world, i) === 'nest');
    expect(nests()).toHaveLength(2);
    const { hp, maxHp } = world.enemies;
    const before = hp[world.boss!.idx];
    killEnemy(world, nests()[0]);
    expect(hp[world.boss!.idx]).toBeCloseTo(before - maxHp[world.boss!.idx] * BOSS.nestDamageFrac, 0);
    expect(world.boss!.stun).toBe(BOSS.nestStun);
  });

  it('is won when the boss dies', async () => {
    const { hurtEnemy } = await import('../server/sim/enemies');
    const world = bossFight();
    hurtEnemy(world, world.boss!.idx, 1e9, null);
    expect(world.state.kind).toBe('won');
  });
});

describe('client messages', () => {
  it('rejects anything malformed', () => {
    for (const raw of ['nope', '{}', '{"t":"join","room":"abc"}', '{"t":"hero","id":"nobody"}', '{"t":"choose","r":1,"i":1.5}', '{"t":"choose","r":1,"i":4}', '{"t":"in","s":1}']) {
      expect(parseClientMsg(raw)).toBeNull();
    }
  });

  it('clamps input and cleans names', () => {
    expect(parseClientMsg('{"t":"in","s":1,"mx":9,"my":-9,"ax":0,"ay":100,"am":"auto","k":0}')).toMatchObject({ mx: 1, my: -1 });
    expect(parseClientMsg('{"t":"join","room":"ABCD","name":"<b>Al</b>"}')).toMatchObject({ name: 'bAlb' });
  });
});
