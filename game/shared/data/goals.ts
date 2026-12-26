// The numbers of the evolution tasks and map quests for one run, and the text that shows them.
// The server counts against these, and the client builds its goal text from them.
import type { HeroId } from '../types';
import { EVOLUTIONS, MAP_QUESTS } from './design';
import type { MapId } from './map';
import { FULL_RUN_SECONDS } from './rules';

const isShort = (runSeconds: number) => runSeconds < FULL_RUN_SECONDS;
const text = (template: string, values: Record<string, number>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => values[key].toLocaleString('en-US'));

/** The evolution goal of a hero in a run of this length, for a team of this size. */
export function evoNeedFor(hero: HeroId, runSeconds: number, players = 1): number {
  const row = EVOLUTIONS[hero];
  const short = isShort(runSeconds);
  const base = short ? row.needTestRun : row.need;
  const each = (short ? row.perExtraPlayerTestRun : row.perExtraPlayer) ?? 0;
  return Math.max(1, Math.round(base * (1 + each * (players - 1))));
}

/** The task text with a goal in it. `need` is me.evo.need in a run, or evoNeedFor() before one. */
export const evoTaskText = (hero: HeroId, need: number) => text(EVOLUTIONS[hero].taskTemplate, { need });

/** How many parts the map quest's first step has, how long its hold lasts, and the goal text. */
export function mapQuestTargets(map: MapId, runSeconds: number): { count: number; seconds: number; goal: string } {
  const row = MAP_QUESTS[map];
  const [first] = row.steps;
  const short = isShort(runSeconds);
  const parts = (first.from ?? first.points ?? []).length;
  const count = short ? Math.min(parts, row.testRun.points) : parts;
  const hold = row.steps.find((s) => s.kind === 'hold')?.seconds ?? 0;
  const seconds = hold * (short ? row.testRun.timeScale : 1);
  return { count, seconds, goal: text(row.goalTemplate, { count, seconds }) };
}
