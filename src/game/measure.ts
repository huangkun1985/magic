import { BASE_SHAPE, type Tile, type TileKind, type Vec3 } from '../core';

/**
 * Facts about a build that the games check: counts, edges, faces, corners, height, symmetry,
 * floor area and perimeter. All pure, all from the planned tiles (millimetres).
 */

/** Points closer than this (mm) are the same corner (a tile turned by hand is a hair off). */
const SNAP = 3;

/** Corner ids: points within SNAP of each other share one id. */
function cornerIds(points: Vec3[]): number[] {
  const reps: Vec3[] = [];
  return points.map((p) => {
    const i = reps.findIndex((q) => Math.abs(p[0] - q[0]) <= SNAP && Math.abs(p[1] - q[1]) <= SNAP && Math.abs(p[2] - q[2]) <= SNAP);
    if (i >= 0) return i;
    reps.push(p);
    return reps.length - 1;
  });
}

export type ShapeGroup = 'square' | 'triangle' | 'rect' | 'other';

/** Base shape of a tile as a child names it: squares, triangles, rectangles. */
export function shapeGroup(kind: TileKind): ShapeGroup {
  const b = BASE_SHAPE[kind];
  if (b === 'square' || b === 'bigSquare') return 'square';
  if (b === 'triEq' || b === 'triRight' || b === 'triIso') return 'triangle';
  if (b === 'rect') return 'rect';
  return 'other';
}

/** How many tiles share each edge (edges keyed by their two corners). */
export function edgeUse(tiles: Tile[]): Map<string, { a: Vec3; b: Vec3; n: number }> {
  const m = new Map<string, { a: Vec3; b: Vec3; n: number }>();
  const ids = cornerIds(tiles.flatMap((t) => t.verts));
  let base = 0;
  for (const t of tiles) {
    const off = base;
    base += t.verts.length;
    t.verts.forEach((a, i) => {
      const j = (i + 1) % t.verts.length;
      const b = t.verts[j];
      const k = [ids[off + i], ids[off + j]].sort((x, y) => x - y).join('|');
      const e = m.get(k);
      if (e) e.n++;
      else m.set(k, { a, b, n: 1 });
    });
  }
  return m;
}

export interface Measures {
  total: number;
  byGroup: Record<ShapeGroup, number>;
  byKind: Partial<Record<TileKind, number>>;
  colours: number;
  /** Different edges / corners of the whole build (a shared edge counts once). */
  edges: number;
  vertices: number;
  /** Faces = tiles. */
  faces: number;
  /** Every edge is shared by exactly two tiles: a solid with no open side. */
  closed: boolean;
  /** Top of the build, in whole cells. */
  heightCells: number;
  /** Same on both halves (mirror left–right or front–back). */
  symmetric: boolean;
  /** Tiles lying flat on the floor: their area (cells) and the length round their outline (cells). */
  floorArea: number;
  floorPerimeter: number;
  /** A flat tile at least one cell up with nothing under it (a bridge deck, a roof over a gap). */
  span: boolean;
}

/** Area of a flat polygon seen from above. */
function areaXZ(v: Vec3[]): number {
  let s = 0;
  for (let i = 0; i < v.length; i++) {
    const p = v[i];
    const q = v[(i + 1) % v.length];
    s += p[0] * q[2] - q[0] * p[2];
  }
  return Math.abs(s) / 2;
}

const key = (v: Vec3) => v.map((n) => Math.round(n / SNAP)).join(',');
function tileKey(kind: TileKind, verts: Vec3[]): string {
  return `${shapeGroup(kind)}:${verts.map(key).sort().join(';')}`;
}

function mirrored(tiles: Tile[], axis: 0 | 2): boolean {
  if (!tiles.length) return false;
  const all = tiles.flatMap((t) => t.verts.map((v) => v[axis]));
  const c = (Math.min(...all) + Math.max(...all)) / 2;
  const own = tiles.map((t) => tileKey(t.kind, t.verts)).sort();
  const flip = tiles
    .map((t) => tileKey(t.kind, t.verts.map((v) => (axis === 0 ? [2 * c - v[0], v[1], v[2]] : [v[0], v[1], 2 * c - v[2]]) as Vec3)))
    .sort();
  return own.every((k, i) => k === flip[i]);
}

const flat = (t: Tile, y: number) => t.verts.every((v) => Math.abs(v[1] - y) < SNAP);

export function measure(tiles: Tile[], U: number): Measures {
  const byGroup: Record<ShapeGroup, number> = { square: 0, triangle: 0, rect: 0, other: 0 };
  const byKind: Partial<Record<TileKind, number>> = {};
  for (const t of tiles) {
    byGroup[shapeGroup(t.kind)]++;
    byKind[t.kind] = (byKind[t.kind] ?? 0) + 1;
  }
  const use = edgeUse(tiles);
  const corners = new Set(cornerIds(tiles.flatMap((t) => t.verts)));
  const top = tiles.length ? Math.max(...tiles.flatMap((t) => t.verts.map((v) => v[1]))) : 0;

  const floor = tiles.filter((t) => flat(t, 0));
  const floorUse = edgeUse(floor);
  let perim = 0;
  for (const e of floorUse.values()) if (e.n === 1) perim += Math.hypot(e.a[0] - e.b[0], e.a[2] - e.b[2]);

  const span = tiles.some((t) => {
    const y = t.verts[0][1];
    if (y < U - SNAP || !flat(t, y)) return false;
    const cx = t.verts.reduce((a, v) => a + v[0], 0) / t.verts.length;
    const cz = t.verts.reduce((a, v) => a + v[2], 0) / t.verts.length;
    // Anything lower that covers the middle of this tile, seen from above?
    return !tiles.some((o) => o !== t && Math.max(...o.verts.map((v) => v[1])) < y - SNAP && insideXZ(o.verts, cx, cz));
  });

  return {
    total: tiles.length,
    byGroup,
    byKind,
    colours: new Set(tiles.map((t) => t.color)).size,
    edges: use.size,
    vertices: corners.size,
    faces: tiles.length,
    closed: tiles.length > 0 && [...use.values()].every((e) => e.n === 2),
    heightCells: Math.round(top / U),
    symmetric: mirrored(tiles, 0) || mirrored(tiles, 2),
    floorArea: Math.round((floor.reduce((a, t) => a + areaXZ(t.verts), 0) / (U * U)) * 100) / 100,
    floorPerimeter: Math.round((perim / U) * 100) / 100,
    span,
  };
}

/** Point inside (or on) a polygon seen from above; an upright tile covers its thin footprint only. */
function insideXZ(v: Vec3[], x: number, z: number): boolean {
  if (areaXZ(v) < 1) return false;
  let inside = false;
  for (let i = 0, j = v.length - 1; i < v.length; j = i++) {
    const [xi, , zi] = v[i];
    const [xj, , zj] = v[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * Same tile in the same place: same kind and every corner within `tol` mm of a corner of the
 * other (any order, either face up). Used to judge a puzzle piece against its gap.
 */
export function sameTile(a: Pick<Tile, 'kind' | 'verts'>, b: Pick<Tile, 'kind' | 'verts'>, tol: number): boolean {
  if (a.kind !== b.kind || a.verts.length !== b.verts.length) return false;
  const used = new Set<number>();
  return a.verts.every((p) => {
    const i = b.verts.findIndex((q, k) => !used.has(k) && Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) <= tol);
    if (i < 0) return false;
    used.add(i);
    return true;
  });
}
