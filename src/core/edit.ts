import type { Tile, TileColor, Vec3 } from './types';
import type { BoxModule, Design, Direction, FlapModule, Module, Paint, RoofType, Side } from './dsl';
import type { PlacedModule } from './compile';

/**
 * DIY editing: small, pure operations on a design. Every function returns a new design (or
 * module) and never mutates its input, so the editor can keep an undo history.
 */

export type PrefabKey = 'cube' | 'bigBox' | 'house' | 'tower' | 'tent' | 'slab' | 'stairs' | 'hex' | 'twist' | 'tetra' | 'octa' | 'icosa' | 'car' | 'windowHouse' | 'spiralSlide';

export interface Prefab {
  key: PrefabKey;
  emoji: string;
  make: (id: string, x: number, z: number, color: TileColor) => Module;
}

export const PREFABS: Prefab[] = [
  { key: 'cube', emoji: '🟦', make: (id, x, z, c) => ({ id, type: 'box', pos: [x, z], size: [1, 1, 1], color: c, roof: 'flat', roofColor: c }) },
  { key: 'bigBox', emoji: '📦', make: (id, x, z, c) => ({ id, type: 'box', pos: [x, z], size: [2, 2, 1], color: c, roof: 'none' }) },
  { key: 'house', emoji: '🏠', make: (id, x, z, c) => ({ id, type: 'box', pos: [x, z], size: [2, 1, 1], color: c, roof: 'gable', roofColor: 'red' }) },
  { key: 'tower', emoji: '🗼', make: (id, x, z, c) => ({ id, type: 'tower', pos: [x, z], height: 2, color: c, roof: 'spire', roofColor: 'red' }) },
  { key: 'tent', emoji: '⛺', make: (id, x, z, c) => ({ id, type: 'tent', pos: [x, z], length: 1, color: c }) },
  { key: 'slab', emoji: '🟨', make: (id, x, z, c) => ({ id, type: 'slab', pos: [x, z], size: [1, 1], color: c }) },
  { key: 'stairs', emoji: '🪜', make: (id, x, z, c) => ({ id, type: 'stairs', pos: [x, z], axis: 'x', steps: 2, width: 1, color: c }) },
  { key: 'hex', emoji: '🛢️', make: (id, x, z, c) => ({ id, type: 'hexTower', pos: [x, z], height: 2, floor: true, color: c, roof: 'spire', roofColor: 'red' }) },
  { key: 'twist', emoji: '🌀', make: (id, x, z, c) => ({ id, type: 'twistTower', pos: [x, z], sides: 4, layers: 2, color: c, roof: 'spire', roofColor: 'red' }) },
  { key: 'tetra', emoji: '🔺', make: (id, x, z, c) => ({ id, type: 'gem', pos: [x, z], shape: 'tetra', color: c }) },
  { key: 'octa', emoji: '💎', make: (id, x, z, c) => ({ id, type: 'gem', pos: [x, z], shape: 'octa', color: c }) },
  { key: 'car', emoji: '🚗', make: (id, x, z, c) => ({ id, type: 'vehicle', pos: [x, z], dir: 'x', cab: true, color: c, roofColor: 'yellow' }) },
  { key: 'windowHouse', emoji: '🪟', make: (id, x, z, c) => ({ id, type: 'box', pos: [x, z], size: [2, 1, 2], color: c, roof: 'gable', roofColor: 'red', windows: 'hollow', doors: [{ side: 'front', at: 0, style: 'arch' }] }) },
  { key: 'spiralSlide', emoji: '🛝', make: (id, x, z, c) => ({ id, type: 'spiralSlide', pos: [x, z], height: 2, color: c }) },
  { key: 'icosa', emoji: '⚽', make: (id, x, z, c) => ({ id, type: 'gem', pos: [x, z], shape: 'icosa', color: c }) },
];

export function uniqueId(design: Design, base: string): string {
  const ids = new Set(design.modules.map((m) => m?.id));
  for (let i = 1; ; i++) if (!ids.has(`${base}${i}`)) return `${base}${i}`;
}

export function addModule(design: Design, m: Module): Design {
  return { ...design, modules: [...design.modules, m] };
}

export function removeModule(design: Design, id: string): Design {
  return { ...design, modules: design.modules.filter((m) => m.id !== id) };
}

export function updateModule(design: Design, id: string, fn: (m: Module) => Module): Design {
  return { ...design, modules: design.modules.map((m) => (m.id === id ? fn(m) : m)) };
}

export function hasPos(m: Module): m is Exclude<Module, FlapModule> {
  return m.type !== 'flap';
}

/** Move one cell along x/z. Modules re-drop onto whatever is under their new spot. */
export function moveModule(m: Module, dx: number, dz: number): Module {
  if (m.type === 'flap') {
    const e = m.edge;
    return { ...m, edge: [[e[0][0] + dx, e[0][1], e[0][2] + dz], [e[1][0] + dx, e[1][1], e[1][2] + dz]] };
  }
  return { ...m, pos: [m.pos[0] + dx, m.pos[1] + dz] };
}

const edgeKeyCells = (a: Vec3, b: Vec3) => {
  const k = (v: Vec3) => v.map((n) => Math.round(n * 100)).join(',');
  return [k(a), k(b)].sort().join('/');
};

/**
 * Single tiles (flaps) clipped onto a part: an ear on a head, a tail on a body. They should
 * move and be deleted together with that part. Follows chains (a tile on a tile on the part).
 */
export function attachedFlaps(design: Design, tiles: Tile[], moduleId: string, U: number): string[] {
  const edgesOf = (id: string) => {
    const set = new Set<string>();
    for (const t of tiles) {
      if (t.moduleId !== id) continue;
      t.verts.forEach((a, i) => {
        const b = t.verts[(i + 1) % t.verts.length];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        const k = Math.max(1, Math.round(len / U));
        for (let s = 0; s < k; s++) {
          const p = (f: number): Vec3 => [(a[0] + (b[0] - a[0]) * f) / U, (a[1] + (b[1] - a[1]) * f) / U, (a[2] + (b[2] - a[2]) * f) / U];
          set.add(edgeKeyCells(p(s / k), p((s + 1) / k)));
        }
      });
    }
    return set;
  };
  const found: string[] = [];
  const queue = [moduleId];
  while (queue.length) {
    const edges = edgesOf(queue.shift()!);
    for (const m of design.modules) {
      if (m.type !== 'flap' || m.id === moduleId || found.includes(m.id)) continue;
      // A two-cell edge (big square, long rectangle) is held if either half touches.
      const [a, b] = m.edge;
      const k = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])));
      const halves = Array.from({ length: k }, (_, s) => {
        const p = (f: number): Vec3 => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
        return edgeKeyCells(p(s / k), p((s + 1) / k));
      });
      if (halves.some((h) => edges.has(h))) {
        found.push(m.id);
        queue.push(m.id);
      }
    }
  }
  return found;
}

/** Every part combined with `id` (itself included). A part that is not in a group is alone. */
export function groupMembers(design: Design, id: string): string[] {
  const g = design.modules.find((m) => m.id === id)?.group;
  return g ? design.modules.filter((m) => m.group === g).map((m) => m.id) : [id];
}

/** Combine parts into one group (parts already in a group bring their whole group along). */
export function groupModules(design: Design, ids: string[]): Design {
  const all = new Set(ids.flatMap((id) => groupMembers(design, id)));
  if (all.size < 2) return design;
  const used = new Set(design.modules.map((m) => m.group).filter(Boolean));
  let n = 1;
  while (used.has(`group${n}`)) n++;
  const group = `group${n}`;
  return { ...design, modules: design.modules.map((m) => (all.has(m.id) ? ({ ...m, group } as Module) : m)) };
}

/** Break the group `id` belongs to back into separate parts. */
export function ungroupModules(design: Design, id: string): Design {
  const g = design.modules.find((m) => m.id === id)?.group;
  if (!g) return design;
  return { ...design, modules: design.modules.map((m) => (m.group === g ? ({ ...m, group: undefined } as Module) : m)) };
}

/** Move several modules by the same amount (a part plus the tiles clipped onto it). */
export function moveModules(design: Design, ids: string[], dx: number, dz: number): Design {
  return { ...design, modules: design.modules.map((m) => (ids.includes(m.id) ? moveModule(m, dx, dz) : m)) };
}

export type Dim = 'h' | 'w' | 'd';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Make a module taller / wider / deeper (or smaller with a negative delta). */
export function resizeModule(m: Module, dim: Dim, delta: number): Module {
  switch (m.type) {
    case 'box': {
      const s = [...m.size] as [number, number, number];
      const step = m.big ? 2 : 1;
      const i = dim === 'w' ? 0 : dim === 'd' ? 1 : 2;
      s[i] = clamp(s[i] + delta * step, i === 2 ? 0 : step, 12);
      return { ...m, size: s };
    }
    case 'tower':
      return dim === 'h' ? { ...m, height: clamp(m.height + delta, 1, 10) } : m;
    case 'hexTower':
      return dim === 'h' ? { ...m, height: clamp(m.height + delta, 1, 10) } : m;
    case 'twistTower':
      return dim === 'h' ? { ...m, layers: clamp(m.layers + delta, 1, 10) } : { ...m, sides: clamp(m.sides + delta, 4, 6) as 4 | 5 | 6 };
    case 'slab': {
      const s = [...m.size] as [number, number];
      if (dim === 'w') s[0] = clamp(s[0] + delta, 1, 12);
      if (dim === 'd') s[1] = clamp(s[1] + delta, 1, 12);
      return { ...m, size: s };
    }
    case 'wall':
      return dim === 'h' ? { ...m, height: clamp(m.height + delta, 1, 10) } : { ...m, length: clamp(m.length + delta, 1, 12) };
    case 'tent':
      return dim === 'h' ? m : { ...m, length: clamp(m.length + delta, 1, 12) };
    case 'stairs':
      return dim === 'h' ? { ...m, steps: clamp(m.steps + delta, 1, 8) } : { ...m, width: clamp((m.width ?? 1) + delta, 1, 8) };
    case 'gem': {
      const order = ['tetra', 'octa', 'icosa'] as const;
      return { ...m, shape: order[clamp(order.indexOf(m.shape) + delta, 0, 2)] };
    }
    case 'flap':
      return dim === 'h' ? { ...m, tilt: clamp((m.tilt ?? 0) + delta * 15, -170, 170) } : m;
    case 'vehicle':
      return m;
    case 'spiralSlide':
      return dim === 'h' ? { ...m, height: clamp(m.height + delta, 1, 8) } : m;
  }
}

const BOX_ROOFS: RoofType[] = ['none', 'flat', 'gable', 'crown', 'pyramid', 'spire'];

/** Next roof style; pointed roofs only offered where they fit (1 x 1). */
export function cycleRoof(m: Module): Module {
  if (m.type === 'box') {
    const ok = BOX_ROOFS.filter((r) => (r !== 'pyramid' && r !== 'spire') || (m.size[0] === 1 && m.size[1] === 1));
    const cur = m.roof ?? 'none';
    return { ...m, roof: ok[(ok.indexOf(cur) + 1) % ok.length] };
  }
  if (m.type === 'tower') {
    const order: RoofType[] = ['spire', 'pyramid', 'flat', 'crown', 'none'];
    return { ...m, roof: order[(order.indexOf(m.roof ?? 'spire') + 1) % order.length] };
  }
  if (m.type === 'hexTower') {
    const order = ['spire', 'flat', 'none'] as const;
    return { ...m, roof: order[(order.indexOf(m.roof ?? 'spire') + 1) % order.length] };
  }
  if (m.type === 'twistTower') {
    const order = (m.sides === 4 ? ['spire', 'pyramid', 'flat', 'none'] : m.sides === 5 ? ['spire', 'pyramid', 'none'] : ['spire', 'flat', 'none']) as ('spire' | 'pyramid' | 'flat' | 'none')[];
    const i = order.indexOf(m.roof ?? 'spire');
    return { ...m, roof: order[(i + 1) % order.length] };
  }
  if (m.type === 'flap') {
    // Only shapes that fit the same edge: one-cell edges, or two-cell edges.
    const two = m.shape === 'bigSquare' || m.shape === 'rectLong';
    const order: NonNullable<FlapModule['shape']>[] = two ? ['bigSquare', 'rectLong'] : ['square', 'rect', 'triEq', 'triIso', 'triRight', 'winSquare', 'winTri', 'arch', 'door', 'slide', 'holeSquare', 'winGrid', 'winRect', 'quarter'];
    return { ...m, shape: order[(order.indexOf(m.shape ?? 'triEq') + 1) % order.length] };
  }
  return m;
}

export function hasRoof(m: Module): boolean {
  return m.type === 'box' || m.type === 'tower' || m.type === 'hexTower' || m.type === 'twistTower';
}

export function setColor(m: Module, c: TileColor, part: 'main' | 'roof' = 'main'): Module {
  if (part === 'roof' && hasRoof(m)) return { ...m, roofColor: c } as Module;
  return { ...m, color: c } as Module;
}

// ── Single tiles ─────────────────────────────────────────────────────────────

export type Edge = [Vec3, Vec3];

const r4 = (n: number) => Math.round(n * 1e4) / 1e4;
const toCells = (v: Vec3, U: number): Vec3 => [r4(v[0] / U), r4(v[1] / U), r4(v[2] / U)];

function closestOnSegment(a: Vec3, b: Vec3, p: Vec3): { t: number; d: number } {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const l2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1;
  const t = clamp(((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1] + (p[2] - a[2]) * ab[2]) / l2, 0, 1);
  const q = [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t];
  return { t, d: Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) };
}

/**
 * The tile edge nearest to a point on that tile, as a one-cell edge in cell units (a 2U edge
 * gives the half under the point). Null when that edge cannot take a tile (not one cell long).
 */
export function edgeAt(tile: Tile, pointMm: Vec3, U: number): Edge | null {
  let best: { a: Vec3; b: Vec3; t: number; d: number } | null = null;
  tile.verts.forEach((a, i) => {
    const b = tile.verts[(i + 1) % tile.verts.length];
    const c = closestOnSegment(a, b, pointMm);
    if (!best || c.d < best.d) best = { a, b, ...c };
  });
  if (!best) return null;
  const { a, b, t } = best as { a: Vec3; b: Vec3; t: number };
  const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const k = Math.round(len / U);
  if (k < 1 || Math.abs(len - k * U) > 1) return null;
  const s = Math.min(k - 1, Math.floor(t * k));
  const at = (f: number): Vec3 => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  return [toCells(at(s / k), U), toCells(at((s + 1) / k), U)];
}

/** Shapes that sit on a two-cell edge. */
export function needsTwoCellEdge(shape?: FlapModule['shape']): boolean {
  return shape === 'bigSquare' || shape === 'rectLong';
}

/** Stretch a one-cell edge to two cells, towards the half nearer the pointer. */
export function widenEdge(edge: Edge, pointMm: Vec3, U: number): Edge {
  const [a, b] = edge;
  const d: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const p: Vec3 = [pointMm[0] / U, pointMm[1] / U, pointMm[2] / U];
  const t = ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1);
  return t < 0.5 ? [[r4(a[0] - d[0]), r4(a[1] - d[1]), r4(a[2] - d[2])], b] : [a, [r4(b[0] + d[0]), r4(b[1] + d[1]), r4(b[2] + d[2])]];
}

/** The ground grid line nearest to a point on the floor, as a one-cell edge. */
export function groundEdgeAt(pointMm: Vec3, U: number): Edge {
  const x = pointMm[0] / U;
  const z = pointMm[2] / U;
  const dx = Math.abs(x - Math.round(x));
  const dz = Math.abs(z - Math.round(z));
  if (dz <= dx) {
    const zz = Math.round(z);
    const x0 = Math.floor(x);
    return [[x0, 0, zz], [x0 + 1, 0, zz]];
  }
  const xx = Math.round(x);
  const z0 = Math.floor(z);
  return [[xx, 0, z0], [xx, 0, z0 + 1]];
}

const DIR_VEC: Record<Direction, Vec3> = {
  front: [0, 0, 1],
  back: [0, 0, -1],
  right: [1, 0, 0],
  left: [-1, 0, 0],
  up: [0, 1, 0],
  down: [0, -1, 0],
};

/** Directions a tile on this edge can point (must be at right angles to the edge). */
export function validDirections(edge: Edge): Direction[] {
  const e = [edge[1][0] - edge[0][0], edge[1][1] - edge[0][1], edge[1][2] - edge[0][2]];
  const l = Math.hypot(e[0], e[1], e[2]) || 1;
  return (Object.keys(DIR_VEC) as Direction[]).filter((d) => {
    const v = DIR_VEC[d];
    return Math.abs((v[0] * e[0] + v[1] * e[1] + v[2] * e[2]) / l) < 0.01;
  });
}

/**
 * The way a new tile on `edge` continues the surface of `tile` (a wall's top edge continues
 * up, a roof slope continues at its slope), as an axis direction plus tilt. On the ground it
 * stands up. Null when the continuation is not along an axis direction (e.g. hexagon sides).
 */
export function continueDirection(tile: Tile | null, edge: Edge, U: number): { toward: Direction; tilt: number } | null {
  const dirs = validDirections(edge);
  if (!tile) return dirs.includes('up') ? { toward: 'up', tilt: 0 } : null;
  const n = tile.verts.length;
  const c = tile.verts.reduce<Vec3>((a, v) => [a[0] + v[0] / n, a[1] + v[1] / n, a[2] + v[2] / n], [0, 0, 0]);
  const m: Vec3 = [((edge[0][0] + edge[1][0]) / 2) * U, ((edge[0][1] + edge[1][1]) / 2) * U, ((edge[0][2] + edge[1][2]) / 2) * U];
  const e = [edge[1][0] - edge[0][0], edge[1][1] - edge[0][1], edge[1][2] - edge[0][2]];
  const el = Math.hypot(e[0], e[1], e[2]) || 1;
  let d = [m[0] - c[0], m[1] - c[1], m[2] - c[2]];
  const along = (d[0] * e[0] + d[1] * e[1] + d[2] * e[2]) / el;
  d = d.map((x, i) => x - (along * e[i]) / el);
  const dl = Math.hypot(d[0], d[1], d[2]) || 1;
  d = d.map((x) => x / dl);
  if (d[1] > 0.995 && dirs.includes('up')) return { toward: 'up', tilt: 0 };
  if (d[1] < -0.995 && dirs.includes('down')) return { toward: 'down', tilt: 0 };
  const h = Math.hypot(d[0], d[2]);
  let best: Direction | null = null;
  let bestDot = -2;
  for (const dir of dirs) {
    if (dir === 'up' || dir === 'down') continue;
    const v = DIR_VEC[dir];
    const dot = (v[0] * d[0] + v[2] * d[2]) / (h || 1);
    if (dot > bestDot) (bestDot = dot), (best = dir);
  }
  if (!best || bestDot < 0.98) return null;
  return { toward: best, tilt: Math.round((Math.atan2(d[1], h) * 180) / Math.PI) };
}

export function makeFlap(design: Design, edge: Edge, toward: Direction, shape: FlapModule['shape'], tilt: number, color: TileColor, label?: string): FlapModule {
  return { id: uniqueId(design, 'tile'), type: 'flap', label, edge, toward, shape, tilt: toward === 'up' || toward === 'down' ? 0 : tilt, color };
}

// ── Paint ────────────────────────────────────────────────────────────────────

/** Colour one wall tile of a box or tower (eyes, noses, stripes). Null if that tile can't be painted. */
export function paintTile(design: Design, placed: PlacedModule[], tile: Tile, color: TileColor, U: number): Design | null {
  const m = design.modules.find((x) => x.id === tile.moduleId);
  const p = placed.find((x) => x.module.id === tile.moduleId);
  if (!m || !p || tile.phase !== 'wall' || (m.type !== 'box' && m.type !== 'tower')) return null;
  const [x0, z0] = m.pos;
  const w = m.type === 'box' ? m.size[0] : 1;
  const d = m.type === 'box' ? m.size[1] : 1;
  const step = m.type === 'box' && m.big ? 2 : 1;
  const xs = tile.verts.map((v) => v[0] / U);
  const zs = tile.verts.map((v) => v[2] / U);
  const ys = tile.verts.map((v) => v[1] / U);
  const same = (arr: number[], v: number) => arr.every((a) => Math.abs(a - v) < 1e-3);
  let side: Side;
  let at: number;
  if (same(zs, z0 + d)) (side = 'front'), (at = Math.round((Math.min(...xs) - x0) / step));
  else if (same(zs, z0)) (side = 'back'), (at = Math.round((Math.min(...xs) - x0) / step));
  else if (same(xs, x0)) (side = 'left'), (at = Math.round((Math.min(...zs) - z0) / step));
  else if (same(xs, x0 + w)) (side = 'right'), (at = Math.round((Math.min(...zs) - z0) / step));
  else return null;
  const level = Math.round((Math.min(...ys) - p.y) / step);
  const entry: Paint = { side, at, level, color };
  return updateModule(design, m.id, (mm) => {
    const b = mm as BoxModule;
    const rest = (b.paint ?? []).filter((q) => !(q.side === side && q.at === at && q.level === level));
    return { ...b, paint: [...rest, entry] } as Module;
  });
}


// ── Dragging a hinged tile ───────────────────────────────────────────────────

/** The plane a flap swings in: the hinge edge is the axis, `e1` is its 0° direction, `e2` is 90°. */
export interface FlapBasis {
  /** Middle of the hinge edge, in millimetres. */
  mid: Vec3;
  axis: Vec3;
  e1: Vec3;
  e2: Vec3;
}

const unit = (v: Vec3): Vec3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

const FLAP_DIRS: Record<Direction, Vec3> = { front: [0, 0, 1], back: [0, 0, -1], right: [1, 0, 0], left: [-1, 0, 0], up: [0, 1, 0], down: [0, -1, 0] };

/** Same convention as the compiler: tilt t points the tile along e1*cos(t) + e2*sin(t). */
export function flapBasis(m: FlapModule, U: number): FlapBasis | null {
  if (!Array.isArray(m.edge) || m.edge.length !== 2) return null;
  const A = m.edge[0].map((n) => n * U) as Vec3;
  const B = m.edge[1].map((n) => n * U) as Vec3;
  const axis = unit([B[0] - A[0], B[1] - A[1], B[2] - A[2]]);
  if (m.dir && m.lift) {
    const mm: Vec3 = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2];
    return { mid: mm, axis, e1: m.dir, e2: m.lift };
  }
  const d = FLAP_DIRS[m.toward];
  if (!d) return null;
  const mid: Vec3 = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2];
  if (d[1] === 0) return { mid, axis, e1: d, e2: [0, 1, 0] };
  return { mid, axis, e1: d, e2: unit([-axis[2], 0, axis[0]]) };
}

/** Where the far edge of a tile that reaches `reach` mm sits at a given tilt. */
export function tiltPoint(b: FlapBasis, tiltDeg: number, reach: number): Vec3 {
  const r = (tiltDeg * Math.PI) / 180;
  const c = Math.cos(r) * reach;
  const s = Math.sin(r) * reach;
  return [b.mid[0] + b.e1[0] * c + b.e2[0] * s, b.mid[1] + b.e1[1] * c + b.e2[1] * s, b.mid[2] + b.e1[2] * c + b.e2[2] * s];
}

/** The tilt (degrees) that points the tile at a point in its swing plane. */
export function tiltFromPoint(b: FlapBasis, p: Vec3): number {
  const v: Vec3 = [p[0] - b.mid[0], p[1] - b.mid[1], p[2] - b.mid[2]];
  const x = v[0] * b.e1[0] + v[1] * b.e1[1] + v[2] * b.e1[2];
  const y = v[0] * b.e2[0] + v[1] * b.e2[1] + v[2] * b.e2[2];
  return (Math.atan2(y, x) * 180) / Math.PI;
}

/** Whole 5° steps, with a magnetic pull to the useful angles (flat, 45°, upright). */
export function snapTilt(deg: number): number {
  const c = clamp(deg, -170, 170);
  for (const k of [-90, -45, 0, 45, 90]) if (Math.abs(c - k) < 4) return k;
  return Math.round(c / 5) * 5;
}

/**
 * A new tile hinged on edge `i` of an existing tile, continuing it flat (tilt 0) and turning
 * about that edge as it is tilted. Null when the edge cannot take a tile of this kind.
 */
export function chainFlap(design: Design, parent: Tile, i: number, shape: FlapModule['shape'], U: number): FlapModule | null {
  const v = parent.verts;
  const p = v[i];
  const q = v[(i + 1) % v.length];
  const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const ab = sub(q, p);
  const len = Math.hypot(...ab);
  const cells = len / U;
  const one = Math.abs(cells - 1) < 0.01;
  const two = Math.abs(cells - 2) < 0.01;
  if (!((one && !needsTwoCellEdge(shape)) || (two && needsTwoCellEdge(shape)))) return null;
  const axis = unit(ab);
  const centre = v.reduce((a, x) => [a[0] + x[0] / v.length, a[1] + x[1] / v.length, a[2] + x[2] / v.length], [0, 0, 0]) as Vec3;
  const mid: Vec3 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
  const out = sub(mid, centre);
  const along = out[0] * axis[0] + out[1] * axis[1] + out[2] * axis[2];
  const e1 = unit([out[0] - axis[0] * along, out[1] - axis[1] * along, out[2] - axis[2] * along]);
  const n1 = sub(v[1], v[0]);
  const n2 = sub(v[2], v[0]);
  let nrm = unit([n1[1] * n2[2] - n1[2] * n2[1], n1[2] * n2[0] - n1[0] * n2[2], n1[0] * n2[1] - n1[1] * n2[0]]);
  // A positive tilt lifts the tile (towards "up", or towards +x / +z for an upright parent).
  const lead = Math.abs(nrm[1]) > 1e-6 ? nrm[1] : Math.abs(nrm[0]) > 1e-6 ? nrm[0] : nrm[2];
  if (lead < 0) nrm = [-nrm[0], -nrm[1], -nrm[2]];
  const r5 = (n: number) => Math.round(n * 1e5) / 1e5;
  const cell = (x: Vec3): Vec3 => [r5(x[0] / U), r5(x[1] / U), r5(x[2] / U)];
  return {
    id: uniqueId(design, 'tile'),
    type: 'flap',
    label: undefined,
    edge: [cell(p), cell(q)],
    toward: 'up',
    shape,
    tilt: 0,
    color: parent.color,
    dir: e1.map(r5) as Vec3,
    lift: nrm.map(r5) as Vec3,
  };
}

/**
 * Re-hinge a single tile on another of its edges (the one the child picked as the turning axis).
 * At tilt 0 the tile sits exactly where it is now; tilting turns it about that edge. Null when the
 * edge cannot be a hinge for this kind of tile.
 */
export function pivotFlap(m: FlapModule, tile: Tile, i: number, U: number): FlapModule | null {
  const v = tile.verts;
  const n = v.length;
  let p = v[i];
  let q = v[(i + 1) % n];
  const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cells = Math.hypot(...sub(q, p)) / U;
  const one = Math.abs(cells - 1) < 0.01;
  const two = Math.abs(cells - 2) < 0.01;
  const S = m.shape ?? 'triEq';
  let shape: FlapModule['shape'] | null = null;
  switch (S) {
    case 'square': case 'winSquare': case 'holeSquare': case 'winGrid': case 'triEq': case 'winTri': case 'triIso': case 'slide': case 'winRect': case 'door':
      shape = one ? S : null;
      break;
    case 'bigSquare':
      shape = two ? 'bigSquare' : null;
      break;
    case 'rect': case 'rectLong':
      shape = one ? 'rect' : two ? 'rectLong' : null;
      break;
    case 'triRight': case 'quarter': {
      // The tile hangs from the right-angle corner: that end of the edge is the start.
      const dot = (a: Vec3, b: Vec3, c: Vec3) => (b[0] - a[0]) * (c[0] - a[0]) + (b[1] - a[1]) * (c[1] - a[1]) + (b[2] - a[2]) * (c[2] - a[2]);
      const corner = [i, (i + 1) % n].find((k) => Math.abs(dot(v[k], v[(k + 1) % n], v[(k + 2) % n])) < 1);
      if (one && corner !== undefined) {
        shape = S;
        if (corner !== i) [p, q] = [q, p];
      }
      break;
    }
  }
  if (!shape) return null;
  const axis = unit(sub(q, p));
  const mid: Vec3 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
  const centre = v.reduce((a, x) => [a[0] + x[0] / n, a[1] + x[1] / n, a[2] + x[2] / n], [0, 0, 0]) as Vec3;
  const into = sub(centre, mid);
  const along = into[0] * axis[0] + into[1] * axis[1] + into[2] * axis[2];
  const dir = unit([into[0] - axis[0] * along, into[1] - axis[1] * along, into[2] - axis[2] * along]);
  const a1 = sub(v[1], v[0]);
  const a2 = sub(v[2], v[0]);
  let nrm = unit([a1[1] * a2[2] - a1[2] * a2[1], a1[2] * a2[0] - a1[0] * a2[2], a1[0] * a2[1] - a1[1] * a2[0]]);
  const lead = Math.abs(nrm[1]) > 1e-6 ? nrm[1] : Math.abs(nrm[0]) > 1e-6 ? nrm[0] : nrm[2];
  if (lead < 0) nrm = [-nrm[0], -nrm[1], -nrm[2]];
  const r5 = (x: number) => Math.round(x * 1e5) / 1e5;
  const cell = (x: Vec3): Vec3 => [r5(x[0] / U), r5(x[1] / U), r5(x[2] / U)];
  return { ...m, edge: [cell(p), cell(q)], toward: 'up', shape, tilt: 0, dir: dir.map(r5) as Vec3, lift: nrm.map(r5) as Vec3 };
}

/**
 * Magnet snap for a tile being dragged: find an edge of `tile` that comes close (seen from above)
 * to an equally long edge of another tile, and re-hinge the tile there, laid flat beyond that edge.
 */
export function dockFlap(m: FlapModule, tile: Tile, others: Tile[], U: number, maxDist: number): { module: FlapModule; at: Vec3 } | null {
  const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const midOf = (a: Vec3, b: Vec3): Vec3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  let best: { score: number; module: FlapModule; at: Vec3 } | null = null;
  const n = tile.verts.length;
  for (let j = 0; j < n; j++) {
    const np = pivotFlap(m, tile, j, U);
    if (!np) continue;
    const a = tile.verts[j];
    const b = tile.verts[(j + 1) % n];
    const ownLen = Math.hypot(...sub(b, a));
    const ownMid = midOf(a, b);
    for (const t2 of others) {
      const w = t2.verts;
      for (let k = 0; k < w.length; k++) {
        const T1 = w[k];
        const T2 = w[(k + 1) % w.length];
        if (Math.abs(Math.hypot(...sub(T2, T1)) - ownLen) > ownLen * 0.02) continue;
        const tm = midOf(T1, T2);
        const dh = Math.hypot(tm[0] - ownMid[0], tm[2] - ownMid[2]);
        if (dh > maxDist) continue;
        const score = dh + Math.abs(tm[1] - ownMid[1]) * 0.05;
        if (best && score >= best.score) continue;
        // Keep the corner order of the tile's own edge (a right-angle tile hangs from its corner).
        const A = np.edge[0].map((x) => x * U) as Vec3;
        const [P, Q] = Math.hypot(...sub(A, T1)) <= Math.hypot(...sub(A, T2)) ? [T1, T2] : [T2, T1];
        const axis = unit(sub(Q, P));
        const c2 = w.reduce((acc, x) => [acc[0] + x[0] / w.length, acc[1] + x[1] / w.length, acc[2] + x[2] / w.length], [0, 0, 0]) as Vec3;
        const out = sub(tm, c2);
        const al = out[0] * axis[0] + out[1] * axis[1] + out[2] * axis[2];
        const dir = unit([out[0] - axis[0] * al, out[1] - axis[1] * al, out[2] - axis[2] * al]);
        const a1 = sub(w[1], w[0]);
        const a2 = sub(w[2], w[0]);
        let nrm = unit([a1[1] * a2[2] - a1[2] * a2[1], a1[2] * a2[0] - a1[0] * a2[2], a1[0] * a2[1] - a1[1] * a2[0]]);
        const lead = Math.abs(nrm[1]) > 1e-6 ? nrm[1] : Math.abs(nrm[0]) > 1e-6 ? nrm[0] : nrm[2];
        if (lead < 0) nrm = [-nrm[0], -nrm[1], -nrm[2]];
        const r5 = (x: number) => Math.round(x * 1e5) / 1e5;
        const cell = (x: Vec3): Vec3 => [r5(x[0] / U), r5(x[1] / U), r5(x[2] / U)];
        best = { score, at: tm, module: { ...np, edge: [cell(P), cell(Q)], dir: dir.map(r5) as Vec3, lift: nrm.map(r5) as Vec3, tilt: 0 } };
      }
    }
  }
  return best ? { module: best.module, at: best.at } : null;
}
