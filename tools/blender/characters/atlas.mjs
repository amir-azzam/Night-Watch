// Run at the repository root with Node and ImageMagick 7: node tools/blender/characters/atlas.mjs [hero...]
// The top 720 rows hold the front and back drawings of a hero with the weapons taken out, so that a
// sleeve never carries a piece of a gun. The bottom 304 rows hold the weapons, turned upright.
import { execFile } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const W = 1056, FIGURE = 720, H = 1024;

// Outlines of everything a hero holds, in pixels of the cropped sheet. What was under them is
// copied from the other half of the body, then smoothed from the nearest cloth.
// `axis` is the middle of the front and of the back view. `pocket` is the size a closed patch of
// paper color must have, larger where the clothes shine white. `shift` is how many rows away the
// same cloth goes on, for what a gun or a tank hides on both halves of the front and of the back view.
const held = {
  pella: { axis: [292, 772], cut: [[[164, 0], [232, 0], [232, 140], [211, 150], [211, 712], [183, 712], [183, 150]],
    [[160, 200], [222, 200], [222, 290], [160, 290]], [[856, 0], [920, 0], [920, 140], [900, 708], [870, 708], [870, 290], [905, 205], [868, 205]]],
  gear: { staff: [[197, 420], 90, 575, 26, 0, 0], head: [[199, 98], 0, 66, 76, 590, 0] } },
  sivra: { shift: [122, 0], axis: [288, 741], cut: [[[138, 206], [326, 206], [348, 250], [345, 278], [322, 300], [170, 304], [150, 245]], [[866, 210], [962, 210], [962, 322], [872, 322]]],
    gear: { launcher: [[236, 226], 1, 192, 34, 0, 0], drum: [[222, 256], 0, 60, 54, 210, 0] } },
  brontel: { axis: [288, 797], cut: [[[341, 124], [484, 128], [484, 580], [366, 580], [346, 400]], [[84, 386], [172, 386], [160, 560], [100, 560]],
    [[578, 146], [668, 146], [692, 290], [690, 400], [668, 566], [578, 570]], [[912, 372], [990, 372], [992, 545], [930, 545]]],
  gear: { shield: [[413, 351], 90, 450, 140, 0, 0], ram: [[129, 490], 88, 130, 48, 470, 0] } },
  ombru: { pocket: 300, shift: [0, 358], axis: [302, 760], cut: [[[96, 76], [196, 76], [180, 258], [130, 200]], [[347, 0], [446, 0], [446, 212], [424, 212], [410, 150], [349, 132]],
    [[660, 60], [780, 44], [810, 100], [810, 304], [720, 312], [660, 316]], [[880, 96], [990, 96], [990, 200], [884, 200]]],
  gear: { tank: [[763, 190], 90, 236, 88, 0, 0], torch: [[141, 170], 72, 178, 76, 250, 0] } },
  kestil: { axis: [295, 767], cut: [[[144, 376], [194, 376], [190, 668], [144, 668]], [[860, 336], [906, 336], [952, 656], [930, 656]]],
    gear: { blade: [[169, 532], 94, 262, 34, 0, 0] } },
  dorrum: { axis: [309, 770], cut: [[[68, 84], [268, 66], [272, 106], [70, 126]], [[350, 60], [400, 56], [404, 8], [508, 8], [508, 138], [408, 138], [398, 106], [350, 106]],
    [[572, 6], [672, 6], [734, 66], [734, 98], [664, 100], [664, 128], [572, 124]], [[806, 76], [998, 100], [994, 136], [852, 122]]],
  gear: { beam: [[457, 75], 1, 92, 118, 0, 0], handle: [[240, 100], -4.5, 290, 30, 110, 0] } },
  veskir: { axis: [266, 800], cut: [[[360, 176], [432, 176], [432, 572], [354, 572], [354, 470], [366, 398]], [[642, 302], [714, 302], [714, 596], [642, 596]]],
    gear: { quiver: [[199, 402], 90, 116, 40, 0, 0], arrows: [[198, 322], 90, 64, 44, 130, 0] } },
  nacreth: { shift: [112, 0], axis: [303, 753], cut: [[[112, 48], [226, 48], [226, 90], [186, 300], [112, 296]], [[170, 218], [300, 204], [464, 214], [464, 290], [380, 302], [236, 302], [200, 334], [168, 304]], [[166, 322], [246, 322], [246, 424], [166, 424]],
    [[578, 216], [644, 216], [628, 300], [578, 298]], [[842, 222], [992, 230], [992, 340], [842, 344]]],
  gear: { cannon: [[380, 246], 4, 166, 84, 0, 0], drum: [[753, 212], 0, 192, 192, 190, 0] } },
  tullo: { pocket: 160, axis: [318, 755], cut: [[[124, 6], [212, 6], [194, 232], [192, 372], [156, 372], [150, 232]], [[848, 4], [952, 4], [912, 232], [886, 380], [842, 380]]],
    gear: { claw: [[168, 62], 0, 84, 100, 0, 0], shaft: [[172, 236], 90, 256, 26, 100, 0] } },
  torven: { shift: [-66, 0], axis: [253, 831], cut: [[[140, 186], [166, 178], [334, 232], [480, 345], [470, 370], [398, 340], [288, 288], [280, 330], [244, 328], [250, 290], [200, 304], [178, 280], [184, 246], [204, 236], [150, 238]],
    [[584, 394], [676, 302], [754, 258], [772, 282], [748, 318], [612, 420]]],
  gear: { rifle: [[311, 276], 24.5, 372, 100, 0, 0] } },
};

// Drawn sleeves: x, y and half width at the top and at the bottom. The first pair is the upper arm
// from the front and from the back, the second pair the forearm. A bent or hidden forearm takes the
// one from the other view.
const sleeves = {
  pella:[[358,170,20,374,278,19],[704,172,20,690,282,18],[375,278,15,387,400,17],[690,282,16,676,385,19]],
  sivra:[[382,165,22,410,245,22],[642,165,20,630,250,23],[630,245,22,628,336,19],[630,245,22,628,336,19]],
  brontel:[[150,165,28,130,282,27],[922,165,28,948,285,28],[130,275,27,128,362,24],[948,285,27,947,362,22]],
  ombru:[[398,160,22,430,268,27],[655,165,24,618,262,27],[430,262,27,440,335,24],[618,262,27,613,335,23]],
  kestil:[[368,148,19,388,235,21],[694,148,19,668,238,22],[388,232,21,400,312,19],[668,235,22,650,318,17]],
  dorrum:[[424,148,22,447,238,26],[664,148,22,640,240,26],[450,262,26,460,352,20],[637,262,25,626,352,20]],
  veskir:[[180,238,15,178,272,19],[893,250,15,888,274,18],[172,282,13,164,352,11],[904,282,12,911,350,11]],
  nacreth:[[392,150,20,418,222,24],[652,150,22,628,250,22],[632,245,24,627,326,21],[632,245,24,627,326,21]],
  tullo:[[386,165,20,408,272,22],[680,165,20,656,282,24],[416,295,16,419,336,14],[650,308,14,644,340,12]],
  torven:[[150,145,24,124,262,22],[928,150,24,958,262,24],[372,200,20,378,285,18],[936,205,22,958,282,22]],
};
// The wolf patch is on one arm only, and only the bow arm has a guard.
const leftSleeves = {
  torven: [[352,145,20,378,262,20],[738,150,22,706,262,24],...sleeves.torven.slice(2)],
  veskir: [sleeves.veskir[0],sleeves.veskir[1],[352,268,13,364,335,13],[714,285,15,712,345,14]],
};

const inside = (poly, x, y) => {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[j];
    if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) hit = !hit;
  }
  return hit;
};

function run(args, input) {
  return new Promise((resolve, reject) => {
    const child = execFile('magick', args, { encoding: 'buffer', maxBuffer: 2e7 }, (error, out) => error ? reject(error) : resolve(out));
    if (input) child.stdin.end(input);
  });
}

// Paper is what the border can reach, plus closed pockets of exactly the paper color. A white
// coat inside the outline stays part of the figure.
function findPaper(rgb, pocket) {
  const gap = new Uint16Array(W * FIGURE);
  for (let i = 0; i < gap.length; i++) gap[i] = Math.abs(rgb[i * 3] - 245) + Math.abs(rgb[i * 3 + 1] - 241) + Math.abs(rgb[i * 3 + 2] - 233);
  const paper = new Uint8Array(gap.length), seen = new Uint8Array(gap.length);
  function flood(start, limit) {
    const region = [start];
    seen[start] = 1;
    for (let n = 0; n < region.length; n++) {
      const i = region[n], x = i % W;
      for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W])
        if (j >= 0 && j < gap.length && !seen[j] && gap[j] < limit) { seen[j] = 1; region.push(j); }
    }
    return region;
  }
  for (const i of flood(0, 70)) paper[i] = 1;
  for (let i = 0; i < gap.length; i++) if (!seen[i] && gap[i] < 14) {
    const region = flood(i, 45);
    if (region.length > pocket) for (const j of region) paper[j] = 1;
  }
  return paper;
}

// Average the known pixels into a pyramid and read the holes back from the coarser levels.
function heal(rgb, known, w, h) {
  if (w < 2 || h < 2) return;
  const cw = Math.ceil(w / 2), ch = Math.ceil(h / 2);
  const small = new Float32Array(cw * ch * 3), have = new Float32Array(cw * ch);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, j = (y >> 1) * cw + (x >> 1);
    if (!known[i]) continue;
    have[j]++;
    for (let c = 0; c < 3; c++) small[j * 3 + c] += rgb[i * 3 + c];
  }
  for (let j = 0; j < have.length; j++) if (have[j]) {
    for (let c = 0; c < 3; c++) small[j * 3 + c] /= have[j];
    have[j] = 1;
  }
  heal(small, have, cw, ch);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (known[i]) continue;
    const u = Math.max(0, Math.min(cw - 1.001, x / 2 - .25)), v = Math.max(0, Math.min(ch - 1.001, y / 2 - .25));
    const a = Math.floor(u), b = Math.floor(v), s = u - a, t = v - b;
    const right = Math.min(cw - 1, a + 1), low = Math.min(ch - 1, b + 1);
    for (let c = 0; c < 3; c++) rgb[i * 3 + c] =
      (small[(b * cw + a) * 3 + c] * (1 - s) + small[(b * cw + right) * 3 + c] * s) * (1 - t) +
      (small[(low * cw + a) * 3 + c] * (1 - s) + small[(low * cw + right) * 3 + c] * s) * t;
  }
}

// Peel off the ink outline, which would otherwise smear over the turn of every sleeve.
function erode(known, w, h, by) {
  for (let pass = 0; pass < by; pass++) {
    const before = known.slice();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (x && !before[i - 1] || x < w - 1 && !before[i + 1] || y && !before[i - w] || y < h - 1 && !before[i + w]) known[i] = 0;
    }
  }
}

// Where each leg starts and ends on every 20th row, from the hips to the soles, so the leg of the
// model carries the whole drawn leg. Under a coat the first row that shows two legs is repeated.
const ROWS = Array.from({ length: 18 }, (_, i) => 360 + i * 20);
function legs(known, axis) {
  return axis.map((middle, view) => [-1, 1].map(side => {
    const found = ROWS.map(y => {
      let best = null, from = -1;
      for (let x = middle - 150; x <= middle + 150; x++) {
        const on = x < middle + 150 && known[Math.min(y, 700) * W + x];
        if (on && from < 0) from = x;
        if (on || from < 0) continue;
        const inner = side < 0 ? middle - x : from - middle;
        if (inner > -14 && inner < 76 && x - from > 24 && (!best || x - from > best[1] - best[0])) best = [from, x];
        from = -1;
      }
      return best;
    });
    const first = found.findIndex(Boolean);
    return found.map((row, i) => row ?? found.slice(0, i).reverse().find(Boolean) ?? found[first]);
  }));
}

// Follow each sleeve in nine steps, outward from its inner edge to where the drawing ends. Each step
// is the inner edge, the outer edge and the row.
function arms(known, [front, back], outlines) {
  return outlines.map(([x, y, w, x2, y2, w2]) => {
    const out = Math.sign(x - (x < W / 2 ? front : back));
    const rows = Array.from({ length: 9 }, (_, i) => {
      const k = i / 8, row = Math.round(y + (y2 - y) * k), half = w + (w2 - w) * k;
      let inner = Math.round(x + (x2 - x) * k - out * half);
      const on = px => known[row * W + px];
      for (let n = 0; n < half && !on(inner); n++) inner += out;
      let outer = inner;
      while (on(outer + out) && Math.abs(outer - inner) < half * 2.2) outer += out;
      return Math.abs(outer - inner) > half * .7 ? [inner, outer - out, row] : null;
    });
    const filled = rows.map((r, i) => r ?? [...rows.slice(i), ...rows.slice(0, i).reverse()].find(Boolean));
    return filled.map((r, i) => [0, 1].map(c => Math.round((filled[Math.max(0, i - 1)][c] + 2 * r[c] + filled[Math.min(8, i + 1)][c]) / 4)).concat(r[2]));
  });
}

async function build(hero) {
  const { axis, cut, gear, pocket = 40, shift = [0, 0] } = held[hero];
  const sheet = await run(['characters/maps/heroes/' + hero + '.png', '-crop', `${W}x${FIGURE}+0+84`, '+repage', '-depth', '8', 'rgb:-']);
  const paper = findPaper(sheet, pocket);
  const figure = new Float32Array(sheet);
  const known = new Uint8Array(W * FIGURE);
  for (let i = 0; i < known.length; i++) known[i] = paper[i] ? 0 : 1;
  const solid = known.slice();
  erode(known, W, FIGURE, 4);
  const whole = known.slice();
  const hole = new Uint8Array(known.length);
  for (const poly of cut) {
    const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]);
    for (let y = Math.max(0, Math.min(...ys)); y < Math.min(FIGURE, Math.max(...ys)); y++)
      for (let x = Math.max(0, Math.min(...xs)); x < Math.min(W, Math.max(...xs)); x++) if (inside(poly, x, y)) hole[y * W + x] = 1;
  }
  for (let i = 0; i < hole.length; i++) if (hole[i]) known[i] = 0;
  for (let y = 0; y < FIGURE; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, middle = axis[x < W / 2 ? 0 : 1], j = y * W + 2 * middle - x;
    if (!hole[i] || 2 * middle - x < 0 || 2 * middle - x >= W || hole[j] || !whole[j]) continue;
    for (let c = 0; c < 3; c++) figure[i * 3 + c] = sheet[j * 3 + c];
    known[i] = 1;
  }
  for (let y = 0; y < FIGURE; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, by = shift[x < W / 2 ? 0 : 1], j = i + by * W;
    if (!by || !hole[i] || known[i] || j < 0 || j >= hole.length || !whole[j] || hole[j]) continue;
    for (let c = 0; c < 3; c++) figure[i * 3 + c] = sheet[j * 3 + c];
    known[i] = 1;
  }
  const extent = { legs: legs(known, axis), arms: arms(known, axis, sleeves[hero]) };
  if (leftSleeves[hero]) extent.left = arms(known, axis, leftSleeves[hero]);
  heal(figure, known, W, FIGURE);
  const strip = new Float32Array(W * (H - FIGURE) * 3), printed = new Uint8Array(W * (H - FIGURE));
  for (const [[cx, cy], turn, w, h, left, top] of Object.values(gear)) {
    const patch = new Float32Array(w * h * 3), filled = new Uint8Array(w * h);
    const a = turn * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = x + .5 - w / 2, dy = y + .5 - h / 2;
      const sx = cx + dx * cos - dy * sin, sy = cy + dx * sin + dy * cos;
      const u = Math.floor(sx), v = Math.floor(sy), s = sx - u, t = sy - v;
      if (u < 0 || v < 0 || u >= W - 1 || v >= FIGURE - 1) continue;
      const i = v * W + u;
      if (!(solid[i] && solid[i + 1] && solid[i + W] && solid[i + W + 1])) continue;
      filled[y * w + x] = 1;
      for (let c = 0; c < 3; c++) patch[(y * w + x) * 3 + c] = (sheet[i * 3 + c] * (1 - s) + sheet[i * 3 + 3 + c] * s) * (1 - t)
        + (sheet[(i + W) * 3 + c] * (1 - s) + sheet[(i + W) * 3 + 3 + c] * s) * t;
    }
    erode(filled, w, h, 2);
    heal(patch, filled, w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const to = (y + top) * W + x + left, from = y * w + x;
      printed[to] = 1;
      for (let c = 0; c < 3; c++) strip[to * 3 + c] = patch[from * 3 + c];
    }
  }
  heal(strip, printed, W, H - FIGURE);
  const out = Buffer.alloc(W * H * 3);
  for (let i = 0; i < figure.length; i++) out[i] = figure[i];
  for (let i = 0; i < strip.length; i++) out[figure.length + i] = strip[i];
  await run(['-size', `${W}x${H}`, '-depth', '8', 'rgb:-', '-quality', '90', 'game/public/models/' + hero + '.webp'], out);
  return [hero, extent];
}

const wanted = process.argv.slice(2);
const all = readdirSync('characters/maps/heroes').filter(n => n.endsWith('.png')).map(n => n.slice(0, -4));
const table = 'game/client/three/characters/limbs.json';
const kept = wanted.length ? JSON.parse(readFileSync(table, 'utf8')) : {};
Object.assign(kept, Object.fromEntries(await Promise.all((wanted.length ? wanted : all).map(build))));
writeFileSync(table, '{\n' + Object.entries(kept).map(([hero, extent]) => JSON.stringify(hero) + ': ' + JSON.stringify(extent)).join(',\n') + '\n}\n');
