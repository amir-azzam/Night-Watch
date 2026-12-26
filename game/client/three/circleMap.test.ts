import { describe, expect, it } from 'vitest';
import { CIRCLE_TYPES, ZONE_KINDS, circleType, type Fx, type QuestSnap, type TelegraphSnap } from '../../shared/protocol';
import { DRAW_ORDER, auraCircles, pulseCircle, questCircles, warningCircle, zoneCircles, type Owner } from './circleMap';

const ally: Owner = { hero: 'torven', you: false, seat: 0x123456 };
const me: Owner = { ...ally, you: true };

const telegraph = (over: Partial<TelegraphSnap>): TelegraphSnap => ({ id: 1, x: 0, y: 0, r: 100, len: 0, a: 0, p: 0.5, o: 0, arc: 0, gap: -1, ct: circleType('warnEnemy'), ...over });

describe('the circle of each effect', () => {
  it('ranks every type once for drawing', () => {
    expect([...DRAW_ORDER].sort()).toEqual([...CIRCLE_TYPES].sort());
  });

  it('takes the type the server sends, and the second effect from the ability', () => {
    const cast: Fx = { k: 'cast', sh: 'zone', s: 1, x: 1, y: 2, a: 0, len: 0, w: 0, r: 250, arc: 0, o: 4, ct: circleType('slow') };
    expect(pulseCircle(cast, me)).toMatchObject({ type: 'slow', also: 'damage', frozen: true, r: 250 });
    expect(pulseCircle(cast, me)?.seat).toBeUndefined();
    expect(pulseCircle(cast, ally)?.seat).toBe(0x123456);
  });

  it('turns a line cast into a strip and a beam into one of half its width', () => {
    const beam: Fx = { k: 'beam', x: 0, y: 0, a: 1, len: 600, w: 80, o: 4, ct: circleType('damage') };
    expect(pulseCircle(beam, me)).toMatchObject({ type: 'damage', len: 600, r: 40, angle: 1 });
  });

  it('shows a warning in full for the enemy and as a mark for a hero', () => {
    expect(warningCircle(telegraph({}), null)).toMatchObject({ type: 'warnEnemy', progress: 0.5 });
    expect(warningCircle(telegraph({}), null).mark).toBeUndefined();
    expect(warningCircle(telegraph({ o: 4, ct: circleType('damage') }), me)).toMatchObject({ type: 'damage', mark: true });
  });

  it('has a look for every zone kind, with a mine drawn only as its model', () => {
    for (let kind = 0; kind < ZONE_KINDS.length; kind++) {
      const circles = zoneCircles([kind, 0, 0, 100, 0, 0, 300, -1], null);
      expect(circles.length).toBe(ZONE_KINDS[kind] === 'mine' ? 0 : ZONE_KINDS[kind] === 'lure' ? 2 : 1);
    }
  });

  it('counts the heroes who speed a quest circle up', () => {
    const quest: QuestSnap = { kind: 'domination', phase: 'active', x: 0, y: 0, left: 60, hold: 0, zones: [[0, 0, 200, 0.25]], flag: null, base: null, gen: null, hunt: null };
    const heroes = [{ x: 0, y: 0, ls: 0 }, { x: 150, y: 0, ls: 0 }, { x: 0, y: 0, ls: 1 }, { x: 900, y: 0, ls: 0 }];
    expect(questCircles(quest, heroes)).toMatchObject([{ type: 'quest', progress: 0.25, inside: 2 }]);
  });

  it('draws one ring for each aura bit', () => {
    expect(auraCircles({ x: 0, y: 0, au: 0b100001 }, me).map((c) => [c.type, c.r])).toEqual([['shield', 300], ['heal', 300]]);
  });
});
