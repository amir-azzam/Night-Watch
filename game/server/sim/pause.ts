// The team's pause vote. A paused world does not step, so everything in it holds still.
import { PAUSE } from '../../shared/data/rules';
import type { World } from './world';

export interface PauseState {
  paused: boolean;
  voted: number[]; // who voted for the pause in force
  /** Open while the team is asked: to pause, or to resume when paused. */
  vote: { yes: Set<number>; no: Set<number>; left: number } | null;
  calls: Map<number, number>; // pause votes each player has called this run
}

export const newPause = (): PauseState => ({ paused: false, voted: [], vote: null, calls: new Map() });

const connectedIds = (world: World) => world.players.filter((p) => !p.away).map((p) => p.id);

/** A player on their own has no limit, and none of their pauses are counted. */
const alone = (world: World) => connectedIds(world).length < 2;

export const pausesLeft = (world: World, id: number) =>
  (alone(world) ? PAUSE.callsPerPlayer : PAUSE.callsPerPlayer - (world.pause.calls.get(id) ?? 0));

/** How many yes votes pass, out of the players connected now. */
export const votesNeeded = (world: World) => Math.floor(connectedIds(world).length / 2) + 1;

const inRun = (world: World) => !['lobby', 'won', 'lost'].includes(world.state.kind);

/** A yes with no vote open calls one. Calling a pause uses one of the player's few, resuming is free. */
export function callVote(world: World, id: number, yes: boolean) {
  const state = world.pause;
  if (!inRun(world) || !world.players.some((p) => p.id === id && !p.away)) return;
  if (!state.vote) {
    if (!yes) return;
    if (!state.paused && !alone(world)) {
      if (pausesLeft(world, id) <= 0) return;
      state.calls.set(id, (state.calls.get(id) ?? 0) + 1);
    }
    state.vote = { yes: new Set(), no: new Set(), left: PAUSE.window };
  }
  state.vote.yes.delete(id);
  state.vote.no.delete(id);
  (yes ? state.vote.yes : state.vote.no).add(id);
  count(world);
}

/** Passes the vote with a majority, and closes it once a majority is out of reach. */
function count(world: World) {
  const state = world.pause;
  const vote = state.vote;
  if (!vote) return;
  const connected = connectedIds(world);
  if (!connected.length) return;
  const yes = connected.filter((id) => vote.yes.has(id));
  const no = connected.filter((id) => vote.no.has(id));
  const needed = votesNeeded(world);
  if (yes.length >= needed) {
    state.vote = null;
    state.paused = !state.paused;
    state.voted = state.paused ? yes : [];
    if (state.paused) for (const p of world.players) p.queued = 0;
    else world.countIn();
  } else if (connected.length - no.length < needed) state.vote = null;
}

/** Runs the vote's clock, which a pause does not stop. Returns whether the world is paused. */
export function updatePause(world: World, dt: number): boolean {
  const state = world.pause;
  if (!inRun(world)) {
    state.paused = false;
    state.vote = null;
    return false;
  }
  if (state.vote) {
    state.vote.left -= dt;
    // Someone may have dropped or left since the last vote came in.
    count(world);
    if (state.vote && state.vote.left <= 1e-9) state.vote = null;
  }
  return state.paused;
}
