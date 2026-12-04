import type { TileColor } from './types';

/**
 * Design DSL. The AI agent writes this, never raw tile coordinates.
 *
 * Grid: one cell = one unit square U. x grows to the right, z grows towards the viewer
 * ("front"), y is the level (height in cells). `pos` is the cell [x, z] of the module's
 * back-left corner. Leave `y` out and the module drops onto whatever is below it.
 */

export type Side = 'front' | 'back' | 'left' | 'right';
export type Axis = 'x' | 'z';
export type RoofType = 'none' | 'flat' | 'pyramid' | 'spire' | 'gable' | 'crown';
export type ColorSpec = TileColor | TileColor[];

export interface Door {
  side: Side;
  /** Cell index along that side, counted from the smaller x (front/back) or z (left/right). */
  at: number;
  /** 'arch': fill the gap with an arch tile (a real arch-shaped doorway) instead of leaving it open. */
  style?: 'arch';
}

interface ModuleBase {
  id: string;
  /** Short name shown to the child, e.g. "左邊塔樓". */
  label?: string;
  /** Parts with the same group id were combined by the child: they move, copy and delete together. */
  group?: string;
  pos: [number, number];
  y?: number;
  /** One colour, or a list that cycles per level (rainbow stripes). */
  color?: ColorSpec;
}

/** Hollow box of square walls: w x d cells, h levels high. h = 0 is allowed for a roof only. */
export interface BoxModule extends ModuleBase {
  type: 'box';
  size: [number, number, number];
  roof?: RoofType;
  roofColor?: TileColor;
  /** Ridge direction of a gable roof; defaults to the longer side. */
  gableAxis?: Axis;
  floor?: boolean;
  /** A floor of squares between every level (stronger, and needed for many storeys). */
  floors?: boolean;
  /** Build with 2U big squares: w, d and h must be even. */
  big?: boolean;
  doors?: Door[];
  /** Windows on level 2: true = clear tiles; 'hollow' = coloured window-frame tiles with an open centre. */
  windows?: boolean | 'hollow' | 'round' | 'grid';
  /** Give single wall tiles their own colour: eyes, nose, mouth, spots, stripes, signs. */
  paint?: Paint[];
}

export interface Paint {
  side: Side;
  /** Cell index along that side, counted like doors (from the smaller x or z). */
  at: number;
  /** Level inside the module, 0 = bottom row. */
  level: number;
  color: TileColor;
}

/** Hexagonal tower: 6 square walls around a hexagon; footprint 2 x 2 cells. */
export interface HexTowerModule extends ModuleBase {
  type: 'hexTower';
  height: number;
  /** spire = 6 tall triangles; flat = 6 triangles; none = open. */
  roof?: 'spire' | 'flat' | 'none';
  roofColor?: TileColor;
  /** 6 triangles as a floor. */
  floor?: boolean;
}

/** Solid made only of equilateral triangles, resting on one face on the ground. */
export interface GemModule extends ModuleBase {
  type: 'gem';
  /** tetra = 4 triangles, octa = 8 (diamond), icosa = 20 (ball). */
  shape: 'tetra' | 'octa' | 'icosa';
}

/** 1 x 1 column. Default roof is a spire. */
export interface TowerModule extends ModuleBase {
  type: 'tower';
  height: number;
  roof?: RoofType;
  roofColor?: TileColor;
  door?: Side;
  /** Four right-triangle fins at the base corners (rockets). */
  fins?: boolean;
  finColor?: TileColor;  /** Colour single wall tiles, like a box's paint. */
  paint?: Paint[];
}

/** Horizontal plate of squares (bridge deck, floor). */
export interface SlabModule extends ModuleBase {
  type: 'slab';
  size: [number, number];
}

/** Straight wall on a grid line. Must touch another module at an end to stand. */
export interface WallModule extends ModuleBase {
  type: 'wall';
  axis: Axis;
  length: number;
  height: number;
  /** Cell index (along the wall) left open on the ground level, e.g. a gate. */
  gate?: number;
}

/** Triangular prism tent lying on the ground. */
export interface TentModule extends ModuleBase {
  type: 'tent';
  length: number;
  axis?: Axis;
}

/**
 * Twisted tower: rings of `sides` edges, each ring turned half a step from the one below,
 * joined by a band of equilateral triangles (an antiprism). Rigid, made only of triangles.
 * Footprint 2 x 2 cells. Caps: pyramid (4 or 5 sides), spire (tall triangles), flat (4 or 6 sides).
 */
export interface TwistTowerModule extends ModuleBase {
  type: 'twistTower';
  sides: 4 | 5 | 6;
  layers: number;
  roof?: 'pyramid' | 'spire' | 'flat' | 'none';
  roofColor?: TileColor;
}

/** Staircase of square blocks rising one level per step along `axis`. */
export interface StairsModule extends ModuleBase {
  type: 'stairs';
  axis: Axis;
  /** Number of steps (the top step is this many levels high). */
  steps: number;
  /** Width across the stairs, in cells. */
  width?: number;
  /** Which way the stairs climb: '+' towards larger x/z, '-' towards smaller. */
  rise?: '+' | '-';
}

export type Direction = 'front' | 'back' | 'left' | 'right' | 'up' | 'down';

/**
 * One feature tile clipped onto an existing tile edge, sticking out: a beak, ear, wing, tail,
 * fin, foot, plate. `edge` is two grid corners [x, y, z] one cell apart (x/z in cells, y in
 * levels) that must already be an edge of the build. The tile points `toward` a direction,
 * tilted `tilt` degrees upward (0 = flat / straight; negative = downward).
 */
export interface FlapModule {
  id: string;
  type: 'flap';
  label?: string;
  /** Parts with the same group id were combined by the child: they move, copy and delete together. */
  group?: string;
  edge: [[number, number, number], [number, number, number]];
  toward: Direction;
  /** bigSquare and rectLong sit on a two-cell edge; rect stands on its short side and reaches two cells. */
  shape?: 'triEq' | 'triIso' | 'triRight' | 'square' | 'bigSquare' | 'rect' | 'rectLong' | 'winSquare' | 'winTri' | 'arch' | 'door' | 'slide' | 'holeSquare' | 'winGrid' | 'winRect' | 'quarter';
  tilt?: number;
  color?: TileColor;
  /**
   * Hinged on a tile that is not on the grid (a tile on a swung tile): `dir` is the 0° direction the
   * tile points (a unit vector perpendicular to the edge) and `lift` the direction a positive tilt
   * turns it towards. When given, `toward` is ignored.
   */
  dir?: [number, number, number];
  lift?: [number, number, number];
}

/**
 * A toy car: a chassis tile with real wheels sitting on the ground (2 x 1 cells), optionally with a
 * one-cell cab on top (window-frame sides). `dir` is the way the 2-cell length runs.
 */
export interface VehicleModule extends ModuleBase {
  type: 'vehicle';
  dir?: Axis;
  cab?: boolean;
  roofColor?: TileColor;
}

/**
 * Spiral slide: a one-cell platform with a round hole at `height` levels and a spiral tube
 * winding down from it to the floor. Put a tower or stairs beside it so a child can climb up.
 */
export interface SpiralSlideModule extends ModuleBase {
  type: 'spiralSlide';
  height: number;
}

export type Module = BoxModule | TowerModule | SlabModule | WallModule | TentModule | HexTowerModule | GemModule | TwistTowerModule | StairsModule | FlapModule | VehicleModule | SpiralSlideModule;

export interface Design {
  name: string;
  /** One friendly sentence about the build, for the child. */
  description?: string;
  modules: Module[];
}
