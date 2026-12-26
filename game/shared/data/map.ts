// The three maps, normalized by scripts/import-maps.py from the packages in characters/maps.
import raw from './maps.json';

export const MAP_SIZE = 4800;
export const VIEW_HALF_W = 1100;
export const VIEW_HALF_H = 600;

export const MAP_IDS = ['city', 'camp', 'farm'] as const;
export type MapId = (typeof MAP_IDS)[number];
export const DEFAULT_MAP: MapId = 'city';

export interface Placed { image: string; x: number; y: number; rot: number; scale: number }
export interface Prop extends Placed { collide: number[] | null; layer: string }
export type ZoneType = 'domination' | 'flag' | 'flag_base' | 'crate';
export interface EventZone { kind: ZoneType; x: number; y: number; r: number }
/** A solid rectangle, edges in world units. */
export interface Rect { x0: number; y0: number; x1: number; y1: number }

export interface MapDef {
  id: MapId;
  name: string;
  ground: { texture: string; rect: number[] }[];
  decals: Placed[];
  props: Prop[];
  spawn: { x: number; y: number };
  zones: EventZone[];
  bossArena: { x: number; y: number; r: number };
  solids: Rect[];
  /** Solids by square cell of BUCKET units, so a collision test looks at only a few. */
  buckets: Rect[][];
}

export const BUCKET = 320;
export const BUCKET_COLS = Math.ceil(MAP_SIZE / BUCKET);
/** The widest circle that may be collided against the buckets. */
export const MAX_BODY = 100;

/** The body a hero collides with. A gap narrower than twice this is closed, so nobody wedges in it. */
export const HERO_BODY = 30;

/**
 * Extra solids that close every gap a hero cannot fit through, between two props or between a
 * prop and the map edge. The props drawn on screen do not change.
 */
function closeGaps(solids: Rect[]): Rect[] {
  const narrow = HERO_BODY * 2;
  const covered = (f: Rect) => solids.some((s) => s.x0 <= f.x0 && s.y0 <= f.y0 && s.x1 >= f.x1 && s.y1 >= f.y1);
  const add = (f: Rect) => { if (f.x1 > f.x0 && f.y1 > f.y0 && !covered(f)) solids.push(f); };
  // Fillers can make new narrow gaps, so this walks the list while it grows.
  for (let i = 0; i < solids.length; i++) {
    const a = solids[i];
    if (a.x0 > 0 && a.x0 < narrow) add({ ...a, x0: 0, x1: a.x0 });
    if (a.y0 > 0 && a.y0 < narrow) add({ ...a, y0: 0, y1: a.y0 });
    if (a.x1 < MAP_SIZE && a.x1 > MAP_SIZE - narrow) add({ ...a, x0: a.x1, x1: MAP_SIZE });
    if (a.y1 < MAP_SIZE && a.y1 > MAP_SIZE - narrow) add({ ...a, y0: a.y1, y1: MAP_SIZE });
    for (let j = 0; j < i; j++) {
      const b = solids[j];
      // Each is the space between the two on that axis, negative when they overlap there.
      const left = Math.min(a.x1, b.x1), right = Math.max(a.x0, b.x0);
      const top = Math.min(a.y1, b.y1), bottom = Math.max(a.y0, b.y0);
      const gx = right - left, gy = bottom - top;
      if (gx >= narrow || gy >= narrow || (gx <= 0 && gy <= 0)) continue;
      add({ x0: gx > 0 ? left : right, x1: gx > 0 ? right : left, y0: gy > 0 ? top : bottom, y1: gy > 0 ? bottom : top });
    }
  }
  return solids;
}

const bucketOf = (v: number) => Math.max(0, Math.min(BUCKET_COLS - 1, Math.floor(v / BUCKET)));

function build(data: Omit<MapDef, 'solids' | 'buckets'>): MapDef {
  const solids: Rect[] = [];
  for (const p of data.props) {
    if (!p.collide) continue;
    const [x, y, w, h] = p.collide;
    solids.push({ x0: x, y0: y, x1: x + w, y1: y + h });
  }
  closeGaps(solids);
  const buckets: Rect[][] = Array.from({ length: BUCKET_COLS * BUCKET_COLS }, () => []);
  for (const s of solids) {
    for (let cy = bucketOf(s.y0 - MAX_BODY); cy <= bucketOf(s.y1 + MAX_BODY); cy++) {
      for (let cx = bucketOf(s.x0 - MAX_BODY); cx <= bucketOf(s.x1 + MAX_BODY); cx++) buckets[cy * BUCKET_COLS + cx].push(s);
    }
  }
  return { ...data, solids, buckets };
}

const source = raw as unknown as Record<MapId, Omit<MapDef, 'solids' | 'buckets'>>;

export const MAPS: Record<MapId, MapDef> = Object.fromEntries(MAP_IDS.map((id) => [id, build(source[id])])) as Record<MapId, MapDef>;

/** A map with nothing on it, for tests that need open ground. */
export const OPEN_MAP: MapDef = build({
  id: 'city', name: 'Open ground', ground: [], decals: [], props: [],
  spawn: { x: MAP_SIZE / 2, y: MAP_SIZE / 2 }, zones: [], bossArena: { x: MAP_SIZE / 2, y: 1200, r: 700 },
});

export const bucketAt = (map: MapDef, x: number, y: number) => map.buckets[bucketOf(y) * BUCKET_COLS + bucketOf(x)];

export function blocked(map: MapDef, x: number, y: number, r: number): boolean {
  if (x < r || y < r || x > MAP_SIZE - r || y > MAP_SIZE - r) return true;
  for (const s of bucketAt(map, x, y)) if (x > s.x0 - r && x < s.x1 + r && y > s.y0 - r && y < s.y1 + r) return true;
  return false;
}
