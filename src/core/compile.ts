import type { BrandProfile, Issue, Phase, Tile, TileColor, TileKind, Vec3 } from './types';
import { TILE_COLORS } from './types';
import type { Axis, BoxModule, ColorSpec, SpiralSlideModule, VehicleModule, Design, FlapModule, Module, Paint, RoofType, Side } from './dsl';

/** A module after placement, with its resolved level and occupied volume (in cells). */
export interface PlacedModule {
  module: Module;
  index: number;
  y: number;
  /** Occupied cell volume [x0, z0, y0, x1, z1, y1]; null for thin modules (walls, slabs). */
  volume: [number, number, number, number, number, number] | null;
  /** Feature tiles (flaps) are built after everything else. */
  detail?: boolean;
  /** A gem sitting face to face on another gem (held by that face, not by cells below). */
  onGem?: boolean;
}

export interface CompileResult {
  tiles: Tile[];
  placed: PlacedModule[];
  issues: Issue[];
}

const MAX_CELLS = 12;
const MAX_LEVELS = 10;
/** A hinged tile may swing this far either way (degrees). */
export const MAX_TILT = 170;

interface CellTop {
  top: number;
  blocked: boolean;
  /** Flat top triangle of a gem (octa / icosa): another gem can sit on it face to face. */
  gemFace?: Vec3[];
}

function int(v: unknown, fallback: number, min: number, max: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : fallback;
  return Math.min(max, Math.max(min, n));
}

function colorAt(spec: ColorSpec | undefined, level: number, fallback: TileColor): TileColor {
  const list = Array.isArray(spec) ? spec : spec ? [spec] : [fallback];
  const valid = list.filter((c) => TILE_COLORS.includes(c));
  return valid.length ? valid[level % valid.length] : fallback;
}

function validColor(c: TileColor | undefined, fallback: TileColor): TileColor {
  return c && TILE_COLORS.includes(c) ? c : fallback;
}

function tileKey(verts: Vec3[]): string {
  return verts
    .map((v) => v.map((n) => Math.round(n * 10)).join(','))
    .sort()
    .join('|');
}

class Builder {
  tiles: Tile[] = [];
  private keys = new Set<string>();
  private counter = 0;
  constructor(public U: number, public profile: BrandProfile) {}

  /** Returns false when the spot is already taken by an existing tile. */
  add(kind: TileKind, color: TileColor, verts: Vec3[], moduleId: string, phase: Phase, group: number): boolean {
    const key = tileKey(verts);
    // Two modules side by side share one wall: build it only once.
    if (this.keys.has(key)) return false;
    // A wall already covered by a bigger tile (stairs against a big-square platform) is reused.
    if (this.tiles.some((t) => covers(t.verts, verts))) return false;
    this.keys.add(key);
    this.tiles.push({ id: `${moduleId}#${this.counter++}`, kind, color, verts, moduleId, phase, group });
    return true;
  }
}

/** True when convex polygon `outer` lies in the same plane as `inner` and contains all its corners. */
function covers(outer: Vec3[], inner: Vec3[]): boolean {
  if (outer.length !== 4 || inner.length > 4) return false;
  const e1 = [outer[1][0] - outer[0][0], outer[1][1] - outer[0][1], outer[1][2] - outer[0][2]];
  const e2 = [outer[2][0] - outer[0][0], outer[2][1] - outer[0][1], outer[2][2] - outer[0][2]];
  const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  const nl = Math.hypot(n[0], n[1], n[2]) || 1;
  const onPlane = (v: Vec3) => Math.abs((v[0] - outer[0][0]) * n[0] + (v[1] - outer[0][1]) * n[1] + (v[2] - outer[0][2]) * n[2]) / nl < 0.5;
  if (!inner.every(onPlane)) return false;
  // Drop the axis the plane faces and test in 2D.
  const drop = [0, 1, 2].reduce((a, i) => (Math.abs(n[i]) > Math.abs(n[a]) ? i : a), 0);
  const ax = [0, 1, 2].filter((i) => i !== drop);
  const P = outer.map((v) => [v[ax[0]], v[ax[1]]]);
  const inside = (q: number[]) => {
    let sign = 0;
    for (let i = 0; i < P.length; i++) {
      const a = P[i];
      const b = P[(i + 1) % P.length];
      const c = (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]);
      if (Math.abs(c) < 0.5 * Math.hypot(b[0] - a[0], b[1] - a[1])) continue;
      if (sign && Math.sign(c) !== sign) return false;
      sign = Math.sign(c);
    }
    return true;
  };
  return inner.every((v) => inside([v[ax[0]], v[ax[1]]]));
}

interface WallSeg {
  side: Side;
  /** Index counted from the smaller coordinate along that side. */
  at: number;
  a: [number, number];
  b: [number, number];
}

/** Perimeter segments of a w x d footprint, in a continuous ring (front, right, back, left). */
function ring(x0: number, z0: number, w: number, d: number, s = 1): WallSeg[] {
  const segs: WallSeg[] = [];
  const nw = w / s;
  const nd = d / s;
  for (let i = 0; i < nw; i++) segs.push({ side: 'front', at: i, a: [x0 + i * s, z0 + d], b: [x0 + (i + 1) * s, z0 + d] });
  for (let i = 0; i < nd; i++) segs.push({ side: 'right', at: nd - 1 - i, a: [x0 + w, z0 + d - i * s], b: [x0 + w, z0 + d - (i + 1) * s] });
  for (let i = 0; i < nw; i++) segs.push({ side: 'back', at: nw - 1 - i, a: [x0 + w - i * s, z0], b: [x0 + w - (i + 1) * s, z0] });
  for (let i = 0; i < nd; i++) segs.push({ side: 'left', at: i, a: [x0, z0 + i * s], b: [x0, z0 + (i + 1) * s] });
  return segs;
}

function vertSquare(U: number, a: [number, number], b: [number, number], y: number, s = 1): Vec3[] {
  return [
    [a[0] * U, y * U, a[1] * U],
    [b[0] * U, y * U, b[1] * U],
    [b[0] * U, (y + s) * U, b[1] * U],
    [a[0] * U, (y + s) * U, a[1] * U],
  ];
}

function flatSquares(bd: Builder, x0: number, z0: number, w: number, d: number, y: number, color: TileColor, id: string, phase: Phase, group: number, s = 1) {
  const U = bd.U;
  const kind: TileKind = s === 2 ? 'bigSquare' : 'square';
  for (let j = 0; j < d / s; j++) {
    for (let k = 0; k < w / s; k++) {
      const i = j % 2 === 0 ? k : w / s - 1 - k; // snake order keeps each new tile touching the last
      const x = x0 + i * s;
      const z = z0 + j * s;
      bd.add(kind, color, [[x * U, y * U, z * U], [(x + s) * U, y * U, z * U], [(x + s) * U, y * U, (z + s) * U], [x * U, y * U, (z + s) * U]], id, phase, group);
    }
  }
}

/** Square pyramid on one cell. Equilateral sides (pyramid) or tall isosceles sides (spire). */
function pyramid(bd: Builder, x: number, z: number, y: number, kind: 'triEq' | 'triIso', color: TileColor, id: string, g = 0) {
  const U = bd.U;
  const leg = kind === 'triEq' ? U : bd.profile.isoLeg.mm;
  const apexH = Math.sqrt(Math.max(leg * leg - (U * U) / 2, 1));
  const c: Vec3[] = [
    [x * U, y * U, (z + 1) * U],
    [(x + 1) * U, y * U, (z + 1) * U],
    [(x + 1) * U, y * U, z * U],
    [x * U, y * U, z * U],
  ];
  const apex: Vec3 = [(x + 0.5) * U, y * U + apexH, (z + 0.5) * U];
  for (let i = 0; i < 4; i++) bd.add(kind, color, [c[i], c[(i + 1) % 4], apex], id, 'roof', g);
}

function gable(bd: Builder, x0: number, z0: number, w: number, d: number, y: number, axis: Axis, color: TileColor, id: string, g = 0) {
  const U = bd.U;
  const yt = y * U;
  const ya = yt + (U * Math.sqrt(3)) / 2;
  // Work in (along, across) and map back to (x, z).
  const len = axis === 'x' ? w : d;
  const rows = axis === 'x' ? d : w;
  const map = (along: number, across: number, h: number): Vec3 =>
    axis === 'x' ? [(x0 + along) * U, h, (z0 + across) * U] : [(x0 + across) * U, h, (z0 + along) * U];
  for (let r = 0; r < rows; r++) {
    const c0 = r;
    const c1 = r + 1;
    const cm = r + 0.5;
    bd.add('triEq', color, [map(0, c0, yt), map(0, c1, yt), map(0, cm, ya)], id, 'roof', g);
    for (let i = 0; i < len; i++) {
      bd.add('square', color, [map(i, c0, yt), map(i + 1, c0, yt), map(i + 1, cm, ya), map(i, cm, ya)], id, 'roof', g);
      bd.add('square', color, [map(i, c1, yt), map(i, cm, ya), map(i + 1, cm, ya), map(i + 1, c1, yt)], id, 'roof', g);
    }
    bd.add('triEq', color, [map(len, c0, yt), map(len, c1, yt), map(len, cm, ya)], id, 'roof', g);
  }
}

function crown(bd: Builder, x0: number, z0: number, w: number, d: number, y: number, color: TileColor, id: string, g = 0) {
  const U = bd.U;
  const h = (U * Math.sqrt(3)) / 2;
  for (const s of ring(x0, z0, w, d)) {
    const a: Vec3 = [s.a[0] * U, y * U, s.a[1] * U];
    const b: Vec3 = [s.b[0] * U, y * U, s.b[1] * U];
    const m: Vec3 = [((s.a[0] + s.b[0]) / 2) * U, y * U + h, ((s.a[1] + s.b[1]) / 2) * U];
    bd.add('triEq', color, [a, b, m], id, 'decor', g);
  }
}

interface BoxSpec {
  id: string;
  x0: number;
  z0: number;
  w: number;
  d: number;
  h: number;
  y: number;
  color?: ColorSpec;
  roof: RoofType;
  roofColor: TileColor;
  gableAxis?: Axis;
  floor?: boolean;
  floors?: boolean;
  big?: boolean;
  doors?: { side: Side; at: number; style?: 'arch' }[];
  windows?: boolean | 'hollow' | 'round' | 'grid';
  paint?: Paint[];
}

function buildBox(bd: Builder, s: BoxSpec, issues: Issue[]) {
  const { id, x0, z0, w, d, h, y } = s;
  let step = 1;
  if (s.big) {
    if (w % 2 || d % 2 || h % 2) issues.push({ level: 'error', code: 'bigNeedsEven', moduleId: id });
    else step = 2;
  }
  const kind: TileKind = step === 2 ? 'bigSquare' : 'square';
  if (s.floor) flatSquares(bd, x0, z0, w, d, y, colorAt(s.color, 0, 'blue'), id, 'floor', 0, step);
  const segs = ring(x0, z0, w, d, step);
  for (let l = 0; l < h; l += step) {
    const color = colorAt(s.color, l / step, 'blue');
    // A floor between storeys, built before the walls of the storey above.
    if (s.floors && l > 0) flatSquares(bd, x0, z0, w, d, y + l, color, id, 'floor', l, step);
    for (const seg of segs) {
      const door = l === 0 ? s.doors?.find((dr) => dr.side === seg.side && dr.at === seg.at) : undefined;
      if (door && !(door.style === 'arch' && step === 1)) continue;
      const sideLen = (seg.side === 'front' || seg.side === 'back' ? w : d) / step;
      const isWindow = s.windows && l === step && (sideLen < 3 || seg.at % 2 === 1);
      const painted = Array.isArray(s.paint) ? s.paint.find((p) => p && p.side === seg.side && p.at === seg.at && p.level * step === l) : undefined;
      const tileColor = painted ? validColor(painted.color, color) : isWindow ? 'clear' : color;
      // Special pieces only exist in the small size.
      const frame: TileKind | null = !isWindow || step !== 1 ? null : s.windows === 'hollow' ? 'winSquare' : s.windows === 'round' ? 'holeSquare' : s.windows === 'grid' ? 'winGrid' : null;
      const piece: TileKind = door ? 'arch' : frame ?? kind;
      bd.add(piece, frame && !door ? color : tileColor, vertSquare(bd.U, seg.a, seg.b, y + l, step), id, 'wall', l);
    }
  }
  const top = y + h;
  switch (s.roof) {
    case 'flat':
      flatSquares(bd, x0, z0, w, d, top, s.roofColor, id, 'roof', h, step);
      break;
    case 'pyramid':
    case 'spire':
      if (w !== 1 || d !== 1) {
        issues.push({ level: 'error', code: 'pointedRoofNeedsOneCell', moduleId: id, params: { roof: s.roof } });
        break;
      }
      pyramid(bd, x0, z0, top, s.roof === 'pyramid' ? 'triEq' : 'triIso', s.roofColor, id, h);
      break;
    case 'gable':
      gable(bd, x0, z0, w, d, top, s.gableAxis ?? (w >= d ? 'x' : 'z'), s.roofColor, id, h);
      break;
    case 'crown':
      crown(bd, x0, z0, w, d, top, s.roofColor, id, h);
      break;
    case 'none':
      break;
  }
}

/** Hexagon of circumradius U centred in a 2 x 2 cell footprint. */
function buildHex(bd: Builder, id: string, x0: number, z0: number, y: number, h: number, color: ColorSpec | undefined, roof: string, roofColor: TileColor, floor: boolean, issues: Issue[]) {
  const U = bd.U;
  const cx = (x0 + 1) * U;
  const cz = (z0 + 1) * U;
  const corner = (k: number, yy: number): Vec3 => [cx + U * Math.cos((Math.PI / 3) * k), yy, cz + U * Math.sin((Math.PI / 3) * k)];
  const centre = (yy: number): Vec3 => [cx, yy, cz];
  if (floor) for (let k = 0; k < 6; k++) bd.add('triEq', colorAt(color, 0, 'blue'), [centre(y * U), corner(k, y * U), corner(k + 1, y * U)], id, 'floor', 0);
  for (let l = 0; l < h; l++) {
    const c = colorAt(color, l, 'blue');
    const y0 = (y + l) * U;
    const y1 = y0 + U;
    for (let k = 0; k < 6; k++) bd.add('square', c, [corner(k, y0), corner(k + 1, y0), corner(k + 1, y1), corner(k, y1)], id, 'wall', l);
  }
  const yt = (y + h) * U;
  if (roof === 'flat') {
    for (let k = 0; k < 6; k++) bd.add('triEq', roofColor, [centre(yt), corner(k, yt), corner(k + 1, yt)], id, 'roof', h);
  } else if (roof === 'spire') {
    const L = bd.profile.isoLeg.mm;
    if (L <= U * 1.02) {
      issues.push({ level: 'error', code: 'hexSpireTooShort', moduleId: id });
      return;
    }
    const apex = centre(yt + Math.sqrt(L * L - U * U));
    for (let k = 0; k < 6; k++) bd.add('triIso', roofColor, [corner(k, yt), corner(k + 1, yt), apex], id, 'roof', h);
  }
}

/** Triangular faces (edge = U) of a tetrahedron, octahedron or icosahedron, centred on 0. */
function solidFaces(shape: 'tetra' | 'octa' | 'icosa', U: number): Vec3[][] {
  const phi = (1 + Math.sqrt(5)) / 2;
  let pts: Vec3[];
  let edge: number;
  if (shape === 'tetra') {
    pts = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
    edge = 2 * Math.SQRT2;
  } else if (shape === 'octa') {
    pts = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    edge = Math.SQRT2;
  } else {
    pts = [];
    for (const a of [-1, 1]) for (const b of [-phi, phi]) pts.push([0, a, b], [a, b, 0], [b, 0, a]);
    edge = 2;
  }
  const k = U / edge;
  const p = pts.map((v) => v.map((n) => n * k) as Vec3);
  const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const faces: Vec3[][] = [];
  for (let i = 0; i < p.length; i++)
    for (let j = i + 1; j < p.length; j++)
      for (let m = j + 1; m < p.length; m++)
        if ([dist(p[i], p[j]), dist(p[j], p[m]), dist(p[i], p[m])].every((d) => Math.abs(d - U) < 1e-6)) faces.push([p[i], p[j], p[m]]);
  return faces;
}

/** Rotate points so that direction `n` points straight down (Rodrigues' formula). */
function faceDown(points: Vec3[], n: Vec3): Vec3[] {
  const l = Math.hypot(...n);
  const u: Vec3 = [n[0] / l, n[1] / l, n[2] / l];
  const d: Vec3 = [0, -1, 0];
  let axis: Vec3 = [u[1] * d[2] - u[2] * d[1], u[2] * d[0] - u[0] * d[2], u[0] * d[1] - u[1] * d[0]];
  const s = Math.hypot(...axis);
  const c = u[0] * d[0] + u[1] * d[1] + u[2] * d[2];
  if (s < 1e-9) {
    if (c > 0) return points;
    axis = [1, 0, 0];
  } else axis = [axis[0] / s, axis[1] / s, axis[2] / s];
  const ang = Math.atan2(s, c);
  const cos = Math.cos(ang);
  const sin = Math.sin(ang);
  return points.map((v) => {
    const kv = axis[0] * v[0] + axis[1] * v[1] + axis[2] * v[2];
    const cr: Vec3 = [axis[1] * v[2] - axis[2] * v[1], axis[2] * v[0] - axis[0] * v[2], axis[0] * v[1] - axis[1] * v[0]];
    return [0, 1, 2].map((i) => v[i] * cos + cr[i] * sin + axis[i] * kv * (1 - cos)) as Vec3;
  });
}

/**
 * Place a polyhedron resting on one face. With `anchor` (the flat top triangle of a gem below)
 * it is turned and moved so its bottom triangle lands exactly on that triangle.
 * Returns its footprint (cells), height (levels) and its own flat top triangle, if any.
 */
function buildGem(bd: Builder, id: string, shape: 'tetra' | 'octa' | 'icosa', x0: number, z0: number, y: number, color: ColorSpec | undefined, anchor?: Vec3[]) {
  const U = bd.U;
  const faces = solidFaces(shape, U);
  const f0 = faces[0];
  const n: Vec3 = [0, 1, 2].map((i) => (f0[0][i] + f0[1][i] + f0[2][i]) / 3) as Vec3;
  let rotated = faceDown(faces.flat(), n);
  if (anchor) {
    // Turn about the vertical so the bottom triangle's corners point the same way as the anchor's,
    // then move it onto the anchor and snap the corners exactly.
    const cen = (pts: Vec3[]) => [0, 1, 2].map((i) => (pts[0][i] + pts[1][i] + pts[2][i]) / 3) as Vec3;
    const bottom = rotated.slice(0, 3);
    const cb = cen(bottom);
    const ca = cen(anchor);
    const turn = Math.atan2(anchor[0][2] - ca[2], anchor[0][0] - ca[0]) - Math.atan2(bottom[0][2] - cb[2], bottom[0][0] - cb[0]);
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    const lift = ca[1] - Math.min(...rotated.map((v) => v[1]));
    rotated = rotated.map((v) => {
      const dx = v[0] - cb[0];
      const dz = v[2] - cb[2];
      const out: Vec3 = [ca[0] + dx * cos - dz * sin, v[1] + lift, ca[2] + dx * sin + dz * cos];
      const snap = anchor.find((a) => Math.hypot(a[0] - out[0], a[1] - out[1], a[2] - out[2]) < 0.5);
      return snap ? ([...snap] as Vec3) : out;
    });
    const placedFaces: Vec3[][] = [];
    for (let i = 0; i < faces.length; i++) placedFaces.push(rotated.slice(i * 3, i * 3 + 3));
    return finishGem(bd, id, placedFaces, color);
  }
  const xs = rotated.map((v) => v[0]);
  const ys = rotated.map((v) => v[1]);
  const zs = rotated.map((v) => v[2]);
  const minY = Math.min(...ys);
  const cellsX = Math.max(1, Math.ceil((Math.max(...xs) - Math.min(...xs)) / U - 1e-6));
  const cellsZ = Math.max(1, Math.ceil((Math.max(...zs) - Math.min(...zs)) / U - 1e-6));
  const mx = (x0 + cellsX / 2) * U;
  const mz = (z0 + cellsZ / 2) * U;
  const ox = mx - (Math.max(...xs) + Math.min(...xs)) / 2;
  const oz = mz - (Math.max(...zs) + Math.min(...zs)) / 2;
  const placedFaces: Vec3[][] = [];
  for (let i = 0; i < faces.length; i++) {
    placedFaces.push(rotated.slice(i * 3, i * 3 + 3).map((v) => [v[0] + ox, v[1] - minY + y * U, v[2] + oz] as Vec3));
  }
  return finishGem(bd, id, placedFaces, color);
}

/** Add a placed gem's triangles bottom-up and report its extent and flat top triangle. */
function finishGem(bd: Builder, id: string, placedFaces: Vec3[][], color: ColorSpec | undefined) {
  const U = bd.U;
  const all = placedFaces.flat();
  const xs = all.map((v) => v[0]);
  const ys = all.map((v) => v[1]);
  const zs = all.map((v) => v[2]);
  const mx = (Math.max(...xs) + Math.min(...xs)) / 2;
  const mz = (Math.max(...zs) + Math.min(...zs)) / 2;
  // Build bottom-up and round, so each new triangle leans on the ones already there.
  const key = (f: Vec3[]): [number, number] => {
    const c = [0, 1, 2].map((i) => (f[0][i] + f[1][i] + f[2][i]) / 3);
    return [Math.round(c[1] / (U * 0.3)), Math.atan2(c[2] - mz, c[0] - mx)];
  };
  const sorted = [...placedFaces].sort((a, b) => key(a)[0] - key(b)[0] || key(a)[1] - key(b)[1]);
  sorted.forEach((f, i) => bd.add('triEq', colorAt(color, i, 'blue'), f, id, 'shell', 0));
  const topY = Math.max(...ys);
  const top = placedFaces.find((f) => f.every((v) => Math.abs(v[1] - topY) < 0.01));
  return {
    minX: Math.min(...xs) / U,
    maxX: Math.max(...xs) / U,
    minZ: Math.min(...zs) / U,
    maxZ: Math.max(...zs) / U,
    minY: Math.min(...ys) / U,
    maxY: topY / U,
    /** Flat top triangle (octahedron, icosahedron); a tetrahedron ends in a point. */
    topFace: top,
  };
}

/**
 * Twisted tower (antiprism stack) centred in a 2 x 2 footprint. Every triangle edge is U:
 * ring radius R = U / (2 sin(π/n)); each ring is turned π/n from the one below.
 */
function buildTwist(bd: Builder, id: string, n: 4 | 5 | 6, layers: number, x0: number, z0: number, y: number, color: ColorSpec | undefined, roof: string, roofColor: TileColor, issues: Issue[]) {
  const U = bd.U;
  const R = U / (2 * Math.sin(Math.PI / n));
  const d = 2 * R * Math.sin(Math.PI / (2 * n));
  const h = Math.sqrt(U * U - d * d);
  const cx = (x0 + 1) * U;
  const cz = (z0 + 1) * U;
  // Ring 0 has a flat edge facing the front (+z).
  const phase0 = Math.PI / 2 + Math.PI / n;
  const ring = (j: number): Vec3[] =>
    Array.from({ length: n }, (_, k) => {
      const a = phase0 + (2 * Math.PI * k) / n + (j * Math.PI) / n;
      return [cx + R * Math.cos(a), y * U + j * h, cz + R * Math.sin(a)];
    });
  for (let j = 0; j < layers; j++) {
    const A = ring(j);
    const B = ring(j + 1);
    const c = colorAt(color, j, 'blue');
    for (let k = 0; k < n; k++) {
      bd.add('triEq', c, [A[k], A[(k + 1) % n], B[k]], id, 'shell', j);
      bd.add('triEq', c, [B[k], B[(k + 1) % n], A[(k + 1) % n]], id, 'shell', j);
    }
  }
  const top = ring(layers);
  const yt = y * U + layers * h;
  let capH = 0;
  const cone = (kind: 'triEq' | 'triIso', leg: number) => {
    capH = Math.sqrt(leg * leg - R * R);
    const apex: Vec3 = [cx, yt + capH, cz];
    for (let k = 0; k < n; k++) bd.add(kind, roofColor, [top[k], top[(k + 1) % n], apex], id, 'roof', layers);
  };
  if (roof === 'pyramid') {
    if (n === 6) issues.push({ level: 'error', code: 'twistCap', moduleId: id, params: { roof, sides: n } });
    else cone('triEq', U);
  } else if (roof === 'spire') {
    if (bd.profile.isoLeg.mm <= R * 1.02) issues.push({ level: 'error', code: 'hexSpireTooShort', moduleId: id });
    else cone('triIso', bd.profile.isoLeg.mm);
  } else if (roof === 'flat') {
    if (n === 4) bd.add('square', roofColor, top, id, 'roof', layers);
    else if (n === 6) for (let k = 0; k < n; k++) bd.add('triEq', roofColor, [[cx, yt, cz], top[k], top[(k + 1) % n]], id, 'roof', layers);
    else issues.push({ level: 'error', code: 'twistCap', moduleId: id, params: { roof, sides: n } });
  }
  return { levels: Math.max(1, Math.ceil((layers * h + capH) / U - 1e-6)) };
}

const DIRS: Record<string, Vec3> = {
  front: [0, 0, 1],
  back: [0, 0, -1],
  right: [1, 0, 0],
  left: [-1, 0, 0],
  up: [0, 1, 0],
  down: [0, -1, 0],
};

/** One feature tile hinged on a grid edge. Returns the lowest level it reaches, or null if invalid. */
function buildFlap(bd: Builder, id: string, f: FlapModule, issues: Issue[]): number | null {
  const U = bd.U;
  const e = Array.isArray(f.edge) && f.edge.length === 2 ? f.edge : null;
  const nums = e?.flat().every((n) => typeof n === 'number' && Number.isFinite(n));
  if (!e || !nums) {
    issues.push({ level: 'error', code: 'flapEdge', moduleId: id });
    return null;
  }
  const A: Vec3 = [e[0][0] * U, e[0][1] * U, e[0][2] * U];
  const B: Vec3 = [e[1][0] * U, e[1][1] * U, e[1][2] * U];
  const ab: Vec3 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
  const len = Math.hypot(...ab);
  const free = Array.isArray(f.dir) && Array.isArray(f.lift) && [...f.dir, ...f.lift].every((n) => typeof n === 'number' && Number.isFinite(n));
  let d: Vec3 | null = free ? (f.dir as Vec3) : (DIRS[f.toward] ?? null);
  // A big square, or a rectangle lying on its long side, needs a two-cell edge; the rest one cell.
  const cellsLong = f.shape === 'bigSquare' || f.shape === 'rectLong' ? 2 : 1;
  if (!d || Math.abs(len - cellsLong * U) > 0.5) {
    issues.push({ level: 'error', code: 'flapEdge', moduleId: id });
    return null;
  }
  // Tilt a sideways direction up (or down) around the edge.
  const tilt = Math.max(-MAX_TILT, Math.min(MAX_TILT, typeof f.tilt === 'number' ? f.tilt : 0));
  if (tilt && free) {
    const r = (tilt * Math.PI) / 180;
    const l = f.lift as Vec3;
    d = [d[0] * Math.cos(r) + l[0] * Math.sin(r), d[1] * Math.cos(r) + l[1] * Math.sin(r), d[2] * Math.cos(r) + l[2] * Math.sin(r)];
  } else if (tilt) {
    const r = (tilt * Math.PI) / 180;
    if (d[1] === 0) d = [d[0] * Math.cos(r), Math.sin(r), d[2] * Math.cos(r)];
    else {
      // A flap standing up (or hanging down) leans sideways, towards (edge x up) for a positive tilt.
      const hx = -ab[2];
      const hz = ab[0];
      const hl = Math.hypot(hx, hz) || 1;
      d = [(hx / hl) * Math.sin(r), d[1] * Math.cos(r), (hz / hl) * Math.sin(r)];
    }
  }
  // The flap must stick out sideways from its edge, not along it.
  const along = Math.abs(d[0] * ab[0] + d[1] * ab[1] + d[2] * ab[2]) / len;
  if (along > 0.01) {
    issues.push({ level: 'error', code: 'flapDirection', moduleId: id });
    return null;
  }
  const at = (p: Vec3, k: number): Vec3 => [p[0] + d![0] * k, p[1] + d![1] * k, p[2] + d![2] * k];
  const mid: Vec3 = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2];
  const color = validColor(f.color, 'orange');
  let verts: Vec3[];
  let kind: TileKind;
  switch (f.shape) {
    case 'square':
      kind = 'square';
      verts = [A, B, at(B, U), at(A, U)];
      break;
    case 'winSquare':
    case 'arch':
    case 'holeSquare':
    case 'winGrid':
      kind = f.shape;
      verts = [A, B, at(B, U), at(A, U)];
      break;
    case 'door':
    case 'slide':
    case 'winRect':
      // Short side on the edge, reaching two cells out (like a standing rectangle).
      kind = f.shape;
      verts = [A, B, at(B, 2 * U), at(A, 2 * U)];
      break;
    case 'winTri':
      kind = 'winTri';
      verts = [A, B, at(mid, (U * Math.sqrt(3)) / 2)];
      break;
    case 'bigSquare':
      kind = 'bigSquare';
      verts = [A, B, at(B, 2 * U), at(A, 2 * U)];
      break;
    case 'rect':
      // Short side on the edge, reaching two cells out.
      kind = 'rect';
      verts = [A, B, at(B, 2 * U), at(A, 2 * U)];
      break;
    case 'rectLong':
      // Long side on a two-cell edge, reaching one cell out.
      kind = 'rect';
      verts = [A, B, at(B, U), at(A, U)];
      break;
    case 'triRight':
    case 'quarter':
      kind = f.shape;
      verts = [A, B, at(A, U)];
      break;
    case 'triIso': {
      kind = 'triIso';
      const L = bd.profile.isoLeg.mm;
      verts = [A, B, at(mid, Math.sqrt(Math.max(L * L - (U * U) / 4, 1)))];
      break;
    }
    default:
      kind = 'triEq';
      verts = [A, B, at(mid, (U * Math.sqrt(3)) / 2)];
  }
  if (verts.some((v) => v[1] < -0.5)) {
    issues.push({ level: 'error', code: 'flapUnderground', moduleId: id });
    return null;
  }
  // A feature tile lying flat against an existing tile would be invisible: tell the designer.
  if (!bd.add(kind, color, verts, id, 'decor', 0)) {
    issues.push({ level: 'error', code: 'flapHidden', moduleId: id });
    return null;
  }
  return Math.floor(Math.min(...verts.map((v) => v[1])) / U + 1e-6);
}

/** Compile a design into tiles. Never throws: bad input becomes issues. */
export function compileDesign(design: Design, profile: BrandProfile): CompileResult {
  const U = profile.unit.mm;
  const bd = new Builder(U, profile);
  const issues: Issue[] = [];
  const placed: PlacedModule[] = [];
  const heights = new Map<string, CellTop>();
  const modules = Array.isArray(design?.modules) ? design.modules : [];
  if (!modules.length) issues.push({ level: 'error', code: 'emptyDesign' });

  const seen = new Set<string>();

  const dropLevel = (x0: number, z0: number, w: number, d: number, id: string, given: unknown): number => {
    let level = 0;
    let blocked = false;
    for (let x = x0; x < x0 + w; x++)
      for (let z = z0; z < z0 + d; z++) {
        const c = heights.get(`${x},${z}`);
        if (c) {
          level = Math.max(level, c.top);
          blocked ||= c.blocked;
        }
      }
    if (typeof given === 'number' && Number.isFinite(given)) return int(given, 0, 0, MAX_LEVELS);
    if (blocked) issues.push({ level: 'error', code: 'stackOnPointed', moduleId: id });
    return level;
  };

  const mark = (x0: number, z0: number, w: number, d: number, top: number, blocked: boolean, gemFace?: Vec3[]) => {
    for (let x = x0; x < x0 + w; x++) for (let z = z0; z < z0 + d; z++) heights.set(`${x},${z}`, { top, blocked, gemFace });
  };

  modules.forEach((m, index) => {
    const raw = m as Module & { type?: string };
    let id = typeof raw?.id === 'string' && raw.id ? raw.id : `m${index + 1}`;
    if (seen.has(id)) id = `${id}_${index + 1}`;
    seen.add(id);
    const rawPos = (raw as { pos?: unknown } | null)?.pos;
    const pos = Array.isArray(rawPos) ? rawPos : [0, 0];
    const x0 = int(pos[0], 0, -MAX_CELLS, MAX_CELLS);
    const z0 = int(pos[1], 0, -MAX_CELLS, MAX_CELLS);

    switch (raw?.type) {
      case 'box': {
        const b = raw as BoxModule;
        const size = Array.isArray(b.size) ? b.size : [1, 1, 1];
        const w = int(size[0], 1, 1, MAX_CELLS);
        const d = int(size[1], 1, 1, MAX_CELLS);
        const h = int(size[2], 1, 0, MAX_LEVELS);
        const roof: RoofType = b.roof ?? 'none';
        const y = dropLevel(x0, z0, w, d, id, b.y);
        buildBox(bd, { id, x0, z0, w, d, h, y, color: b.color, roof, roofColor: validColor(b.roofColor, 'red'), gableAxis: b.gableAxis, floor: b.floor, floors: b.floors, big: b.big, doors: b.doors, windows: b.windows, paint: b.paint }, issues);
        const pointed = roof !== 'none' && roof !== 'flat';
        placed.push({ module: b, index, y, volume: [x0, z0, y, x0 + w, z0 + d, y + h + (pointed ? 1 : 0)] });
        mark(x0, z0, w, d, y + h + (pointed ? 1 : 0), pointed);
        break;
      }
      case 'tower': {
        const t = raw as Extract<Module, { type: 'tower' }>;
        const h = int(t.height, 2, 1, MAX_LEVELS);
        const roof: RoofType = t.roof ?? 'spire';
        const y = dropLevel(x0, z0, 1, 1, id, t.y);
        buildBox(bd, { id, x0, z0, w: 1, d: 1, h, y, color: t.color, roof, roofColor: validColor(t.roofColor, 'red'), doors: t.door ? [{ side: t.door, at: 0 }] : undefined, paint: t.paint }, issues);
        if (t.fins) {
          const fc = validColor(t.finColor, 'orange');
          const corners: [number, number, number, number][] = [
            [x0, z0 + 1, -1, 1],
            [x0 + 1, z0 + 1, 1, 1],
            [x0 + 1, z0, 1, -1],
            [x0, z0, -1, -1],
          ];
          for (const [cx, cz, dx, dz] of corners) {
            const k = 1 / Math.SQRT2;
            bd.add('triRight', fc, [[cx * U, y * U, cz * U], [cx * U, (y + 1) * U, cz * U], [(cx + dx * k) * U, y * U, (cz + dz * k) * U]], id, 'decor', 0);
          }
        }
        const pointed = roof !== 'none' && roof !== 'flat';
        placed.push({ module: t, index, y, volume: [x0, z0, y, x0 + 1, z0 + 1, y + h + (pointed ? 1 : 0)] });
        mark(x0, z0, 1, 1, y + h + (pointed ? 1 : 0), pointed);
        break;
      }
      case 'slab': {
        const s = raw as Extract<Module, { type: 'slab' }>;
        const size = Array.isArray(s.size) ? s.size : [1, 1];
        const w = int(size[0], 1, 1, MAX_CELLS);
        const d = int(size[1], 1, 1, MAX_CELLS);
        const y = dropLevel(x0, z0, w, d, id, s.y);
        flatSquares(bd, x0, z0, w, d, y, colorAt(s.color, 0, 'yellow'), id, 'slab', 0);
        placed.push({ module: s, index, y, volume: null });
        mark(x0, z0, w, d, y, false);
        break;
      }
      case 'wall': {
        const wl = raw as Extract<Module, { type: 'wall' }>;
        const len = int(wl.length, 1, 1, MAX_CELLS);
        const h = int(wl.height, 1, 1, MAX_LEVELS);
        const axis: Axis = wl.axis === 'z' ? 'z' : 'x';
        const y = typeof wl.y === 'number' ? int(wl.y, 0, 0, MAX_LEVELS) : 0;
        for (let l = 0; l < h; l++) {
          for (let i = 0; i < len; i++) {
            if (l === 0 && wl.gate === i) continue;
            const a: [number, number] = axis === 'x' ? [x0 + i, z0] : [x0, z0 + i];
            const b: [number, number] = axis === 'x' ? [x0 + i + 1, z0] : [x0, z0 + i + 1];
            bd.add('square', colorAt(wl.color, l, 'green'), vertSquare(U, a, b, y + l), id, 'wall', l);
          }
        }
        placed.push({ module: wl, index, y, volume: null });
        break;
      }
      case 'tent': {
        const t = raw as Extract<Module, { type: 'tent' }>;
        const len = int(t.length, 1, 1, MAX_CELLS);
        const axis: Axis = t.axis === 'z' ? 'z' : 'x';
        const w = axis === 'x' ? len : 1;
        const d = axis === 'x' ? 1 : len;
        const y = dropLevel(x0, z0, w, d, id, t.y);
        gable(bd, x0, z0, w, d, y, axis, colorAt(t.color, 0, 'orange'), id);
        placed.push({ module: t, index, y, volume: [x0, z0, y, x0 + w, z0 + d, y + 1] });
        mark(x0, z0, w, d, y + 1, true);
        break;
      }
      case 'hexTower': {
        const t = raw as Extract<Module, { type: 'hexTower' }>;
        const h = int(t.height, 2, 1, MAX_LEVELS);
        const roof = t.roof === 'flat' || t.roof === 'none' ? t.roof : 'spire';
        const y = dropLevel(x0, z0, 2, 2, id, t.y);
        buildHex(bd, id, x0, z0, y, h, t.color, roof, validColor(t.roofColor, 'red'), Boolean(t.floor), issues);
        const top = y + h + (roof === 'spire' ? 2 : 0);
        placed.push({ module: t, index, y, volume: [x0, z0, y, x0 + 2, z0 + 2, top] });
        // A hexagon does not line up with the square grid: nothing stacks on it.
        mark(x0, z0, 2, 2, top, true);
        break;
      }
      case 'gem': {
        const g = raw as Extract<Module, { type: 'gem' }>;
        const shape = g.shape === 'octa' || g.shape === 'icosa' ? g.shape : 'tetra';
        // A gem dropped onto a gem with a flat top sits on it face to face.
        const under = typeof g.y === 'number' ? undefined : heights.get(`${x0},${z0}`)?.gemFace;
        const y = under ? under[0][1] / U : dropLevel(x0, z0, 1, 1, id, g.y);
        const r = buildGem(bd, id, shape, x0, z0, y, g.color, under);
        const bx0 = Math.floor(r.minX + 1e-6);
        const bz0 = Math.floor(r.minZ + 1e-6);
        const bx1 = Math.max(bx0 + 1, Math.ceil(r.maxX - 1e-6));
        const bz1 = Math.max(bz0 + 1, Math.ceil(r.maxZ - 1e-6));
        const y0 = Math.ceil(r.minY - 1e-6);
        const y1 = Math.max(y0 + 1, Math.ceil(r.maxY - 1e-6));
        placed.push({ module: g, index, y, volume: [bx0, bz0, y0, bx1, bz1, y1], onGem: Boolean(under) });
        mark(bx0, bz0, bx1 - bx0, bz1 - bz0, y1, true, r.topFace);
        break;
      }
      case 'twistTower': {
        const t = raw as Extract<Module, { type: 'twistTower' }>;
        const n = t.sides === 4 || t.sides === 6 ? t.sides : 5;
        const layers = int(t.layers, 2, 1, MAX_LEVELS);
        const roof = t.roof === 'pyramid' || t.roof === 'flat' || t.roof === 'none' ? t.roof : 'spire';
        const y = dropLevel(x0, z0, 2, 2, id, t.y);
        const r = buildTwist(bd, id, n, layers, x0, z0, y, t.color, roof, validColor(t.roofColor, 'red'), issues);
        placed.push({ module: t, index, y, volume: [x0, z0, y, x0 + 2, z0 + 2, y + r.levels] });
        mark(x0, z0, 2, 2, y + r.levels, true);
        break;
      }
      case 'stairs': {
        const st = raw as Extract<Module, { type: 'stairs' }>;
        const steps = int(st.steps, 2, 1, MAX_LEVELS);
        const width = int(st.width, 1, 1, MAX_CELLS);
        const axis: Axis = st.axis === 'z' ? 'z' : 'x';
        const w = axis === 'x' ? steps : width;
        const d = axis === 'x' ? width : steps;
        const y = dropLevel(x0, z0, w, d, id, st.y);
        for (let c = 0; c < steps; c++) {
          const hh = st.rise === '-' ? steps - c : c + 1;
          const bx = axis === 'x' ? x0 + c : x0;
          const bz = axis === 'x' ? z0 : z0 + c;
          const bw = axis === 'x' ? 1 : width;
          const bdp = axis === 'x' ? width : 1;
          buildBox(bd, { id, x0: bx, z0: bz, w: bw, d: bdp, h: hh, y, color: st.color, roof: 'flat', roofColor: colorAt(st.color, hh - 1, 'yellow') }, issues);
          mark(bx, bz, bw, bdp, y + hh, false);
        }
        placed.push({ module: st, index, y, volume: [x0, z0, y, x0 + w, z0 + d, y + steps] });
        break;
      }
      case 'flap': {
        const f = raw as FlapModule;
        const y = buildFlap(bd, id, f, issues);
        // Details go on last, once what they hang on is built.
        if (y !== null) placed.push({ module: f, index, y, volume: null, detail: true });
        break;
      }
      case 'vehicle': {
        const v = raw as VehicleModule;
        const dir: Axis = v.dir === 'z' ? 'z' : 'x';
        const w = dir === 'x' ? 2 : 1;
        const d = dir === 'x' ? 1 : 2;
        const lift = 0.22; // the chassis rides on its wheels, a little above the floor (in cells)
        const col = colorAt(v.color, 0, 'red');
        const ly = lift * U;
        bd.add('carBase', col, [[x0 * U, ly, z0 * U], [(x0 + w) * U, ly, z0 * U], [(x0 + w) * U, ly, (z0 + d) * U], [x0 * U, ly, (z0 + d) * U]], id, 'floor', 0);
        if (v.cab) {
          // A one-cell cab on the first cell: window-frame sides, solid ends, flat roof.
          for (const seg of ring(x0, z0, 1, 1)) {
            const sideWall = dir === 'x' ? seg.side === 'front' || seg.side === 'back' : seg.side === 'left' || seg.side === 'right';
            bd.add(sideWall ? 'winSquare' : 'square', col, vertSquare(U, seg.a, seg.b, lift), id, 'wall', 0);
          }
          const top = (lift + 1) * U;
          bd.add('square', validColor(v.roofColor, 'yellow'), [[x0 * U, top, z0 * U], [(x0 + 1) * U, top, z0 * U], [(x0 + 1) * U, top, (z0 + 1) * U], [x0 * U, top, (z0 + 1) * U]], id, 'roof', 1);
        }
        const hh = v.cab ? 2 : 1;
        placed.push({ module: v, index, y: 0, volume: [x0, z0, 0, x0 + w, z0 + d, hh] });
        mark(x0, z0, w, d, hh, true);
        break;
      }
      case 'spiralSlide': {
        const sp = raw as SpiralSlideModule;
        const h = int(sp.height, 2, 1, MAX_LEVELS);
        const yy = h * U;
        const col = colorAt(sp.color, 0, 'blue');
        bd.add('spiral', col, [[x0 * U, yy, z0 * U], [(x0 + 1) * U, yy, z0 * U], [(x0 + 1) * U, yy, (z0 + 1) * U], [x0 * U, yy, (z0 + 1) * U]], id, 'decor', 0);
        // Built last, like other feature pieces: it joins a platform or tower next to it.
        placed.push({ module: sp, index, y: 0, volume: [x0, z0, 0, x0 + 1, z0 + 1, h], detail: true });
        mark(x0, z0, 1, 1, h, true);
        break;
      }
      default:
        issues.push({ level: 'error', code: 'unknownModule', moduleId: id, params: { type: String((raw as { type?: unknown } | null)?.type) } });
    }
  });

  return { tiles: bd.tiles, placed, issues };
}
