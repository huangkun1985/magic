// Core data types shared by the browser app and the local agent server.

export type Vec3 = [number, number, number];

/** Tile shapes. All connecting edges are multiples of the brand's unit edge U. */
export type TileKind =
  | 'square' // U x U
  | 'bigSquare' // 2U x 2U
  | 'rect' // U x 2U
  | 'triEq' // equilateral, side U
  | 'triRight' // right isosceles, legs U
  | 'triIso' // tall isosceles, base U, legs = profile.isoLegMm
  // Special pieces: same outline as a basic tile, different make (shown differently, counted apart).
  | 'winSquare' // U x U with a hollow centre (window)
  | 'winTri' // equilateral with a hollow centre
  | 'arch' // U x U with an arch cut into the bottom edge
  | 'door' // U x 2U with a doorway cut into one short edge
  | 'slide' // U x 2U with raised side rails (slide / ramp / road)
  | 'carBase' // U x 2U chassis with wheels
  | 'holeSquare' // U x U with a round hole (portholes; ball-run tubes plug in)
  | 'winGrid' // U x U window with a cross bar (4 openings)
  | 'winRect' // U x 2U window frame, hollow
  | 'quarter' // quarter circle (right-angle corner O, two straight sides U, curved side)
  | 'spiral'; // spiral slide: a platform tile with a round hole at the top and a spiral tube down to the floor

export const TILE_KINDS: TileKind[] = ['square', 'bigSquare', 'rect', 'triEq', 'triRight', 'triIso', 'winSquare', 'winTri', 'arch', 'door', 'slide', 'carBase', 'holeSquare', 'winGrid', 'winRect', 'quarter', 'spiral'];

/** The plain tile a special piece is cut from (outline, edge lengths). */
export const BASE_SHAPE: Record<TileKind, 'square' | 'bigSquare' | 'rect' | 'triEq' | 'triRight' | 'triIso'> = {
  square: 'square',
  bigSquare: 'bigSquare',
  rect: 'rect',
  triEq: 'triEq',
  triRight: 'triRight',
  triIso: 'triIso',
  winSquare: 'square',
  winTri: 'triEq',
  arch: 'square',
  door: 'rect',
  slide: 'rect',
  carBase: 'rect',
  holeSquare: 'square',
  winGrid: 'square',
  winRect: 'rect',
  quarter: 'triRight',
  spiral: 'square',
};

/** Special pieces: not every box has them, and each brand makes them differently. */
export const SPECIAL_KINDS: TileKind[] = ['winSquare', 'winTri', 'arch', 'door', 'slide', 'carBase', 'holeSquare', 'winGrid', 'winRect', 'quarter', 'spiral'];

export type TileColor = 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'purple' | 'pink' | 'clear';

export const TILE_COLORS: TileColor[] = ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'clear'];

/** Build phase of a tile, used to order the build steps. */
export type Phase = 'floor' | 'wall' | 'shell' | 'slab' | 'roof' | 'decor';

export interface Tile {
  id: string;
  kind: TileKind;
  color: TileColor;
  /** Polygon corners in millimetres, y is up. */
  verts: Vec3[];
  moduleId: string;
  phase: Phase;
  /** Level inside the module: steps go by group first, then phase. Roofs use the top level. */
  group: number;
}

/** A measured / published size, with where the number came from. */
export interface Measured {
  mm: number;
  /** null = not published or not yet measured by the parent. */
  source: string | null;
}

export interface BrandProfile {
  id: string;
  name: string;
  /** Unit edge U: the square side; every connecting edge is a multiple of it. */
  unit: Measured;
  /** Leg length of the tall isosceles triangle. */
  isoLeg: Measured;
  thickness: Measured;
  available: TileKind[];
  note: string;
}

export type Inventory = Record<TileKind, number>;

export type IssueLevel = 'error' | 'warning';

export interface Issue {
  level: IssueLevel;
  code: string;
  params?: Record<string, string | number>;
  moduleId?: string;
}
