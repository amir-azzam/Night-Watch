// The colour language. Red and orange mean danger, green means healing, and each player's
// own colour marks what they do. Allies show the same colour, faded.
import type { PlayerSnap } from '../shared/protocol';

export const HAZARD_WARN = 0xff812e; // fill while warning
export const HAZARD = 0xf23838; // fill once it hurts
export const HEAL = 0x42e88b;
export const OBJECTIVE = 0xfff4d6; // quests and crates: ivory, and never a filled warning
/** Seat colours. None of them is red, orange or green. */
export const PLAYER_COLORS = [0x52ccff, 0xbc91ff, 0xffe16a, 0xf99bdb] as const;
const GREY = 0x8a8f94;

export const css = (color: number) => `#${color.toString(16).padStart(6, '0')}`;

export function mix(a: number, b: number, k: number) {
  const channel = (shift: number) => {
    const from = (a >> shift) & 255, to = (b >> shift) & 255;
    return Math.round(from + (to - from) * k) << shift;
  };
  return channel(16) | channel(8) | channel(0);
}

export const slotColor = (slot: number) => PLAYER_COLORS[slot % PLAYER_COLORS.length];

/** How to draw something a player did: bright when it is yours, faint and greyed when not. */
export interface Tone { color: number; strength: number }

export function toneFor(players: PlayerSnap[], you: number) {
  return (owner: number): Tone => {
    const p = players.find((o) => o.id === owner);
    const color = slotColor(p?.c ?? 0);
    return owner === you ? { color, strength: 1 } : { color: mix(color, GREY, 0.45), strength: 0.25 };
  };
}
