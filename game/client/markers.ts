// Where an off-screen marker sits: on the line from the middle of the screen to its target, at
// the edge of the window, pulled in far enough that it never lies over part of the HUD. Markers
// that would lie on each other slide along the edge, and each keeps pointing the way it did.
export interface Box { left: number; top: number; right: number; bottom: number }

export interface Arrow { x: number; y: number; angle: number; kind: 'mate' | 'loot' | 'goal'; label: string }

/** A marker that wants a place: how far its target is from the middle of the screen. */
export interface Want { dx: number; dy: number; kind: Arrow['kind']; label: string }

/** The drawn size of a marker: a pill, and a tip that rides outside it on an ellipse. */
export const PILL = { width: 60, height: 21 };
export const TIP = { x: 33, y: 16, size: 14 };
/** How near the window edge the middle of a pill may come. */
const INSET = { left: 54, right: 54, top: 30, bottom: 34 };
const SPACE = 2; // px kept clear between two markers
const STEP = 8; // px of one slide along the edge
const LOOT_SLIDE = 480; // px. A loot marker that must slide further than this is left out.

const EDGE = 40; // from the window edge
const GAP = 22; // from the HUD, about half a marker

/** How far along (dx, dy) from (x, y) the line first enters the box, as a share of the line. */
function entry(x: number, y: number, dx: number, dy: number, box: Box, gap: number) {
  const span = (from: number, along: number, low: number, high: number): [number, number] => {
    if (along === 0) return from > low && from < high ? [-Infinity, Infinity] : [Infinity, -Infinity];
    const a = (low - from) / along, b = (high - from) / along;
    return a < b ? [a, b] : [b, a];
  };
  const [x0, x1] = span(x, dx, box.left - gap, box.right + gap);
  const [y0, y1] = span(y, dy, box.top - gap, box.bottom + gap);
  const first = Math.max(x0, y0);
  return first < Math.min(x1, y1) && first > 0 ? first : Infinity;
}

/** `dx` and `dy` are the way to the target from the middle of a width by height screen. */
export function placeMarker(width: number, height: number, dx: number, dy: number, blocks: Box[], gap = GAP) {
  const x = width / 2, y = height / 2;
  let k = Math.min((x - EDGE) / Math.max(1e-6, Math.abs(dx)), (y - EDGE) / Math.max(1e-6, Math.abs(dy)));
  for (const box of blocks) k = Math.min(k, entry(x, y, dx, dy, box, gap));
  return { x: x + dx * k, y: y + dy * k };
}

/** The two rectangles a marker covers, its pill and its tip. */
export function markerBoxes(a: Pick<Arrow, 'x' | 'y' | 'angle'>): Box[] {
  const tx = a.x + Math.cos(a.angle) * TIP.x, ty = a.y + Math.sin(a.angle) * TIP.y;
  return [
    { left: a.x - PILL.width / 2, top: a.y - PILL.height / 2, right: a.x + PILL.width / 2, bottom: a.y + PILL.height / 2 },
    { left: tx - TIP.size / 2, top: ty - TIP.size / 2, right: tx + TIP.size / 2, bottom: ty + TIP.size / 2 },
  ];
}

export const overlaps = (a: Box, b: Box, space = 0) =>
  a.left < b.right + space && b.left < a.right + space && a.top < b.bottom + space && b.top < a.bottom + space;

/** A point on the rectangle the pills run along, `t` px clockwise from its top left corner. */
function alongEdge(width: number, height: number, t: number) {
  const w = width - INSET.left - INSET.right, h = height - INSET.top - INSET.bottom;
  const round = 2 * (w + h);
  let d = ((t % round) + round) % round;
  if (d < w) return { x: INSET.left + d, y: INSET.top };
  d -= w;
  if (d < h) return { x: INSET.left + w, y: INSET.top + d };
  d -= h;
  if (d < w) return { x: INSET.left + w - d, y: INSET.top + h };
  return { x: INSET.left, y: INSET.top + h - (d - w) };
}

/** The `t` of the point of that rectangle nearest to (x, y). */
function edgeOf(width: number, height: number, x: number, y: number) {
  const w = width - INSET.left - INSET.right, h = height - INSET.top - INSET.bottom;
  const px = Math.max(0, Math.min(w, x - INSET.left)), py = Math.max(0, Math.min(h, y - INSET.top));
  const sides = [[py, px], [w - px, w + py], [h - py, w + h + (w - px)], [px, 2 * w + h + (h - py)]];
  return sides.reduce((best, side) => (side[0] < best[0] ? side : best))[1];
}

/**
 * Places every marker it can, in the order given, which is the order of importance. A rescue is
 * never left out. A loot marker that finds no room near its bearing is.
 */
export function layoutMarkers(width: number, height: number, wants: Want[], blocks: Box[]): Arrow[] {
  const out: Arrow[] = [];
  const taken: Box[] = [];
  const clampX = (x: number) => Math.max(INSET.left, Math.min(width - INSET.right, x));
  const clampY = (y: number) => Math.max(INSET.top, Math.min(height - INSET.bottom, y));
  const round = 2 * (width - INSET.left - INSET.right + height - INSET.top - INSET.bottom);

  for (const { dx, dy, kind, label } of wants) {
    const angle = Math.atan2(dy, dx);
    // Where a pill may not be, so that neither it nor its tip reaches the HUD.
    const reachOf = markerBoxes({ x: 0, y: 0, angle });
    const ext = {
      left: -Math.min(...reachOf.map((b) => b.left)), right: Math.max(...reachOf.map((b) => b.right)),
      top: -Math.min(...reachOf.map((b) => b.top)), bottom: Math.max(...reachOf.map((b) => b.bottom)),
    };
    const shut = blocks.map((b) => ({ left: b.left - ext.right, right: b.right + ext.left, top: b.top - ext.bottom, bottom: b.bottom + ext.top }));
    /** Where the line from the middle towards (dx, dy) puts a pill. */
    const at = (tx: number, ty: number) => {
      const p = placeMarker(width, height, tx, ty, shut, SPACE);
      return { x: clampX(p.x), y: clampY(p.y) };
    };
    const home = at(dx, dy);
    const free = (p: { x: number; y: number }) => markerBoxes({ ...p, angle })
      .every((box) => !taken.some((other) => overlaps(box, other, SPACE)) && !blocks.some((hud) => overlaps(box, hud)));
    let spot = free(home) ? home : null;
    const start = edgeOf(width, height, home.x, home.y);
    const reach = kind === 'loot' ? LOOT_SLIDE : round / 2;
    for (let slide = STEP; !spot && slide <= reach; slide += STEP) {
      for (const way of [slide, -slide]) {
        const edge = alongEdge(width, height, start + way);
        // Pulled off the HUD again, along the line to that point of the edge.
        const p = at(edge.x - width / 2, edge.y - height / 2);
        if (free(p)) {
          spot = p;
          break;
        }
      }
    }
    if (!spot) {
      if (kind !== 'mate') continue;
      spot = home;
    }
    out.push({ ...spot, angle, kind, label });
    taken.push(...markerBoxes({ ...spot, angle }));
  }
  return out;
}
