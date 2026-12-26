// Where the arrows to a quest off the screen point.
import type { MapQuestSnap, QuestSnap } from '../../shared/protocol';

export function mapQuestPoints(q: MapQuestSnap, you: number): [number, number][] {
  if (q.phase !== 'active') return [];
  const open = q.points.filter((p) => !p[4]).map((p): [number, number] => [p[0], p[1]]);
  if (q.kind !== 'carry') return open;
  // Carrying a can, point at the generators. Otherwise at the cans on the ground.
  if (q.cans.some((c) => c[2] === you)) return open;
  return q.cans.filter((c) => !c[2]).map((c): [number, number] => [c[0], c[1]]);
}

/** Where the off screen arrows should point. */
export function questPoints(q: QuestSnap, you: number): [number, number][] {
  if (q.phase !== 'active') return [[q.x, q.y]];
  if (q.zones.length) return q.zones.filter((z) => z[3] < 1).map((z) => [z[0], z[1]]);
  if (q.flag && q.base) return q.flag[2] === you ? [q.base] : [[q.flag[0], q.flag[1]]];
  if (q.gen) return [[q.gen[0], q.gen[1]]];
  return q.hunt ? [[q.hunt[0], q.hunt[1]]] : [];
}
