// The words for how far a map quest is.
import type { MapQuestSnap } from '../shared/protocol';

/** What each step of each map quest counts or times. */
const STEP_LABELS: Record<string, string[]> = {
  route_nine: ['Wrecks searched', 'Bus repaired'],
  call_the_battery: ['Cans delivered', 'Radio held'],
  pull_the_roots: ['Roots destroyed'],
  clear_ward_3: ['Gel mats destroyed', 'Ambulance bay held'],
  seal_the_tunnel: ['Switches thrown', 'Powder car pushed'],
};

/** How far the map's own quest is, in a few words. */
export function mapQuestStep(q: MapQuestSnap): string {
  if (q.phase === 'done') return 'Done';
  const label = STEP_LABELS[q.id]?.[q.step] ?? 'Progress';
  if (q.kind === 'hold' || q.kind === 'escort') return `${label}, ${Math.round((q.points[0]?.[3] ?? 0) * 100)}%`;
  return `${label} ${q.count} of ${q.need}`;
}
