import { describe, expect, it } from 'vitest';
import { abilityBar, slotBit } from '../shared/data/abilityBar';
import { HERO_IDS } from '../shared/data/heroIds';
import { cast } from '../server/sim/abilities';
import { spawnEnemy } from '../server/sim/enemies';
import { dropXp } from '../server/sim/pickups';
import { damagePlayer } from '../server/sim/players';
import type { World } from '../server/sim/world';
import { arena, DT } from './helpers';
import type { HeroId } from '../shared/types';

/** A dummy that neither moves nor dies. */
function dummy(world: World, dx: number, dy = 0) {
  const p = world.players[0];
  const i = spawnEnemy(world, 'shambler', p.x + dx, p.y + dy);
  world.enemies.hp[i] = world.enemies.maxHp[i] = 1e6;
  world.enemies.stunUntil[i] = 1e9;
  // Casts find their targets through the hash, which a step would rebuild.
  world.rehash();
  return i;
}

const lost = (world: World, i: number) => world.enemies.maxHp[i] - world.enemies.hp[i];

/** A lone hero with no weapon, so only the cast does damage. */
function caster(hero: HeroId, level = 1) {
  const world = arena([hero]);
  const p = world.players[0];
  p.weapons = [];
  p.stats.crit = 0;
  world.team.level = level;
  return { world, p };
}

function play(world: World, seconds: number) {
  for (let t = 0; t < seconds - 1e-9; t += DT) {
    for (const p of world.players) p.invulnUntil = Infinity;
    world.step(DT);
  }
}

const power = (hero: HeroId, slot: number, level: number) => {
  const a = abilityBar(hero)[slot];
  return a.damage + a.perLevel * level;
};

describe('unlock levels', () => {
  for (const hero of HERO_IDS) {
    it(`${hero} opens Q, E, F and R at team levels 1, 2, 4 and 6`, () => {
      expect(abilityBar(hero).map((a) => a.unlockLevel)).toEqual([1, 2, 4, 6]);
      for (const slot of [1, 2, 3]) {
        const { world, p } = caster(hero, abilityBar(hero)[slot].unlockLevel - 1);
        dummy(world, 120);
        expect(cast(world, p, slot)).toBe(false);
        expect(p.cd[slot]).toBe(0);
      }
    });

    it(`${hero} can cast all four at level 6, and each starts its cooldown`, () => {
      for (const slot of [0, 1, 2, 3]) {
        const { world, p } = caster(hero, 6);
        for (const x of [110, 200, 320]) dummy(world, x);
        // Some casts need something to have happened first.
        p.hp -= 200;
        if (hero === 'kestil' && slot === 2) p.dashFrom = { x: p.x - 300, y: p.y, until: 10 };
        if (hero === 'nacreth' && slot === 2) play(world, 2);
        expect(cast(world, p, slot), `${hero} slot ${slot}`).toBe(true);
        expect(p.cd[slot]).toBeGreaterThan(0);
        play(world, 2);
      }
    });
  }
});

describe('cooldowns', () => {
  it('blocks a second cast until the cooldown runs out', () => {
    const { world, p } = caster('pella');
    const i = dummy(world, 300);
    p.queued = slotBit(0);
    play(world, DT);
    expect(p.cd[0]).toBeCloseTo(4, 1);
    const once = lost(world, i);
    p.queued = slotBit(0);
    play(world, 1);
    expect(lost(world, i)).toBe(once);
    play(world, 3.1);
    p.queued = slotBit(0);
    play(world, DT);
    expect(lost(world, i)).toBeCloseTo(once * 2);
  });

  it('is shortened by haste and by Quick draw', () => {
    const { world, p } = caster('pella');
    dummy(world, 300);
    p.stats.haste = 100;
    cast(world, p, 0);
    expect(p.cd[0]).toBeCloseTo(2);
    p.cd[0] = 0;
    p.stats.haste = 0;
    p.boons = [{ id: 'quick_draw', stacks: 1 }];
    cast(world, p, 0);
    expect(p.cd[0]).toBeCloseTo(3);
  });

  it('keeps the cooldown when there is nothing to do', () => {
    for (const [hero, slot] of [['sivra', 0], ['kestil', 2]] as const) {
      const { world, p } = caster(hero, 6);
      expect(cast(world, p, slot), hero).toBe(false);
      expect(p.cd[slot]).toBe(0);
    }
  });
});

describe('cast shapes', () => {
  it('circle: Loose powder hits the target spot, twice when four are caught', () => {
    const { world, p } = caster('pella', 3);
    const inside = [0, 40, 80].map((dx) => dummy(world, 400 + dx));
    const outside = dummy(world, 900);
    p.aimMode = 'cursor';
    Object.assign(p.input, { ax: p.x + 400, ay: p.y });
    cast(world, p, 0);
    play(world, 0.5);
    for (const i of inside) expect(lost(world, i)).toBeCloseTo(power('pella', 0, 3));
    expect(lost(world, outside)).toBe(0);

    const four = caster('pella', 3);
    const group = [0, 30, 60, 90].map((dx) => dummy(four.world, 400 + dx));
    four.p.aimMode = 'cursor';
    Object.assign(four.p.input, { ax: four.p.x + 400, ay: four.p.y });
    cast(four.world, four.p, 0);
    play(four.world, 0.5);
    expect(lost(four.world, group[0])).toBeCloseTo(power('pella', 0, 3) * 2);
  });

  it('cone: Tangle net reaches ahead and not behind', () => {
    const { world, p } = caster('sivra', 4);
    const ahead = dummy(world, 300, 60), behind = dummy(world, -300);
    p.aimMode = 'manual';
    p.aim = 0;
    cast(world, p, 2);
    expect(lost(world, ahead)).toBeCloseTo(power('sivra', 2, 4));
    expect(lost(world, behind)).toBe(0);
  });

  it('line: Still sight charges, then pierces the lane', () => {
    const { world, p } = caster('veskir');
    const near = dummy(world, 200), far = dummy(world, 780), beside = dummy(world, 400, 300);
    p.aimMode = 'manual';
    p.aim = 0;
    cast(world, p, 0);
    play(world, 0.4);
    expect(lost(world, near)).toBe(0);
    play(world, 0.5);
    // Standing still adds 25 crit points, so a hit is one or two times the number.
    for (const i of [near, far]) expect([1, 2]).toContain(Math.round(lost(world, i) / power('veskir', 0, 1)));
    expect(lost(world, beside)).toBe(0);
  });

  it('dash: Floodgate carries ordinary zombies forward', () => {
    const { world, p } = caster('brontel', 4);
    const i = dummy(world, 100);
    const x = p.x, ex = world.enemies.x[i];
    p.aimMode = 'manual';
    p.aim = 0;
    p.faceX = 1;
    cast(world, p, 2);
    play(world, 0.5);
    expect(p.x - x).toBeCloseTo(330, -1);
    expect(world.enemies.x[i] - ex).toBeGreaterThan(150);
    expect(lost(world, i)).toBeCloseTo(power('brontel', 2, 4));
  });

  it('zone: Kelp nursery pulses four times in four seconds', () => {
    const { world, p } = caster('sivra', 2);
    const i = dummy(world, 100);
    p.hp = 100;
    cast(world, p, 1);
    play(world, 6);
    expect(lost(world, i)).toBeCloseTo(power('sivra', 1, 2) * 4, 0);
    expect(p.hp).toBeCloseTo(100 + 4 * (30 + 3 * 2), 0);
  });

  it('self: Dry pocket shields and returns what the shield soaks', () => {
    const { world, p } = caster('brontel');
    const i = dummy(world, 100);
    cast(world, p, 0);
    expect(p.shield).toBeCloseTo(55 + 5 + p.stats.armor);
    damagePlayer(world, p, 50, { enemy: i, contact: true });
    expect(lost(world, i)).toBeCloseTo((50 * 100) / (100 + p.stats.armor));
    expect(p.hp).toBe(p.stats.maxHp);
  });

  it('ally: Soft landing heals, double beside an XP orb', () => {
    const { world, p } = caster('sivra', 2);
    p.hp = 100;
    cast(world, p, 0);
    expect(p.hp).toBe(100 + 56);
    p.cd[0] = 0;
    p.hp = 100;
    dropXp(world, p.x + 110, p.y, 1);
    cast(world, p, 0);
    expect(p.hp).toBe(100 + 112);
  });
});

describe('set pieces', () => {
  it('Unpick returns to where the dash began', () => {
    const { world, p } = caster('kestil', 4);
    const x = p.x;
    p.aimMode = 'manual';
    p.aim = 0;
    p.faceX = 1;
    cast(world, p, 1);
    play(world, 0.5);
    expect(p.x).toBeGreaterThan(x + 300);
    expect(cast(world, p, 2)).toBe(true);
    expect(p.x).toBeCloseTo(x);
  });

  it('Bottled noon shatters at the end, the boss included', () => {
    const { world, p } = caster('nacreth', 6);
    const i = dummy(world, 200);
    cast(world, p, 3);
    play(world, 2.8);
    expect(lost(world, i)).toBe(0);
    play(world, 0.4);
    expect(lost(world, i)).toBeCloseTo(power('nacreth', 3, 6));
  });
});
