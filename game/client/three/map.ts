// Builds one map: tiled ground, decals, a 3D blocker on every solid rectangle of the sim, and the
// few flat things that do not block.
import * as THREE from 'three';
import { MAP_SIZE, MAPS, type MapDef, type MapId, type Rect } from '../../shared/data/map';
import { builderFor, noise, rubble, type Built } from './props';
import { V4_PROPS } from './propsV4';
import { box, glowing, merge, mesh, painted } from './shapes';
import { PITCH, S } from './stage';

/** Side of one merged chunk of low props, in world units, so what is off screen is skipped. */
const CHUNK = 12;
/** Props at least this tall fade when they hide your hero. */
const TALL = 1.1;

/**
 * The prop materials, with one more vertex number: `ghost` 1 keeps only one pixel in four, so a
 * prop can fade without leaving the merged mesh it is part of.
 */
function ghostable<M extends THREE.Material>(base: M): M {
  const material = base.clone() as M;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float ghost;\nvarying float vGhost;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGhost = ghost;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGhost;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vGhost > 0.5 && mod(floor(gl_FragCoord.x) + 2.0 * floor(gl_FragCoord.y), 4.0) > 0.5) discard;');
  };
  material.customProgramCacheKey = () => 'ghost';
  return material;
}
const propPainted = ghostable(painted);
const propGlowing = ghostable(glowing);

/** A tall prop's share of the merged meshes: which vertices to fade, and when. */
interface Tall { parts: { mesh: THREE.Mesh; from: number; count: number }[]; rect: Rect; reach: number; faded: boolean }

interface Chunk { solid: THREE.BufferGeometry[]; glow: THREE.BufferGeometry[]; tall: { tall: Tall; solid: [number, number]; glow: [number, number] }[] }

const unfaded = (g: THREE.BufferGeometry) => g.setAttribute('ghost', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1));
const vertices = (list: THREE.BufferGeometry[]) => list.reduce((n, g) => n + g.attributes.position.count, 0);

/**
 * The v4 art, for the images of each map that it replaces. `size` keeps the old footprint in image
 * pixels (for ground, the size of one tile), and `turn` rotates the art a quarter turn. An image
 * with several files takes them in turn. Images not listed here are drawn as before.
 */
interface Art { files: string[]; size?: [number, number]; turn?: boolean }
const tile = (file: string): Art => ({ files: [file], size: [512, 512] });
const CAMP_OIL = 'camp/oil';
const ART: Partial<Record<MapId, Record<string, Art>>> = {
  city: {
    asphalt: tile('city/asphalt'), sidewalk: tile('city/sidewalk'), plaza_tile: tile('city/plaza_tile'),
    crosswalk: { files: ['city/crossing'], size: [340, 181], turn: true },
    manhole: { files: ['city/manhole'], size: [110, 110] },
    crack_road: { files: ['city/crack'], size: [240, 240] },
    rubble_scuff: { files: ['city/newsprint'], size: [200, 200] },
    oil_stain: { files: [CAMP_OIL], size: [240, 176] },
  },
  camp: {
    grass: tile('camp/grass'), mud: tile('camp/mud'), gravel: tile('camp/gravel'),
    tracks: { files: ['camp/tracks'], size: [190, 240], turn: true },
    spill: { files: [CAMP_OIL], size: [200, 146] },
    scatter: { files: ['camp/casings', 'camp/rations'], size: [120, 120] },
  },
  farm: {
    grass: tile('farm/grass'), field: tile('farm/field'), dirt: tile('farm/dirt'),
    tracks: { files: ['camp/tracks'], size: [190, 240], turn: true },
    scatter: { files: ['farm/leaves', 'farm/straw', 'farm/stones', 'farm/planks'], size: [120, 120] },
  },
  hospital: {
    wet_asphalt: tile('hospital/wet_asphalt'), stained_concrete: tile('hospital/stained_concrete'), dead_lawn: tile('camp/grass'),
    // Eight slabs across the image, and a slab is 60 units.
    pale_paving: { files: ['hospital/pale_paving'], size: [480, 480] },
    ...Object.fromEntries(['bay_lines', 'parking_lines', 'puddle', 'gel_drag', 'tire_marks', 'wet_papers'].map((n) => [n, { files: [`hospital/${n}`] }])),
    green_plus: { files: ['camp/green_plus'] },
  },
  railyard: {
    track_ballast: tile('railyard/track_ballast'), cinder_dirt: tile('railyard/cinder_dirt'), oil_concrete: tile('railyard/oil_concrete'),
    ...Object.fromEntries(['turntable', 'board_crossing', 'cinder_heap', 'hard_hats', 'gel_veins'].map((n) => [n, { files: [`railyard/${n}`] }])),
    // `size` is one length of track: 256 along the line, 140 across.
    track: { files: ['railyard/track'], size: [256, 140] },
    oil_stain: { files: [CAMP_OIL] },
  },
};

/** Where to load an image of a map from, and how to lay it down. `n` picks among several. */
function artFor(map: MapId, image: string, n: number) {
  const art = ART[map]?.[image.replace(/^ground\/|\.png$/g, '')];
  if (!art) return { url: `maps/${map}/${image}`, size: undefined, turn: false };
  return { url: `maps/v4/${art.files[n % art.files.length]}.webp`, size: art.size, turn: !!art.turn };
}

export class MapScene {
  id: MapId | null = null;
  private root = new THREE.Group();
  private tall: Tall[] = [];
  private textures = new Map<string, Promise<THREE.Texture>>();
  private loader = new THREE.TextureLoader();

  constructor(scene: THREE.Scene) {
    scene.add(this.root);
  }

  show(id: MapId) {
    if (id === this.id) return false;
    this.id = id;
    this.clear();
    this.build(MAPS[id]);
    return true;
  }

  private clear() {
    this.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      // The shared prop materials stay. Ground and decal materials belong to this map.
      if (o.userData.own) (o.material as THREE.Material).dispose();
    });
    this.root.clear();
    this.tall = [];
  }

  private texture(url: string) {
    let found = this.textures.get(url);
    if (!found) {
      found = this.loader.loadAsync(url).then((t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = 8;
        t.flipY = false;
        return t;
      });
      this.textures.set(url, found);
    }
    return found;
  }

  /**
   * One mesh of flat textured rectangles that share an image. Corners are in sim units, and each
   * rectangle is worked out once the image size is known.
   */
  private flats(map: MapId, url: string, decal: boolean, quads: ((w: number, h: number) => { corners: [number, number][]; uv: number[]; y: number })[]) {
    void this.texture(url).then((t) => {
      if (this.id !== map) return;
      const picture = t.image as { width: number; height: number };
      const position: number[] = [], uv: number[] = [], index: number[] = [];
      quads.forEach((quad, i) => {
        const made = quad(picture.width, picture.height);
        for (const [cx, cz] of made.corners) position.push(cx * S, made.y, cz * S);
        uv.push(...made.uv);
        index.push(...[0, 2, 1, 0, 3, 2].map((k) => k + i * 4));
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(index);
      const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: t, transparent: decal, depthWrite: !decal }));
      m.receiveShadow = true;
      m.renderOrder = decal ? -50 : -100;
      m.userData.own = true;
      this.root.add(m);
    });
  }

  private ground(map: MapDef) {
    const groups = new Map<string, { url: string; decal: boolean; quads: Parameters<MapScene['flats']>[3] }>();
    const group = (url: string, decal: boolean) => {
      const key = `${decal} ${url}`;
      let found = groups.get(key);
      if (!found) groups.set(key, (found = { url, decal, quads: [] }));
      return found.quads;
    };
    map.ground.forEach((ground, i) => {
      const [x, y, w, h] = ground.rect;
      const corners: [number, number][] = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
      // Tiles are anchored at the world origin, so neighbouring rects of one texture line up.
      // Later rects lie a hair higher, so they cover earlier ones.
      const art = artFor(map.id, ground.texture, i);
      group(art.url, false).push((tw, th) => {
        const [w2, h2] = art.size ?? [tw, th];
        return { corners, uv: corners.flatMap(([cx, cy]) => [cx / w2, cy / h2]), y: i * 0.001 };
      });
    });
    // Rails: the image repeats along each line.
    for (const track of map.tracks ?? []) {
      const art = artFor(map.id, track.image, 0);
      const [length, across] = art.size ?? [256, 140];
      for (const [x0, y0, x1, y1] of track.lines) {
        const long = Math.hypot(x1 - x0, y1 - y0);
        const nx = (-(y1 - y0) / long) * (across / 2), ny = ((x1 - x0) / long) * (across / 2);
        group(art.url, true).push(() => ({
          corners: [[x0 - nx, y0 - ny], [x1 - nx, y1 - ny], [x1 + nx, y1 + ny], [x0 + nx, y0 + ny]],
          uv: [0, 0, long / length, 0, long / length, 1, 0, 1], y: 0.01,
        }));
      }
    }
    map.decals.forEach((decal, i) => {
      const art = artFor(map.id, decal.image, i);
      group(art.url, true).push((tw, th) => {
        // New art keeps the footprint of the image it replaces.
        const [pw, ph] = (decal.size as [number, number] | undefined) ?? art.size ?? [tw, th];
        const size = new THREE.Vector2(pw * decal.scale, ph * decal.scale);
        const cos = Math.cos(decal.rot), sin = Math.sin(decal.rot);
        const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]): [number, number] => {
          const dx = (sx * size.x) / 2, dy = (sy * size.y) / 2;
          return [decal.x + dx * cos - dy * sin, decal.y + dx * sin + dy * cos];
        });
        return { corners, uv: art.turn ? [0, 1, 0, 0, 1, 0, 1, 1] : [0, 0, 1, 0, 1, 1, 0, 1], y: 0.012 + (i % 40) * 0.0002 };
      });
    });
    for (const g of groups.values()) this.flats(map.id, g.url, g.decal, g.quads);
  }

  private build(map: MapDef) {
    const edge = 1400;
    // Beyond the fence: dark ground, so the edge of the map reads as an edge.
    const outside = new THREE.Mesh(
      new THREE.PlaneGeometry((MAP_SIZE + edge * 2) * S, (MAP_SIZE + edge * 2) * S).rotateX(-Math.PI / 2),
      new THREE.MeshLambertMaterial({ color: 0x0d0f10 }),
    );
    outside.position.set((MAP_SIZE / 2) * S, -0.03, (MAP_SIZE / 2) * S);
    outside.userData.own = true;
    this.root.add(outside);
    this.ground(map);

    // Props are merged by chunk, so a whole block of them is one draw.
    const chunks = new Map<string, Chunk>();
    const place = (built: Built, x: number, z: number, rect: Rect | null) => {
      const solid = built.solid, glow = built.glow ?? [];
      for (const g of [...solid, ...glow]) unfaded(g.translate(x, 0, z));
      const key = `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`;
      let chunk = chunks.get(key);
      if (!chunk) chunks.set(key, (chunk = { solid: [], glow: [], tall: [] }));
      if (rect && built.height >= TALL) {
        // Seen from the camera, this much ground north of it is hidden.
        const tall: Tall = { parts: [], rect, reach: (built.height / Math.tan(PITCH)) / S, faded: false };
        chunk.tall.push({ tall, solid: [vertices(chunk.solid), vertices(solid)], glow: [vertices(chunk.glow), vertices(glow)] });
        this.tall.push(tall);
      }
      chunk.solid.push(...solid);
      chunk.glow.push(...glow);
    };
    const size = (r: Rect) => [(r.x1 - r.x0) * S, (r.y1 - r.y0) * S, ((r.x0 + r.x1) / 2) * S, ((r.y0 + r.y1) / 2) * S] as const;

    // map.solids holds the props' boxes in order, then the fillers that close narrow gaps.
    let n = 0;
    for (const prop of map.props) {
      if (!prop.collide) {
        place(this.walkable(prop.image), prop.x * S, prop.y * S, null);
        continue;
      }
      const rect = map.solids[n++];
      const [w, d, x, z] = size(rect);
      const builder = V4_PROPS[prop.image.replace(/^.*\/|\.png$/g, '')] ?? builderFor(prop.image);
      place(builder(w, d, noise(prop.x + prop.y * 3)), x, z, rect);
    }
    for (const rect of map.solids.slice(n)) {
      const [w, d, x, z] = size(rect);
      place(rubble(w, d, noise(rect.x0 + rect.y0)), x, z, null);
    }
    // The yellow beam the four crane legs carry. It blocks nothing and casts a shadow.
    const legs = map.props.filter((p) => p.image.endsWith('crane_leg.png'));
    if (legs.length) {
      const xs = legs.map((p) => p.x * S), zs = legs.map((p) => p.y * S);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
      place({ solid: [x0, x1].map((x) => box(0xb08a2e, 0.18, 0.22, z1 - z0 + 0.3, x - (x0 + x1) / 2, 4, 0)), height: 0 }, (x0 + x1) / 2, (z0 + z1) / 2, null);
    }

    for (const chunk of chunks.values()) {
      const solid = chunk.solid.length ? mesh(chunk.solid, propPainted) : null;
      const glow = chunk.glow.length ? new THREE.Mesh(merge(chunk.glow), propGlowing) : null;
      if (solid) solid.castShadow = solid.receiveShadow = true;
      for (const m of [solid, glow]) if (m) this.root.add(m);
      for (const t of chunk.tall) {
        if (solid) t.tall.parts.push({ mesh: solid, from: t.solid[0], count: t.solid[1] });
        if (glow && t.glow[1]) t.tall.parts.push({ mesh: glow, from: t.glow[0], count: t.glow[1] });
      }
    }

    // The map's edge: a low wall just outside it.
    const side = MAP_SIZE * S;
    this.root.add(mesh([
      box(0x2a201c, side + 0.6, 0.45, 0.3, side / 2, 0, -0.15), box(0x2a201c, side + 0.6, 0.45, 0.3, side / 2, 0, side + 0.15),
      box(0x2a201c, 0.3, 0.45, side, -0.15, 0, side / 2), box(0x2a201c, 0.3, 0.45, side, side + 0.15, 0, side / 2),
    ]));
  }

  /** Props without a collision box are walked over, so they are kept flat. */
  private walkable(image: string): Built {
    if (image.includes('bridge')) {
      const solid = [];
      for (let i = 0; i < 14; i++) solid.push(box(i % 2 ? 0x8d6c46 : 0x9b7a51, 0.33, 0.07, 2.5, -2.13 + i * 0.328, 0.03, 0));
      for (const z of [-1.3, 1.3]) solid.push(box(0x5e4528, 4.7, 0.14, 0.12, 0, 0.03, z));
      return { solid, height: 0.2 };
    }
    if (image.includes('log')) return { solid: [box(0x6b4d2f, 1.1, 0.08, 0.2, 0, 0.02, 0).rotateY(0.3)], height: 0.1 };
    return { solid: [box(0x74756e, 0.3, 0.06, 0.3)], height: 0.1 };
  }

  /** Fades whatever hides a living hero of the team. Positions are in sim units. */
  reveal(heroes: { x: number; y: number }[]) {
    for (const t of this.tall) {
      const hides = heroes.some((h) => h.x > t.rect.x0 - 70 && h.x < t.rect.x1 + 70 && h.y < t.rect.y1 && h.y > t.rect.y0 - t.reach - 40);
      if (hides === t.faded) continue;
      t.faded = hides;
      for (const { mesh: m, from, count } of t.parts) {
        const ghost = m.geometry.attributes.ghost as THREE.BufferAttribute;
        (ghost.array as Float32Array).fill(hides ? 1 : 0, from, from + count);
        ghost.addUpdateRange(from, count);
        ghost.needsUpdate = true;
      }
    }
  }
}
