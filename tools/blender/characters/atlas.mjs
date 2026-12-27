// Run at the repository root with Node and ImageMagick 7: node tools/blender/characters/atlas.mjs [hero...]
// The top 720 rows hold the front and back drawings of a hero with the weapons taken out, so that a
// sleeve never carries a piece of a gun. The bottom 304 rows hold the weapons, turned upright.
import { execFile } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const W = 1056, FIGURE = 720, H = 1024;
// The head model and the painted head share these measurements.
const sculpt = JSON.parse(readFileSync('game/client/three/characters/landmarks.json', 'utf8'));

// Outlines of everything a hero holds, in pixels of the cropped sheet. What was under them is
// copied from the other half of the body, then smoothed from the nearest cloth.
// `axis` is the middle of the front and of the back view. `pocket` is the size a closed patch of
// paper color must have, larger where the clothes shine white. `shift` is how many rows away the
// same cloth goes on, for what a gun or a tank hides on both halves of the front and of the back view.
const held = {
  pella: { axis: [292, 772], cut: [[[164, 0], [232, 0], [232, 140], [211, 150], [211, 712], [183, 712], [183, 150]],
    [[160, 200], [222, 200], [222, 290], [160, 290]], [[856, 0], [920, 0], [920, 140], [900, 708], [870, 708], [870, 290], [905, 205], [868, 205]]],
  gear: { staff: [[197, 420], 90, 575, 26, 0, 0], head: [[199, 98], 0, 66, 76, 590, 0] } },
  sivra: { shift: [122, 0], axis: [288, 741], cut: [[[138, 206], [326, 206], [348, 250], [345, 278], [322, 300], [170, 304], [150, 245]], [[866, 210], [962, 210], [962, 322], [872, 322]], [[596, 334], [650, 334], [650, 432], [596, 432]]],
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

// Where the drawn face has its eyes, brow, nose, mouth and chin, in pixels of the cropped sheet, and
// what is painted by hand. Colors are skin, hair, brow, lips. `art` is how much of the drawing stays.
const faces = {
  pella: { at: [280.5, 304.5, 92.9, 86.4, 105, 115.5, 131.7], art: .8, hair: 0x1d1613, brow: 0x17100d, lips: 0x8c4a38, lash: 1.1, slant: .34, curl: 'curls', mole: [-3.9, 9.6] },
  sivra: { at: [276.3, 301.5, 56, 48, 70, 82.5, 100], art: .8, hair: 0xb4b5b4, brow: 0x241a16, lips: 0x7a4236, lash: .9, slant: .2, thick: 0.46, curl: 'braids', age: .8 },
  brontel: { at: [277.6, 304.9, 68.9, 63.6, 80.6, 94, 106], art: .3, skin: 0xa0725a, hair: 0x8d8780, brow: 0x413a35, lips: 0x8a5546, lash: .5, slant: .4, thick: 0.62, curl: 'short', age: 1, stubble: .35 },
  ombru: { skin: 0x9a6c52, hair: 0x2a221e, brow: 0x2a1f1a, lips: 0x86503f, lash: .5, slant: .2, thick: 0.6, curl: 'short', age: .5, stubble: .6 },
  kestil: { at: [283.8, 309.3, 62, 56.4, 76.4, 85.8, 101.4], art: .8, hair: 0x7a3a20, brow: 0x4a2415, lips: 0xb0685a, lash: 1, slant: .42, curl: 'straight', freckles: .7 },
  dorrum: { at: [296, 323.8, 47, 41.4, 62.8, 72.4, 89], art: .75, hair: 0x9d9a94, brow: 0x55504b, lips: 0xa06a5a, lash: .4, slant: .5, thick: 0.6, curl: 'beard', age: 1.1 },
  veskir: { at: [256.4, 281, 52.3, 45.3, 64.8, 75.7, 92], art: .8, hair: 0x2a1f1a, brow: 0x1b1310, lips: 0x6a3f36, lash: 1, slant: .4, thick: 0.48, curl: 'braids' },
  nacreth: { at: [292, 317.8, 51.8, 45.3, 66.9, 75.7, 92], art: .8, hair: 0x18181d, brow: 0x1a1715, lips: 0xa65f50, lash: 1.05, slant: .36, curl: 'straight' },
  tullo: { at: [306.8, 333.6, 68, 62, 83, 92, 108], art: .8, hair: 0x9c4a26, brow: 0x5a2a17, lips: 0xb26a58, lash: 1.1, slant: .4, curl: 'straight', freckles: 1 },
  torven: { cloth: 0x232427 },
};
const rgbOf = hex => [hex >> 16, hex >> 8 & 255, hex & 255];
const ease = v => { const t = Math.max(0, Math.min(1, v)); return t * t * (3 - 2 * t); };
const blend = (a, b, k) => a + (b - a) * k;
const speck = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), s = ease(x - i), t = ease(y - j);
  return blend(blend(speck(i, j), speck(i + 1, j), s), blend(speck(i, j + 1), speck(i + 1, j + 1), s), t);
}
/** How near a point is to a line that swells from `thin` to `thick` and back: 1 on it, 0 off it. */
function stroke(x, y, path, thick, thin = thick * .4, soft = .12) {
  let best = 0;
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1], [bx, by] = path[i], dx = bx - ax, dy = by - ay;
    const k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    const along = (i - 1 + k) / (path.length - 1), wide = blend(thin, thick, Math.sin(Math.PI * along) ** .6);
    best = Math.max(best, 1 - ease((Math.hypot(x - ax - dx * k, y - ay - dy * k) - wide * .5) / soft));
  }
  return best;
}
const spot = (x, y, cx, cy, rx, ry, soft = .5) => 1 - ease((Math.hypot((x - cx) / rx, (y - cy) / ry) - 1 + soft) / (soft * 2 || 1e-6));

// One painted skin round the whole head, unrolled from the back of the skull. Across it runs the turn
// from the front, up it the height on the bare head. The drawing only knows the front of the face, so
// it is laid over the middle and fades out before the temples. Eyes are modelled and not painted.
function headWrap(hero, sheet) {
  const { width, height, pad } = sculpt.wrap, f = sculpt.heads[hero], look = faces[hero], out = new Float32Array(width * height * 3);
  const top = sculpt.rows[sculpt.rows.length - 1], bottom = sculpt.rows[0];
  const drawn = look.at && ((x, y) => {
    const [eyeR, eyeL, eye, brow, nose, mouth, chin] = look.at;
    const rows = [[-6, chin + (chin - mouth) * 1.2], [0, chin], [5, mouth], [7.3, nose], [11.9, eye], [13.9, brow], [24, brow - (nose - brow) * 1.55]];
    let i = 1;
    while (i < rows.length - 1 && rows[i][0] < y) i++;
    const v = blend(rows[i - 1][1], rows[i][1], (y - rows[i - 1][0]) / (rows[i][0] - rows[i - 1][0]));
    const u = (eyeR + eyeL) / 2 + x * (eyeL - eyeR) / 6.44, a = Math.floor(u), b = Math.floor(v), s = u - a, t = v - b;
    if (b < 0) return null;
    return [0, 1, 2].map(c => blend(blend(sheet[(b * W + a) * 3 + c], sheet[(b * W + a + 1) * 3 + c], s), blend(sheet[(b * W + W + a) * 3 + c], sheet[(b * W + W + a + 1) * 3 + c], s), t));
  });
  // The colour of the skin is what the drawing shows on the cheeks and the forehead.
  let skin = look.skin ? rgbOf(look.skin) : look.cloth ? rgbOf(look.cloth) : null;
  if (!skin) {
    const seen = [];
    for (const s of [-1, 1]) for (let x = 2.4; x < 4.4; x += .3) for (let y = 7.6; y < 9.6; y += .3) seen.push(drawn(s * x, y));
    seen.sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2]);
    skin = [0, 1, 2].map(c => seen.slice(seen.length >> 1).reduce((n, p) => n + p[c], 0) / (seen.length - (seen.length >> 1)));
  }
  const deep = skin.map((v, c) => v * [.62, .5, .46][c]), warm = [Math.min(255, skin[0] * 1.07), skin[1] * .82, skin[2] * .78], light = skin.map(v => Math.min(255, v * 1.12 + 6));
  const hair = rgbOf(look.hair ?? 0), brow = rgbOf(look.brow ?? 0), lips = rgbOf(look.lips ?? 0), age = look.age ?? 0;
  const lineAt = turn => {
    const t = f.hairline, a = Math.abs(turn);
    let i = 1;
    while (i < t.length - 1 && t[i][0] < a) i++;
    return blend(t[i - 1][1], t[i][1], Math.max(0, Math.min(1, (a - t[i - 1][0]) / (t[i][0] - t[i - 1][0]))));
  };
  /** Hair as light and dark strands: 1 is the plain colour. */
  const strands = (turn, h) => {
    const fine = noise(turn * .9, h * .7), broad = noise(turn * .21 + 9, h * .2);
    if (look.curl === 'curls') return .42 + 1.5 * ease(noise(turn * .22, h * 1.5) * noise(turn * .5 + 7, h * 2.9) * 2.1 - .1);
    if (look.curl === 'braids') {
      // Rows of plaits from the brow to the nape, with the scalp showing between them.
      const row = (turn * .135 + .5) % 1, at = Math.abs((row + 1) % 1 - .5) * 2, twist = Math.sin((h * 1.9 + at * 1.2) * Math.PI);
      return .5 + .55 * ease((1 - at) / .55) + .22 * twist + .2 * (fine - .5);
    }
    if (look.curl === 'short') return .75 + .45 * noise(turn * 1.6, h * 3.4);
    return .62 + .42 * fine + .34 * broad;
  };
  const bearded = (turn, h) => {
    if (look.curl !== 'beard') return 0;
    const a = Math.abs(turn), high = a < 17 ? 3.9 : a < 34 ? blend(3.9, 7.6, (a - 17) / 17) : blend(7.6, 10, (a - 34) / 44);
    return ease((high - h + noise(turn * .8, h) * .8) / .9) * ease((98 - a) / 9) * ease((h + 5) / 2);
  };
  const [open, tilt, size] = f.eyes, [, , , full] = f.lips, broad = f.nose[1];
  const arch = k => Math.max(0, 1 - Math.abs(k) ** 2.3);
  for (let py = 0; py < height; py++) for (let px = 0; px < width; px++) {
    // The edge repeats the last row and the other side of the seam, for the coarser levels of detail.
    const turn = ((px + .5 - pad) / (width - 2 * pad) * 360 + 360) % 360 - 180;
    const h = Math.max(bottom, Math.min(top, top - (py + .5 - pad) / (height - 2 * pad) * (top - bottom)));
    const a = Math.abs(turn), side = Math.sign(turn) || 1, front = a < 88, x = front ? 7.1 * Math.sin(turn * Math.PI / 180) : side * 7.1, X = Math.abs(x);
    let c = [...skin];
    const paint = (color, k) => { if (k > 0) c = c.map((v, i) => blend(v, color[i], Math.min(1, k))); };
    const dim = k => { c = c.map(v => v * k); };
    if (look.cloth) {
      // A knitted balaclava, stretched over nose and jaw, with a fold where it meets the collar.
      const rib = .5 + .5 * Math.sin(turn * 1.9 + Math.sin(h * .8) * .6), pull = noise(turn * .06 + 3, h * .8);
      dim(.8 + .16 * rib + .32 * pull * ease((8 - h) / 5));
      if (front) { paint([58, 60, 64], .5 * stroke(x, h, [[-3.6, 7.4], [0, 8.6], [3.6, 7.4]], .3, .1, .4)); paint([12, 12, 13], .6 * stroke(x, h, [[-2.6, 4.6], [0, 5.1], [2.6, 4.6]], .22, .1, .4)); }
      paint([10, 10, 11], .5 * ease((-1 - h) / 4) * (.4 + .6 * noise(turn * .05, h * 1.6)));
      out.set(c, (py * width + px) * 3);
      continue;
    }
    dim(.95 + .1 * noise(turn * .32, h * 1.9) + .05 * (noise(turn * 1.3, h * 6) - .5));
    if (front) {
      const kept = look.art && drawn(x, h);
      if (kept) paint(kept, look.art * ease((56 - a) / 21) * ease((15.4 - h) / 1.6) * ease((h - .1) / .9) * ease((1.9 + h * .74 - X) / 1.1)
        * (1 - Math.max(...[-1, 1].map(s => spot(x, h, s * 3.22, 11.85, 2.3, 1.25, .35)))));
      // Blood in the cheeks, the nose and the lips. Bone catches the light.
      paint(warm, .3 * spot(X, h, 4.4, 8.7, 2.2, 1.7, .9) + .34 * spot(x, h, 0, 8.3, 1.2, .9, .8));
      paint(light, .22 * spot(X, h, 5, 10.2, 1.5, .8, .9) + .26 * spot(x, h, 0, 9.7, .36, 1.8, .9) + .16 * spot(x, h, 0, 16.2, 3.2, 1.3, .9) + .15 * spot(x, h, 0, 1.4, 1, .8, .9));
      paint(deep, .4 * spot(X, h, 3.3, 11.9, 2.5, 1.5, .8) + .22 * spot(X, h, 1.3, 11.4, .5, 1.4, .8) + .26 * spot(X, h, 5.2, 6, 1.5, 2, 1) + .4 * spot(x, h, 0, 3.05, 1.3, .3, .8));
      paint(deep, .5 * stroke(X, h, [[1.6, 8.1], [1.95, 7.5], [1.75, 7.2]], .2, .1, .16));
      if (age) {
        for (const [y, w] of [[15.2, .7], [16, .9], [16.8, .7]]) paint(deep, .34 * age * stroke(x, h, [[-3.4 * w, y - .2], [-1.4, y + .12], [0, y - .05], [1.4, y + .14], [3.4 * w, y - .2]], .14, .06, .16));
        paint(deep, .55 * age * stroke(X, h, [[1.9, 7.7], [2.8, 6.4], [3.2, 4.6]], .24, .08, .2) + .4 * age * stroke(X, h, [[1.7, 10.6], [2.8, 10], [4.2, 10.3]], .16, .06, .18));
        for (const n of [-1, 0, 1]) paint(deep, .4 * age * stroke(X, h, [[5, 11.9 + n * .25], [6, 11.9 + n * .75]], .12, .04, .12));
        paint(deep, .5 * age * stroke(X, h, [[.45, 12.9], [.55, 14.3]], .16, .06, .14));
      }
      if (look.freckles) for (let gx = -1; gx <= 1; gx++) for (let gy = -1; gy <= 1; gy++) {
        const i = Math.floor(x / .55) + gx, j = Math.floor(h / .5) + gy, cx = (i + speck(i, j)) * .55, cy = (j + speck(j, i + 9)) * .5;
        paint(deep, look.freckles * .5 * spot(x, h, cx, cy, .13, .12, .5) * (speck(i + 3, j) > .35) * spot(X, h, 2.6, 9, 3.2, 2, .7));
      }
      if (look.stubble) paint(brow, look.stubble * .42 * (.5 + noise(turn * 2, h * 7)) * Math.max(ease((4.6 - h + X * .55) / 1.6) * ease((h + 2) / 1.5), spot(x, h, 0, 6.6, 2.4, .6, .8)));
      if (look.mole) paint([30, 18, 14], spot(x, h, ...look.mole, .17, .15, .5));
      // Brows: short strokes that follow one curve, the inner end lower on a harder face.
      for (const s of [-1, 1]) {
        const slant = look.slant, curve = [[1.25, 13.35 - slant * .4], [2.3, 13.75 + slant * .1], [3.8, 14.25 + slant * .5], [5.1, 13.75 + slant * .4]].map(([u, v]) => [u * s, v]);
        paint(brow, .92 * stroke(x, h + .16 * (noise(x * 5, h * 2) - .5), curve, (look.thick ?? .4) + .2 * age, .2, .2));
        // Shadow, lash line and crease of the lids. They sit where the lids of the model end.
        const half = 1.5 * size, lid = Array.from({ length: 9 }, (_, i) => { const k = i / 4 - 1; return [s * 3.22 + k * half, 11.86 + .58 * open * arch(k) + tilt * k * s * half * .7]; });
        const under = Array.from({ length: 9 }, (_, i) => { const k = i / 4 - 1; return [s * 3.22 + k * half, 11.86 - .46 * open * arch(k) + tilt * k * s * half * .7]; });
        const outer = s > 0 ? lid[8] : lid[0], wing = [outer, [outer[0] + s * .5 * look.lash, outer[1] + .3 * look.lash]];
        paint([26, 15, 12], .92 * stroke(x, h, lid, .2 + .1 * look.lash, .16, .1));
        paint([26, 15, 12], .85 * stroke(x, h, wing, .2 * look.lash, .1, .1) * (look.lash > .8));
        paint(deep.map(v => v * .7), .6 * stroke(x, h, under, .14, .1, .12) + .6 * stroke(x, h, lid.map(([u, v]) => [u, v + .46]), .13, .06, .12));
        // Inside the lids only a dark line shows round the eye.
        const k = (x - s * 3.22) / half, dy = h - 11.86 - tilt * k * s * half * .7;
        if (Math.abs(k) < 1 && dy < .56 * open * arch(k) && dy > -.44 * open * arch(k)) paint([40, 20, 18], .95);
      }
      paint(deep.map(v => v * .45), .95 * spot(X, h, .95 * broad, 7.72, .42 * broad, .26, .3));
      // Lips follow the loops of the mouth. A groove above, a shadow below.
      const k = x / 2.5, smile = f.smile * Math.abs(k) ** 1.6;
      if (Math.abs(k) < 1) {
        const bow = 5.05 + f.lips[1] * (.86 - .22 * Math.max(0, 1 - Math.abs(k) / .16) - .84 * Math.abs(k) ** 1.8) + smile, low = 4.95 - f.lips[2] * (1 - Math.abs(k) ** 2.2) + smile;
        const on = ease((bow - h) / .16 + .5) * ease((h - low) / .16 + .5), upper = h > 5 + smile;
        paint(upper ? lips.map(v => v * .8) : lips, .88 * on);
        paint(lips.map(v => Math.min(255, v * 1.3 + 24)), .4 * on * spot(X, h, .7, 4.4 + smile, .8, .24, .8) * (full + .3));
        paint([38, 16, 14], .9 * stroke(x, h, [[-2.4, 5 + f.smile], [-1.2, 5.02 + f.smile * .3], [0, 4.96], [1.2, 5.02 + f.smile * .3], [2.4, 5 + f.smile]], .16, .1, .1));
      }
    }
    // Ears are red inside. The neck lies in the shadow of the jaw.
    paint(warm, .45 * spot(a, h, 92, 10.4, 17, 2.7, .6));
    paint(deep, .3 * spot(a, h, 90, 10.3, 7, 1.3, .7));
    paint(deep, .34 * ease((1 - h) / 3) * ease((140 - a) / 110) + .12 * ease((2 - h) / 6));
    const line = lineAt(turn), edge = ease((h - line + (noise(turn * .9, h * .4) - .5) * 1.7) / 1.1 + .35), ear = spot(a, h, 93, 10.4, 19, 2.9, .3) * (hero !== 'nacreth');
    const coat = Math.max(edge * (1 - ear), bearded(turn, h));
    if (coat > 0) { const tone = strands(turn, h); paint(hair.map(v => Math.min(255, v * tone)), coat * .97); }
    out.set(c, (py * width + px) * 3);
  }
  return { out, skin: skin.map(Math.round) };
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
  const free = sculpt.wrap;
  for (const [, , w, h, left, top] of Object.values(gear))
    if (left + w > free.x && top + h > free.y - FIGURE) throw new Error(hero + ': a weapon lies on the painted head');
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
  const { out: head, skin } = headWrap(hero, sheet);
  for (let y = 0; y < free.height; y++) for (let x = 0; x < free.width; x++) for (let c = 0; c < 3; c++)
    strip[((y + free.y - FIGURE) * W + x + free.x) * 3 + c] = head[(y * free.width + x) * 3 + c];
  console.log(hero.padEnd(8), 'skin #' + skin.map(v => v.toString(16).padStart(2, '0')).join(''));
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
