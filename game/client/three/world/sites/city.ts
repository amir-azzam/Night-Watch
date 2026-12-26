import { along, Finish as F, iron, Leaf, type Model, noise, sides } from '../model';
import { jersey, sandbags } from '../army';
import { bush, litter, tuft } from '../nature';
import { scrap, sacks } from '../kit';
import { containers } from '../structures';
import { bus, car, van } from '../vehicles';
import { barricade, block, bin, kiosk, lamp, planterBox, signal, streetTree } from '../street';
import { edges, footings, grate, kerbs, scraps } from '../dressing';
import type { Plot } from '../ground';
import type { Grounds, Site } from '../site';

const gold = [0xb8862e, 0x9a6a28, 0xc79a3a, 0x7a5a2a, 0xa8782c], green = [0xb4b872, 0x9aa668, 0xc4b46c, 0x8c9a62];

/**
 * Pavements in metres. They follow the sim's ground images, with round corners, and reach out to the
 * lamps and trees that stand just past those images.
 */
const walks: Plot[] = [
  [-8, -8, 64, 9.28, 0.2], [-8, 46.08, 64, 9, 0.2], [-8, -8, 10.56, 64, 0.2], [44.8, -8, 12, 64, 0.2],
  [15.36, 5.12, 16.64, 12.8, 1.1], [7.68, 5.12, 5.12, 7.68, 1.1], [7.68, 15.36, 12.8, 6.4, 1.3], [34.56, 5.12, 5.12, 11.52, 1.1],
  [26.88, 16.64, 12.8, 5.12, 1.3], [7.68, 28.16, 6.4, 5.12, 1.1], [13, 28.16, 7.48, 2.7, 1.3], [7.68, 39.68, 3.84, 1.95, 0.8], [16.64, 39.68, 3.84, 1.95, 0.8],
  [26.88, 28.16, 12.8, 2.56, 1.3], [26.88, 28.16, 2.56, 12.8, 1.1], [37.12, 28.16, 2.56, 12.8, 1.1], [26.88, 38.4, 12.8, 2.56, 1.1],
  [18.6, 20.9, 2.5, 2.4, 1.2], [26.25, 20.9, 2.5, 2.4, 1.2],
];
const corners = [[19.75, 22.35, 0.3], [27.6, 22.35, -0.3], [19.7, 29.0, -0.3], [27.75, 29.0, 0.3]];

function curbside(g: Grounds) {
  const { at, clear } = g;
  kerbs(g, walks, 0x74716d, (x, z, yaw, i) => {
    const m = at(x, z), k = noise(i * 3.1);
    if (k > 0.24) litter(m, x, z, 0.36, k > 0.7 ? 12 : 6, i * 3, gold, 1.35);
    if (k < 0.34 && clear(x, z, 0.1)) tuft(m, x - Math.sin(yaw) * 0.16, z - Math.cos(yaw) * 0.16, 0.22 + noise(i) * 0.24, i, green[i % 4], i % 5 === 0 ? Leaf.Weed : Leaf.Turf);
    if (i % 31 === 7) grate(m, x + Math.sin(yaw) * 0.16, z + Math.cos(yaw) * 0.16, yaw, 0.62, 0.3);
  });
  // Red knobbled bricks where people step down to the crossing.
  for (const [x, z, yaw] of corners) at(x, z).box(0x7d4a42, 0.72, 0.014, 0.5, x, 0, z, F.Brick, 0, yaw);
}

/** Street fronts past the edge that stops people. To the south only low things, so nothing hides the fight. */
function skyline(g: Grounds) {
  const { at } = g;
  for (let i = 0; i < 8; i++) {
    const w = 5.4 + noise(i * 3) * 1.2, x = -2.6 + i * 7.5;
    at(x, -2).at(x, 0, -2.75, 0, () => block(i % 3 === 1 ? 'flats' : 'shop')(at(x, -2), w, 4.7, noise(i * 5 + 2)));
  }
  for (const side of sides) for (let i = 0; i < 6; i++) {
    const z = 4 + i * 8, x = side < 0 ? -3.1 : 51.1, m = at(x, z);
    m.at(x, 0, z, -side * Math.PI / 2, () => block(i % 2 ? 'shop' : 'flats')(m, 6.4, 4.6, noise(i * 7 + side)));
  }
  edges(g, 0.4, (m, edge, i) => {
    litter(m, 0, -0.1, 1.4, 14, i * 7 + edge, gold);
    if (edge !== 2) {
      if (i % 3 === 0) { bin(m, 0.9, 0.12); planterBox(m, -0.5, 0.1, 1.1, 0.3, 0.3, i + edge); }
      for (let k = 0; k < 3; k++) tuft(m, k - 1.1, 0.2, 0.4, i * 5 + k, green[k]);
      return;
    }
    // A low rail, a hedge gone wild, and cars left in the street behind it.
    for (const y of [0.24, 0.48]) m.pipe(iron, [-1.5, y, 0], [1.5, y, 0], 0.02, F.Rust, 6);
    for (const x of [-1.5, 0]) m.post(iron, 0.03, 0.56, x, 0, 0, F.Rust, 7);
    for (let k = 0; k < 4; k++) bush(m, k * 0.8 - 1.2, -0.45, 0.5 + noise(i + k) * 0.2, i * 5 + k, k % 2 ? 0xb8b070 : 0x9aa668, k % 3 ? Leaf.Shrub : Leaf.Oak);
    if (i % 3 === 1) m.at(0, 0, -2.6, Math.PI, () => (i % 2 ? car : van(false))(m, 2.3, 0.86, noise(i)));
  });
}

function dress(g: Grounds) {
  const { at, clear } = g;
  curbside(g);
  skyline(g);
  footings(g, { tints: green, size: 0.34 }, gold, 0.75, /lamp|barricade/);
  // Weeds in the cracks and leaves that the wind left.
  for (let i = 0; i < 620; i++) {
    const x = noise(i * 7.7) * 47 + 0.5, z = noise(i * 3.3) * 47 + 0.5;
    if (!clear(x, z, 0.15)) continue;
    if (i % 3) litter(at(x, z), x, z, 0.5 + noise(i) * 0.4, 5 + i % 6, i, gold, 1.35);
    else tuft(at(x, z), x, z, 0.16 + noise(i) * 0.16, i, green[i % 4], i % 4 ? Leaf.Turf : Leaf.Weed);
  }
  scraps(g, ['papers', 'chips', 'tins', 'bricks', 'canvas', 'sheets', 'papers', 'lid', 'chips', 'planks', 'sacks', 'papers', 'tyre', 'pallet', 'tins'], 130, (x, z) => Math.abs(z - 24.9) > 2.6 || noise(x * 7) > 0.6);
  // What the army left at the crossing: hoses, a cable and flat sacks.
  const m = at(22, 23);
  m.hose(0x2b2825, [[20.6, 0.02, 22.9], [22.3, 0.02, 23.7], [24.6, 0.02, 23.1], [27, 0.02, 22.9]], 0.02, F.Plain, 5);
  for (const [x, z] of [[21.3, 19.5], [26.1, 19.6], [15.2, 26.7]]) at(x, z).at(x, 0, z, x, () => sacks(at(x, z), 0.8, 0.3, 1, x * 3, 0xa28c68));
  scrap(at(21, 27.4), 'papers', 21, 27.4, 1, 3);
}

export const city: Site = {
  soils: { asphalt: 0 },
  base: 0,
  reach: [4, 3.2, 3.2, 4],
  laid: [0, 1, 1, 0],
  gain: [[1.04, 1, 0.84], 0.88, 0.86, 0.9],
  ease: [0.62, 0.55, 0.8, 0.34],
  cracks: [1, 0.5, 0.45, 0],
  ragged: 0.02,
  damp: 1,
  sky: 0x5b6474,
  skip: /^puddle$/,
  paint(p, map) {
    for (const plot of walks) p.slab(1, plot);
    p.area(2, 16.64, 6.4, 14.08, 10.24);
    p.area(2, 21.76, 16.6, 3.84, 3.9);
    p.area(2, 34.9, 10.24, 4.4, 5.6);
    p.slab(0, [29.44, 30.72, 7.68, 7.68, 0.3]);
    for (const d of map.decals) if (/puddle/.test(d.image)) p.puddle(d.x / 100, d.y / 100, 1.15 * d.scale, 0.72 * d.scale, d.x);
    // Water stands in the gutters and round the crossing.
    for (const [x, z, a, b] of [[22, 25.3, 1.1, 0.6], [25.6, 22.9, 1.2, 0.5], [21.4, 22.6, 0.8, 0.4], [18, 22.1, 1.4, 0.34], [29.5, 22.2, 1.5, 0.36], [31, 27.8, 1.6, 0.34], [16.5, 27.8, 1.5, 0.36], [26.4, 30.5, 0.34, 1.2],
      [20.9, 31, 0.34, 1.3], [6.9, 20, 0.4, 1.5], [40.3, 20, 0.4, 1.5], [33.2, 9, 0.5, 1.2], [14, 9, 0.5, 1.4], [23, 11.8, 0.9, 0.5], [27.6, 7.9, 0.8, 0.4], [24.2, 34, 0.6, 1.1], [11, 25.6, 1.2, 0.5], [37.5, 25.5, 1.1, 0.5]]) p.puddle(x, z, a, b);
    for (let i = 0; i < 130; i++) p.litter(noise(i * 5.1) * 48, noise(i * 8.3) * 48, 0.5 + noise(i) * 0.9);
  },
  builder(name, prop) {
    switch (name) {
      case 'rooftop_apt': return block('flats');
      case 'rooftop_shop_a': case 'rooftop_shop_b': return block('shop');
      case 'kiosk_booth': case 'kiosk_booth_angled': return kiosk;
      case 'street_tree': case 'street_tree_angled': return streetTree;
      case 'lamp_post': return Math.abs(prop.x - 2368) < 345 && Math.abs(prop.y - 2500) < 360 ? signal : lamp;
      case 'sandbag_wall': return sandbags;
      case 'jersey_barrier_h': case 'jersey_barrier_v': return along((m: Model, w, d, s) => jersey(m, w, d, 0.62, s, 0x9a4a3a));
      case 'road_barricade': return barricade;
      case 'car_wreck_h': case 'car_wreck_v': case 'car_rusted_h': return car;
      case 'van_wreck_h': return van(false);
      case 'bus_wreck_h': case 'bus_wreck_angled': return bus;
      case 'shipping_container': case 'shipping_container_angled': return containers(false);
    }
  },
  dress,
};
