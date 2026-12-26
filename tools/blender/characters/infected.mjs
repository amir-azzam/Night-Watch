// From game/: node ../tools/blender/characters/infected.mjs [preview.png]
// Paints the clothes, skin and faces of the infected with the same ink lines and flat folds as the
// crew's drawings, and writes game/public/models/infected.webp. Everything is drawn here, nothing
// is imported. Eight outfits, one 512 pixel square each, four to a row.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const { chromium } = createRequire(resolve('package.json'))('playwright-core');

function paint() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 2048, height: 1024 });
  const g = canvas.getContext('2d');
  let seed = 7;
  const r = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const span = (a, b) => a + (b - a) * r();
  const INK = '#17110f';

  function area(x, y, w, h, draw) {
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); draw(w, h); g.restore();
  }
  function path(points, close) {
    g.beginPath();
    points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
    if (close) g.closePath();
  }
  const fill = (color, points, alpha = 1) => { g.globalAlpha = alpha; g.fillStyle = color; path(points, true); g.fill(); g.globalAlpha = 1; };
  const line = (points, width = 2, color = INK, alpha = 1) => {
    g.globalAlpha = alpha; g.strokeStyle = color; g.lineWidth = width; g.lineJoin = g.lineCap = 'round'; path(points); g.stroke(); g.globalAlpha = 1;
  };
  const box = (color, x, y, w, h, ink = 2) => { fill(color, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]); if (ink) line([[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]], ink); };
  const soft = (x, y, radius, color, alpha) => {
    const s = g.createRadialGradient(x, y, 0, x, y, radius);
    s.addColorStop(0, color); s.addColorStop(1, color + '00');
    g.globalAlpha = alpha; g.fillStyle = s; g.fillRect(x - radius, y - radius, radius * 2, radius * 2); g.globalAlpha = 1;
  };
  function grain(w, h, n, alpha) {
    for (let i = 0; i < n; i++) { g.fillStyle = r() > .5 ? `rgba(0,0,0,${alpha})` : `rgba(255,240,215,${alpha * .8})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 1.5); }
  }
  // The turn of a limb is darker than its middle, as on the crew.
  function round(w, h, alpha = .55) {
    const s = g.createLinearGradient(0, 0, w, 0);
    for (const [at, a] of [[0, 1], [.2, .3], [.42, 0], [.6, 0], [.82, .36], [1, 1]]) s.addColorStop(at, `rgba(20,14,14,${a * alpha})`);
    g.fillStyle = s; g.fillRect(0, 0, w, h);
  }
  function wedge(x, y, length, angle, width, color, alpha) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const at = (along, side) => [x + c * along - s * side, y + s * along + c * side];
    g.globalAlpha = alpha; g.fillStyle = color; g.beginPath();
    g.moveTo(...at(0, 0)); g.quadraticCurveTo(...at(length * .35, width), ...at(length, width * .15));
    g.quadraticCurveTo(...at(length * .5, -width * .25), ...at(0, 0)); g.fill(); g.globalAlpha = 1;
    return at;
  }
  function cloth(w, h, color, folds = 12, spread = .9) {
    g.fillStyle = color; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) soft(r() * w, r() * h, span(12, w * .4), r() > .45 ? '#140e0c' : '#f0dcc0', span(.05, .15));
    for (let i = 0; i < folds; i++) {
      const left = r() > .5, x = left ? span(-4, w * .4) : span(w * .6, w + 4), y = r() * h;
      const angle = Math.PI / 2 + (left ? -1 : 1) * span(.25, spread), length = span(h * .14, h * .42), width = span(4, 10);
      const at = wedge(x, y, length, angle, width, '#1c1413', .5);
      wedge(x + 3, y - 5, length * .8, angle, -width * .6, '#ffe9cc', .17);
      line([at(0, 0), at(length * .45, -width * .1), at(length, width * .15)], span(1, 2.2), INK, .75);
    }
    grain(w, h, w * h / 34, .09);
    round(w, h);
  }
  function skin(w, h, color = '#8b8b7a', veins = 5) {
    g.fillStyle = color; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 22; i++) soft(r() * w, r() * h, span(8, w * .36), ['#5b3b4c', '#c2ad96', '#6b7762', '#7d4a48'][i % 4], span(.12, .32));
    for (let i = 0; i < 9; i++) wedge(r() * w, r() * h, span(14, h * .24), Math.PI / 2 + span(-.5, .5), span(3, 8), '#33252a', .4);
    for (let i = 0; i < veins; i++) vein(r() * w, r() * h, Math.PI / 2 + span(-.8, .8), 1.7, '#5d2530');
    grain(w, h, w * h / 40, .08);
    round(w, h, .5);
  }
  function vein(x, y, angle, width, color, steps = 9) {
    if (width < .5) return;
    const points = [[x, y]];
    for (let i = 0; i < steps; i++) {
      angle += span(-.5, .5); x += Math.cos(angle) * 7; y += Math.sin(angle) * 7; points.push([x, y]);
      if (r() > .78) vein(x, y, angle + span(-1, 1), width * .62, color, steps - i);
    }
    line(points, width, color, .75);
  }
  // Skin around a bite: dark edge, wet red inside, threads running away from it.
  function bite(x, y, size) {
    for (let i = 0; i < 9; i++) vein(x, y, i * .7 + r(), 2.3, '#7a2027', 6 + size / 8);
    soft(x, y, size * 2, '#3d0f14', .75);
    const rim = Array.from({ length: 19 }, (_, i) => { const a = i / 19 * 6.283, d = size * span(.72, 1.18); return [x + Math.cos(a) * d, y + Math.sin(a) * d]; });
    fill('#2a0c10', rim); line([...rim, rim[0]], 2.5);
    fill('#8c2b2c', rim.map(([a, b]) => [x + (a - x) * .74, y + (b - y) * .74]));
    fill('#c4554c', rim.map(([a, b]) => [x + (a - x) * .4 - size * .1, y + (b - y) * .4 - size * .12]));
  }
  function blood(x, y, size, drips = 5) {
    const blob = Array.from({ length: 17 }, (_, i) => { const a = i / 17 * 6.283, d = size * span(.55, 1.15); return [x + Math.cos(a) * d, y + Math.sin(a) * d]; });
    fill('#48141a', blob, .86);
    for (let i = 0; i < drips; i++) { const dx = x + span(-size, size) * .8; line([[dx, y], [dx + span(-2, 2), y + size * span(.8, 2.2)]], span(2, 5), '#48141a', .85); }
    for (let i = 0; i < 9; i++) { g.fillStyle = '#48141acc'; g.beginPath(); g.arc(x + span(-2, 2) * size, y + span(-1.6, 1.8) * size, span(1, 3.4), 0, 7); g.fill(); }
    fill('#2b0b10', blob.map(([a, b]) => [x + (a - x) * .5, y + (b - y) * .5]), .7);
  }
  function mud(w, h, from = .72) {
    const s = g.createLinearGradient(0, h * from, 0, h);
    s.addColorStop(0, 'rgba(40,28,20,0)'); s.addColorStop(1, 'rgba(34,24,18,.85)'); g.fillStyle = s; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { g.fillStyle = 'rgba(38,27,20,.6)'; g.fillRect(r() * w, h * span(from, 1), span(2, 7), span(2, 5)); }
  }
  function stitch(points) {
    line(points, 4, '#2a0e12');
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1], [bx, by] = points[i], length = Math.hypot(bx - ax, by - ay), n = Math.round(length / 9);
      for (let j = 0; j < n; j++) { const k = j / n, x = ax + (bx - ax) * k, y = ay + (by - ay) * k, px = -(by - ay) / length * 7, py = (bx - ax) / length * 7; line([[x - px, y - py], [x + px, y + py]], 1.8, '#0f0b0b'); }
    }
  }
  function rag(w, h, y) {
    // Skin shows under a torn hem.
    const teeth = [[0, y]];
    for (let x = 0; x <= w; x += span(6, 13)) teeth.push([x, y + span(-9, 9)]);
    teeth.push([w, y]);
    return teeth;
  }

  function face(w, h, look) {
    skin(w, h, look.skin, 6);
    const c = w / 2;
    if (look.hair) { fill(look.hair, [[0, 0], [w, 0], [w, 36], [w - 9, 28], [c + 18, 17], [c, 24], [c - 16, 15], [10, 29], [0, 40]]); for (let i = 0; i < 16; i++) line([[span(4, w - 4), 0], [span(4, w - 4), span(12, 26)]], 1.6, INK, .55); }
    fill('#2c1d20', [[c - 30, 40], [c - 8, 45], [c - 7, 56], [c - 18, 60], [c - 29, 53]]);
    fill('#2c1d20', [[c + 30, 39], [c + 8, 45], [c + 7, 56], [c + 18, 60], [c + 29, 52]]);
    for (const s of [-1, 1]) {
      g.fillStyle = '#ffd6c4'; g.beginPath(); g.arc(c + s * 17, 50, 4.4, 0, 7); g.fill();
      g.fillStyle = '#ff4634'; g.beginPath(); g.arc(c + s * 17, 50, 3.1, 0, 7); g.fill();
      line([[c + s * 7, 43], [c + s * 20, 38], [c + s * 32, 41]], 3);
      wedge(c + s * 31, 58, 26, Math.PI / 2 + s * .5, s * 9, '#2b1c1e', .6);
      line([[c + s * 8, 66], [c + s * 17, 73]], 1.6, INK, .7);
    }
    line([[c - 4, 52], [c - 6, 63], [c, 66], [c + 6, 63]], 2.2);
    fill('#1d0a0c', [[c - 17, 73], [c - 6, 70], [c + 9, 71], [c + 18, 75], [c + 13, 86], [c, 89], [c - 13, 85]]);
    for (let i = 0; i < 7; i++) box('#c9bd9f', c - 13 + i * 3.9, 72.5 + Math.abs(i - 3) * .5, 3, 3.6, .7);
    for (let i = 0; i < 5; i++) box('#ac9d81', c - 9 + i * 3.9, 82, 3, 3, .7);
    for (let i = 0; i < 6; i++) { const x = c + span(-14, 14); line([[x, 80], [x + span(-2, 2), span(88, h)]], span(1.5, 4), '#561419', .9); }
    if (!look.hair) crown(w, 32);
    if (look.gash) stitch([[c + 11, 22], [c + 24, 44], [c + 27, 66]]);
  }
  // The camera looks down on them, so a bald crown needs as much on it as a face.
  function crown(w, low) {
    for (let i = 0; i < 9; i++) { const x = span(0, w), y = span(0, low); line([[x, y], [x + span(-9, 9), y + span(5, 14)], [x + span(-15, 15), y + span(14, 26)]], span(1, 2.2), i % 3 ? '#6e2a2c' : '#4b3532', .75); }
    for (let i = 0; i < 5; i++) { const x = span(4, w - 4), y = span(3, low - 4), r = span(2.5, 6); g.globalAlpha = .8; fill(i % 2 ? '#5b1c1f' : '#4d3a34', [[x - r, y], [x - r * .3, y - r * .8], [x + r, y - r * .2], [x + r * .5, y + r * .8], [x - r * .6, y + r * .7]]); g.globalAlpha = 1; }
    for (let i = 0; i < 22; i++) { const x = span(0, w), y = span(0, low * .8); line([[x, y], [x + span(-5, 5), y + span(9, 24)]], 1.5, '#2a201d', .6); }
    stitch([[span(4, 14), span(3, 9)], [w * .5, span(12, 20)], [w - span(4, 14), span(4, 12)]]);
  }
  function scalp(w, h, look) {
    skin(w, h, look.skin, 7);
    if (look.hair) { fill(look.hair, [[0, 0], [w, 0], [w, 66], [w - 13, 74], [c2(w), 66], [14, 77], [0, 68]]); for (let i = 0; i < 34; i++) line([[span(0, w), span(0, 20)], [span(0, w), span(38, 70)]], 1.4, i % 3 ? INK : '#5c4a40', .5); }
    else crown(w, 62);
    if (!look.hair) for (let i = 0; i < 4; i++) wedge(span(10, w - 10), span(6, 50), 30, span(.4, 2.6), 6, '#3a2a2c', .5);
  }
  const c2 = w => w / 2;

  // Where the parts go inside a square. infected.ts reads the same numbers.
  const looks = [
    { name: 'gown', skin: '#8f9080', hair: '#3b322c',
      torso(w, h, back) {
        cloth(w, h, '#93a8a2', 11);
        for (let y = 8; y < h; y += 15) for (let x = (y / 15 | 0) % 2 * 8 + 4; x < w; x += 16) { g.fillStyle = 'rgba(52,86,92,.55)'; g.fillRect(x, y, 3.4, 3.4); }
        if (back) { fill('#8f9080', [[w * .44, 0], [w * .56, 0], [w * .61, h], [w * .37, h]]); line([[w * .44, 0], [w * .37, h]], 3); line([[w * .56, 0], [w * .61, h]], 3); for (const y of [34, 104]) { line([[w * .42, y], [w * .5, y + 5], [w * .6, y]], 3, '#d5ddd4'); line([[w * .5, y + 5], [w * .46, y + 26]], 2, '#d5ddd4'); } for (let i = 0; i < 7; i++) line([[w * .47, 20 + i * 27], [w * .53, 24 + i * 27]], 4, '#54433f', .7); }
        else { fill('#8f9080', [[w * .33, 0], [w * .5, 30], [w * .67, 0]]); line([[w * .33, 0], [w * .5, 30], [w * .67, 0]], 5, '#6b8481'); blood(w * .7, h * .28, 26); bite(w * .83, h * .17, 20); box('#d5d6c6', w * .2, h * .3, 27, 17); line([[w * .22, h * .33], [w * .32, h * .33]], 2, '#44606a'); }
      },
      skirt(w, h) { cloth(w, h, '#93a8a2', 12, .5); for (let y = 8; y < h; y += 15) for (let x = (y / 15 | 0) % 2 * 8 + 4; x < w; x += 16) { g.fillStyle = 'rgba(52,86,92,.5)'; g.fillRect(x, y, 3.4, 3.4); } blood(w * .4, h * .5, 17, 7); mud(w, h, .6); },
      arm(w, h) { skin(w, h, '#8f9080'); cloth(w, h * .52, '#93a8a2', 5); line([[0, h * .52], [w, h * .52]], 4); },
      leg(w, h) { skin(w, h, '#8f9080', 8); mud(w, h, .8); fill('#6b8481', [[0, 0], [w, 0], [w, h * .3], [0, h * .3]]); } },
    { name: 'vest', skin: '#94897a', hair: null, gash: 1,
      torso(w, h, back) {
        cloth(w, h, '#c4662a', 9);
        for (const x of [w * .23, w * .7]) box('#cfc9a4', x, 0, 13, h, 2.4);
        for (const y of [h * .45, h * .68]) { box('#cfc9a4', 0, y, w, 17, 2.6); box('#e9e6cf', 0, y + 6, w, 4, 0); }
        if (back) { g.fillStyle = '#2b2421'; g.font = '900 26px sans-serif'; g.textAlign = 'center'; g.fillText('LINE 9', w / 2, h * .32); }
        else { fill('#46525d', [[w * .36, 0], [w * .5, 62], [w * .64, 0]]); line([[w * .36, 0], [w * .5, 62], [w * .64, 0]], 4); line([[w * .5, 62], [w * .5, h]], 4); box('#a4511f', w * .12, h * .24, 34, 26); blood(w * .27, h * .27, 21); bite(w * .16, h * .16, 19); }
        round(w, h, .4);
      },
      skirt(w, h) { cloth(w, h, '#4b4a48', 8); box('#29211d', 0, 6, w, 15, 2); box('#8f887a', w * .43, 5, 19, 17, 2); mud(w, h, .8); },
      arm(w, h) { cloth(w, h, '#4d5c6a', 10); line([[0, h * .9], [w, h * .9]], 5); },
      leg(w, h) { cloth(w, h, '#504c47', 17); box('#5d5850', w * .1, h * .22, 40, 44); line([[w * .1, h * .28], [w * .1 + 40, h * .28]], 3); fill('#94897a', [[w * .42, h * .55], [w * .7, h * .53], [w * .66, h * .63], [w * .45, h * .65]]); mud(w, h, .75); } },
    { name: 'coat', skin: '#8d8f86', hair: '#5a4a3c',
      torso(w, h, back) {
        cloth(w, h, '#75563d', 13);
        if (back) { line([[w * .5, 24], [w * .5, h]], 3); fill('#5e4531', [[0, 0], [w, 0], [w * .8, 30], [w * .2, 30]]); line([[0, 8], [w * .2, 30], [w * .8, 30], [w, 8]], 4); wedge(w * .3, h * .4, 60, 1.2, 14, '#1c1210', .85); }
        else { fill('#b5a88d', [[w * .35, 0], [w * .65, 0], [w * .56, h], [w * .42, h]]); for (let i = 0; i < 5; i++) wedge(w * .48, 24 + i * 40, 26, span(.6, 2.4), 6, '#33261f', .5); line([[w * .35, 0], [w * .42, h]], 4); line([[w * .65, 0], [w * .56, h]], 4); fill('#63472f', [[w * .35, 0], [w * .2, 26], [w * .28, 70], [w * .4, 96]]); line([[w * .35, 0], [w * .2, 26], [w * .28, 70], [w * .4, 96]], 3.4); fill('#63472f', [[w * .65, 0], [w * .8, 26], [w * .72, 70], [w * .59, 96]]); line([[w * .65, 0], [w * .8, 26], [w * .72, 70], [w * .59, 96]], 3.4); for (const y of [118, 156, 194]) { g.fillStyle = '#201611'; g.beginPath(); g.arc(w * .37, y, 5, 0, 7); g.fill(); } blood(w * .53, h * .44, 24, 7); bite(w * .84, h * .16, 19); }
      },
      skirt(w, h) { cloth(w, h, '#75563d', 11, .5); line([[w * .46, 0], [w * .36, h]], 4); line([[w * .54, 0], [w * .64, h]], 4); fill('#3e4c60', [[w * .47, 0], [w * .53, 0], [w * .63, h], [w * .37, h]]); mud(w, h, .55); },
      arm(w, h) { cloth(w, h, '#75563d', 11); line([[0, h * .88], [w, h * .88]], 4); wedge(w * .5, h * .35, 40, 1.4, 12, '#8d8f86', .9); },
      leg(w, h) { cloth(w, h, '#46566e', 17); line([[w * .9, 0], [w * .88, h]], 2.4, '#b08a4c', .6); fill('#8d8f86', [[w * .3, h * .43], [w * .65, h * .41], [w * .6, h * .48], [w * .32, h * .5]]); for (let i = 0; i < 9; i++) line([[w * .3 + i * 5, h * .42], [w * .3 + i * 5 + 3, h * .49]], 1.3, '#d7d3c4', .8); mud(w, h, .78); } },
    { name: 'jogger', skin: '#9a917f', hair: '#2a2320', gash: 1,
      torso(w, h, back) {
        cloth(w, h, '#2f6f78', 11);
        fill('#dcd8c6', [[0, 0], [15, 0], [22, h], [0, h]]); fill('#dcd8c6', [[w, 0], [w - 15, 0], [w - 22, h], [w, h]]); line([[15, 0], [22, h]], 3); line([[w - 15, 0], [w - 22, h]], 3);
        if (back) { box('#dcd8c6', w * .34, h * .24, 56, 44, 2.4); g.fillStyle = '#251d1b'; g.font = '900 38px sans-serif'; g.textAlign = 'center'; g.fillText('61', w / 2, h * .24 + 35); }
        else { fill('#9a917f', [[w * .3, 0], [w * .5, 42], [w * .7, 0]]); line([[w * .3, 0], [w * .5, 42], [w * .7, 0]], 4, '#1d4a51'); blood(w * .42, h * .58, 30, 8); fill('#9a917f', [[w * .55, h * .66], [w * .8, h * .6], [w * .74, h * .84], [w * .6, h * .8]]); line([[w * .55, h * .66], [w * .8, h * .6], [w * .74, h * .84], [w * .6, h * .8], [w * .55, h * .66]], 3); }
        round(w, h, .35);
      },
      skirt(w, h) { cloth(w, h, '#2a2c33', 8); line([[0, 12], [w, 12]], 3, '#dcd8c6'); },
      arm(w, h) { skin(w, h, '#9a917f', 9); },
      leg(w, h) { skin(w, h, '#9a917f', 9); for (let i = 0; i < 5; i++) vein(w * span(.3, .75), h * .2, Math.PI / 2, 4.4, '#a5332f', 26); cloth(w, h * .3, '#2a2c33', 6); fill('#2a2c33', rag(w, h, h * .3).concat([[w, h * .2], [0, h * .2]])); line(rag(w, h, h * .31), 3); mud(w, h, .85); } },
    { name: 'barefoot', skin: '#87907f', hair: null,
      torso(w, h, back) {
        cloth(w, h, '#b09a8c', 13);
        for (let x = 10; x < w; x += 19) line([[x, 0], [x + 3, h]], 3, '#7d6472', .55);
        if (!back) { fill('#87907f', [[w * .27, 0], [w * .44, 60], [w * .72, 0]]); line([[w * .27, 0], [w * .44, 60], [w * .72, 0]], 4); blood(w * .6, h * .5, 32, 9); fill('#87907f', [[w * .12, h * .52], [w * .34, h * .47], [w * .3, h * .74], [w * .16, h * .7]]); line([[w * .12, h * .52], [w * .34, h * .47], [w * .3, h * .74], [w * .16, h * .7], [w * .12, h * .52]], 3); for (let i = 0; i < 4; i++) line([[w * .15, h * (.55 + i * .04)], [w * .3, h * (.53 + i * .04)]], 2.6, '#4a3a3c', .8); }
        else { fill('#87907f', [[w * .45, 0], [w * .57, 0], [w * .66, h], [w * .36, h]]); line([[w * .45, 0], [w * .36, h]], 3); line([[w * .57, 0], [w * .66, h]], 3); for (let i = 0; i < 8; i++) line([[w * .48, 14 + i * 25], [w * .54, 18 + i * 25]], 4, '#4c3f40', .8); }
      },
      skirt(w, h) { cloth(w, h, '#b09a8c', 12, .5); for (let x = 10; x < w; x += 19) line([[x, 0], [x + 3, h]], 3, '#7d6472', .5); blood(w * .6, h * .3, 22, 9); mud(w, h, .5); },
      arm(w, h) { skin(w, h, '#87907f', 9); cloth(w, h * .3, '#b09a8c', 4); line([[0, h * .3], [w, h * .3]], 3.4); },
      leg(w, h) { skin(w, h, '#87907f', 9); for (let i = 0; i < 6; i++) vein(w * span(.25, .75), h * .12, Math.PI / 2, 4.6, '#a5332f', 30); mud(w, h, .82); } },
    { name: 'office', skin: '#94957f', hair: '#4b4038',
      torso(w, h, back) {
        cloth(w, h, '#cbc5b2', 14);
        if (back) { line([[w * .18, 0], [w * .5, 20], [w * .82, 0]], 4); line([[w * .3, 30], [w * .33, h]], 2, INK, .5); line([[w * .7, 30], [w * .67, h]], 2, INK, .5); blood(w * .65, h * .36, 25); }
        else { line([[w * .5, 28], [w * .5, h]], 2.6); fill('#aca692', [[w * .3, 0], [w * .5, 28], [w * .42, 46], [w * .24, 14]]); fill('#aca692', [[w * .7, 0], [w * .5, 28], [w * .58, 46], [w * .76, 14]]); line([[w * .3, 0], [w * .5, 28], [w * .42, 46], [w * .24, 14]], 3); line([[w * .7, 0], [w * .5, 28], [w * .58, 46], [w * .76, 14]], 3); fill('#3f4f7d', [[w * .46, 30], [w * .54, 30], [w * .56, 44], [w * .66, h * .7], [w * .57, h * .8], [w * .5, h * .68], [w * .45, 44]]); line([[w * .46, 30], [w * .54, 30], [w * .56, 44], [w * .66, h * .7], [w * .57, h * .8], [w * .5, h * .68], [w * .45, 44], [w * .46, 30]], 3); for (let i = 0; i < 5; i++) line([[w * .48 + i * 3, 56 + i * 20], [w * .56 + i * 3, 50 + i * 20]], 3, '#8d9cc4', .8); box('#b9b39f', w * .13, h * .28, 32, 34, 2.2); blood(w * .33, h * .55, 27, 9); blood(w * .5, 10, 26, 6); }
      },
      skirt(w, h) { cloth(w, h, '#3a3a44', 7); fill('#cbc5b2', rag(w, h, h * .4).concat([[w, 0], [0, 0]])); line(rag(w, h, h * .4), 2.6); },
      arm(w, h) { cloth(w, h, '#cbc5b2', 10); blood(w * .5, h * .74, 12, 4); line([[0, h * .93], [w, h * .93]], 5); },
      leg(w, h) { cloth(w, h, '#3a3a44', 15, .6); line([[w * .5, 0], [w * .5, h]], 2, '#6d6c78', .55); mud(w, h, .84); } },
    { name: 'overalls', skin: '#9c8f7e', hair: null,
      torso(w, h, back) {
        skin(w, h, '#a3917f', 12);
        for (const [x, lean] of [[w * .2, 10], [w * .66, -10]]) { fill('#48607c', [[x, 0], [x + 25, 0], [x + 25 + lean, h * .5], [x + lean, h * .5]]); line([[x, 0], [x + lean, h * .5]], 3.4); line([[x + 25, 0], [x + 25 + lean, h * .5]], 3.4); if (!back) box('#b69a55', x + lean * .6 + 4, h * .3, 17, 13, 2); }
        if (back) { cloth(w, h, '#48607c', 0); }
        fill('#48607c', rag(w, h, h * .56).concat([[w, h], [0, h]])); line(rag(w, h, h * .56), 4);
        for (let i = 0; i < 8; i++) wedge(span(6, w - 6), h * span(.6, .9), 34, span(.8, 2.3), 9, '#17202c', .55);
        round(w, h, .5);
      },
      skirt(w, h) { cloth(w, h, '#48607c', 9); line([[w * .5, 0], [w * .5, h]], 3); mud(w, h, .7); },
      arm(w, h) { skin(w, h, '#a3917f', 8); },
      leg(w, h) { cloth(w, h, '#48607c', 16); box('#3f546d', w * .22, h * .3, 60, 62, 2.6); stitch([[w * .24, h * .33], [w * .24, h * .5]]); mud(w, h, .7); } },
    { name: 'joined', skin: '#a08877', hair: null, gash: 1,
      torso(w, h, back) {
        skin(w, h, '#a08877', 16);
        for (let i = 0; i < 14; i++) wedge(r() * w, r() * h, span(30, 70), span(.7, 2.5), span(6, 13), '#4a2f33', .42);
        fill('#7f918d', [[0, h * .05], [w * .3, h * .16], [w * .42, h * .5], [w * .27, h * .82], [0, h]]); line([[0, h * .05], [w * .3, h * .16], [w * .42, h * .5], [w * .27, h * .82], [0, h]], 4);
        for (let i = 0; i < 8; i++) wedge(span(0, w * .28), h * span(.2, .8), 36, span(.7, 2.2), 8, '#25312f', .55);
        fill('#6d4038', rag(w, h, h * .78).concat([[w, h], [0, h]])); line(rag(w, h, h * .78), 4);
        for (let x = w * .4; x < w; x += 17) line([[x, h * .8], [x, h]], 5, '#3a2420', .6);
        stitch([[w * .3, h * .16], [w * .42, h * .5], [w * .27, h * .82]]); stitch([[w * .95, h * .12], [w * .6, h * .3], [w * .62, h * .74]]);
        if (!back) { bite(w * .62, h * .3, 21); blood(w * .5, h * .7, 26, 8); } else { stitch([[w * .5, 0], [w * .54, h * .6]]); bite(w * .4, h * .3, 24); }
      },
      skirt(w, h) { cloth(w, h, '#3f4350', 11); box('#231c19', 0, 8, w, 18, 2.4); stitch([[w * .3, h * .3], [w * .7, h * .9]]); },
      arm(w, h) { skin(w, h, '#a08877', 12); for (let i = 0; i < 6; i++) wedge(r() * w, r() * h, 40, span(1, 2.1), 9, '#42292e', .45); stitch([[0, h * .3], [w * .5, h * .36], [w, h * .3]]); },
      leg(w, h) { cloth(w, h, '#444857', 19); fill('#a08877', [[w * .2, h * .44], [w * .72, h * .4], [w * .66, h * .55], [w * .28, h * .58]]); line([[w * .2, h * .44], [w * .72, h * .4], [w * .66, h * .55], [w * .28, h * .58], [w * .2, h * .44]], 3); mud(w, h, .76); } },
  ];

  looks.forEach((look, i) => {
    g.save();
    g.translate(i % 4 * 512, (i >> 2) * 512);
    g.fillStyle = look.skin; g.fillRect(0, 0, 512, 512);
    area(0, 0, 176, 224, (w, h) => look.torso(w, h, false));
    area(176, 0, 176, 224, (w, h) => look.torso(w, h, true));
    area(352, 0, 80, 96, (w, h) => face(w, h, look));
    area(432, 0, 80, 96, (w, h) => scalp(w, h, look));
    area(352, 96, 80, 128, look.arm);
    area(432, 96, 80, 128, (w, h) => { if (['vest', 'coat', 'office'].includes(look.name)) { look.arm(w, h); fill(look.skin, rag(w, h, h * .62).concat([[w, h], [0, h]])); line(rag(w, h, h * .62), 3); } else skin(w, h, look.skin, 9); blood(w * .5, h * .95, 16, 0); });
    area(0, 224, 128, 288, look.leg);
    area(128, 224, 128, 288, look.leg);
    area(256, 224, 128, 144, look.skirt);
    area(384, 224, 128, 144, look.skirt);
    area(256, 368, 64, 64, (w, h) => { skin(w, h, look.skin, 5); blood(w * .5, h * .8, 18, 2); });
    area(320, 368, 64, 96, (w, h) => { if (look.name === 'gown' || look.name === 'barefoot') { skin(w, h, look.skin, 5); mud(w, h, .5); } else { cloth(w, h, look.name === 'jogger' ? '#a5a196' : '#2e2824', 4); for (let y = 12; y < 58; y += 9) line([[w * .32, y], [w * .68, y + 4]], 2.4, look.name === 'jogger' ? '#d35a3a' : '#7d7060'); line([[0, h * .84], [w, h * .84]], 5); } });
    area(384, 368, 128, 144, (w, h) => { skin(w, h, look.name === 'overalls' ? '#b08070' : '#a87a6c', 14); for (let k = 0; k < 9; k++) vein(w / 2, h / 2, k * .7, 3.2, '#8c2529', 14); });
    g.restore();
  });
  return canvas.toDataURL('image/png');
}

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const page = await browser.newPage();
const png = Buffer.from((await page.evaluate(paint)).split(',')[1], 'base64');
await browser.close();
if (process.argv[2]) writeFileSync(process.argv[2], png);
execFileSync('magick', ['png:-', '-quality', '90', 'public/models/infected.webp'], { input: png });
