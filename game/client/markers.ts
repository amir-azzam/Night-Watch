// Where an off-screen marker sits: on the line from the middle of the screen to its target, at
// the edge of the window, pulled in far enough that it never lies over part of the HUD.
export interface Box { left: number; top: number; right: number; bottom: number }

const EDGE = 40; // from the window edge
const GAP = 22; // from the HUD, about half a marker

/** How far along (dx, dy) from (x, y) the line first enters the box, as a share of the line. */
function entry(x: number, y: number, dx: number, dy: number, box: Box) {
  const span = (from: number, along: number, low: number, high: number): [number, number] => {
    if (along === 0) return from > low && from < high ? [-Infinity, Infinity] : [Infinity, -Infinity];
    const a = (low - from) / along, b = (high - from) / along;
    return a < b ? [a, b] : [b, a];
  };
  const [x0, x1] = span(x, dx, box.left - GAP, box.right + GAP);
  const [y0, y1] = span(y, dy, box.top - GAP, box.bottom + GAP);
  const first = Math.max(x0, y0);
  return first < Math.min(x1, y1) && first > 0 ? first : Infinity;
}

/** `dx` and `dy` are the way to the target from the middle of a width by height screen. */
export function placeMarker(width: number, height: number, dx: number, dy: number, blocks: Box[]) {
  const x = width / 2, y = height / 2;
  let k = Math.min((x - EDGE) / Math.max(1e-6, Math.abs(dx)), (y - EDGE) / Math.max(1e-6, Math.abs(dy)));
  for (const box of blocks) k = Math.min(k, entry(x, y, dx, dy, box));
  return { x: x + dx * k, y: y + dy * k };
}
