// Optional frame animation. A hero or enemy with both files plays frames; without them it
// uses its procedural profile. public/art/sheets4/ holds four-facing sheets and is tried first:
// their json has "directional": true and rows named walk_down, walk_up, walk_right, walk_left
// (docs/plan-v2.md). public/art/sheets/ holds side view sheets, mirrored to face left.
//
//   public/art/sheets/<heroId>.png + .json            rows: idle, walk, attack, hurt, downed
//   public/art/sheets/enemies/<enemyId>.png + .json   rows: walk, attack, hurt, death, and
//       spitter "spit", bloater "swell", brute "slam",
//       hive_mother "idle", "windup", "charge", "stagger", "summon"
//
// <id>.json, frames given either as a grid row or as explicit frame indices:
// {
//   "frameWidth": 128, "frameHeight": 128,
//   "height": 175,        // drawn height of one frame in world units (optional)
//   "originY": 1,         // where the frame is anchored, 1 = bottom (optional)
//   "facing": "flip",     // "flip" for side view art facing right, "rotate" for top down (optional)
//   "rows": {
//     "walk": { "row": 0, "frames": 6, "fps": 8 },
//     "hurt": { "frames": [12, 13], "fps": 10 }
//   }
// }
// "anims" is accepted as another name for "rows". Only walk or idle is required; a missing
// row falls back to a related one.
import type Phaser from 'phaser';
import { HERO_IDS } from '../../shared/data/heroIds';
import type { EnemyTypeId } from '../../shared/types';
import type { Dir } from './direction';

export type AnimState =
  | 'idle' | 'walk' | 'attack' | 'hurt' | 'downed' | 'death'
  | 'spit' | 'swell' | 'slam' | 'windup' | 'charge' | 'stagger' | 'summon';

/** Enemies that may have a sheet. Nests and supply pods are always procedural. */
export const SHEET_ENEMIES: readonly EnemyTypeId[] = ['shambler', 'runner', 'spitter', 'bloater', 'brute', 'hive_mother'];

const FALLBACK: Partial<Record<AnimState, AnimState>> = {
  spit: 'attack', slam: 'attack', swell: 'attack', attack: 'walk', hurt: 'idle', downed: 'idle', death: 'hurt',
  windup: 'idle', charge: 'walk', stagger: 'hurt', summon: 'idle', idle: 'walk',
};
const LOOPING: ReadonlySet<string> = new Set(['idle', 'walk', 'attack', 'downed', 'charge']);
const DEFAULT_FPS = 8;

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

export type Sheets = Map<string, SheetDef>;

export const sheetKey = (id: string) => `sheet_${id}`;
export const evolvedId = (hero: string) => `${hero}_evolved`;
export const ROBOT_ID = 'tullo_robot';

const frameCount = (r: RowSpec) => (Array.isArray(r.frames) ? r.frames.length : r.frames);

/** How long one pass of a state takes, or 0 if the sheet has no row for it. */
export function rowSeconds(def: SheetDef, state: AnimState): number {
  const row = def.rows[state] ?? def.rows[`${state}_down`];
  return row ? frameCount(row) / (row.fps ?? DEFAULT_FPS) : 0;
}

export function hasState(def: SheetDef, state: AnimState): boolean {
  return rowSeconds(def, state) > 0;
}

async function has(url: string, type: string) {
  const res = await fetch(url, { method: type === 'json' ? 'GET' : 'HEAD' });
  // The server answers a missing file with the app page, so check what came back.
  return res.ok && res.headers.get('content-type')?.includes(type) ? res : null;
}

async function readSheet(path: string, needs: readonly AnimState[] = ['walk', 'idle']): Promise<SheetDef | null> {
  try {
    const [res, png] = await Promise.all([has(`${path}.json`, 'json'), has(`${path}.png`, 'image')]);
    if (!res || !png) return null;
    const raw = (await res.json()) as SheetDef & { anims?: SheetDef['rows'] };
    const rows = raw.rows ?? raw.anims ?? {};
    const def = { ...raw, rows, path };
    if (raw.frameWidth > 0 && raw.frameHeight > 0 && needs.some((state) => hasState(def, state))) return def;
    console.warn(`${path}.json needs frameWidth, frameHeight and a ${needs.join(' or ')} row`);
  } catch {
    console.warn(`${path}.json could not be read`);
  }
  return null;
}

/**
 * Four-facing art of one character is framed like its side view art, so a sheet that does
 * not say how big to draw itself takes size and anchor from the side view one.
 */
export function sizedLike(four: SheetDef, side: SheetDef | null): SheetDef {
  if (!side || side.frameHeight !== four.frameHeight) return four;
  return { ...four, height: four.height ?? side.height, originY: four.originY ?? side.originY };
}

/** Looks for every frame map, four-facing first. A missing one is normal. */
export async function findSheets(): Promise<Sheets> {
  const wanted = [
    ...HERO_IDS.map((id) => [id as string, id as string]),
    ...SHEET_ENEMIES.map((id) => [id as string, `enemies/${id}`]),
  ];
  const found: Sheets = new Map();
  await Promise.all(wanted.map(async ([id, file]) => {
    const [four, side] = await Promise.all([readSheet(`art/sheets4/${file}`), readSheet(`art/sheets/${file}`)]);
    const def = four ? sizedLike(four, side) : side;
    if (def) found.set(id, def);
  }));
  // A hero's evolved weapon is its attack rows alone, and Tullo's robot walks beside him.
  await Promise.all([
    ...HERO_IDS.map(async (id) => {
      const def = await readSheet(`art/sheets4/evolved/${id}`, ['attack']);
      if (def) found.set(evolvedId(id), def);
    }),
    readSheet('art/sheets4/tullo_robot').then((def) => { if (def) found.set(ROBOT_ID, def); }),
  ]);
  return found;
}

export function loadSheets(scene: Phaser.Scene, sheets: Sheets) {
  for (const [id, def] of sheets) {
    scene.load.spritesheet(sheetKey(id), `${def.path}.png`, { frameWidth: def.frameWidth, frameHeight: def.frameHeight });
  }
}

/** Registers the animations. Entries whose png failed to load are dropped. */
export function createSheetAnims(scene: Phaser.Scene, sheets: Sheets) {
  for (const [id, def] of [...sheets]) {
    const key = sheetKey(id);
    if (!scene.textures.exists(key)) {
      sheets.delete(id);
      continue;
    }
    const columns = Math.max(1, Math.floor(scene.textures.get(key).source[0].width / def.frameWidth));
    for (const [name, row] of Object.entries(def.rows) as [string, RowSpec][]) {
      if (scene.anims.exists(`${key}_${name}`)) continue;
      const frames = Array.isArray(row.frames)
        ? row.frames
        : Array.from({ length: row.frames }, (_, k) => (row.row ?? 0) * columns + k);
      scene.anims.create({
        key: `${key}_${name}`,
        frames: scene.anims.generateFrameNumbers(key, { frames }),
        frameRate: row.fps ?? DEFAULT_FPS,
        repeat: LOOPING.has(name.split('_')[0]) ? -1 : 0,
      });
    }
  }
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

/** Plays a state on a sprite. A one-shot row holds its last frame until the state changes. */
export function playState(sprite: Phaser.GameObjects.Sprite, id: string, def: SheetDef, state: AnimState, dir: Dir) {
  const { row, mirrored } = rowFor(def, state, dir);
  const key = `${sheetKey(id)}_${row}`;
  // A pooled sprite keeps the name of the row it was stopped on, so a stopped loop starts again.
  const stopped = !sprite.anims.isPlaying && !sprite.anims.isPaused && LOOPING.has(row.split('_')[0]);
  if (sprite.anims.getName() !== key || stopped) sprite.play(key);
  return mirrored;
}
