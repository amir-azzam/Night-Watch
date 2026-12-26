import type { MapDef, Prop, Rect } from '../../../shared/data/map';
import type { GroundPlan } from './ground';
import type { Builder, Model } from './model';

/** The model that holds a point of the map, in metres. */
export type CellAt = (x: number, z: number) => Model;

export interface Grounds {
  map: MapDef;
  at: CellAt;
  /** Whether a circle is free of solids, so a plant or a scrap can lie there. */
  clear: (x: number, z: number, r: number) => boolean;
  /**
   * Draws something that hangs over open ground. It is cut away like a prop, by the sim rectangle
   * under it and the distance north that it hides, both in sim units.
   */
  over: (rect: Rect, reach: number, x: number, z: number, draw: (m: Model) => void) => void;
}

/** Everything that makes one map look like itself. */
export interface Site extends GroundPlan {
  /** A model for one prop, where this map has its own. */
  builder?: (name: string, prop: Prop) => Builder | undefined;
  /** Flat images of the sim that this map draws in its own way instead. */
  skip?: RegExp;
  /** What stands outside the map and lies on its ground. None of it may look solid inside the map. */
  dress: (g: Grounds) => void;
}
