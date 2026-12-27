// The words for how far a map quest is.
import { MAP_QUESTS } from '../shared/data/design';
import type { MapQuestSnap } from '../shared/protocol';

/** How far the map's own quest is, in a few words. The step's words come from the design data. */
export function mapQuestStep(q: MapQuestSnap): string {
  if (q.phase === 'done') return 'Done';
  const label = Object.values(MAP_QUESTS).find((row) => row.id === q.id)?.steps[q.step]?.label ?? 'Progress';
  if (q.kind === 'hold' || q.kind === 'escort') return `${label}, ${Math.round((q.points[0]?.[3] ?? 0) * 100)}%`;
  return `${label} ${q.count} of ${q.need}`;
}
