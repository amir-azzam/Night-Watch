import { expect, it } from 'vitest';
import { ITEMS } from '../../shared/data/design';
import { itemChips } from './itemIcons';

it('gives every item of a set a chip with its name and effect', () => {
  expect(itemChips(['whetstone', 'knee_pads'])).toEqual([
    { id: 'whetstone', name: ITEMS.whetstone.name, title: ITEMS.whetstone.effect },
    { id: 'knee_pads', name: ITEMS.knee_pads.name, title: ITEMS.knee_pads.effect },
  ]);
});
