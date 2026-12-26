import { describe, expect, it } from 'vitest';
import { EVOLUTIONS, MAP_QUESTS } from '../shared/data/design';
import { evoNeedFor, evoTaskText, mapQuestTargets } from '../shared/data/goals';
import { HERO_IDS } from '../shared/data/heroIds';
import { MAP_IDS } from '../shared/data/map';

describe('goal numbers', () => {
  it('fills each task and quest text with the numbers of a full solo run', () => {
    for (const hero of HERO_IDS) expect(evoTaskText(hero, evoNeedFor(hero, 900)), hero).toBe(EVOLUTIONS[hero].task);
    for (const map of MAP_IDS) expect(mapQuestTargets(map, 900).goal, map).toBe(MAP_QUESTS[map].goal);
  });

  it('scales a goal by the size of the team', () => {
    const { need, needTestRun, perExtraPlayerTestRun } = EVOLUTIONS.sivra;
    expect(evoNeedFor('sivra', 900, 4)).toBe(need);
    expect(evoNeedFor('sivra', 300, 1)).toBe(needTestRun);
    expect(evoNeedFor('sivra', 300, 4)).toBe(Math.round(needTestRun * (1 + 3 * perExtraPlayerTestRun!)));
    expect(evoNeedFor('sivra', 300, 4)).toBeGreaterThan(evoNeedFor('sivra', 300, 2));
  });

  it('gives the short run its own numbers', () => {
    expect(evoNeedFor('torven', 300)).toBe(EVOLUTIONS.torven.needTestRun);
    expect(evoTaskText('torven', 65)).toBe('Kill 65 enemies from more than 350 units away.');
    expect(mapQuestTargets('city', 300)).toEqual({
      count: 3, seconds: 10, goal: 'Search 3 wrecks for parts, then repair the bus for 10 seconds.',
    });
    expect(mapQuestTargets('camp', 300).goal).toBe('Bring generators 2 fuel cans, then hold the radio for 12.5 seconds.');
    expect(mapQuestTargets('farm', 300).goal).toBe('Destroy 3 root clusters. They heal if you leave them alone.');
  });
});
