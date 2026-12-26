// Builds one map package: tiled ground, decals and props. Textures load the first time a map is shown.
import Phaser from 'phaser';
import { MAP_SIZE, MAPS, type MapDef, type MapId, type Placed, type Prop } from '../../shared/data/map';

const key = (id: MapId, image: string) => `map_${id}_${image}`;
/** How faint a prop gets while your hero stands behind it. */
const SEE_THROUGH = 0.45;

export class MapLayer {
  private id: MapId | null = null;
  private wanted: MapId | null = null;
  private objects: Phaser.GameObjects.GameObject[] = [];
  private tall: { img: Phaser.GameObjects.Image; bounds: Phaser.Geom.Rectangle; base: number }[] = [];

  constructor(private scene: Phaser.Scene) {}

  get shown() {
    return this.id;
  }

  show(id: MapId) {
    if (id === this.id || id === this.wanted) return;
    this.wanted = id;
    const map = MAPS[id];
    // The maps built from the design data have no 2D images, so they are drawn as plain blocks.
    if (map.props.some((p) => p.h !== undefined)) return this.sketch(map);
    const images = new Set([...map.ground.map((g) => g.texture), ...map.decals.map((d) => d.image), ...map.props.map((p) => p.image)]);
    const missing = [...images].filter((image) => !this.scene.textures.exists(key(id, image)));
    if (!missing.length) return this.build(map);
    for (const image of missing) this.scene.load.image(key(id, image), `maps/${id}/${image}`);
    this.scene.load.once(Phaser.Loader.Events.COMPLETE, () => { if (this.wanted === id) this.build(MAPS[id]); });
    this.scene.load.start();
  }

  private place(id: MapId, p: Placed, depth: number) {
    const img = this.scene.add.image(p.x, p.y, key(id, p.image)).setRotation(p.rot).setScale(p.scale).setDepth(depth);
    this.objects.push(img);
    return img;
  }

  private build(map: MapDef) {
    for (const o of this.objects) o.destroy();
    this.objects = [];
    this.tall = [];
    this.id = map.id;
    for (const g of map.ground) {
      const [x, y, w, h] = g.rect;
      // Tiles are anchored at the world origin, so neighbouring rects of one texture line up.
      const tile = this.scene.add.tileSprite(x, y, w, h, key(map.id, g.texture)).setOrigin(0).setDepth(0).setTilePosition(x, y);
      this.objects.push(tile);
    }
    for (const d of map.decals) this.place(map.id, d, 1);
    for (const p of map.props) this.prop(map.id, p);
    const edge = this.scene.add.graphics().setDepth(2.5);
    edge.lineStyle(14, 0x2a1614).strokeRect(0, 0, MAP_SIZE, MAP_SIZE);
    this.objects.push(edge);
  }

  private sketch(map: MapDef) {
    for (const o of this.objects) o.destroy();
    this.tall = [];
    this.id = map.id;
    const g = this.scene.add.graphics().setDepth(1);
    this.objects = [g];
    g.fillStyle(0x2c3033).fillRect(0, 0, MAP_SIZE, MAP_SIZE);
    g.fillStyle(0x6b6f73).lineStyle(6, 0x15171a);
    for (const { x0, y0, x1, y1 } of map.solids) g.fillRect(x0, y0, x1 - x0, y1 - y0).strokeRect(x0, y0, x1 - x0, y1 - y0);
    g.lineStyle(14, 0x2a1614).strokeRect(0, 0, MAP_SIZE, MAP_SIZE);
  }

  private prop(id: MapId, p: Prop) {
    if (p.layer === 'below') return void this.place(id, p, 2);
    const img = this.place(id, p, 10);
    const bounds = img.getBounds();
    // Sorted by where it meets the ground, so heroes pass in front of it and behind it.
    const base = p.collide ? Math.min(p.collide[1] + p.collide[3], bounds.bottom) : bounds.bottom;
    img.setDepth(10 + base / MAP_SIZE);
    this.tall.push({ img, bounds, base });
  }

  /** Fades whatever hides your hero. */
  reveal(hero: { x: number; y: number } | undefined) {
    for (const t of this.tall) {
      const hides = !!hero && t.base > hero.y + 48 && t.bounds.contains(hero.x, hero.y - 30);
      t.img.setAlpha(hides ? SEE_THROUGH : 1);
    }
  }
}
