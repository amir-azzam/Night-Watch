// The first three maps are normalized by scripts/import-maps.py from the packages in
// characters/maps. The hospital and the rail yard are built here from the v4 design data.
import designV4 from './design-v4.json';
import raw from './maps.json';

export const MAP_SIZE = 4800;
export const VIEW_HALF_W = 1100;
export const VIEW_HALF_H = 640;

export const MAP_IDS: readonly MapId[] = ['city', 'camp', 'farm', 'hospital', 'railyard'];
/**
 * Open on the type level: the 3D stage of wave 1 keys its lights by MapId and knows only the
 * first three. MAP_IDS is the list of maps that exist.
 */
export type MapId = 'city' | 'camp' | 'farm' | (string & {});
export const DEFAULT_MAP: MapId = 'city';

/** `rot` is in radians. `size` is the footprint in units, for flat art that has no scale of its own. */
export interface Placed { image: string; x: number; y: number; rot: number; scale: number; size?: number[] }
/** `h` is the height of the 3D model. The sim does not use it. */
export interface Prop extends Placed { collide: number[] | null; layer: string; h?: number }
/** Rails on the ground: the image tiles along each line [x0, y0, x1, y1], `gauge` apart. */
export interface Tracks { image: string; gauge: number; lines: number[][] }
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
  tracks?: Tracks[];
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

const areaOf = (r: Rect) => Math.max(0, r.x1 - r.x0) * Math.max(0, r.y1 - r.y0);
/** The most new solid ground one merge may add. */
const TINY_POCKET = HERO_BODY * HERO_BODY;

/**
 * A filler that almost lines up with what it touches leaves a small step, which catches a walk.
 * Such a filler grows to the box around the two, when that adds only a tiny piece of ground.
 * Only fillers change, so every prop stays as it is drawn.
 */
function fillPockets(solids: Rect[], props: number): Rect[] {
  for (let i = props; i < solids.length; i++) {
    for (let j = 0; j < solids.length; j++) {
      const a = solids[i], b = solids[j];
      if (i === j || a.x0 > b.x1 || b.x0 > a.x1 || a.y0 > b.y1 || b.y0 > a.y1) continue;
      const box = { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) };
      const shared = { x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) };
      const added = areaOf(box) - areaOf(a) - areaOf(b) + areaOf(shared);
      if (added > 0 && added <= TINY_POCKET) solids[i] = box;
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
  const props = solids.length;
  fillPockets(closeGaps(solids), props);
  const buckets: Rect[][] = Array.from({ length: BUCKET_COLS * BUCKET_COLS }, () => []);
  for (const s of solids) {
    for (let cy = bucketOf(s.y0 - MAX_BODY); cy <= bucketOf(s.y1 + MAX_BODY); cy++) {
      for (let cx = bucketOf(s.x0 - MAX_BODY); cx <= bucketOf(s.x1 + MAX_BODY); cx++) buckets[cy * BUCKET_COLS + cx].push(s);
    }
  }
  return { ...data, solids, buckets };
}

type Source = Omit<MapDef, 'solids' | 'buckets'>;

interface PropType { id: string; w: number; d: number; h: number; solid: boolean }
type Flat =
  | { image: string; x: number; y: number; rot?: number; size: number[] }
  | { image: string; turntable: { x: number; y: number; r: number }; size: number[] }
  | { image: string; tracks: number[][]; gauge: number };
interface NewMap {
  id: MapId; name: string;
  spawn: { x: number; y: number };
  bossArena: { x: number; y: number; r: number };
  ground: { texture: string; rect: number[] }[];
  zones: EventZone[];
  props: { t: string; x: number; y: number; r?: number }[];
  flat: Flat[];
}

const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** A map of docs/design-v4.md: props are a type and a spot, and `r: 90` swaps width and depth. */
function fromDesign(map: NewMap): Source {
  const types = new Map((designV4.propTypes as PropType[]).map((t) => [t.id, t]));
  const decals: Placed[] = [];
  const tracks: Tracks[] = [];
  for (const f of map.flat) {
    if ('tracks' in f) tracks.push({ image: f.image, gauge: f.gauge, lines: f.tracks });
    else {
      const at = 'turntable' in f ? { ...f.turntable, rot: 0 } : f;
      decals.push({ image: f.image, x: at.x, y: at.y, rot: radians(at.rot ?? 0), scale: 1, size: f.size });
    }
  }
  return {
    id: map.id, name: map.name, ground: map.ground, decals, tracks,
    spawn: map.spawn, zones: map.zones, bossArena: map.bossArena,
    props: map.props.map((p) => {
      const type = types.get(p.t);
      if (!type) throw new Error(`${map.id}: no prop type "${p.t}"`);
      const [w, d] = p.r === 90 ? [type.d, type.w] : [type.w, type.d];
      return {
        image: `props/${p.t}.png`, x: p.x, y: p.y, rot: radians(p.r ?? 0), scale: 1, layer: 'below', h: type.h,
        collide: type.solid ? [p.x - w / 2, p.y - d / 2, w, d] : null,
      };
    }),
  };
}

const source: Record<MapId, Source> = {
  ...(raw as unknown as Record<MapId, Source>),
  ...Object.fromEntries((designV4.newMaps as unknown as NewMap[]).map((m) => [m.id, fromDesign(m)])),
};

export const MAPS = Object.fromEntries(MAP_IDS.map((id) => [id, build(source[id])])) as Record<MapId, MapDef>;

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
