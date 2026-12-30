import { expect, it } from 'vitest';
import { renderWhenChanged } from './dom';

it('says whether it drew, so layout is measured only for new content', () => {
  const node = { dataset: {}, replaceChildren: () => {} } as unknown as HTMLElement;
  const draw = (key: string) => renderWhenChanged(node, key, () => []);
  expect([draw('a'), draw('a'), draw('b')]).toEqual([true, false, true]);
});
