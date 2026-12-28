import * as T from 'three';
import { describe, expect, it } from 'vitest';
import type { HeroId } from '../../../shared/types';
import { costume } from '../heroMesh';
import { ARM, FORE, faceOf, head, limb, seat, SHIN, THIGH, torso, wrapped, type Who } from './anatomy';
import { infected, kinds, wrapPatch, type Variant } from './infected';
import data from './landmarks.json';
import { joints, SHEET } from './rig';
import { patterns } from './wardrobe';

const heroes = Object.keys(patterns) as HeroId[];
const everyone = Object.keys(data.heads) as Who[];
const variants = Object.values(kinds).flatMap((k) => k.bodies) as Variant[];

/** How far a head stands out at a height and a distance from its middle, both in centimetres of a head of size one. */
function depths(who: Who) {
  const f = faceOf(who), { clay, balls } = head(f, wrapped), at = seat(f), origin = at(0, 0, 0);
  const mesh = new T.Mesh(clay.solid(), new T.MeshBasicMaterial({ side: T.DoubleSide })), ray = new T.Raycaster();
  const hit = (x: number, h: number, way: 1 | -1 = 1) => {
    ray.set(new T.Vector3(x * f.size, at(0, h, 0)[1], way * 60), new T.Vector3(0, 0, -way));
    const found = ray.intersectObject(mesh)[0];
    return found ? (found.point.z - origin[2]) / f.size : NaN;
  };
  return { f, hit, ball: Math.max(...balls.map((b) => (b.at[2] + b.r - origin[2]) / f.size)) };
}

describe('heads', () => {
  it.each(everyone)('gives %s a profile of brow, bridge, nose, lips, chin and neck', (who) => {
    const { f, hit, ball } = depths(who), whole = (f.broken ?? 0) < 0.3;
    const brow = hit(0, 13.5), bridge = hit(0, 11.4), lips = hit(0, 6), neck = hit(0, -4.6);
    // A jaw that hangs open carries the chin down with it.
    const chin = Math.max(...[1.7, 0.8, 0, -0.8, -1.6].slice(0, f.gape ? 5 : 1).map((h) => hit(0, h)));
    const tip = Math.max(...[7.6, 8, 8.4, 8.8, 9.2].map((h) => Math.max(hit(0, h), hit(0.3, h), hit(-0.3, h))));
    const cheek = (hit(3.7, 8.6) + hit(-3.7, 8.6)) / 2;
    for (const z of [brow, bridge, lips, chin, neck, tip, cheek]) expect(z).toBeGreaterThan(0);
    // The nose leaves the plane of the cheeks, less so where it is broken.
    expect(tip - cheek).toBeGreaterThan(whole ? 1.9 : 0.8);
    expect(tip - cheek).toBeLessThan(5);
    if (whole) {
      expect(tip - bridge).toBeGreaterThan(0.8);
      expect(tip - lips).toBeGreaterThan(0.5);
    }
    // The jaw stands well clear of the neck, and the eyes lie behind the brow.
    expect(chin - neck).toBeGreaterThan(2.4);
    expect(brow - ball).toBeGreaterThan(0.25);
    expect(brow - ball).toBeLessThan(3);
    // A skull has a back, and it bulges out over the nape.
    expect(-hit(0, 12, -1)).toBeGreaterThan(6.4);
    expect(-hit(0, 12, -1) + hit(0, -3, -1)).toBeGreaterThan(0.6);
  });

  it('gives every face an outline of its own', () => {
    const sampled = everyone.map((who) => {
      const { hit, f } = depths(who);
      return [13.5, 11.4, 10, 8.4, 6, 4, 1.7].flatMap((h) => [hit(0, h), hit(3.7, h)]).map((z) => (Number.isFinite(z) ? z * f.size : 0));
    });
    for (let i = 0; i < sampled.length; i++) for (let j = 0; j < i; j++) {
      const apart = Math.max(...sampled[i].map((z, k) => Math.abs(z - sampled[j][k])));
      expect(apart, `${everyone[i]} and ${everyone[j]}`).toBeGreaterThan(0.2);
    }
  });

  it('unrolls the paint evenly, so that no temple or jaw is stretched', () => {
    const { columns } = data;
    for (let i = 1; i < columns.length; i++) {
      const wide = (wrapped(columns[i], 10)[0] - wrapped(columns[i - 1], 10)[0]) / (columns[i] - columns[i - 1]);
      expect(wide).toBeCloseTo((wrapped(180, 10)[0] - wrapped(-180, 10)[0]) / 360, 6);
    }
  });
});

describe('bodies', () => {
  const width = (ring: { at: readonly (readonly number[])[] }) => Math.max(...ring.at.map((p) => p[0]));
  const deep = (ring: { at: readonly (readonly number[])[] }) => [Math.max(...ring.at.map((p) => p[2])), Math.min(...ring.at.map((p) => p[2]))];

  it.each(heroes)('shapes the trunk of %s: chest, waist and seat, with a front and a back of their own', (id) => {
    const [seatAt, waist, chest, collar] = torso(patterns[id].build, [-5, 10, 34, 50]);
    expect(width(collar)).toBeLessThan(width(chest) * 0.85);
    expect(width(waist)).toBeLessThan(width(chest) * 1.02);
    expect(deep(chest)[0] - deep(collar)[0]).toBeGreaterThan(3);
    // The shoulder blades stand further back than the small of the back does, and so does the seat.
    expect(deep(waist)[1] - deep(chest)[1]).toBeGreaterThan(1.5);
    expect(deep(waist)[1] - deep(seatAt)[1]).toBeGreaterThan(1.5);
    expect(deep(chest)[0]).toBeGreaterThan(8);
  });

  it('gives limbs muscle: a wrist, a calf that bulges behind and thighs that are fuller above', () => {
    const at = (table: Parameters<typeof limb>[0], y: number) => { const [r] = limb(table, 1, [y], 1); return { front: deep(r)[0], back: -deep(r)[1], wide: width(r) }; };
    expect(at(FORE, -30).wide).toBeLessThan(at(FORE, -9).wide * 0.6);
    expect(at(SHIN, -15).back).toBeGreaterThan(at(SHIN, -15).front * 1.5);
    expect(at(SHIN, -15).back).toBeGreaterThan(at(SHIN, -38).back * 1.8);
    expect(at(THIGH, -12).wide).toBeGreaterThan(at(THIGH, -42).wide * 1.3);
    expect(at(ARM, -14).front).toBeGreaterThan(at(ARM, -33).front * 1.2);
  });
});

const WRAP = [720, 728, 1040, 1016] as const;
/** The painted corners that lie on the unrolled head, by whether a head or a neck wears them. */
function onWrap(g: T.BufferGeometry) {
  const { uv, position, skinIndex, surface } = g.attributes, worn: number[] = [], strays: number[] = [];
  let outside = 0;
  for (let i = 0; i < position.count; i++) {
    if (!surface.getX(i)) continue; // plain colour
    const x = uv.getX(i) * SHEET.width, y = (1 - uv.getY(i)) * SHEET.height;
    if (x < -0.01 || x > SHEET.width + 0.01 || y < -0.01 || y > SHEET.height + 0.01) outside++;
    if (x <= WRAP[0] || x >= WRAP[2] || y <= WRAP[1] || y >= WRAP[3]) continue;
    (['head', 'spine'].includes(joints[skinIndex.getX(i)]) ? worn : strays).push(i);
  }
  return { worn, strays, outside };
}
const sound = (g: T.BufferGeometry) => {
  const { position, normal } = g.attributes, p = position.array, n = normal.array;
  expect(p.every(Number.isFinite) && n.every(Number.isFinite)).toBe(true);
  // The front of nearly every triangle faces the way its normals do. Only creases may disagree.
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), m = new T.Vector3();
  let wrong = 0;
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i); b.fromBufferAttribute(position, i + 1).sub(a); c.fromBufferAttribute(position, i + 2).sub(a);
    b.cross(c);
    m.fromBufferAttribute(normal, i);
    for (const k of [1, 2]) m.add(a.fromBufferAttribute(normal, i + k));
    if (b.length() > 1e-3 && b.normalize().dot(m.normalize()) < -0.2) wrong++;
  }
  expect(wrong / (position.count / 3)).toBeLessThan(0.02);
};

describe('models', () => {
  it.each(heroes)('keeps %s sound, inside 9,000 triangles in both forms, and the head paint to the head', (id) => {
    for (const evolved of [false, true]) {
      const g = costume(id, evolved);
      sound(g);
      expect(g.attributes.position.count / 3).toBeLessThanOrEqual(9000);
      const { worn, strays, outside } = onWrap(g);
      expect(strays).toEqual([]);
      expect(outside).toBe(0);
      if (id !== 'torven' && id !== 'ombru') expect(worn.length).toBeGreaterThan(300);
      g.dispose();
    }
  });

  it.each([['close by', false], ['far off', true]] as const)('shows no inside of the second neck of the Brute from any side, %s', (_, far) => {
    const g = infected('joined', far), { position, rig } = g.attributes, corners: number[] = [];
    for (let i = 0; i < position.count; i++) if (joints[rig.getX(i)] === 'spine') corners.push(position.getX(i), position.getY(i), position.getZ(i));
    const body = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(corners, 3));
    const mesh = new T.Mesh(body, new T.MeshBasicMaterial({ side: T.DoubleSide })), ray = new T.Raycaster(), neck = new T.Vector3(-43, 47, 22.5);
    let seen = 0, inside = 0;
    for (const lift of [0, 0.5]) for (let turn = 0; turn < 8; turn++) {
      const a = turn * Math.PI / 4, way = new T.Vector3(Math.sin(a) * Math.cos(lift), Math.sin(lift), Math.cos(a) * Math.cos(lift));
      const right = new T.Vector3(0, 1, 0).cross(way).normalize(), up = way.clone().cross(right);
      for (let x = -14; x <= 14; x += 2) for (let y = -14; y <= 14; y += 2) {
        ray.set(neck.clone().addScaledVector(right, x).addScaledVector(up, y).addScaledVector(way, 200), way.clone().negate());
        const hit = ray.intersectObject(mesh)[0];
        if (!hit || hit.point.distanceTo(neck) > 16) continue;
        seen++;
        if (hit.face!.normal.dot(way) < 0) inside++;
      }
    }
    expect(seen).toBeGreaterThan(500);
    expect(inside).toBe(0);
    g.dispose(); body.dispose();
  });

  it('raises the ram of the evolved shield over the rim and spreads its rails past both edges', () => {
    const reach = (evolved: boolean) => {
      const g = costume('brontel', evolved), { position, skinIndex } = g.attributes, box = new T.Box3();
      for (let i = 0; i < position.count; i++) if (joints[skinIndex.getX(i)] === 'handL') box.expandByPoint(new T.Vector3().fromBufferAttribute(position, i));
      g.dispose();
      return box;
    };
    const base = reach(false), evolved = reach(true);
    expect(evolved.max.y - base.max.y).toBeGreaterThan(15);
    expect(evolved.max.x - base.max.x).toBeGreaterThan(4);
    expect(base.min.x - evolved.min.x).toBeGreaterThan(4);
  });

  it.each(variants)('keeps the %s sound, and light enough for a crowd', (look) => {
    const near = infected(look), far = infected(look, true), big = look === 'joined';
    for (const g of [near, far]) {
      sound(g);
      const cell = variants.indexOf(look) % 4, row = variants.indexOf(look) >> 2;
      const { uv, rig } = g.attributes as Record<string, T.BufferAttribute>;
      let head = 0, outside = 0;
      for (let i = 0; i < uv.count; i++) {
        if (!rig.getY(i)) continue;
        const x = uv.getX(i) * 2048 - cell * 512, y = (1 - uv.getY(i)) * 1024 - row * 512;
        // Everyone wears their own square of the picture.
        if (x < -0.01 || x > 512.01 || y < -0.01 || y > 512.01) outside++;
        if (x > wrapPatch.x && y < wrapPatch.height) head++;
      }
      expect(outside).toBe(0);
      expect(head).toBeGreaterThan(200);
    }
    const count = (g: T.BufferGeometry) => g.attributes.position.count / 3;
    expect(count(near)).toBeLessThanOrEqual(big ? 5200 : 3900);
    expect(count(far)).toBeLessThanOrEqual(big ? 1600 : 950);
    expect(count(near)).toBeGreaterThan(count(far) * 3);
    near.dispose(); far.dispose();
  });
});
