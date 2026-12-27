// From game/: node ../tools/blender/characters/infected.mjs [preview.png]
// Paints weathered clothes, bruised corpse skin, and gaunt faces of the infected using soft
// painterly grime, fabric weave, and realistic shading (no heavy cartoon outlines or stitches),
// and writes game/public/models/infected.webp. Eight outfits, one 512 px square each, four to a row.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const { chromium } = createRequire(resolve('package.json'))('playwright-core');

// One padded head per outfit. infected.ts reads the same patch.
const wrap = { x: 352, y: 0, width: 160, height: 96, pad: 4 };
const sculpt = JSON.parse(readFileSync('client/three/characters/landmarks.json', 'utf8'));

function paint({ sculpt, wrap }) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 2048, height: 1024 });
  const g = canvas.getContext('2d');
  let seed = 7;
  const r = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const span = (a, b) => a + (b - a) * r();

  function area(x, y, w, h, draw) {
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    g.translate(x, y);
    draw(w, h);
    g.restore();
  }
  function path(points, close) {
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    if (close) g.closePath();
  }
  const fill = (color, points, alpha = 1) => {
    g.globalAlpha = alpha;
    g.fillStyle = color;
    path(points, true);
    g.fill();
    g.globalAlpha = 1;
  };
  const stroke = (points, width = 1.5, color = '#241c1a', alpha = 0.35) => {
    g.globalAlpha = alpha;
    g.strokeStyle = color;
    g.lineWidth = width;
    g.lineJoin = g.lineCap = 'round';
    path(points);
    g.stroke();
    g.globalAlpha = 1;
  };
  const soft = (x, y, radius, color, alpha) => {
    if (radius <= 0.5) return;
    const s = g.createRadialGradient(x, y, 0, x, y, radius);
    s.addColorStop(0, color);
    s.addColorStop(1, color + '00');
    g.globalAlpha = alpha;
    g.fillStyle = s;
    g.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    g.globalAlpha = 1;
  };
  const softBox = (color, x, y, w, h, edgeAlpha = 0.32) => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
    // Subtle recessed stitch/edge shadow without cartoon outline
    stroke([[x, y + h], [x, y], [x + w, y]], 1.4, '#efe2cc', edgeAlpha * 0.25);
    stroke([[x + w, y], [x + w, y + h], [x, y + h]], 1.8, '#1a1412', edgeAlpha);
  };
  function grain(w, h, n, alpha) {
    for (let i = 0; i < n; i++) {
      g.fillStyle = r() > 0.5 ? `rgba(14,10,8,${alpha})` : `rgba(235,222,202,${alpha * 0.65})`;
      g.fillRect(r() * w, r() * h, 1 + r() * 1.8, 1 + r() * 1.4);
    }
  }
  // Subtle woven fabric texture so cloth reads as tactile matte textile under directional lighting.
  function weave(w, h, step = 3, alpha = 0.045) {
    g.fillStyle = `rgba(18,14,12,${alpha})`;
    for (let y = 0; y < h; y += step) g.fillRect(0, y, w, 1);
    g.fillStyle = `rgba(230,220,205,${alpha * 0.55})`;
    for (let x = 0; x < w; x += step + 1) g.fillRect(x, 0, 1, h);
  }
  // Soft cylindrical limb shading around the turn of each piece.
  function round(w, h, alpha = 0.5) {
    const s = g.createLinearGradient(0, 0, w, 0);
    for (const [at, a] of [[0, 1], [0.18, 0.32], [0.4, 0], [0.62, 0], [0.84, 0.34], [1, 1]]) {
      s.addColorStop(at, `rgba(18,13,12,${a * alpha})`);
    }
    g.fillStyle = s;
    g.fillRect(0, 0, w, h);
  }
  // Soft painterly drapery crease using feathered shadow + subtle highlight (no hard ink stroke).
  function crease(x, y, length, angle, width, darkAlpha = 0.28, lightAlpha = 0.09) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const at = (along, side) => [x + c * along - s * side, y + s * along + c * side];
    for (const [scale, a] of [[1.6, darkAlpha * 0.45], [0.9, darkAlpha * 0.75]]) {
      g.globalAlpha = a;
      g.fillStyle = '#181210';
      g.beginPath();
      g.moveTo(...at(0, 0));
      g.quadraticCurveTo(...at(length * 0.38, width * scale), ...at(length, width * 0.1));
      g.quadraticCurveTo(...at(length * 0.52, -width * 0.25 * scale), ...at(0, 0));
      g.fill();
    }
    g.globalAlpha = lightAlpha;
    g.fillStyle = '#e8dcc6';
    g.beginPath();
    g.moveTo(...at(length * 0.08, -width * 0.2));
    g.quadraticCurveTo(...at(length * 0.42, -width * 0.9), ...at(length * 0.88, -width * 0.15));
    g.quadraticCurveTo(...at(length * 0.45, -width * 0.15), ...at(length * 0.08, -width * 0.2));
    g.fill();
    g.globalAlpha = 1;
  }
  function cloth(w, h, color, folds = 10, spread = 0.85) {
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
    // Broad organic wear, dampness, and dirt blotches
    for (let i = 0; i < 32; i++) {
      const c = ['#1a1410', '#2b221a', '#807664', '#4a3d32'][i % 4];
      soft(r() * w, r() * h, span(14, w * 0.45), c, span(0.06, 0.18));
    }
    weave(w, h, 3, 0.05);
    for (let i = 0; i < folds; i++) {
      const left = r() > 0.5;
      const x = left ? span(-4, w * 0.42) : span(w * 0.58, w + 4);
      const y = r() * h;
      const angle = Math.PI / 2 + (left ? -1 : 1) * span(0.2, spread);
      const length = span(h * 0.16, h * 0.44);
      const width = span(4, 10);
      crease(x, y, length, angle, width, 0.26, 0.08);
    }
    grain(w, h, (w * h) / 26, 0.075);
    round(w, h, 0.48);
  }
  // Fine subsurface capillaries — delicate, organic, low-alpha (never thick cartoon scribbles).
  function vein(x, y, angle, width, color, steps = 8, alpha = 0.34) {
    if (width < 0.35 || steps <= 0) return;
    const points = [[x, y]];
    for (let i = 0; i < steps; i++) {
      angle += span(-0.48, 0.48);
      x += Math.cos(angle) * 6.5;
      y += Math.sin(angle) * 6.5;
      points.push([x, y]);
      if (r() > 0.76) vein(x, y, angle + span(-0.9, 0.9), width * 0.62, color, steps - i - 1, alpha * 0.85);
    }
    stroke(points, width, color, alpha);
  }
  function skin(w, h, color = '#848375', veins = 5) {
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
    // Layered corpse bruising, livor mortis, and mottled pallor
    for (let i = 0; i < 30; i++) {
      const c = ['#4a2e38', '#9e9280', '#616858', '#5e2e2e', '#3d332d'][i % 5];
      soft(r() * w, r() * h, span(10, w * 0.38), c, span(0.1, 0.28));
    }
    // Soft anatomical muscle / tendon shadow contours
    for (let i = 0; i < 8; i++) {
      crease(r() * w, r() * h, span(14, h * 0.26), Math.PI / 2 + span(-0.45, 0.45), span(3, 7), 0.2, 0.05);
    }
    for (let i = 0; i < veins; i++) {
      vein(r() * w, r() * h, Math.PI / 2 + span(-0.8, 0.8), span(0.9, 1.4), '#4c2228', 8, 0.32);
    }
    grain(w, h, (w * h) / 28, 0.07);
    round(w, h, 0.46);
  }
  // Organic dark bruised tissue fusion seam (replaces Frankenstein stitches on brutes/wounds).
  function bruiseSeam(points, width = 10) {
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1], [bx, by] = points[i];
      const steps = Math.max(4, Math.round(Math.hypot(bx - ax, by - ay) / 5));
      for (let j = 0; j <= steps; j++) {
        const k = j / steps;
        const x = ax + (bx - ax) * k + span(-2, 2);
        const y = ay + (by - ay) * k + span(-2, 2);
        soft(x, y, width * 1.45, '#462228', 0.26);
        soft(x, y, width * 0.72, '#2d0f13', 0.32);
        if (r() > 0.65) vein(x, y, span(0, 6.28), 1.0, '#5a2026', 4, 0.3);
      }
    }
    stroke(points, width * 0.28, '#260b0f', 0.55);
  }
  // Ragged bruised bite wound — layered dark tissue and wet red-brown center, no cartoon outline.
  function bite(x, y, size) {
    soft(x, y, size * 2.4, '#3a1b20', 0.55);
    for (let i = 0; i < 8; i++) vein(x, y, i * 0.78 + r(), 1.5, '#591c22', 6 + Math.floor(size / 9), 0.42);
    soft(x, y, size * 1.45, '#2b0b0f', 0.72);
    const rim = Array.from({ length: 19 }, (_, i) => {
      const a = (i / 19) * 6.283, d = size * span(0.68, 1.16);
      return [x + Math.cos(a) * d, y + Math.sin(a) * d];
    });
    fill('#330e13', rim, 0.85);
    fill('#6b1f22', rim.map(([a, b]) => [x + (a - x) * 0.72, y + (b - y) * 0.72]), 0.85);
    soft(x - size * 0.08, y - size * 0.08, size * 0.55, '#9b3d38', 0.65);
  }
  function blood(x, y, size, drips = 5) {
    soft(x, y, size * 1.5, '#3b1216', 0.52);
    const blob = Array.from({ length: 17 }, (_, i) => {
      const a = (i / 17) * 6.283, d = size * span(0.55, 1.15);
      return [x + Math.cos(a) * d, y + Math.sin(a) * d];
    });
    fill('#401216', blob, 0.72);
    for (let i = 0; i < drips; i++) {
      const dx = x + span(-size, size) * 0.75;
      stroke([[dx, y], [dx + span(-2, 2), y + size * span(0.7, 2.1)]], span(1.4, 3.6), '#3b1014', 0.62);
    }
    for (let i = 0; i < 8; i++) {
      soft(x + span(-1.8, 1.8) * size, y + span(-1.4, 1.6) * size, span(1.5, 4.2), '#3e1116', 0.55);
    }
    soft(x, y, size * 0.55, '#24090c', 0.65);
  }
  function mud(w, h, from = 0.72) {
    const s = g.createLinearGradient(0, h * from, 0, h);
    s.addColorStop(0, 'rgba(38,28,21,0)');
    s.addColorStop(1, 'rgba(30,22,17,0.82)');
    g.fillStyle = s;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 45; i++) {
      soft(r() * w, h * span(from, 1), span(3, 10), '#2b2018', span(0.2, 0.45));
    }
  }
  function rag(w, h, y) {
    const teeth = [[0, y]];
    for (let x = 0; x <= w; x += span(5, 11)) teeth.push([x, y + span(-7, 7)]);
    teeth.push([w, y]);
    return teeth;
  }
  // Soft torn-cloth edge: subtle cast shadow + frayed lighter thread edge (no thick black outline).
  function ragEdge(teeth) {
    stroke(teeth.map(([x, y]) => [x, y + 1.5]), 2.4, '#1b1412', 0.45);
    stroke(teeth, 1.0, '#bdb29c', 0.22);
  }

  const ease = v => { const t = Math.max(0, Math.min(1, v)); return t * t * (3 - 2 * t); };
  const mix = (a, b, k) => a + (b - a) * k;
  const speck = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
  const noise = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), s = ease(x - i), t = ease(y - j);
    return mix(mix(speck(i, j), speck(i + 1, j), s), mix(speck(i, j + 1), speck(i + 1, j + 1), s), t);
  };
  const near = (x, y, cx, cy, rx, ry, soft = 0.5) => 1 - ease((Math.hypot((x - cx) / rx, (y - cy) / ry) - 1 + soft) / (soft * 2));
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  // The whole head, unrolled from the back of the skull: across it the turn from the front, up it the
  // height on the bare head, as in landmarks.json. The outer pixels repeat their neighbours.
  function headWrap(look, index) {
    const { width, height, pad } = wrap, f = sculpt.heads[look.name], image = g.createImageData(width, height);
    const top = sculpt.rows[sculpt.rows.length - 1], bottom = sculpt.rows[0], base = rgb(look.skin), hair = look.hair && rgb(look.hair);
    const lineAt = turn => {
      const t = f.hairline, a = Math.abs(turn);
      let i = 1;
      while (i < t.length - 1 && t[i][0] < a) i++;
      return mix(t[i - 1][1], t[i][1], Math.max(0, Math.min(1, (a - t[i - 1][0]) / (t[i][0] - t[i - 1][0]))));
    };
    for (let py = 0; py < height; py++) for (let px = 0; px < width; px++) {
      const turn = ((px + 0.5 - pad) / (width - 2 * pad) * 360 + 360) % 360 - 180;
      const h = Math.max(bottom, Math.min(top, top - (py + 0.5 - pad) / (height - 2 * pad) * (top - bottom)));
      const a = Math.abs(turn), side = Math.sign(turn) || 1, front = a < 88, x = front ? 7.1 * Math.sin(turn * Math.PI / 180) : side * 7.1, X = Math.abs(x);
      const u = turn * 0.12 + index * 17, v = h + index * 9;
      let c = [...base];
      const paint = (color, k) => { if (k > 0) c = c.map((n, i) => mix(n, color[i], Math.min(1, k))); };
      // Blood has settled in blotches, and dark vessels run through what is left.
      paint([88, 62, 66], 0.5 * ease(noise(u * 0.55, v * 0.4) * 1.9 - 0.75));
      paint([176, 166, 138], 0.4 * ease(noise(u * 0.7 + 5, v * 0.5 + 3) * 2 - 0.95));
      paint([86, 92, 70], 0.32 * ease(noise(u * 0.4 + 9, v * 0.3 + 7) * 2 - 0.9));
      const vessel = 1 - Math.abs(noise(u * 0.62 + noise(u, v) * 1.4, v * 0.55 + 2) * 2 - 1);
      paint(look.name === 'office' && h < 7 ? [104, 116, 44] : [78, 34, 44], 0.42 * ease((vessel - 0.86) / 0.12));
      if (front) {
        paint([188, 176, 150], 0.3 * near(X, h, 5.2, 10, 1.5, 0.9, 0.8) + 0.26 * near(x, h, 0, 10, 0.5, 1.8, 0.8) + 0.2 * near(X, h, 3, 14.2, 2.6, 0.6, 0.8));
        paint([50, 28, 30], 0.62 * near(X, h, 5.2, 6.4, 1.7, 2.2, 0.9) * (f.hollow > 0) + 0.5 * near(X, h, 1.6, 11.6, 0.8, 1.6, 0.8));
        if (f.hollow < 0) paint([124, 66, 62], 0.4 * near(X, h, 4.6, 7.4, 2.6, 2.6, 0.9));
        // Eyes far back in the skull. The small light in them is what shows from afar.
        paint([34, 20, 24], 0.86 * near(X, h, 3.25, 11.8, 2.7, 1.9, 0.55));
        paint([12, 6, 8], 0.92 * near(X, h, 3.25, 11.9, 1.7, 1, 0.4));
        paint([255, 122, 90], 0.95 * near(X, h, 3.25, 11.9, 0.62, 0.5, 0.4));
        paint([40, 24, 24], 0.5 * near(X, h, 3.3, 13.4, 2.6, 0.45, 0.8));
        // Nostrils, or the hole that is left of the nose.
        paint([20, 9, 11], 0.9 * near(X, h, 0.95, 7.8, 0.55, 0.36, 0.5));
        if (f.broken > 0.6) paint([44, 12, 14], 0.92 * near(x, h, 0.2, 8.4, 1.15, 1.2, 0.4));
        // The mouth and the gore round it. From afar the teeth are painted too.
        paint([66, 22, 24], 0.7 * near(x, h, 0, 4.6, 3.6, 2.1, 0.7));
        paint([20, 6, 8], 0.95 * near(x, h, 0, 4.9, 2.3, 1.05, 0.3));
        const tooth = Math.abs(((x * 1.5 + 9) % 1) - 0.5) < 0.34 && speck(Math.floor(x * 1.5 + 9), index) > 0.24;
        if (tooth && X < 1.9) paint([170, 156, 120], 0.8 * near(h, 0, 5.72, 0, 0.32, 1, 0.4) + 0.7 * near(h, 0, 4.12, 0, 0.26, 1, 0.4));
        paint([58, 14, 17], 0.85 * ease((4.2 - h) / 1) * ease((h + 5) / 3) * ease((2.9 - X) / 1) * ease(noise(x * 2.4 + index * 5, h * 0.18) * 2.6 - 1));
        if (f.torn) {
          const hole = near(x, h + 0.5 * (noise(x * 2, h * 2) - 0.5), 4.4, 5.3, 1.9 * f.torn ** 0.4, 1.9 * f.torn ** 0.4, 0.25);
          paint([92, 26, 26], 0.95 * hole);
          if (Math.abs(((x * 1.35 + 9) % 1) - 0.5) < 0.36) paint([176, 160, 124], hole * (near(h, 0, 5.9, 0, 0.6, 1, 0.4) + near(h, 0, 4.4, 0, 0.55, 1, 0.4)));
          paint([24, 7, 9], 0.8 * hole * near(h, 0, 5.15, 0, 0.3, 1, 0.5));
        }
        if (look.gash) paint([60, 16, 19], 0.85 * near(x, 0, -3.6 + (h - 14) * 0.32, 0, 0.4, 1, 0.5) * ease((h - 12.6) / 1) * ease((19 - h) / 1.4));
      }
      // Cords of the neck, in the shadow of the jaw. The last rows at the back are the throat inside the mouth.
      if (h < 1.5) { paint([48, 32, 32], 0.5 * ease((1.5 - h) / 3) * ease((130 - a) / 90)); paint([40, 26, 27], 0.4 * ease((1 - h) / 2) * ease(Math.sin(turn * 0.19) * 1.4)); }
      paint([96, 48, 46], 0.4 * near(a, h, 92, 10.4, 15, 2.6, 0.6));
      const edge = ease((h - lineAt(turn) + (noise(turn * 0.5, h * 0.4) - 0.5) * 3) / 1.2 + 0.3);
      if (hair) {
        const strand = 0.55 + 0.75 * noise(turn * 0.55, h * 0.35), bald = ease((noise(u * 0.7 + 3, v * 0.35) - 0.68) / 0.08);
        paint(hair.map(n => n * strand), 0.95 * edge * (1 - 0.8 * bald) * (1 - near(a, h, 93, 10.4, 17, 2.6, 0.3)));
      } else if (h > 14) {
        paint([80, 42, 44], 0.4 * ease(noise(u * 0.9, v * 0.6) * 2.4 - 1.2));
        paint([44, 36, 32], 0.5 * ease((noise(turn * 0.8, h * 0.16) - 0.66) / 0.1) * ease((h - 15) / 2));
      }
      if (h < -6 && a > 150) c = [34, 9, 11];
      const grit = 0.94 + 0.12 * speck(px, py + index * 100), at = (py * width + px) * 4;
      for (let i = 0; i < 3; i++) image.data[at + i] = c[i] * grit;
      image.data[at + 3] = 255;
    }
    return image;
  }

  // Eight outfits — matching the coordinates read by infected.ts.
  const looks = [
    {
      name: 'gown', skin: '#868779', hair: '#382f29',
      torso(w, h, back) {
        cloth(w, h, '#7d928c', 11);
        for (let y = 8; y < h; y += 15) {
          for (let x = ((y / 15) | 0) % 2 * 8 + 4; x < w; x += 16) {
            g.fillStyle = 'rgba(46,72,76,0.28)';
            g.fillRect(x, y, 3, 3);
          }
        }
        if (back) {
          fill('#868779', [[w * 0.44, 0], [w * 0.56, 0], [w * 0.61, h], [w * 0.37, h]]);
          stroke([[w * 0.44, 0], [w * 0.37, h]], 2.2, '#282420', 0.45);
          stroke([[w * 0.56, 0], [w * 0.61, h]], 2.2, '#282420', 0.45);
          for (const y of [34, 104]) {
            stroke([[w * 0.42, y], [w * 0.5, y + 5], [w * 0.6, y]], 2.6, '#b8c0b6', 0.8);
            stroke([[w * 0.5, y + 5], [w * 0.46, y + 24]], 1.8, '#b8c0b6', 0.75);
          }
          for (let i = 0; i < 7; i++) soft(w * 0.5, 22 + i * 26, 7, '#4c3b38', 0.32);
        } else {
          fill('#868779', [[w * 0.33, 0], [w * 0.5, 30], [w * 0.67, 0]]);
          stroke([[w * 0.33, 0], [w * 0.5, 30], [w * 0.67, 0]], 3.5, '#59706d', 0.75);
          blood(w * 0.7, h * 0.28, 26);
          bite(w * 0.83, h * 0.17, 19);
          softBox('#b8b8a8', w * 0.2, h * 0.3, 25, 16, 0.28);
          stroke([[w * 0.22, h * 0.33], [w * 0.31, h * 0.33]], 1.8, '#465e64', 0.6);
        }
      },
      skirt(w, h) {
        cloth(w, h, '#7d928c', 12, 0.5);
        for (let y = 8; y < h; y += 15) {
          for (let x = ((y / 15) | 0) % 2 * 8 + 4; x < w; x += 16) {
            g.fillStyle = 'rgba(46,72,76,0.24)';
            g.fillRect(x, y, 3, 3);
          }
        }
        blood(w * 0.4, h * 0.5, 17, 6);
        mud(w, h, 0.6);
      },
      arm(w, h) {
        skin(w, h, '#868779');
        cloth(w, h * 0.52, '#7d928c', 5);
        stroke([[0, h * 0.52], [w, h * 0.52]], 2.6, '#26221e', 0.48);
      },
      leg(w, h) {
        skin(w, h, '#868779', 5);
        mud(w, h, 0.78);
        fill('#5f7572', [[0, 0], [w, 0], [w, h * 0.28], [0, h * 0.28]], 0.9);
      },
    },
    {
      name: 'vest', skin: '#8c8173', hair: null, gash: 1,
      torso(w, h, back) {
        cloth(w, h, '#9e5428', 9);
        for (const x of [w * 0.23, w * 0.7]) softBox('#aba488', x, 0, 13, h, 0.3);
        for (const y of [h * 0.45, h * 0.68]) {
          softBox('#aba488', 0, y, w, 17, 0.32);
          g.fillStyle = 'rgba(218,214,192,0.55)';
          g.fillRect(0, y + 6, w, 4);
        }
        if (back) {
          g.fillStyle = 'rgba(38,31,27,0.78)';
          g.font = '900 25px sans-serif';
          g.textAlign = 'center';
          g.fillText('LINE 9', w / 2, h * 0.32);
        } else {
          fill('#3e4750', [[w * 0.36, 0], [w * 0.5, 62], [w * 0.64, 0]]);
          stroke([[w * 0.36, 0], [w * 0.5, 62], [w * 0.64, 0]], 2.6, '#221a16', 0.55);
          stroke([[w * 0.5, 62], [w * 0.5, h]], 2.4, '#241a16', 0.5);
          softBox('#86431d', w * 0.12, h * 0.24, 34, 26, 0.3);
          blood(w * 0.27, h * 0.27, 21);
          bite(w * 0.16, h * 0.16, 18);
        }
        round(w, h, 0.4);
      },
      skirt(w, h) {
        cloth(w, h, '#42413f', 8);
        softBox('#27201c', 0, 6, w, 15, 0.35);
        softBox('#787266', w * 0.43, 5, 19, 17, 0.32);
        mud(w, h, 0.78);
      },
      arm(w, h) {
        cloth(w, h, '#43505c', 9);
        stroke([[0, h * 0.9], [w, h * 0.9]], 3, '#1f1b18', 0.5);
      },
      leg(w, h) {
        cloth(w, h, '#47433e', 14);
        softBox('#524e47', w * 0.1, h * 0.22, 40, 44, 0.3);
        stroke([[w * 0.1, h * 0.28], [w * 0.1 + 40, h * 0.28]], 2, '#1e1916', 0.45);
        fill('#8c8173', [[w * 0.42, h * 0.55], [w * 0.7, h * 0.53], [w * 0.66, h * 0.63], [w * 0.45, h * 0.65]]);
        mud(w, h, 0.75);
      },
    },
    {
      name: 'coat', skin: '#86877e', hair: '#4a3d32',
      torso(w, h, back) {
        cloth(w, h, '#634a36', 12);
        if (back) {
          stroke([[w * 0.5, 24], [w * 0.5, h]], 2, '#241a14', 0.45);
          fill('#503b2a', [[0, 0], [w, 0], [w * 0.8, 30], [w * 0.2, 30]]);
          stroke([[0, 8], [w * 0.2, 30], [w * 0.8, 30], [w, 8]], 2.5, '#261b14', 0.48);
          crease(w * 0.3, h * 0.4, 58, 1.2, 12, 0.38, 0.06);
        } else {
          fill('#9c9079', [[w * 0.35, 0], [w * 0.65, 0], [w * 0.56, h], [w * 0.42, h]]);
          for (let i = 0; i < 5; i++) crease(w * 0.48, 24 + i * 40, 26, span(0.6, 2.4), 5, 0.26, 0.05);
          stroke([[w * 0.35, 0], [w * 0.42, h]], 2.6, '#261c16', 0.52);
          stroke([[w * 0.65, 0], [w * 0.56, h]], 2.6, '#261c16', 0.52);
          fill('#523b28', [[w * 0.35, 0], [w * 0.2, 26], [w * 0.28, 70], [w * 0.4, 96]]);
          stroke([[w * 0.35, 0], [w * 0.2, 26], [w * 0.28, 70], [w * 0.4, 96]], 2.2, '#221711', 0.48);
          fill('#523b28', [[w * 0.65, 0], [w * 0.8, 26], [w * 0.72, 70], [w * 0.59, 96]]);
          stroke([[w * 0.65, 0], [w * 0.8, 26], [w * 0.72, 70], [w * 0.59, 96]], 2.2, '#221711', 0.48);
          for (const y of [118, 156, 194]) {
            g.fillStyle = '#251a14';
            g.beginPath();
            g.arc(w * 0.37, y, 4.2, 0, 7);
            g.fill();
          }
          blood(w * 0.53, h * 0.44, 24, 6);
          bite(w * 0.84, h * 0.16, 18);
        }
      },
      skirt(w, h) {
        cloth(w, h, '#634a36', 10, 0.5);
        fill('#354152', [[w * 0.47, 0], [w * 0.53, 0], [w * 0.63, h], [w * 0.37, h]]);
        stroke([[w * 0.46, 0], [w * 0.36, h]], 2.5, '#201712', 0.5);
        stroke([[w * 0.54, 0], [w * 0.64, h]], 2.5, '#201712', 0.5);
        mud(w, h, 0.55);
      },
      arm(w, h) {
        cloth(w, h, '#634a36', 10);
        stroke([[0, h * 0.88], [w, h * 0.88]], 2.6, '#231a14', 0.48);
        soft(w * 0.5, h * 0.42, 16, '#86877e', 0.55);
      },
      leg(w, h) {
        cloth(w, h, '#3a475a', 14);
        stroke([[w * 0.9, 0], [w * 0.88, h]], 1.8, '#8a6f40', 0.38);
        fill('#86877e', [[w * 0.3, h * 0.43], [w * 0.65, h * 0.41], [w * 0.6, h * 0.48], [w * 0.32, h * 0.5]]);
        for (let i = 0; i < 8; i++) stroke([[w * 0.31 + i * 5, h * 0.42], [w * 0.31 + i * 5 + 3, h * 0.49]], 1.0, '#b5b0a2', 0.55);
        mud(w, h, 0.78);
      },
    },
    {
      name: 'jogger', skin: '#8e8676', hair: '#27211e', gash: 1,
      torso(w, h, back) {
        cloth(w, h, '#2c5a62', 10);
        fill('#b8b4a3', [[0, 0], [15, 0], [22, h], [0, h]], 0.9);
        fill('#b8b4a3', [[w, 0], [w - 15, 0], [w - 22, h], [w, h]], 0.9);
        stroke([[15, 0], [22, h]], 1.8, '#1b2b2e', 0.45);
        stroke([[w - 15, 0], [w - 22, h]], 1.8, '#1b2b2e', 0.45);
        if (back) {
          softBox('#b8b4a4', w * 0.34, h * 0.24, 56, 44, 0.3);
          g.fillStyle = 'rgba(34,28,25,0.82)';
          g.font = '900 36px sans-serif';
          g.textAlign = 'center';
          g.fillText('61', w / 2, h * 0.24 + 34);
        } else {
          fill('#8e8676', [[w * 0.3, 0], [w * 0.5, 42], [w * 0.7, 0]]);
          stroke([[w * 0.3, 0], [w * 0.5, 42], [w * 0.7, 0]], 2.6, '#1c3e44', 0.6);
          blood(w * 0.42, h * 0.58, 28, 7);
          fill('#8e8676', [[w * 0.55, h * 0.66], [w * 0.78, h * 0.61], [w * 0.73, h * 0.83], [w * 0.6, h * 0.8]]);
          stroke([[w * 0.55, h * 0.66], [w * 0.78, h * 0.61], [w * 0.73, h * 0.83], [w * 0.6, h * 0.8], [w * 0.55, h * 0.66]], 2, '#1d2b2e', 0.45);
        }
        round(w, h, 0.38);
      },
      skirt(w, h) {
        cloth(w, h, '#282a30', 8);
        stroke([[0, 12], [w, 12]], 2.2, '#b0ac9b', 0.55);
      },
      arm(w, h) {
        skin(w, h, '#8e8676', 6);
      },
      leg(w, h) {
        skin(w, h, '#8e8676', 6);
        // Subtle bruised crimson-veined inflammation running down the shins (matches embedded gel)
        for (let i = 0; i < 6; i++) {
          soft(w * span(0.32, 0.72), h * span(0.32, 0.88), span(10, 22), '#5c1f22', 0.34);
          vein(w * span(0.32, 0.72), h * 0.25, Math.PI / 2, 1.8, '#7a2526', 18, 0.42);
        }
        cloth(w, h * 0.3, '#282a30', 6);
        const edge = rag(w, h, h * 0.3);
        fill('#282a30', edge.concat([[w, h * 0.18], [0, h * 0.18]]));
        ragEdge(edge);
        mud(w, h, 0.84);
      },
    },
    {
      name: 'barefoot', skin: '#828979', hair: null,
      torso(w, h, back) {
        cloth(w, h, '#948278', 11);
        for (let x = 10; x < w; x += 19) stroke([[x, 0], [x + 3, h]], 2.4, '#66525c', 0.3);
        if (!back) {
          fill('#828979', [[w * 0.27, 0], [w * 0.44, 60], [w * 0.72, 0]]);
          stroke([[w * 0.27, 0], [w * 0.44, 60], [w * 0.72, 0]], 2.6, '#3c302c', 0.48);
          blood(w * 0.6, h * 0.5, 30, 8);
          fill('#828979', [[w * 0.12, h * 0.52], [w * 0.34, h * 0.47], [w * 0.3, h * 0.74], [w * 0.16, h * 0.7]]);
          for (let i = 0; i < 4; i++) soft(w * 0.23, h * (0.55 + i * 0.045), 9, '#443537', 0.35);
        } else {
          fill('#828979', [[w * 0.45, 0], [w * 0.57, 0], [w * 0.66, h], [w * 0.36, h]]);
          stroke([[w * 0.45, 0], [w * 0.36, h]], 2, '#2d2422', 0.42);
          stroke([[w * 0.57, 0], [w * 0.66, h]], 2, '#2d2422', 0.42);
          for (let i = 0; i < 8; i++) soft(w * 0.51, 16 + i * 24, 6.5, '#46393a', 0.34);
        }
      },
      skirt(w, h) {
        cloth(w, h, '#948278', 11, 0.5);
        for (let x = 10; x < w; x += 19) stroke([[x, 0], [x + 3, h]], 2.4, '#66525c', 0.28);
        blood(w * 0.6, h * 0.3, 22, 8);
        mud(w, h, 0.52);
      },
      arm(w, h) {
        skin(w, h, '#828979', 6);
        cloth(w, h * 0.3, '#948278', 4);
        stroke([[0, h * 0.3], [w, h * 0.3]], 2.2, '#2c2420', 0.45);
      },
      leg(w, h) {
        skin(w, h, '#828979', 6);
        for (let i = 0; i < 6; i++) {
          soft(w * span(0.28, 0.72), h * span(0.2, 0.85), span(10, 22), '#5c1f22', 0.34);
          vein(w * span(0.28, 0.72), h * 0.16, Math.PI / 2, 1.9, '#7a2526', 20, 0.42);
        }
        mud(w, h, 0.82);
      },
    },
    {
      name: 'office', skin: '#898b78', hair: '#40362f',
      torso(w, h, back) {
        cloth(w, h, '#aca796', 12);
        if (back) {
          stroke([[w * 0.18, 0], [w * 0.5, 20], [w * 0.82, 0]], 2.5, '#484339', 0.45);
          stroke([[w * 0.3, 30], [w * 0.33, h]], 1.6, '#3a352d', 0.3);
          stroke([[w * 0.7, 30], [w * 0.67, h]], 1.6, '#3a352d', 0.3);
          blood(w * 0.65, h * 0.36, 24);
        } else {
          stroke([[w * 0.5, 28], [w * 0.5, h]], 1.8, '#4a453c', 0.4);
          fill('#938e7d', [[w * 0.3, 0], [w * 0.5, 28], [w * 0.42, 46], [w * 0.24, 14]]);
          fill('#938e7d', [[w * 0.7, 0], [w * 0.5, 28], [w * 0.58, 46], [w * 0.76, 14]]);
          stroke([[w * 0.3, 0], [w * 0.5, 28], [w * 0.42, 46], [w * 0.24, 14]], 1.8, '#36322b', 0.45);
          stroke([[w * 0.7, 0], [w * 0.5, 28], [w * 0.58, 46], [w * 0.76, 14]], 1.8, '#36322b', 0.45);
          // Loosened weathered navy tie (no harsh black border)
          fill('#344163', [[w * 0.46, 30], [w * 0.54, 30], [w * 0.56, 44], [w * 0.66, h * 0.7], [w * 0.57, h * 0.8], [w * 0.5, h * 0.68], [w * 0.45, 44]]);
          for (let i = 0; i < 5; i++) stroke([[w * 0.48 + i * 3, 56 + i * 20], [w * 0.56 + i * 3, 50 + i * 20]], 2.2, '#6c799a', 0.55);
          softBox('#9d9887', w * 0.13, h * 0.28, 32, 34, 0.28);
          // Subtle chartreuse bile stain around upper chest/collar + dark dried blood
          soft(w * 0.5, 18, 28, '#6e7634', 0.38);
          blood(w * 0.33, h * 0.55, 25, 7);
          blood(w * 0.5, 12, 22, 5);
        }
      },
      skirt(w, h) {
        cloth(w, h, '#32323a', 7);
        const edge = rag(w, h, h * 0.4);
        fill('#aca796', edge.concat([[w, 0], [0, 0]]));
        ragEdge(edge);
      },
      arm(w, h) {
        cloth(w, h, '#aca796', 9);
        blood(w * 0.5, h * 0.74, 12, 4);
        stroke([[0, h * 0.93], [w, h * 0.93]], 3, '#332f28', 0.45);
      },
      leg(w, h) {
        cloth(w, h, '#32323a', 13, 0.6);
        stroke([[w * 0.5, 0], [w * 0.5, h]], 1.5, '#595864', 0.35);
        mud(w, h, 0.84);
      },
    },
    {
      name: 'overalls', skin: '#8d8172', hair: null,
      torso(w, h, back) {
        skin(w, h, '#8e7f70', 7);
        for (const [x, lean] of [[w * 0.2, 10], [w * 0.66, -10]]) {
          fill('#3a4e64', [[x, 0], [x + 25, 0], [x + 25 + lean, h * 0.5], [x + lean, h * 0.5]]);
          stroke([[x, 0], [x + lean, h * 0.5]], 2, '#1d2732', 0.45);
          stroke([[x + 25, 0], [x + 25 + lean, h * 0.5]], 2, '#1d2732', 0.45);
          if (!back) softBox('#947f47', x + lean * 0.6 + 4, h * 0.3, 17, 13, 0.35);
        }
        if (back) cloth(w, h, '#3a4e64', 8);
        const edge = rag(w, h, h * 0.56);
        fill('#3a4e64', edge.concat([[w, h], [0, h]]));
        ragEdge(edge);
        for (let i = 0; i < 8; i++) crease(span(6, w - 6), h * span(0.6, 0.9), 34, span(0.8, 2.3), 8, 0.34, 0.05);
        round(w, h, 0.48);
      },
      skirt(w, h) {
        cloth(w, h, '#3a4e64', 9);
        stroke([[w * 0.5, 0], [w * 0.5, h]], 2, '#1c2632', 0.45);
        mud(w, h, 0.7);
      },
      arm(w, h) {
        skin(w, h, '#8e7f70', 5);
      },
      leg(w, h) {
        cloth(w, h, '#3a4e64', 14);
        softBox('#334458', w * 0.22, h * 0.3, 58, 60, 0.32);
        mud(w, h, 0.72);
      },
    },
    {
      name: 'joined', skin: '#8b7768', hair: null, gash: 1,
      torso(w, h, back) {
        skin(w, h, '#8b7768', 9);
        for (let i = 0; i < 16; i++) crease(r() * w, r() * h, span(28, 66), span(0.7, 2.5), span(5, 11), 0.26, 0.04);
        // Fused tattered hospital scrub remnant (soft edge, bruised fusion groove — NO black stitches)
        fill('#637470', [[0, h * 0.05], [w * 0.3, h * 0.16], [w * 0.42, h * 0.5], [w * 0.27, h * 0.82], [0, h]], 0.92);
        for (let i = 0; i < 8; i++) crease(span(0, w * 0.28), h * span(0.2, 0.8), 34, span(0.7, 2.2), 7, 0.32, 0.05);
        const edge = rag(w, h, h * 0.78);
        fill('#5a3630', edge.concat([[w, h], [0, h]]));
        ragEdge(edge);
        // Dark bruised tissue fusion seams instead of cartoon stitches
        bruiseSeam([[w * 0.3, h * 0.16], [w * 0.42, h * 0.5], [w * 0.27, h * 0.82]], 8);
        bruiseSeam([[w * 0.95, h * 0.12], [w * 0.6, h * 0.3], [w * 0.62, h * 0.74]], 8);
        if (!back) {
          bite(w * 0.62, h * 0.3, 20);
          blood(w * 0.5, h * 0.7, 25, 7);
        } else {
          bruiseSeam([[w * 0.5, 0], [w * 0.54, h * 0.6]], 9);
          bite(w * 0.4, h * 0.3, 22);
        }
      },
      skirt(w, h) {
        cloth(w, h, '#383b45', 10);
        softBox('#221c19', 0, 8, w, 17, 0.35);
        bruiseSeam([[w * 0.3, h * 0.3], [w * 0.7, h * 0.9]], 6);
      },
      arm(w, h) {
        skin(w, h, '#8b7768', 7);
        for (let i = 0; i < 7; i++) crease(r() * w, r() * h, 38, span(1, 2.1), 7, 0.26, 0.04);
        // Subtle bruised band across muscle rather than cartoon stitches
        bruiseSeam([[0, h * 0.3], [w * 0.5, h * 0.35], [w, h * 0.3]], 5);
      },
      leg(w, h) {
        cloth(w, h, '#3b3f4c', 15);
        fill('#8b7768', [[w * 0.2, h * 0.44], [w * 0.72, h * 0.4], [w * 0.66, h * 0.55], [w * 0.28, h * 0.58]]);
        stroke([[w * 0.2, h * 0.44], [w * 0.72, h * 0.4], [w * 0.66, h * 0.55], [w * 0.28, h * 0.58], [w * 0.2, h * 0.44]], 1.8, '#232024', 0.45);
        mud(w, h, 0.76);
      },
    },
  ];

  looks.forEach((look, i) => {
    g.save();
    g.translate((i % 4) * 512, (i >> 2) * 512);
    g.fillStyle = look.skin;
    g.fillRect(0, 0, 512, 512);
    area(0, 0, 176, 224, (w, h) => look.torso(w, h, false));
    area(176, 0, 176, 224, (w, h) => look.torso(w, h, true));
    area(352, 96, 80, 128, look.arm);
    area(432, 96, 80, 128, (w, h) => {
      if (['vest', 'coat', 'office'].includes(look.name)) {
        look.arm(w, h);
        const edge = rag(w, h, h * 0.62);
        fill(look.skin, edge.concat([[w, h], [0, h]]));
        ragEdge(edge);
      } else {
        skin(w, h, look.skin, 6);
      }
      blood(w * 0.5, h * 0.94, 15, 0);
    });
    area(0, 224, 128, 288, look.leg);
    area(128, 224, 128, 288, look.leg);
    area(256, 224, 128, 144, look.skirt);
    area(384, 224, 128, 144, look.skirt);
    area(256, 368, 64, 64, (w, h) => {
      skin(w, h, look.skin, 3);
      blood(w * 0.5, h * 0.82, 16, 2);
    });
    area(320, 368, 64, 96, (w, h) => {
      if (look.name === 'gown' || look.name === 'barefoot') {
        skin(w, h, look.skin, 3);
        mud(w, h, 0.5);
      } else {
        cloth(w, h, look.name === 'jogger' ? '#8c887e' : '#2a2420', 4);
        for (let y = 12; y < 58; y += 9) stroke([[w * 0.32, y], [w * 0.68, y + 4]], 2, look.name === 'jogger' ? '#a64d36' : '#6b6052', 0.7);
        stroke([[0, h * 0.84], [w, h * 0.84]], 3.5, '#191412', 0.65);
      }
    });
    // Bare bloated / fused flesh patch: mottled bruised skin with delicate subsurface veins.
    area(384, 368, 128, 144, (w, h) => {
      const base = look.name === 'overalls' ? '#8b7b6c' : '#806e62';
      skin(w, h, base, 6);
      for (let k = 0; k < 14; k++) {
        const c = k % 3 === 0 ? '#5c262b' : k % 3 === 1 ? '#4a2b34' : '#6c725e';
        soft(r() * w, r() * h, span(12, 34), c, span(0.16, 0.34));
      }
      for (let k = 0; k < 8; k++) {
        vein(w * span(0.25, 0.75), h * span(0.2, 0.8), k * 0.78 + span(-0.3, 0.3), span(1.0, 1.8), '#5a1e24', 11, 0.38);
      }
    });
    g.restore();
    // Pixels are set straight, so they need the place on the whole sheet.
    g.putImageData(headWrap(look, i), (i % 4) * 512 + wrap.x, (i >> 2) * 512 + wrap.y);
  });
  return canvas.toDataURL('image/png');
}

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const page = await browser.newPage();
const png = Buffer.from((await page.evaluate(paint, { sculpt, wrap })).split(',')[1], 'base64');
await browser.close();
if (process.argv[2]) writeFileSync(process.argv[2], png);
execFileSync('magick', ['png:-', '-quality', '90', 'public/models/infected.webp'], { input: png });
