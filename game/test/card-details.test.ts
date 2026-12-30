import { describe, expect, it } from 'vitest';
import { cardOffer, liveTotal, type LiveState } from '../shared/data/cards';
import { PASSIVES } from '../shared/data/passives';
import { WEAPONS } from '../shared/data/weapons';
import type { WeaponId } from '../shared/types';
import { cardView } from '../client/ui/card';
import { sharedFrame, snapshotFor } from '../server/snapshot';
import { arena } from './helpers';

const state = (patch: Partial<LiveState> = {}): LiveState =>
  ({ items: 0, classItems: 0, weapons: 1, sets: 0, hpShare: 1, glassCannon: false, ...patch });

describe('evolution pairing on the offer', () => {
  const [weaponId, weapon] = Object.entries(WEAPONS).find(([, w]) => w.paired)!;

  it('names the passive a weapon evolves with', () => {
    const offer = cardOffer({ t: 'weapon', id: weaponId as WeaponId, level: 1 });
    expect(offer.pairing).toBe(`Evolves with ${PASSIVES[weapon.paired!].name} at level 5`);
    expect(cardView(offer).pairing).toBe(offer.pairing);
  });

  it('names the weapon a passive evolves', () => {
    expect(cardOffer({ t: 'passive', id: weapon.paired!, stacks: 1 }).pairing).toBe(`Needed to evolve ${weapon.name}`);
  });

  it('is empty for a card with no pairing', () => {
    expect(cardOffer({ t: 'boon', id: 'arsenal', stacks: 1 }).pairing).toBe('');
  });
});

describe('live totals of scaling cards', () => {
  it.each([
    ['loaded_kit', { items: 4 }, 'Now: +28% dmg, +160 HP'],
    ['loaded_kit', { items: 4, glassCannon: true }, 'Now: +28% dmg, +120 HP'],
    ['matched_gear', { items: 4, classItems: 2 }, 'Now: +8% dmg, +8 armor'],
    ['set_mastery', { sets: 2 }, 'Now: +24% dmg, +24 armor'],
    ['arsenal', { weapons: 3 }, 'Now: +15% dmg'],
    ['wounded_fury', { hpShare: 0.55 }, 'Now: +20% dmg'],
    ['wounded_fury', { hpShare: 0.05 }, 'Now: +35% dmg'],
    ['wounded_fury', {}, 'Now: +0% dmg'],
    ['rising_power', {}, 'Now: +0% dmg, then +3% each minute up to +24%'],
  ] as const)('%s with %o reads "%s"', (id, patch, text) => {
    expect(liveTotal(id, state(patch))).toBe(text);
  });

  it('is empty for any other card', () => expect(liveTotal('hard_hitter', state())).toBe(''));

  it('rides on the offer and reaches the card', () => {
    const offer = cardOffer({ t: 'boon', id: 'arsenal', stacks: 1 }, null, [], state({ weapons: 2 }));
    expect(offer.now).toBe('Now: +10% dmg');
    expect(cardView(offer).now).toBe(offer.now);
  });

  it("is filled from the player's own run in the snapshot", () => {
    const world = arena(['pella']);
    const p = world.players[0];
    world.giveItem(p, 'whetstone');
    world.giveItem(p, 'knee_pads');
    p.hp = p.stats.maxHp * 0.55;
    world.state = { kind: 'levelup', resume: 'running', round: 1, source: 'level', timeLeft: 10 };
    p.choices = [{ t: 'boon', id: 'loaded_kit', stacks: 1 }, { t: 'boon', id: 'wounded_fury', stacks: 1 }];
    const choices = snapshotFor(world, p.id, 0, sharedFrame(world, new Map()), 0).lu!.choices!;
    expect(choices.map((c) => c.now)).toEqual(['Now: +14% dmg, +80 HP', 'Now: +20% dmg']);
  });
});
