// Every circle and strip on the ground, drawn by one shader: each of the 14 types has its own
// edge, inside, movement and icon, so a player who sees no colour can still tell them apart.
// The raised parts (domes, columns, spikes, posts) are a second and third instanced mesh.
import * as THREE from 'three';
import { CIRCLE_TYPES, DRAW_ORDER, type Circle, type CircleType } from './circleMap';
import { S } from './stage';

/** Edge colour and second colour of each type, in the order of CIRCLE_TYPES. */
const COLORS: Record<CircleType, [number, number]> = {
  heal: [0x3ddc84, 0xd8ffe8], damage: [0xffc531, 0xfff3c4], hazard: [0xff4b4b, 0x5a0f14], slow: [0x8fe3ff, 0xffffff],
  shield: [0x5c93ff, 0xcfe0ff], pull: [0xb388ff, 0x1a0f33], warnEnemy: [0xff812e, 0xff4b4b], warnBoss: [0xff2d6f, 0x2a0612],
  quest: [0xfff4d6, 0x8a7f63], chest: [0xfff4d6, 0xe0b04a], pickup: [0xc9d1d9, 0xc9d1d9], revive: [0xffffff, 0x3ddc84],
  buff: [0xc8f04b, 0xf4ffd0], arena: [0xff2d6f, 0x2a0612],
};
/** The hero's own ring is drawn here too, after the types. */
const OWNER = CIRCLE_TYPES.length;
const CAP = 160;
const ICON = 64;

/** White icons on a strip, one per type, drawn once with the canvas. */
function iconAtlas() {
  const canvas = document.createElement('canvas');
  const size = 96;
  canvas.width = size * CIRCLE_TYPES.length;
  canvas.height = size;
  const g = canvas.getContext('2d')!;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const draw: Partial<Record<CircleType, () => void>> = {
    heal: () => { g.fillRect(-9, -30, 18, 60); g.fillRect(-30, -9, 60, 18); },
    damage: () => {
      g.beginPath();
      for (let i = 0; i < 16; i++) g.lineTo(Math.cos((i / 16) * Math.PI * 2) * (i % 2 ? 14 : 34), Math.sin((i / 16) * Math.PI * 2) * (i % 2 ? 14 : 34));
      g.fill();
    },
    hazard: () => { g.beginPath(); g.moveTo(0, -34); g.bezierCurveTo(30, 2, 28, 34, 0, 34); g.bezierCurveTo(-28, 34, -30, 2, 0, -34); g.fill(); },
    slow: () => {
      for (let i = 0; i < 3; i++) {
        g.save();
        g.rotate((i * Math.PI) / 3);
        g.beginPath();
        g.moveTo(0, -34); g.lineTo(0, 34);
        for (const s of [-1, 1]) { g.moveTo(-10, s * 30); g.lineTo(0, s * 20); g.lineTo(10, s * 30); }
        g.stroke();
        g.restore();
      }
    },
    shield: () => { g.beginPath(); g.moveTo(0, -34); g.lineTo(28, -22); g.lineTo(24, 12); g.lineTo(0, 34); g.lineTo(-24, 12); g.lineTo(-28, -22); g.closePath(); g.fill(); },
    pull: () => {
      for (let i = 0; i < 4; i++) {
        g.save();
        g.rotate((i * Math.PI) / 2);
        g.beginPath(); g.moveTo(0, -8); g.lineTo(-13, -26); g.lineTo(-5, -26); g.lineTo(-5, -38); g.lineTo(5, -38); g.lineTo(5, -26); g.lineTo(13, -26); g.fill();
        g.restore();
      }
    },
    warnEnemy: () => { g.fillRect(-8, -34, 16, 44); g.beginPath(); g.arc(0, 26, 9, 0, 7); g.fill(); },
    // The tank from above, with its torn lid.
    warnBoss: () => { g.beginPath(); g.arc(0, 0, 30, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, 15, 0, 7); g.fill(); for (let i = 0; i < 6; i++) { g.rotate(Math.PI / 3); g.fillRect(-4, -42, 8, 14); } },
    // A flag to stand by.
    quest: () => { g.fillRect(-22, -34, 7, 68); g.beginPath(); g.moveTo(-15, -32); g.lineTo(30, -18); g.lineTo(-15, -2); g.fill(); },
    chest: () => { g.fillRect(-30, -4, 60, 30); g.beginPath(); g.moveTo(-30, -10); g.quadraticCurveTo(0, -42, 30, -10); g.closePath(); g.fill(); g.clearRect(-5, -8, 10, 18); },
    revive: () => { g.beginPath(); g.arc(-10, -20, 10, 0, 7); g.fill(); g.fillRect(-20, -8, 20, 40); g.beginPath(); g.moveTo(20, -34); g.lineTo(36, -14); g.lineTo(26, -14); g.lineTo(26, 18); g.lineTo(14, 18); g.lineTo(14, -14); g.lineTo(4, -14); g.fill(); },
    buff: () => { for (const y of [-12, 14]) { g.beginPath(); g.moveTo(-26, y + 12); g.lineTo(0, y - 14); g.lineTo(26, y + 12); g.lineTo(14, y + 14); g.lineTo(0, y); g.lineTo(-14, y + 14); g.fill(); } },
  };
  CIRCLE_TYPES.forEach((type, i) => {
    g.save();
    g.translate(i * size + size / 2, size / 2);
    g.fillStyle = g.strokeStyle = '#fff';
    g.lineWidth = 8;
    draw[type]?.();
    g.restore();
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 8;
  return texture;
}

const VERTEX = /* glsl */ `
attribute vec4 place;  // x, y, angle, type
attribute vec4 size;   // radius, length, half arc, progress
attribute vec4 look;   // alpha, flags, pulse, inside or gap
attribute vec4 extra;  // seat colour, second type
varying vec2 vAt;      // sim units from the centre, along and across
varying vec4 vPlace, vSize, vLook, vExtra;
void main() {
  float r = size.x, len = size.y;
  float pad = 70.0 + r * 0.65 * step(6.5, place.w) * step(place.w, 7.5);
  vec2 corner = position.xy;
  vec2 at = len > 0.0
    ? vec2((corner.x * 0.5 + 0.5) * (len + pad * 2.0) - pad, corner.y * (r + pad))
    : corner * (r + pad);
  float c = cos(place.z), s = sin(place.z);
  vec2 world = place.xy + mat2(c, s, -s, c) * at;
  // Patterns stay upright on circles, and run along strips.
  vAt = len > 0.0 ? at : world - place.xy;
  vPlace = place; vSize = size; vLook = look; vExtra = extra;
  gl_Position = projectionMatrix * viewMatrix * vec4(world.x * ${S}, 0.035, world.y * ${S}, 1.0);
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D icons;
uniform vec3 colors[${CIRCLE_TYPES.length}];
uniform vec3 colors2[${CIRCLE_TYPES.length}];
uniform float time;
varying vec2 vAt;
varying vec4 vPlace, vSize, vLook, vExtra;
#define PI 3.14159265
#define TAU 6.2831853

float aa; // sim units per pixel

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// 1 inside a band of signed distance x from a to b, with smooth ends.
float band(float x, float a, float b) { return smoothstep(a - aa, a + aa, x) * (1.0 - smoothstep(b - aa, b + aa, x)); }
float disc(vec2 p, float r) { return 1.0 - smoothstep(r - aa, r + aa, length(p)); }
float box_(vec2 p, vec2 ext) { return (1.0 - smoothstep(ext.x, ext.x + aa, p.x)) * (1.0 - smoothstep(ext.y, ext.y + aa, p.y)); }
float plus(vec2 p, float s) { p = abs(p); return max(box_(p, vec2(s * 0.3, s)), box_(p, vec2(s, s * 0.3))); }

void over(inout vec4 dst, vec3 color, float alpha) {
  alpha = clamp(alpha, 0.0, 1.0);
  dst.rgb = color * alpha + dst.rgb * (1.0 - alpha);
  dst.a = alpha + dst.a * (1.0 - alpha);
}

void icon(inout vec4 dst, int type, vec2 p, float s, vec3 color, float alpha) {
  vec2 uv = p / s + 0.5;
  over(dst, vec3(0.05), disc(p, s * 0.68) * 0.55 * alpha);
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return;
  float m = texture2D(icons, vec2((float(type) + uv.x) / ${CIRCLE_TYPES.length}.0, 1.0 - uv.y)).a;
  over(dst, color, m * alpha);
}

void main() {
  aa = max(0.5, length(fwidth(vAt)) * 0.75);
  int type = int(vPlace.w + 0.5);
  float r = vSize.x, len = vSize.y, half_ = vSize.z, progress = vSize.w;
  float alpha = vLook.x, pulse = vLook.z;
  int flags = int(vLook.y + 0.5);
  bool mark = (flags & 1) != 0, frozen = (flags & 2) != 0, bare = (flags & 4) != 0, teammate = (flags & 8) != 0;
  bool strip = len > 0.0;
  vec2 p = vAt;
  float rad = length(p);
  float ang = atan(p.y, p.x);

  // d is the signed distance to the edge, negative inside. along runs round the edge.
  float d, along, around;
  if (strip) {
    vec2 q = abs(p - vec2(len * 0.5, 0.0)) - vec2(len * 0.5, r);
    d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
    along = q.x > q.y ? p.y : p.x + (p.y > 0.0 ? 0.0 : 37.0);
    around = 2.0 * (len + 2.0 * r);
  } else {
    d = rad - r;
    along = ang * r;
    around = TAU * r;
    if (half_ > 0.0) {
      float turn = atan(sin(ang - vPlace.z), cos(ang - vPlace.z));
      // Distance outside the two straight sides of the sector.
      float side = (abs(turn) - half_) * rad;
      if (side > d) { d = side; along = rad; }
    }
  }
  float inside = 1.0 - smoothstep(-aa, aa, d);
  vec4 c = vec4(0.0);
  vec3 edge = type < ${CIRCLE_TYPES.length} ? colors[type] : vExtra.rgb;
  vec3 second = type < ${CIRCLE_TYPES.length} ? colors2[type] : vExtra.rgb;
  float t = time;

  if (type == ${OWNER}) {
    // The ring under a hero: a dark pad, then a bright ring in the seat colour.
    over(c, vec3(0.0), inside * 0.34);
    over(c, vec3(0.02), band(d, -4.0, 5.0) * 0.7);
    over(c, edge, band(d, -mix(5.0, 11.0, progress), 0.0) * alpha);
    gl_FragColor = vec4(c.rgb / max(c.a, 0.001), c.a);
    return;
  }

  if (pulse >= 0.0) {
    // One off pulses: the same shapes, moving once.
    float fade = 1.0 - pulse;
    float reach = strip ? r : r * min(1.0, pulse * 2.6 + 0.15);
    if (type == 0) {
      over(c, edge, band(d, r * (0.2 + 0.8 * min(1.0, pulse * 2.0)) - r - 8.0, r * (0.2 + 0.8 * min(1.0, pulse * 2.0)) - r) * fade);
      for (int i = 0; i < 8; i++) {
        float a = float(i) / 8.0 * TAU;
        over(c, second, plus(p - vec2(cos(a), sin(a)) * r * 0.55 - vec2(0.0, -70.0 * pulse), 13.0) * fade);
      }
    } else if (type == 1) {
      float star = strip ? d : rad - reach * (0.72 + 0.28 * pow(abs(cos(ang * 8.0)), 3.0));
      over(c, edge, (1.0 - smoothstep(-aa, aa, star)) * 0.22 * fade * inside);
      over(c, edge, band(star, -10.0 * fade - 2.0, 0.0) * fade * step(d, 0.5));
    } else if (type == 3) {
      float crack = step(abs(fract(ang / TAU * 11.0 + 0.04 * sin(rad * 0.11)) - 0.5) * rad / 11.0 * TAU, 3.0);
      over(c, second, crack * step(rad, reach) * fade * inside);
      over(c, edge, band(d, -9.0, 0.0) * fade);
      over(c, edge, inside * 0.14 * fade);
    } else if (type == 5) {
      float ring = strip ? d : rad - r * (1.0 - 0.8 * pulse);
      over(c, edge, band(ring, -7.0, 0.0) * fade);
      over(c, edge, inside * 0.12 * fade);
    } else if (type == 6 || type == 2) {
      // Breaks into twelve pieces that fly out.
      float piece = step(0.12 + pulse * 0.6, abs(fract(ang / TAU * 12.0) - 0.5) * 2.0);
      over(c, second, inside * 0.55 * fade * piece);
      over(c, edge, band(d, -8.0, 0.0) * fade);
      over(c, edge, disc(vec2(rad - r * (1.0 + 0.3 * pulse), (fract(ang / TAU * 10.0) - 0.5) * r * 0.6), 9.0) * fade * step(2.0, float(type)) * step(float(type), 2.0));
    } else if (type == 7) {
      float crack = step(abs(fract(ang / TAU * 14.0 + 0.05 * sin(rad * 0.09)) - 0.5) * rad / 14.0 * TAU, 4.0);
      over(c, edge, crack * inside * fade);
      over(c, edge, band(d, -12.0, 0.0) * fade);
      over(c, second, inside * 0.4 * fade);
    } else if (type == 12) {
      float out_ = d - (pulse - 0.3) * 60.0;
      float head = step(fract((along + abs(out_) * 2.2) / 60.0), 0.45);
      over(c, edge, band(out_, -14.0, 0.0) * head * fade);
    } else {
      over(c, edge, band(d, -14.0 * fade - 2.0, 0.0) * fade);
      over(c, edge, inside * 0.16 * fade);
    }
    if (teammate) alpha *= 0.45;
    gl_FragColor = vec4(c.rgb / max(c.a, 0.001), c.a * alpha);
    return;
  }

  bool fills = !bare && !mark;
  if (type == 0) { // Heal: two thin lines, plus signs that rise.
    float breathe = 1.0 + 0.03 * sin(t * PI);
    d = strip ? d : rad - r * breathe;
    inside = 1.0 - smoothstep(-aa, aa, d);
    if (fills) {
      over(c, edge, inside * 0.12);
      vec2 cell = vec2(95.0, 90.0);
      vec2 q = p + vec2(0.0, mod(t / 1.2, 1.0) * cell.y);
      vec2 id = floor(q / cell);
      q = mod(q, cell) - cell * 0.5 + (vec2(hash(id), hash(id + 7.0)) - 0.5) * 30.0;
      over(c, edge, plus(q, 14.0) * inside * 0.6 * step(d, -24.0));
    }
    over(c, edge, max(band(d, -6.0, 0.0), band(d, -26.0, -20.0)));
  } else if (type == 1) { // Damage: teeth pointing out, embers, turning clockwise.
    float spin = strip ? along + t * 40.0 : along - t * 0.349 * r;
    float tooth = abs(fract(spin / 34.0) - 0.5) * 2.0;
    over(c, edge, band(d, 0.0, 18.0 * tooth) * step(-aa, d));
    over(c, edge, band(d, -6.0, 1.0));
    if (fills) {
      over(c, edge, inside * 0.1);
      vec2 cell = vec2(70.0);
      vec2 q = p + vec2(sin(t + p.y * 0.02) * 9.0, t * 34.0);
      vec2 id = floor(q / cell);
      q = mod(q, cell) - cell * 0.5 + (vec2(hash(id), hash(id + 3.0)) - 0.5) * 34.0;
      over(c, mix(edge, second, hash(id + 1.0)), disc(q, 3.0 + 4.0 * hash(id + 5.0)) * inside * 0.75 * step(d, -10.0));
    }
  } else if (type == 2) { // Enemy ground: a boiling wavy blob, never a clean circle.
    float wave = strip ? sin(along * 0.07 + t * 7.0) * 9.0 : (sin(ang * 9.0 + t * 7.0) * 0.65 + sin(ang * 5.0 - t * 5.0) * 0.35) * 12.0;
    float b = d - wave + 6.0;
    float in_ = 1.0 - smoothstep(-aa, aa, b);
    over(c, second, in_ * 0.62);
    vec2 cell = vec2(62.0);
    vec2 id = floor(p / cell);
    float life = fract(t / 0.9 + hash(id));
    vec2 q = mod(p, cell) - cell * 0.5 + (vec2(hash(id + 2.0), hash(id + 9.0)) - 0.5) * 26.0;
    over(c, edge, band(length(q), 3.0 + 14.0 * life - 3.0, 3.0 + 14.0 * life) * in_ * (1.0 - life) * step(b, -18.0));
    over(c, edge, band(b, -10.0, 0.0));
    over(c, vec3(1.0), band(b, -3.0, 0.0) * 0.45);
  } else if (type == 3) { // Slow: thick dashes and cracks, standing still.
    float turn = strip ? along : along - t * 0.0698 * r;
    float step_ = around / clamp(floor(around / 24.0), 8.0, 24.0);
    over(c, edge, band(d, -12.0, 0.0) * step(fract(turn / step_), 0.62));
    over(c, edge, band(d, -2.0, 0.0) * 0.5);
    if (fills) {
      over(c, edge, inside * 0.13);
      vec2 g = p / 75.0, id = floor(g), f = fract(g);
      float a1 = 8.0, a2 = 8.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        vec2 o = vec2(float(x), float(y));
        vec2 to = o + vec2(hash(id + o), hash(id + o + 4.0)) - f;
        float dd = dot(to, to);
        if (dd < a1) { a2 = a1; a1 = dd; } else if (dd < a2) a2 = dd;
      }
      over(c, second, (1.0 - smoothstep(0.02, 0.07, sqrt(a2) - sqrt(a1))) * 0.55 * inside * step(d, -16.0));
    }
  } else if (type == 4) { // Shield: one thick line, hexagons, a light that sweeps up.
    over(c, edge, band(d, -13.0, 0.0));
    if (fills) {
      over(c, edge, inside * 0.09);
      vec2 q = p / 44.0;
      vec2 s_ = vec2(1.0, 1.732);
      vec2 a_ = mod(q, s_) - s_ * 0.5, b_ = mod(q - s_ * 0.5, s_) - s_ * 0.5;
      vec2 g = dot(a_, a_) < dot(b_, b_) ? a_ : b_;
      g = abs(g);
      float hex = 0.5 - max(g.x, dot(g, normalize(s_)));
      float sweep = fract(t * 0.5);
      float light = 1.0 - smoothstep(0.0, 0.18, abs(fract((r - p.y) / (2.0 * r)) - sweep));
      over(c, mix(edge, second, light), (1.0 - smoothstep(0.02, 0.06, hex)) * (0.3 + 0.55 * light) * inside * step(d, -16.0));
    }
  } else if (type == 5) { // Pull: one hairline, five arms spiralling inward to a dark core.
    over(c, edge, band(d, -3.5, 0.0));
    if (fills) {
      over(c, edge, inside * 0.07);
      float arm = fract((ang + rad / r * 3.6 + t * 1.571) / TAU * 5.0);
      over(c, edge, smoothstep(0.55, 0.72, arm) * (1.0 - smoothstep(0.86, 0.98, arm)) * inside * 0.42 * smoothstep(20.0, 60.0, rad));
      over(c, second, disc(p, max(20.0, r * 0.12)) * 0.85);
      float shrink = 1.0 - fract(t / 0.8);
      over(c, edge, band(rad, r * shrink - 3.0, r * shrink) * 0.55 * step(20.0, r * shrink));
    }
  } else if (type == 6) { // Enemy warning: stripes, and a fill from the centre out.
    float flash = progress > 0.85 ? 0.25 * step(0.5, fract(t * 3.0)) : 0.0;
    float stripes = step(fract((p.x + p.y) / 48.0), 0.5);
    over(c, edge, inside * (0.08 + 0.17 * stripes));
    float grown = strip ? step(p.x, len * progress) : step(rad, r * progress);
    over(c, second, inside * grown * (0.34 + flash));
    float front = strip ? abs(p.x - len * progress) : abs(rad - r * progress);
    over(c, second, (1.0 - smoothstep(3.0, 3.0 + aa, front)) * inside);
    over(c, edge, band(d, -5.0, 0.0));
  } else if (type == 7) { // Boss warning: nearly black, two lines of triangles in, a ring that closes.
    over(c, second, inside * 0.55);
    float tri = abs(fract(along / (around / max(6.0, floor(around / 110.0)))) - 0.5) * 2.0;
    over(c, edge, band(d, -30.0 * max(0.0, 1.0 - tri * 1.6), 0.0) * step(d, 0.0));
    over(c, edge, max(band(d, -7.0, 0.0), band(d, -22.0, -17.0)));
    float closing = d - r * 0.6 * (1.0 - progress);
    float flash = progress > 0.8 ? step(0.5, fract(t * 3.0)) : 0.0;
    over(c, mix(edge, vec3(1.0), flash * 0.6), band(closing, -6.0, 2.0));
    if (strip) over(c, edge, inside * step(abs(p.y), r * progress) * 0.16);
  } else if (type == 8) { // Quest: dashes and corner brackets, filling like a clock.
    vec2 a_ = abs(p);
    float corner = bare ? r * 0.82 : r * 0.62;
    float arm = min(62.0, corner * 0.6);
    float brk = max(band(a_.x, corner - 9.0, corner) * band(a_.y, corner - arm, corner), band(a_.y, corner - 9.0, corner) * band(a_.x, corner - arm, corner));
    over(c, edge, brk * 0.9);
    if (!bare) {
    float seg = around / 32.0;
    over(c, edge, band(d, -8.0, 0.0) * step(fract(along / seg), 0.55));
    over(c, edge, inside * 0.05);
    float turn = fract((ang + PI * 0.5) / TAU);
    over(c, second, band(d, -34.0, -14.0) * 0.45);
    over(c, edge, band(d, -34.0, -14.0) * step(turn, progress));
    int players = int(vLook.w + 0.5);
    for (int i = 0; i < 4; i++) {
      if (i >= players) break;
      // One arrow head per hero inside, pointing round the clock.
      float a = -PI * 0.5 + progress * TAU + 0.12 + float(i) * 70.0 / r;
      vec2 q = p - vec2(cos(a), sin(a)) * (r - 24.0);
      q = mat2(-sin(a), -cos(a), cos(a), -sin(a)) * q;
      over(c, vec3(1.0), band(q.x, -16.0, 16.0 - abs(q.y) * 1.5) * step(abs(q.y), 20.0));
    }
    }
  } else if (type == 9) { // Chest: a thick flat ring that fills like a clock.
    over(c, second, band(d, -16.0, 0.0) * 0.38);
    float turn = fract((ang + PI * 0.5) / TAU);
    over(c, edge, band(d, -16.0, 0.0) * step(turn, progress));
    over(c, second, max(band(d, -19.0, -16.0), band(d, 0.0, 3.0)) * 0.9);
  } else if (type == 10) { // Pickup range: faint dots, running inward while orbs fly.
    float seg = around / 36.0;
    float shift = progress > 0.0 ? fract(t * 1.6) * 26.0 : 0.0;
    over(c, edge, disc(vec2((fract(along / seg) - 0.5) * seg, rad - (r - shift)), 4.0) * 0.55);
  } else if (type == 11) { // Revive: twelve segments that light one by one, with a heartbeat.
    float beat = fract(t);
    float pump = 1.0 + 0.04 * (step(beat, 0.12) + step(abs(beat - 0.24), 0.06)) ;
    d = rad - r * pump;
    float turn = fract((ang + PI * 0.5) / TAU) * 12.0;
    float gap = step(0.14, abs(fract(turn) - 0.5) * -2.0 + 1.0);
    bool lit = floor(turn) + 0.5 < progress * 12.0;
    over(c, lit ? second : edge, band(d, lit ? -16.0 : -6.0, 0.0) * gap);
    over(c, second, (1.0 - smoothstep(-aa, aa, d)) * 0.09);
  } else if (type == 12) { // Aura: open arrow heads running clockwise.
    float seg = around / 16.0;
    float u = fract((along - t * 1.047 * r) / seg) * seg;
    float head = u - abs(d + 14.0) * 1.4;
    over(c, edge, band(head, 6.0, 20.0) * band(d, -28.0, 0.0));
    over(c, edge, inside * 0.035);
  } else { // Boss arena: posts, drawn raised. Only a thin line on the ground.
    over(c, edge, band(d, -3.0, 0.0) * 0.5);
  }

  // Frozen and stunned areas grow ice spikes past the edge.
  if (frozen && !strip) {
    float tooth = abs(fract(ang / TAU * 12.0) - 0.5) * 2.0;
    over(c, second, band(d, 0.0, 40.0 * pow(1.0 - tooth, 3.0)) * step(0.0, d));
  }
  // A spore wall's safe way through has no fill, only two green posts.
  if (strip && vLook.w > 0.0) {
    float off = abs(p.x - vLook.w);
    if (off < 160.0) c = vec4(0.0);
    over(c, colors[0], disc(vec2(off - 160.0, p.y), 20.0));
  }
  // Your own strike on the way: the edge, and a hand that turns once until it lands.
  if (mark) {
    c.a *= 0.55;
    float a = -PI * 0.5 + progress * TAU;
    vec2 dir = vec2(cos(a), sin(a));
    float on = dot(p, dir);
    if (!strip) over(c, edge, (1.0 - smoothstep(3.0, 3.0 + aa, abs(dot(p, vec2(-dir.y, dir.x))))) * step(0.0, on) * step(on, r) * 0.9);
    else over(c, edge, (1.0 - smoothstep(2.0, 2.0 + aa, abs(abs(p.y) - r * (1.0 - progress)))) * inside * 0.8);
  }

  if (teammate) {
    c.a *= 0.45;
    c.rgb *= 0.45;
    float near = strip ? 0.0 : step(abs(fract(ang / TAU * 4.0 + 0.5) - 0.5) * TAU / 4.0 * r, 7.0);
    over(c, vExtra.rgb, near * band(d, -30.0, 4.0));
  }

  // The icon sits in the middle, the second thing it does at the lower right.
  vec2 middle = strip ? p - vec2(len * 0.5, 0.0) : p;
  float showAt = type == 6 ? 150.0 : type == 7 ? 100.0 : 0.0;
  if (type != 10 && type != 13 && !bare && !mark && r >= showAt && r > (strip ? 30.0 : 55.0)) {
    float s_ = min(${ICON}.0, r * 0.75);
    icon(c, type, type == 8 || type == 11 || type == 9 ? middle - vec2(0.0, -r * 0.42) : middle, s_, edge, teammate ? 0.5 : 0.9);
    int also = int(vExtra.w + 0.5) - 1;
    if (also >= 0 && also < ${CIRCLE_TYPES.length}) icon(c, also, middle - vec2(s_ * 0.8, s_ * 0.6), s_ * 0.56, colors[also], teammate ? 0.5 : 0.9);
  }

  c.a *= alpha;
  if (c.a < 0.004) discard;
  gl_FragColor = vec4(c.rgb / max(c.a / alpha, 0.001), c.a);
}`;

const WARN_RIM_VERTEX = /* glsl */ `
attribute vec4 place;  // x, y, angle, type
attribute vec4 size;   // radius, length, half arc, progress
attribute vec4 look;   // alpha, flags, pulse, inside or gap
varying vec2 vAt;
varying vec4 vPlace, vSize, vLook;
void main() {
  int type = int(place.w + 0.5);
  int flags = int(look.y + 0.5);
  if ((type != 6 && type != 7) || look.z >= 0.0 || (flags & 1) != 0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  float r = size.x, len = size.y;
  float pad = 32.0;
  vec2 corner = position.xy;
  vec2 at = len > 0.0
    ? vec2((corner.x * 0.5 + 0.5) * (len + pad * 2.0) - pad, corner.y * (r + pad))
    : corner * (r + pad);
  float c = cos(place.z), s = sin(place.z);
  vec2 world = place.xy + mat2(c, s, -s, c) * at;
  vAt = len > 0.0 ? at : world - place.xy;
  vPlace = place; vSize = size; vLook = look;
  gl_Position = projectionMatrix * viewMatrix * vec4(world.x * ${S}, 0.06, world.y * ${S}, 1.0);
}`;

const WARN_RIM_FRAGMENT = /* glsl */ `
uniform vec3 colors[${CIRCLE_TYPES.length}];
uniform float time;
varying vec2 vAt;
varying vec4 vPlace, vSize, vLook;

float band(float x, float a, float b, float aa) {
  return smoothstep(a - aa, a + aa, x) * (1.0 - smoothstep(b - aa, b + aa, x));
}

void main() {
  float aa = max(0.6, length(fwidth(vAt)) * 0.8);
  int type = int(vPlace.w + 0.5);
  float r = vSize.x, len = vSize.y, half_ = vSize.z, progress = vSize.w;
  float alpha = vLook.x;
  bool strip = len > 0.0;
  vec2 p = vAt;
  if (strip && vLook.w > 0.0 && abs(p.x - vLook.w) < 160.0) discard;
  float d;
  if (strip) {
    vec2 q = abs(p - vec2(len * 0.5, 0.0)) - vec2(len * 0.5, r);
    d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  } else {
    float rad = length(p);
    d = rad - r;
    if (half_ > 0.0) {
      float ang = atan(p.y, p.x);
      float turn = atan(sin(ang - vPlace.z), cos(ang - vPlace.z));
      float side = (abs(turn) - half_) * rad;
      if (side > d) d = side;
    }
  }
  float width = type == 7 ? 6.0 : 4.5;
  float core = band(d, -width, 0.5, aa);
  float shadow = band(d, -width - 2.5, 2.5, aa) * (1.0 - core);
  float flash = progress > 0.8 ? 0.35 * step(0.5, fract(time * 3.0)) : 0.0;
  vec3 edge = mix(colors[type], vec3(1.0), flash);
  float aCore = core * 0.80 * alpha;
  float aShadow = shadow * 0.44 * alpha;
  float a = aCore + aShadow;
  vec3 rgb = (edge * aCore + vec3(0.04, 0.01, 0.01) * aShadow) / max(a, 0.001);

  // The clock of the warning, a pale line just inside the fixed edge: round a circle from the
  // top, across a cone's arc, or up both rails of a strip. Its share of the way is the share of
  // the time gone. In the last fifth it is thicker. A boss's line is split in two.
  if (progress > 0.0) {
    float s_, length_, inRun;
    if (strip) {
      s_ = p.x / len;
      length_ = len;
      inRun = step(0.0, p.x) * step(p.x, len);
    } else if (half_ > 0.0) {
      float ang = atan(p.y, p.x);
      float turn = atan(sin(ang - vPlace.z), cos(ang - vPlace.z));
      s_ = (turn + half_) / (2.0 * half_);
      length_ = 2.0 * half_ * r;
      inRun = step(abs(turn), half_);
    } else {
      s_ = fract((atan(p.y, p.x) + 1.5707963) / 6.2831853);
      length_ = 6.2831853 * r;
      inRun = 1.0;
    }
    float late = step(0.8, progress);
    float thick = mix(11.0, 18.0, late);
    float inner = -width - thick;
    // The newest stretch of the line is its head, which stands a little deeper.
    float head = band((progress - s_) * length_, 0.0, 34.0, aa) * inRun;
    float done = (1.0 - smoothstep(progress - aa / length_, progress + aa / length_, s_)) * inRun;
    float depth = inner - head * 9.0;
    // From the rails or the arc alone, not from a strip's ends or a cone's sides.
    float e = strip ? abs(p.y) - r : length(p) - r;
    float ink = band(e, depth - 4.0, -width + 1.0, aa) * done;
    float line = band(e, depth, -width - 1.0, aa) * done;
    if (type == 7) line *= 1.0 - band(e, depth + thick * 0.38, depth + thick * 0.62, aa);
    float inkA = ink * 0.85 * alpha;
    rgb = mix(rgb, vec3(0.02), inkA);
    a = max(a, inkA);
    float lineA = line * mix(0.9, 1.0, late) * alpha;
    rgb = mix(rgb, mix(vec3(1.0, 0.95, 0.8), vec3(1.0), late), lineA);
    a = max(a, lineA);
  }
  if (a < 0.01) discard;
  gl_FragColor = vec4(rgb, a);
}`;

/** An open shape that fades upward, for columns, walls and domes. */
function raisedMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `
      varying float vUp;
      varying vec3 vColor;
      void main() {
        vUp = position.y;
        vColor = instanceColor;
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying float vUp;
      varying vec3 vColor;
      void main() {
        gl_FragColor = vec4(vColor, pow(1.0 - clamp(vUp, 0.0, 1.0), 1.5));
      }`,
  });
}

class Raised {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private matrix = new THREE.Matrix4();
  private color = new THREE.Color();

  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, cap: number) {
    this.mesh = new THREE.InstancedMesh(geometry, material, cap);
    this.mesh.frustumCulled = false;
    this.mesh.setColorAt(0, this.color);
    this.mesh.count = 0;
    this.mesh.renderOrder = 4;
  }

  add(x: number, y: number, wide: number, tall: number, hex: number, alpha: number) {
    if (this.n >= this.mesh.instanceMatrix.count) return;
    this.matrix.makeScale(wide * S, tall * S, wide * S).setPosition(x * S, 0.02, y * S);
    this.mesh.setMatrixAt(this.n, this.matrix);
    this.mesh.setColorAt(this.n, this.color.setHex(hex).multiplyScalar(alpha));
    this.n++;
  }

  commit() {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    this.n = 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}

export class Circles {
  private geometry = new THREE.InstancedBufferGeometry();
  private attributes = ['place', 'size', 'look', 'extra'].map((name) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute(name, a);
    return a;
  });
  private list: { order: number; values: number[] }[] = [];
  private uniforms = {
    icons: { value: iconAtlas() },
    colors: { value: CIRCLE_TYPES.map((t) => new THREE.Color(COLORS[t][0])) },
    colors2: { value: CIRCLE_TYPES.map((t) => new THREE.Color(COLORS[t][1])) },
    time: { value: 0 },
  };
  private warnRim: THREE.Mesh;
  private columns: Raised;
  private domes: Raised;
  private spikes: Raised;
  private still = window.matchMedia('(prefers-reduced-motion: reduce)');
  private color = new THREE.Color();

  constructor(scene: THREE.Scene) {
    const quad = new THREE.PlaneGeometry(2, 2);
    this.geometry.index = quad.index;
    this.geometry.setAttribute('position', quad.attributes.position);
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    // Lies on the ground, so what stands on it covers it, and it never covers a body.
    const mesh = new THREE.Mesh(this.geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    // Crisp outer perimeter ring for enemy & boss warnings, drawn over crowds so danger edges stay readable.
    const rimMaterial = new THREE.ShaderMaterial({
      uniforms: { colors: this.uniforms.colors, time: this.uniforms.time },
      vertexShader: WARN_RIM_VERTEX, fragmentShader: WARN_RIM_FRAGMENT,
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    });
    this.warnRim = new THREE.Mesh(this.geometry, rimMaterial);
    this.warnRim.frustumCulled = false;
    this.warnRim.renderOrder = 6;
    const open = raisedMaterial();
    this.columns = new Raised(new THREE.CylinderGeometry(1, 1, 1, 40, 1, true).translate(0, 0.5, 0), open, 80);
    this.domes = new Raised(new THREE.SphereGeometry(1, 28, 8, 0, Math.PI * 2, 0, Math.PI / 2), open, 12);
    this.spikes = new Raised(new THREE.ConeGeometry(1, 1, 5, 1, true).translate(0, 0.5, 0), open, 200);
    scene.add(mesh, this.warnRim, this.columns.mesh, this.domes.mesh, this.spikes.mesh);
  }

  begin(seconds: number) {
    this.list.length = 0;
    this.uniforms.time.value = this.still.matches ? 0 : seconds % 600;
  }

  add(c: Circle) {
    const type = CIRCLE_TYPES.indexOf(c.type);
    const flags = (c.mark ? 1 : 0) | (c.frozen ? 2 : 0) | (c.bare ? 4 : 0) | (c.seat !== undefined ? 8 : 0);
    this.color.setHex(c.seat ?? 0xffffff);
    const pulsing = c.pulse !== undefined;
    // Warnings and anything that concerns your survival are drawn last, over the rest.
    this.list.push({
      order: DRAW_ORDER.length - DRAW_ORDER.indexOf(c.type) - (pulsing ? 0.5 : 0),
      values: [
        c.x, c.y, c.angle ?? 0, type,
        c.r, c.len ?? 0, (c.arc ?? 0) / 2, c.progress ?? 0,
        c.alpha ?? 1, flags, c.pulse ?? -1, c.inside ?? c.gap ?? 0,
        this.color.r, this.color.g, this.color.b, c.also ? CIRCLE_TYPES.indexOf(c.also) + 1 : 0,
      ],
    });
    if (!pulsing && !c.len && !c.mark) this.raise(c);
  }

  /** The ring under a hero, in their seat colour. Yours is thicker. */
  owner(x: number, y: number, seat: number, mine: boolean) {
    this.color.setHex(seat);
    this.list.push({
      order: -1,
      values: [x, y, 0, OWNER, 60, 0, 0, mine ? 1 : 0, mine ? 1 : 0.75, 0, -1, 0, this.color.r, this.color.g, this.color.b, 0],
    });
  }

  private raise(c: Circle) {
    const [color] = COLORS[c.type];
    const faint = c.seat !== undefined ? 0.45 : 1;
    if (c.type === 'shield' && !c.bare) this.domes.add(c.x, c.y, c.r, c.r * 0.35, color, 0.16 * faint);
    else if (c.type === 'quest' && !c.bare) this.columns.add(c.x, c.y, c.r, 60, color, 0.2);
    else if (c.type === 'chest') this.columns.add(c.x, c.y, c.r, 260, COLORS.chest[1], 0.13);
    else if (c.type === 'revive') this.columns.add(c.x, c.y, c.r, 240, color, 0.14);
    else if (c.type === 'warnEnemy' && !c.arc) this.columns.add(c.x, c.y, c.r, 45, color, 0.35);
    else if (c.type === 'warnBoss' && !c.arc) this.columns.add(c.x, c.y, c.r, 60, color, 0.35);
    else if (c.type === 'slow' && c.frozen) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        this.spikes.add(c.x + Math.cos(a) * c.r, c.y + Math.sin(a) * c.r, 9, 40, color, 0.8 * faint);
      }
    } else if (c.type === 'arena') {
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * Math.PI * 2;
        this.spikes.add(c.x + Math.cos(a) * c.r, c.y + Math.sin(a) * c.r, 8, 70, color, 0.9);
      }
    }
  }

  commit() {
    this.list.sort((a, b) => a.order - b.order);
    const n = Math.min(CAP, this.list.length);
    let hasWarn = false;
    for (let i = 0; i < n; i++) {
      const { values } = this.list[this.list.length - n + i];
      const t = values[3];
      if ((t === 6 || t === 7) && values[10] < 0 && (values[9] & 1) === 0) hasWarn = true;
      for (let k = 0; k < 4; k++) (this.attributes[k].array as Float32Array).set(values.slice(k * 4, k * 4 + 4), i * 4);
    }
    for (const a of this.attributes) a.needsUpdate = true;
    this.geometry.instanceCount = n;
    this.warnRim.visible = hasWarn;
    this.columns.commit();
    this.domes.commit();
    this.spikes.commit();
  }

  clear() {
    this.begin(0);
    this.commit();
  }
}
