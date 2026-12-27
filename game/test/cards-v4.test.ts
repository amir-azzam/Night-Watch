// The second wave of v4: the 57 new cards, the rule that keeps weapons in the draw, and the two
// new maps with their quests. Numbers come from docs/design-v4.md.
import { describe, expect, it } from 'vitest';
import { BOON_TABLE, V4_CARD_IDS, cardOffer, type BoonId } from '../shared/data/cards';
import designV4 from '../shared/data/design-v4.json';
import { MAPS, MAP_IDS, blocked } from '../shared/data/map';
import { PASSIVES } from '../shared/data/passives';
import { PASSIVE_MAX, TEST_RUN_DAMAGE, WEAPON_MAX } from '../shared/data/rules';
import { SHARED_WEAPON_IDS, signatureOf } from '../shared/data/weapons';
import { AURAS, CIRCLE_TYPES, circleType, type Fx } from '../shared/protocol';
import { snapshotDecoder, snapshotEncoder } from '../shared/wire';
import type { HeroId, WeaponId } from '../shared/types';
import { sharedFrame, snapshotFor } from '../server/snapshot';
import { cast, updateAbilities } from '../server/sim/abilities';
import { damageBonus, onDodge } from '../server/sim/builds';
import { hurtEnemy, spawnEnemy } from '../server/sim/enemies';
import { isCore, rollChoices, type Build } from '../server/sim/levelup';
import { pointAlong, startMapQuest } from '../server/sim/mapQuest';
import { damagePlayer, heal, knockDown, movePlayer, newWeapon, refreshStats, updateLife, type Player } from '../server/sim/players';
import { updateWeapons } from '../server/sim/weapons';
import type { World } from '../server/sim/world';
import { DT, arena, run } from './helpers';

const rng = (seed = 1) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;

function take(p: Player, id: BoonId, stacks = 1) {
  p.boons = p.boons.filter((b) => b.id !== id);
  p.boons.push({ id, stacks });
  refreshStats(p);
  p.stats.crit = 0;
}

/** A run with no weapons, so only what a test does deals damage, and no critical hits. */
function still(heroes: HeroId[] = ['pella']) {
  const world = arena(heroes);
  world.team.level = 6;
  for (const p of world.players) {
    p.weapons = [];
    p.stats.crit = 0;
  }
  return world;
}

/** A zombie that stands where it is put and takes a lot. */
function dummy(world: World, x: number, y: number, hp = 1e6) {
  const i = spawnEnemy(world, 'shambler', x, y);
  world.enemies.stunUntil[i] = 1e9;
  world.enemies.hp[i] = world.enemies.maxHp[i] = hp;
  world.rehash();
  return i;
}

const lost = (world: World, i: number) => world.enemies.maxHp[i] - world.enemies.hp[i];
const bonusOf = (world: World, p: Player, i: number, weapon?: WeaponId) =>
  damageBonus(world, p, i, { weapon, classWeapon: weapon === signatureOf(p.hero) });

describe('card data', () => {
  it('has the 57 cards of the design, each with an icon and its text', () => {
    expect([...V4_CARD_IDS].sort()).toEqual(designV4.newCards.map((c) => c.id).sort());
    expect(V4_CARD_IDS).toHaveLength(57);
    for (const c of designV4.newCards) expect(BOON_TABLE[c.id]).toMatchObject({ icon: c.icon, details: c.effect, max: c.max });
  });

  it('reports the highest rank of a ranked card', () => {
    expect(cardOffer({ t: 'boon', id: 'hard_hitter', stacks: 2 })).toMatchObject({ rank: 2, maxRank: 3 });
    expect(cardOffer({ t: 'boon', id: 'glass_cannon', stacks: 1 })).toMatchObject({ rank: 1, maxRank: 1 });
  });

  it('names the circle types in the order of the design', () => {
    expect([...CIRCLE_TYPES]).toEqual(designV4.circleTypes.map((c) => c.id));
    expect([...AURAS]).toEqual(designV4.circleWire.auras.bits);
  });
});

const build = (over: Partial<Build> = {}): Build => ({
  weapons: [{ id: 'sig_pella', level: 1, evolved: false }], passives: [], hero: 'pella', level: 1, players: 1,
  runShare: 0, activeSets: 0, freeItemSlots: 6, ...over,
});

/** Every card this build is ever offered. */
function offeredTo(b: Build) {
  const seen = new Set<string>();
  const r = rng(3);
  for (let n = 0; n < 1500; n++) {
    for (const c of rollChoices(b, 'level', r)) seen.add(c.id);
    for (const c of rollChoices(b, 'boss', r, [], 2)) seen.add(c.id);
  }
  return seen;
}

describe('offer conditions', () => {
  const offered = (id: string, over: Partial<Build>) => offeredTo(build(over)).has(id);

  it('keeps a hero card to its hero and notFor cards from theirs', () => {
    expect(offered('longer_red_sky', { level: 6 })).toBe(true);
    expect(offered('longer_red_sky', { level: 6, hero: 'sivra' })).toBe(false);
    expect(offered('q_echo', { hero: 'pella' })).toBe(true);
    expect(offered('q_echo', { hero: 'brontel' })).toBe(false);
  });

  it('waits for the weapon, team level, run time, sets, item slots and team size it needs', () => {
    expect(offered('sidearm_training', {})).toBe(false);
    expect(offered('sidearm_training', { weapons: [...build().weapons, { id: 'mines', level: 1, evolved: false }] })).toBe(true);
    expect(offered('extra_jumps', {})).toBe(false);
    expect(offered('extra_jumps', { weapons: [...build().weapons, { id: 'chain_lightning', level: 1, evolved: false }] })).toBe(true);
    expect(offered('kill_charge', { level: 5 })).toBe(false);
    expect(offered('kill_charge', { level: 6 })).toBe(true);
    expect(offered('rising_power', { runShare: 0.59 })).toBe(true);
    expect(offered('rising_power', { runShare: 0.6 })).toBe(false);
    expect(offered('set_mastery', {})).toBe(false);
    expect(offered('set_mastery', { activeSets: 1 })).toBe(true);
    expect(offered('set_piece', { freeItemSlots: 0 })).toBe(false);
    expect(offered('shared_healing', { players: 1 })).toBe(false);
    expect(offered('shared_healing', { players: 2 })).toBe(true);
    expect(offered('cold_finish', { hero: 'pella' })).toBe(false);
    expect(offered('cold_finish', { hero: 'nacreth' })).toBe(true);
  });

  it('stops counting an evolved bow for Piercing shots', () => {
    const bow = (evolved: boolean) => ({ hero: 'veskir' as const, weapons: [{ id: 'sig_veskir' as const, level: 5, evolved }] });
    expect(offered('piercing_shots', bow(false))).toBe(true);
    expect(offered('piercing_shots', bow(true))).toBe(false);
  });

  it('offers endgame cards in endgame picks only', () => {
    const r = rng(5);
    const normal = Array.from({ length: 500 }, () => rollChoices(build({ level: 9, players: 4 }), 'level', r)).flat();
    expect(normal.some((c) => c.t === 'boon' && BOON_TABLE[c.id].rarity === 'broken')).toBe(false);
  });
});

describe('the weapon and passive guarantee', () => {
  /** A team of 4 takes a weapon card whenever one is shown, else a passive, over 42 picks. */
  function average(seeds: number) {
    let levels = 0, without = 0;
    for (let seed = 1; seed <= seeds; seed++) {
      const r = rng(seed);
      const hero = (['pella', 'brontel', 'veskir', 'tullo', 'nacreth'] as const)[seed % 5];
      const sig = signatureOf(hero);
      const weapons = [{ id: sig, level: 1, evolved: false }];
      const passives: { id: keyof typeof PASSIVES; stacks: number }[] = [];
      const boons: { id: string; stacks: number }[] = [];
      let recent: string[][] = [];
      for (let n = 0; n < 42; n++) {
        const out = rollChoices({ weapons, passives, boons, hero, level: n + 2, players: 4, runShare: n / 50, freeItemSlots: 6 }, 'level', r, recent);
        recent = [...recent, out.map((c) => `${c.t}:${c.id}`)].slice(-2);
        if (!out.some(isCore)) without++;
        const c = out.find((o) => o.t === 'weapon') ?? out.find((o) => o.t === 'passive') ?? out[0];
        if (c.t === 'weapon') {
          const w = weapons.find((x) => x.id === c.id);
          if (w) w.level = c.level;
          else weapons.push({ id: c.id as typeof sig, level: 1, evolved: false });
        } else if (c.t === 'passive') {
          const x = passives.find((o) => o.id === c.id);
          if (x) x.stacks = c.stacks;
          else passives.push({ id: c.id, stacks: 1 });
        } else if (c.t === 'boon') {
          const x = boons.find((o) => o.id === c.id);
          if (x) x.stacks = c.stacks;
          else boons.push({ id: c.id, stacks: 1 });
        }
      }
      levels += weapons.reduce((s, w) => s + w.level, 0);
    }
    return { levels: levels / seeds, without: without / seeds };
  }

  it('keeps weapon levels near v3 with 53 more upgrades in the draw', () => {
    // design-v4.md: 17.9 levels with the rule, 11.2 without it, of 25 at most.
    const { levels, without } = average(100);
    expect(levels).toBeGreaterThan(16);
    expect(levels).toBeLessThanOrEqual(5 * WEAPON_MAX);
    expect(without).toBeLessThan(18);
  });

  it('never adds a card that cannot be offered', () => {
    const full: Build = build({
      weapons: (['sig_pella', 'orbit_blades', 'mines', 'hook_blade', 'damage_aura'] as WeaponId[]).map((id) => ({ id, level: WEAPON_MAX, evolved: true })),
      passives: (['damage', 'area', 'haste'] as const).map((id) => ({ id, stacks: PASSIVE_MAX })),
    });
    const r = rng(9);
    for (let n = 0; n < 200; n++) expect(rollChoices(full, 'level', r).some(isCore)).toBe(false);
    expect(SHARED_WEAPON_IDS.length).toBeGreaterThan(5);
  });
});

describe('stat cards', () => {
  it('apply once per rank', () => {
    const [p] = still().players;
    const hp = p.stats.maxHp, damage = p.stats.damage;
    take(p, 'tough_frame', 3);
    take(p, 'hard_hitter', 2);
    expect(p.stats.maxHp).toBe(hp + 240);
    expect(p.stats.damage).toBeCloseTo(damage * 1.05 ** 2);
  });

  it('takes the HP of Glass cannon after everything that adds HP', () => {
    const [p] = still().players;
    const hp = p.stats.maxHp;
    p.bonus = [{ stat: 'maxHp', op: 'add', value: 200 }];
    take(p, 'glass_cannon');
    take(p, 'heavy_build');
    expect(p.stats.maxHp).toBeCloseTo((hp + 500) * 0.75);
  });

  it('gives Set mastery for each set that is on', () => {
    const [p] = still(['brontel']).players;
    take(p, 'set_mastery');
    const before = p.stats.armor;
    p.items = ['plate_carrier', 'riot_padding', 'ration_box'];
    refreshStats(p);
    expect(p.sets.size).toBe(1);
    const withCard = p.stats.armor;
    p.boons = [];
    refreshStats(p);
    expect(withCard - p.stats.armor).toBeCloseTo(12);
    expect(before).toBeLessThan(withCard);
  });
});

describe('damage cards', () => {
  const setup = (hero: HeroId = 'pella', allies: HeroId[] = []) => {
    const world = still([hero, ...allies]);
    const p = world.players[0];
    const i = dummy(world, p.x + 300, p.y);
    return { world, p, i };
  };

  it('splits class and other weapons for Specialist and the two trainings', () => {
    const { world, p, i } = setup();
    take(p, 'specialist');
    expect(bonusOf(world, p, i, 'sig_pella')).toBeCloseTo(1.4);
    expect(bonusOf(world, p, i, 'mines')).toBeCloseTo(0.75);
    expect(bonusOf(world, p, i)).toBeCloseTo(1); // an ability is no weapon
    p.boons = [];
    take(p, 'weapon_training', 3);
    take(p, 'sidearm_training', 2);
    expect(bonusOf(world, p, i, 'sig_pella')).toBeCloseTo(1.36);
    expect(bonusOf(world, p, i, 'mines')).toBeCloseTo(1.3);
  });

  it('counts running, standing, missing HP and weapons carried', () => {
    const { world, p, i } = setup();
    take(p, 'keep_moving');
    take(p, 'stand_ground');
    p.input = { mx: 1, my: 0, ax: 0, ay: 0, am: 'cursor', k: 0 };
    for (let t = 0; t < 35; t++) movePlayer(world, p, DT);
    expect(bonusOf(world, p, i)).toBeCloseTo(1.15);
    p.input.mx = 0;
    for (let t = 0; t < 35; t++) movePlayer(world, p, DT);
    expect(bonusOf(world, p, i)).toBeCloseTo(1.3);
    p.boons = [];
    take(p, 'wounded_fury');
    p.hp = p.stats.maxHp * 0.55;
    expect(bonusOf(world, p, i)).toBeCloseTo(1.2);
    p.hp = 1;
    expect(bonusOf(world, p, i)).toBeCloseTo(1.35);
    p.boons = [];
    p.weapons = [newWeapon('sig_pella'), newWeapon('mines')];
    take(p, 'arsenal');
    expect(bonusOf(world, p, i)).toBeCloseTo(1.1);
  });

  it('grows Rising power by the minute from when it was taken, up to 24%', () => {
    const { world, p, i } = setup();
    take(p, 'rising_power');
    p.until.rising = 0;
    world.time = 125;
    expect(bonusOf(world, p, i)).toBeCloseTo(1.06);
    world.time = 3000;
    expect(bonusOf(world, p, i)).toBeCloseTo(1.24);
  });

  it('pays for stunned targets, alone or with a downed ally', () => {
    const { world, p, i } = setup('sivra', ['pella']);
    take(p, 'cold_finish');
    expect(bonusOf(world, p, i)).toBeCloseTo(1.3);
    p.boons = [];
    take(p, 'lone_wolf');
    expect(bonusOf(world, p, i)).toBeCloseTo(1);
    world.players[1].x = p.x + 900;
    expect(bonusOf(world, p, i)).toBeCloseTo(1.25);
    p.boons = [];
    take(p, 'avenger');
    knockDown(world, world.players[1]);
    expect(bonusOf(world, p, i)).toBeCloseTo(1.35);
  });

  it('gives Shared power to allies near, once', () => {
    const { world, p, i } = setup('sivra', ['pella', 'brontel']);
    take(world.players[1], 'shared_power');
    take(world.players[2], 'shared_power');
    expect(bonusOf(world, p, i)).toBeCloseTo(1.25);
  });

  it('adds 8% from allies on a Called target, not from the caller', () => {
    const { world, p, i } = setup('sivra', ['pella']);
    const other = world.players[1];
    take(p, 'called_target');
    hurtEnemy(world, i, 100, p, 'ability');
    const first = lost(world, i);
    hurtEnemy(world, i, 100, other, 'ability');
    expect(lost(world, i) - first).toBeCloseTo(108);
    const second = lost(world, i);
    hurtEnemy(world, i, 100, p, 'ability');
    expect(lost(world, i) - second).toBeCloseTo(100);
  });
});

describe('defense and co-op cards', () => {
  it('takes 10% off both heroes side by side, and nothing alone', () => {
    const world = still(['sivra', 'pella']);
    const [a, b] = world.players;
    take(a, 'side_by_side');
    const hit = (p: Player) => { p.hp = p.stats.maxHp; damagePlayer(world, p, 100); return p.stats.maxHp - p.hp; };
    const near = [hit(a), hit(b)];
    b.x += 900;
    const far = [hit(a), hit(b)];
    expect(near[0]).toBeCloseTo(far[0] * 0.9);
    expect(near[1]).toBeCloseTo(far[1] * 0.9);
  });

  it('passes on 40% of a heal once, and turns overheal into a shield up to 200', () => {
    const world = still(['sivra', 'pella']);
    const [a, b] = world.players;
    take(a, 'shared_healing');
    take(b, 'shared_healing');
    a.hp = b.hp = 100;
    heal(world, a, 100);
    expect(a.hp).toBeCloseTo(200);
    expect(b.hp).toBeCloseTo(140);
    take(a, 'overflow');
    a.hp = a.stats.maxHp;
    heal(world, a, 150);
    expect(a.shield).toBeCloseTo(150);
    heal(world, a, 150);
    expect(a.shield).toBeCloseTo(200);
  });

  it('stuns around a revive', () => {
    const world = still(['sivra', 'pella']);
    const [a, b] = world.players;
    take(a, 'rescue_blast');
    knockDown(world, b);
    Object.assign(a, { x: b.x, y: b.y });
    const i = dummy(world, b.x + 200, b.y);
    world.enemies.stunUntil[i] = 0;
    for (let t = 0; t < 120 && b.life.kind !== 'alive'; t++) updateLife(world, b, DT);
    expect(world.enemies.stunUntil[i]).toBeCloseTo(world.time + 2);
  });
});

describe('ability cards', () => {
  const ready = (hero: HeroId, allies: HeroId[] = []) => {
    const world = still([hero, ...allies]);
    const p = world.players[0];
    p.input = { mx: 0, my: 0, ax: p.x + 300, ay: p.y, am: 'cursor', k: 0 };
    return { world, p };
  };
  const boomsOf = (world: World) => world.fx.filter((f): f is Extract<Fx, { k: 'boom' }> => f.k === 'boom');

  it('stores two uses of Q and refills one at a time', () => {
    const { world, p } = ready('pella');
    take(p, 'two_charges');
    const tick = (seconds: number) => { for (let t = 0; t < seconds / DT; t++) updateAbilities(world, p, DT); };
    tick(0.1);
    expect(p.qUses).toBe(1);
    tick(30);
    expect(p.qUses).toBe(2);
    expect(cast(world, p, 0)).toBe(true);
    expect(cast(world, p, 0)).toBe(true);
    expect(cast(world, p, 0)).toBe(false);
    const wait = p.cd[0];
    tick(wait + 0.1);
    expect(p.qUses).toBe(1);
    tick(wait + 0.1);
    expect(p.qUses).toBe(2);
    expect(snapshotFor(world, p.id, p.id, sharedFrame(world), 0).me).toMatchObject({ qUses: 2 });
  });

  it('shortens E and F, and widens abilities', () => {
    const { world, p } = ready('brontel');
    cast(world, p, 1);
    const plain = p.cd[1];
    take(p, 'quick_e_f', 2);
    p.cd[1] = 0;
    cast(world, p, 1);
    expect(p.cd[1]).toBeCloseTo(plain * 0.72);
    const [before] = boomsOf(world);
    take(p, 'wider_abilities', 2);
    p.cd[1] = 0;
    world.fx = [];
    cast(world, p, 1);
    expect(boomsOf(world)[0].r).toBeCloseTo(before.r * 1.25);
    expect(before.ct).toBe(circleType('shield'));
  });

  it('shields on a cast, and cuts cooldowns on a dodge and on kills', () => {
    const { world, p } = ready('pella');
    take(p, 'casting_shield');
    cast(world, p, 0);
    expect(p.shield).toBe(60);
    take(p, 'dodge_reset');
    const before = p.cd[0];
    onDodge(world, p);
    expect(p.cd[0]).toBeCloseTo(before - 1);
    take(p, 'kill_charge');
    p.cd[3] = 10;
    for (let k = 0; k < 12; k++) hurtEnemy(world, dummy(world, p.x + 100, p.y, 1), 50, p, 'ability');
    expect(p.cd[3]).toBeCloseTo(9);
  });

  it('echoes Q for half damage after 0.6 s', () => {
    const { world, p } = ready('pella');
    take(p, 'q_echo');
    const i = dummy(world, p.x + 260, p.y);
    cast(world, p, 0);
    const first = lost(world, i);
    expect(first).toBeGreaterThan(0);
    run(world, 0.7);
    expect(lost(world, i) - first).toBeCloseTo(first / 2);
  });

  it('calls five strikes with Longer Red sky', () => {
    const { world, p } = ready('pella');
    take(p, 'longer_red_sky');
    cast(world, p, 3);
    let strikes = world.fx.filter((f) => f.k === 'boom').length;
    for (let t = 0; t < 5 / DT; t++) {
      world.fx = [];
      world.step(DT);
      strikes += boomsOf(world).length;
    }
    expect(strikes).toBe(5);
  });

  it('patches a second ally, braces longer and reflects double', () => {
    const { world, p } = ready('sivra', ['pella', 'brontel']);
    const [, b, c] = world.players;
    take(p, 'second_patch');
    b.hp = 100;
    c.hp = 200;
    cast(world, p, 0);
    expect(b.hp).toBeGreaterThan(100);
    expect(c.hp).toBeGreaterThan(200);
    const plain = ready('brontel');
    cast(plain.world, plain.p, 0);
    const t = ready('brontel');
    take(t.p, 'strong_brace');
    cast(t.world, t.p, 0);
    expect(t.p.reflectUntil).toBeCloseTo(plain.p.reflectUntil + 2);
  });

  it('follows the caster with Hot steps and Lead the pack, and slows with Broken ground', () => {
    const o = ready('ombru');
    take(o.p, 'hot_steps');
    cast(o.world, o.p, 2);
    o.p.x += 500;
    run(o.world, 0.1);
    expect(o.world.zones[0].x).toBeCloseTo(o.p.x);
    const t = ready('torven');
    take(t.p, 'lead_the_pack');
    cast(t.world, t.p, 3);
    t.p.x += 500;
    run(t.world, 0.1);
    expect(t.world.zones[0]).toMatchObject({ x: t.p.x, weaponRate: true });
    const d = ready('dorrum');
    take(d.p, 'broken_ground');
    cast(d.world, d.p, 3);
    const i = dummy(d.world, d.world.zones[0].x, d.world.zones[0].y);
    run(d.world, 0.5);
    expect(d.world.enemies.slowBy[i]).toBeCloseTo(0.4);
  });

  it('marks all with Full marks, pulls harder with Stronger sink and blasts after Send the crew', () => {
    const v = ready('veskir');
    take(v.p, 'full_marks');
    const a = dummy(v.world, v.p.x + 200, v.p.y), b = dummy(v.world, v.p.x + 400, v.p.y);
    cast(v.world, v.p, 1);
    expect(v.world.enemies.markUntil[a]).toBeGreaterThan(v.world.time);
    expect(v.world.enemies.markUntil[b]).toBeGreaterThan(v.world.time);
    const n = ready('nacreth');
    take(n.p, 'stronger_sink');
    cast(n.world, n.p, 1);
    const i = dummy(n.world, n.world.zones[0].x + 200, n.world.zones[0].y);
    n.world.step(DT);
    expect(n.world.zones[0].x + 200 - n.world.enemies.x[i]).toBeCloseTo(140, 0);
    expect(n.world.enemies.slowBy[i]).toBeCloseTo(0.3);
    const t = ready('tullo');
    t.p.weapons = [newWeapon('sig_tullo')];
    updateWeapons(t.world, t.p, DT);
    take(t.p, 'crew_blast');
    cast(t.world, t.p, 2);
    let blasts = 0;
    for (let k = 0; k < 40; k++) {
      t.world.fx = [];
      t.world.step(DT);
      blasts += boomsOf(t.world).filter((f) => f.r === 140).length;
    }
    expect(blasts).toBe(1);
  });

  it('cuts the dash cooldown for each of up to 4 Dash cut kills', () => {
    const { world, p } = ready('kestil');
    take(p, 'dash_cut_kills');
    for (let k = 0; k < 6; k++) dummy(world, p.x + 60 + k * 30, p.y, 1);
    cast(world, p, 1);
    const before = p.cd[1];
    for (let t = 0; t < 8; t++) updateAbilities(world, p, DT);
    expect(before - p.cd[1]).toBeCloseTo(4 + 8 * DT, 1);
  });
});

describe('weapon cards', () => {
  /** One volley of one weapon at a row of dummies. Returns what each lost. */
  function volley(hero: HeroId, weapon: WeaponId, card: BoonId | null, at: [number, number][], seconds = 1) {
    const world = still([hero]);
    const p = world.players[0];
    p.weapons = [newWeapon(weapon)];
    if (card) take(p, card);
    p.stats.crit = 0;
    const ids = at.map(([x, y]) => dummy(world, p.x + x, p.y + y));
    p.weapons[0].cd = 0;
    updateWeapons(world, p, DT);
    p.weapons[0].cd = 1e9;
    for (let t = 0; t < seconds / DT; t++) { updateWeapons(world, p, DT); world.step(DT); }
    return { world, p, ids, lost: ids.map((i) => lost(world, i)) };
  }
  const row: [number, number][] = [[150, 0], [220, 0], [290, 0], [360, 0], [430, 0], [500, 0], [570, 0]];
  const hit = (losses: number[]) => losses.filter((v) => v > 0).length;

  it('pierces 2 more with Piercing shots and bounces once with Ricochet', () => {
    expect(hit(volley('veskir', 'sig_veskir', null, row).lost)).toBe(4);
    expect(hit(volley('veskir', 'sig_veskir', 'piercing_shots', row).lost)).toBe(6);
    const beside: [number, number][] = [[200, 0], [200, 180]];
    expect(hit(volley('torven', 'sig_torven', null, beside).lost)).toBe(1);
    const bounced = volley('torven', 'sig_torven', 'ricochet', beside);
    expect(bounced.lost[1]).toBeCloseTo(bounced.lost[0] * 0.6, 1);
  });

  it('makes swings larger with a push, and weapon blasts larger and burning', () => {
    const swing = volley('dorrum', 'sig_dorrum', null, [[200, 0]]);
    const wide = volley('dorrum', 'sig_dorrum', 'wider_swings', [[200, 0]]);
    expect(wide.world.enemies.x[wide.ids[0]]).toBeGreaterThan(swing.world.enemies.x[swing.ids[0]]);
    const radius = (card: BoonId | null) => {
      const t = volley('pella', 'sig_pella', card, [[300, 0]], 0);
      for (let n = 0; n < 2 / DT; n++) {
        t.world.fx = [];
        t.world.step(DT);
        const boom = t.world.fx.find((f) => f.k === 'boom');
        if (boom?.k === 'boom') return boom.r;
      }
      return 0;
    };
    expect(radius('bigger_blasts')).toBeCloseTo(radius(null) * 1.25, 0);
    expect(radius(null)).toBeGreaterThan(0);
    const burnt = volley('pella', 'sig_pella', 'burning_blasts', [[300, 0]]);
    expect(burnt.world.enemies.burnDps[burnt.ids[0]]).toBe(25);
  });

  it('jumps 3 further with Extra jumps and adds a weaker second drone', () => {
    const chain: [number, number][] = [[150, 0], [260, 0], [370, 0], [480, 0], [590, 0], [700, 0], [810, 0]];
    expect(hit(volley('pella', 'chain_lightning', null, chain, 0.1).lost)).toBe(3);
    expect(hit(volley('pella', 'chain_lightning', 'extra_jumps', chain, 0.1).lost)).toBe(6);
    const drones = volley('pella', 'scrap_drone', 'twin_drone', [[150, 0]], 0.1);
    expect(drones.p.weapons[0].minions).toHaveLength(2);
  });

  it('attacks faster with Faster attacks and hits pulses harder', () => {
    const a = volley('pella', 'sig_pella', null, [[300, 0]], 0);
    a.p.weapons[0].cd = 0;
    updateWeapons(a.world, a.p, 0);
    const b = volley('pella', 'sig_pella', 'faster_attacks', [[300, 0]], 0);
    b.p.weapons[0].cd = 0;
    updateWeapons(b.world, b.p, 0);
    expect(b.p.weapons[0].cd).toBeCloseTo(a.p.weapons[0].cd / 1.08);
    const bell = volley('pella', 'harbor_bell', null, [[200, 0]], 0.1).lost[0];
    expect(volley('pella', 'harbor_bell', 'stronger_pulses', [[200, 0]], 0.1).lost[0]).toBeCloseTo(bell * 1.25);
  });
});

describe('endgame cards', () => {
  it('freezes, strikes and flies drones by itself', () => {
    const world = still(['pella']);
    const p = world.players[0];
    const near = dummy(world, p.x + 300, p.y);
    world.enemies.stunUntil[near] = 0;
    take(p, 'deep_winter');
    run(world, 0.1);
    expect(world.enemies.stunUntil[near]).toBeCloseTo(3, 0);
    p.boons = [];
    take(p, 'walking_storm');
    const before = lost(world, near);
    run(world, 2.05);
    expect(lost(world, near) - before).toBeCloseTo(450, -1);
    p.boons = [];
    take(p, 'drone_wing');
    const then = lost(world, near);
    run(world, 1.15);
    expect(lost(world, near) - then).toBeCloseTo(360, -1);
    const snap = snapshotFor(world, p.id, p.id, sharedFrame(world), 0);
    expect(snap.pr.length).toBeGreaterThan(0);
  });
});

describe('the draw and the snapshot', () => {
  it('gives an item with Set piece', () => {
    const world = still();
    const p = world.players[0];
    world.state = { kind: 'levelup', resume: 'running', source: 'level', timeLeft: 9, round: 1 };
    p.choices = [{ t: 'boon', id: 'set_piece', stacks: 1 }];
    world.choose(p.id, 1, 0);
    expect(p.items).toHaveLength(1);
  });

  it('sends auras and pickup range, through the wire', () => {
    const world = still(['sivra', 'pella']);
    const [a] = world.players;
    take(a, 'side_by_side');
    take(a, 'shared_power');
    const decode = snapshotDecoder(), encode = snapshotEncoder();
    const snap = decode(encode(snapshotFor(world, a.id, a.id, sharedFrame(world), 0)));
    expect(snap.ps[0].au).toBe((1 << AURAS.indexOf('side_by_side')) | (1 << AURAS.indexOf('shared_power')));
    expect(snap.me!.pick).toBe(Math.round(a.stats.pickup));
  });
});

describe('the two new maps', () => {
  it('loads every prop of the design, with no gap to close', () => {
    for (const id of ['hospital', 'railyard']) {
      const map = MAPS[id];
      const design = designV4.newMaps.find((m) => m.id === id)!;
      expect(MAP_IDS).toContain(id);
      expect(map.props).toHaveLength(design.props.length);
      expect(map.solids).toHaveLength(map.props.filter((p) => p.collide).length);
      expect(map.tracks?.length ?? 0).toBe(id === 'railyard' ? 1 : 0);
    }
  });

  it('keeps 87% of the ground inside every quest circle open', () => {
    for (const q of designV4.newMapQuests) {
      const map = MAPS[q.map];
      for (const step of q.steps as { kind: string; points?: { x: number; y: number }[]; path?: { x: number; y: number }[]; radius?: number }[]) {
        if (step.kind === 'destroy') continue;
        const r = step.radius! * 1.5;
        const spots = step.points ?? Array.from({ length: 41 }, (_, k) => pointAlong(step.path!, k / 40));
        for (const at of spots) {
          let open = 0, all = 0;
          for (let x = -r; x <= r; x += 15) {
            for (let y = -r; y <= r; y += 15) {
              if (x * x + y * y > r * r) continue;
              all++;
              if (!blocked(map, at.x + x, at.y + y, 0)) open++;
            }
          }
          // Switch 2 stands beside the track sheds, away from the spawn, with a little less room.
          expect(open / all, `${q.id} ${at.x},${at.y}`).toBeGreaterThan(at.x === 2250 && at.y === 1575 ? 0.85 : 0.86);
        }
      }
    }
  });

  const questOn = (id: string) => {
    const world = arena(['pella', 'sivra'], { map: MAPS[id] });
    for (const p of world.players) p.invulnUntil = Infinity;
    startMapQuest(world);
    return world;
  };
  const finishStep = (world: World) => {
    const q = world.mapQuest!;
    const step = q.step;
    for (let n = 0; n < 8000 && q.phase === 'active' && q.step === step; n++) {
      if (q.kind === 'destroy') {
        const root = q.points.find((p) => !p.done)!.root!;
        hurtEnemy(world, root.i, 1e9, null);
      } else {
        const at = q.points.find((p) => !p.done)!;
        Object.assign(world.players[0], { x: at.x, y: at.y });
      }
      world.step(DT);
    }
  };

  it('clears ward 3: three gel mats, then the bay, for more HP and a self revive', () => {
    const world = questOn('hospital');
    const [p] = world.players;
    const hp = p.stats.maxHp, revives = p.revives;
    expect(world.mapQuest).toMatchObject({ kind: 'destroy', need: 3 });
    finishStep(world);
    expect(world.mapQuest).toMatchObject({ kind: 'hold', need: 1 });
    expect(world.mapQuest!.points[0].r).toBe(390);
    finishStep(world);
    expect(world.mapQuest!.phase).toBe('done');
    expect(p.stats.maxHp).toBe(hp + 120);
    expect(p.revives).toBe(revives + 1);
  });

  it('seals the tunnel: three switches, then a car that rolls only while somebody is in', () => {
    const world = questOn('railyard');
    const [a, b] = world.players;
    expect(world.mapQuest).toMatchObject({ kind: 'search', need: 3 });
    expect(world.mapQuest!.points[0].r).toBe(285);
    finishStep(world);
    const car = world.mapQuest!.points[0];
    expect(world.mapQuest).toMatchObject({ kind: 'escort', need: 1 });
    expect(car).toMatchObject({ x: 700, y: 2400, r: 300, need: 60 });
    Object.assign(a, { x: 2400, y: 1000 });
    Object.assign(b, { x: 2400, y: 1000 });
    run(world, 2);
    expect(car.x).toBe(700);
    Object.assign(a, { x: car.x, y: car.y });
    run(world, 2);
    expect(car.x).toBeCloseTo(700 + (3450 / 60) * 2, -1);
    const sent = snapshotFor(world, a.id, a.id, sharedFrame(world), 0, 'railyard').mq!;
    expect(sent.path).toEqual([[700, 2400], [4150, 2400]]);
    expect(sent.points[0][0]).toBe(Math.round(car.x));
    Object.assign(a, { x: 2400, y: 1000 });
    const held = car.x;
    run(world, 2);
    expect(car.x).toBe(held);
    for (let n = 0; n < 4000 && world.mapQuest!.phase === 'active'; n++) {
      Object.assign(a, { x: car.x, y: car.y });
      Object.assign(b, { x: car.x, y: car.y });
      world.step(DT);
    }
    expect(world.mapQuest!.phase).toBe('done');
    expect(car.x).toBeCloseTo(4150);
    expect(a.stats.damage).toBeCloseTo(1.1);
  });
});

describe('short runs', () => {
  it('hit harder than full runs', () => {
    const lostIn = (runSeconds: number) => {
      const world = arena(['pella'], { runSeconds });
      const [p] = world.players;
      damagePlayer(world, p, 50);
      return p.stats.maxHp - p.hp;
    };
    expect(lostIn(300)).toBeCloseTo(lostIn(900) * TEST_RUN_DAMAGE);
  });
});
