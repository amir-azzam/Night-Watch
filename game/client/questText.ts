// The words for how far a map quest or a crate quest is.
import { MAP_QUESTS } from '../shared/data/design';
import type { MapQuestSnap, QuestSnap } from '../shared/protocol';

/** Countdowns round up, so they reach 0:00 only when the time is really out. */
export const clock = (seconds: number, round = Math.ceil) => {
  const s = Math.max(0, round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export const QUEST_NAME = { domination: 'Domination', flag: 'Capture the flag', defend: 'Defend the generator', hunt: 'Hunt the marked brute' };

/** What the crate quest's panel shows. `line` says what to do, `status` how it stands. `bars` are 0..1. */
export function questView(q: QuestSnap, you: number) {
  const view = (title: string, line: string, status: string, bars: number[]) =>
    ({ title, line, status, bars, time: clock(q.left), urgent: q.phase !== 'marked' && q.left <= 10 });
  if (q.phase === 'marked') return view('Supply crate', 'Follow the marker to the drop', 'Crate incoming', [0]);
  if (q.phase === 'waiting') return view('Supply crate', 'Stand on the crate to open it', 'Stand on the crate', [q.hold]);
  const name = QUEST_NAME[q.kind];
  if (q.kind === 'domination') {
    const held = q.zones.filter((z) => z[3] >= 1).length;
    return view(name, 'Fill every ivory circle by standing in it', `${held} of ${q.zones.length} zones held`, q.zones.map((z) => z[3]));
  }
  if (q.kind === 'flag') {
    const [, , carrier = 0, drop = 0] = q.flag ?? [];
    const status = carrier ? (carrier === you ? 'Take it to the square' : 'Escort the carrier')
      : drop > 0 ? `Flag dropped, ${clock(drop)}` : 'Pick up the flag';
    // Two steps: picked up, then delivered.
    return view(name, 'Carry the flag to the square', status, [carrier ? 1 : 0, 0]);
  }
  const target = q.kind === 'defend' ? q.gen : q.hunt;
  const share = target ? target[2] / target[3] : 0;
  return q.kind === 'defend'
    ? view(name, 'Keep zombies off it until time runs out', `Generator ${Math.ceil(share * 100)}%`, [share])
    : view(name, 'Kill it before time runs out', `Brute ${Math.ceil(share * 100)}%`, [share]);
}

/** Road-paint dashes for a goal: one per part up to 12, then 13 short ones that fill in proportion. */
export function dashFills(have: number, need: number): number[] {
  const count = need <= 12 ? Math.max(1, need) : 13;
  const filled = need > 0 ? (have / need) * count : 0;
  return Array.from({ length: count }, (_, i) => Math.max(0, Math.min(1, filled - i)));
}

/** How far the map's own quest is, in a few words. The step's words come from the design data. */
export function mapQuestStep(q: MapQuestSnap): string {
  if (q.phase === 'done') return 'Done';
  const label = Object.values(MAP_QUESTS).find((row) => row.id === q.id)?.steps[q.step]?.label ?? 'Progress';
  if (q.kind === 'hold' || q.kind === 'escort') return `${label}, ${Math.round((q.points[0]?.[3] ?? 0) * 100)}%`;
  return `${label} ${q.count} of ${q.need}`;
}
