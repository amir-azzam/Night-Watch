// Which row of a sprite sheet shows a state and facing, and how big to draw it.
import type { Dir } from './direction';

export type AnimState =
  | 'idle' | 'walk' | 'attack' | 'hurt' | 'downed' | 'death'
  | 'spit' | 'swell' | 'slam' | 'windup' | 'charge' | 'stagger' | 'summon';

const FALLBACK: Partial<Record<AnimState, AnimState>> = {
  spit: 'attack', slam: 'attack', swell: 'attack', attack: 'walk', hurt: 'idle', downed: 'idle', death: 'hurt',
  windup: 'idle', charge: 'walk', stagger: 'hurt', summon: 'idle', idle: 'walk',
};

interface RowSpec { row?: number; frames: number | number[]; fps?: number }

export interface SheetDef {
  path: string; // without extension
  frameWidth: number;
  frameHeight: number;
  height?: number;
  originY?: number;
  facing?: 'flip' | 'rotate';
  directional?: boolean;
  rows: Partial<Record<AnimState | `${AnimState}_${Dir}`, RowSpec>>;
}

/**
 * Four-facing art of one character is framed like its side view art, so a sheet that does
 * not say how big to draw itself takes size and anchor from the side view one.
 */
export function sizedLike(four: SheetDef, side: SheetDef | null): SheetDef {
  if (!side || side.frameHeight !== four.frameHeight) return four;
  return { ...four, height: four.height ?? side.height, originY: four.originY ?? side.originY };
}

/**
 * The row that will actually be shown for a state and facing. `mirrored` says the row is a
 * single side view drawn facing right, so a left facing has to flip it.
 */
export function rowFor(def: SheetDef, state: AnimState, dir: Dir): { row: string; mirrored: boolean } {
  let at: AnimState | undefined = state;
  const seen = new Set<AnimState>();
  while (at && !seen.has(at)) {
    seen.add(at);
    if (def.directional && def.rows[`${at}_${dir}`]) return { row: `${at}_${dir}`, mirrored: false };
    if (def.rows[at]) return { row: at, mirrored: true };
    at = FALLBACK[at];
  }
  const last = def.rows.idle || def.rows[`idle_${dir}`] ? 'idle' : 'walk';
  return def.directional && def.rows[`${last}_${dir}`] ? { row: `${last}_${dir}`, mirrored: false } : { row: last, mirrored: true };
}
