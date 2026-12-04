import type { BrandProfile, Inventory, Issue, Tile, TileKind, Vec3 } from './types';
import { TILE_KINDS } from './types';
import { edgeLengths } from './profiles';
import type { PlacedModule } from './compile';

const EPS = 0.6; // mm

function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function len(a: Vec3): number {
  return Math.hypot(a[0], a[1], a[2]);
}
function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function ptKey(v: Vec3): string {
  return v.map((n) => Math.round(n * 2)).join(',');
}
export function edgeKey(a: Vec3, b: Vec3): string {
  const ka = ptKey(a);
  const kb = ptKey(b);
  return ka < kb ? `${ka}/${kb}` : `${kb}/${ka}`;
}

export function tileArea(t: Tile): number {
  const v = t.verts;
  let acc: Vec3 = [0, 0, 0];
  for (let i = 1; i < v.length - 1; i++) {
    const c = cross(sub(v[i], v[0]), sub(v[i + 1], v[0]));
    acc = [acc[0] + c[0], acc[1] + c[1], acc[2] + c[2]];
  }
  return len(acc) / 2;
}

export function tileCenter(t: Tile): Vec3 {
  const n = t.verts.length;
  const s = t.verts.reduce<Vec3>((a, v) => [a[0] + v[0], a[1] + v[1], a[2] + v[2]], [0, 0, 0]);
  return [s[0] / n, s[1] / n, s[2] / n];
}

export function countKinds(tiles: Tile[]): Inventory {
  const c = Object.fromEntries(TILE_KINDS.map((k) => [k, 0])) as Inventory;
  for (const t of tiles) c[t.kind]++;
  return c;
}

/** 2D convex hull (monotone chain) on the ground plane. */
function hull(points: [number, number][]): [number, number][] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cr = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: [number, number][] = [];
  for (const q of p) {
    while (lower.length >= 2 && cr(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper: [number, number][] = [];
  for (const q of p.reverse()) {
    while (upper.length >= 2 && cr(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

function polyArea(h: [number, number][]): number {
  let a = 0;
  for (let i = 0; i < h.length; i++) {
    const [x1, y1] = h[i];
    const [x2, y2] = h[(i + 1) % h.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
}

/** Signed distance-ish test: is p inside the convex hull, with a margin (mm) toward the inside. */
function insideHull(h: [number, number][], p: [number, number], margin: number): boolean {
  if (h.length < 3) return false;
  // Hull from monotone chain is counter-clockwise.
  for (let i = 0; i < h.length; i++) {
    const a = h[i];
    const b = h[(i + 1) % h.length];
    const ex = b[0] - a[0];
    const ez = b[1] - a[1];
    const l = Math.hypot(ex, ez) || 1;
    const side = (ex * (p[1] - a[1]) - ez * (p[0] - a[0])) / l;
    if (side < margin) return false;
  }
  return true;
}

export interface ValidateOptions {
  profile: BrandProfile;
  inventory?: Inventory;
  maxHeightCells?: number;
}

/** Physical checks: sizes, magnet edges, collisions, floating parts, tipping, stock. */
export function validateTiles(tiles: Tile[], placed: PlacedModule[], opts: ValidateOptions): Issue[] {
  const { profile } = opts;
  const U = profile.unit.mm;
  const issues: Issue[] = [];

  // 1. Every tile's edges must match the brand's real sizes (catches generator bugs).
  for (const t of tiles) {
    const want = edgeLengths(t.kind, profile);
    const got = t.verts.map((v, i) => len(sub(t.verts[(i + 1) % t.verts.length], v)));
    const sortedW = [...want].sort((a, b) => a - b);
    const sortedG = [...got].sort((a, b) => a - b);
    if (sortedW.length !== sortedG.length || sortedW.some((w, i) => Math.abs(w - sortedG[i]) > EPS)) {
      issues.push({ level: 'error', code: 'badTileSize', moduleId: t.moduleId, params: { kind: t.kind } });
    }
    if (!profile.available.includes(t.kind)) {
      issues.push({ level: 'error', code: 'kindNotInBrand', moduleId: t.moduleId, params: { kind: t.kind } });
    }
  }

  // 2. Module volumes must not overlap.
  const vols = placed.filter((p) => p.volume);
  for (let i = 0; i < vols.length; i++)
    for (let j = i + 1; j < vols.length; j++) {
      const a = vols[i].volume!;
      const b = vols[j].volume!;
      const overlap = a[0] < b[3] && b[0] < a[3] && a[1] < b[4] && b[1] < a[4] && a[2] < b[5] && b[2] < a[5];
      if (overlap) issues.push({ level: 'error', code: 'overlap', moduleId: vols[j].module.id, params: { other: vols[i].module.id } });
    }

  // 2b. Two tiles in the same plane must not overlap (one spot, one tile).
  const planes = new Map<string, number[]>();
  tiles.forEach((t, i) => {
    let n = cross(sub(t.verts[1], t.verts[0]), sub(t.verts[2], t.verts[0]));
    const l = len(n) || 1;
    n = [n[0] / l, n[1] / l, n[2] / l];
    const lead = Math.abs(n[0]) > 1e-6 ? n[0] : Math.abs(n[1]) > 1e-6 ? n[1] : n[2];
    if (lead < 0) n = [-n[0], -n[1], -n[2]];
    const d = n[0] * t.verts[0][0] + n[1] * t.verts[0][1] + n[2] * t.verts[0][2];
    const k = `${n.map((x) => Math.round(x * 1000)).join(',')}|${Math.round(d)}`;
    const g = planes.get(k);
    if (g) g.push(i);
    else planes.set(k, [i]);
  });
  for (const group of planes.values()) {
    if (group.length < 2) continue;
    const t0 = tiles[group[0]];
    const ex = sub(t0.verts[1], t0.verts[0]);
    const nn = cross(ex, sub(t0.verts[2], t0.verts[0]));
    const ey = cross(nn, ex);
    const le = len(ex);
    const ly = len(ey);
    const flat = group.map((i) => tiles[i].verts.map((v) => [(v[0] * ex[0] + v[1] * ex[1] + v[2] * ex[2]) / le, (v[0] * ey[0] + v[1] * ey[1] + v[2] * ey[2]) / ly] as [number, number]));
    for (let a = 0; a < group.length; a++)
      for (let b = a + 1; b < group.length; b++) {
        if (polysOverlap(flat[a], flat[b], 1)) {
          issues.push({ level: 'error', code: 'tileClash', moduleId: tiles[group[b]].moduleId, params: { other: tiles[group[a]].moduleId } });
        }
      }
  }

  // 3. Magnet edges: tiles connect through shared edges. Magnets sit every U along an edge,
  // so a 2U edge (big square, rectangle) is split into unit segments and can meet two U edges.
  const edges = new Map<string, number[]>();
  const addEdge = (k: string, ti: number) => {
    const list = edges.get(k);
    if (list) {
      if (!list.includes(ti)) list.push(ti);
    } else edges.set(k, [ti]);
  };
  tiles.forEach((t, ti) => {
    t.verts.forEach((a, i) => {
      const b = t.verts[(i + 1) % t.verts.length];
      const l = len(sub(b, a));
      const k = Math.round(l / U);
      if (k >= 2 && Math.abs(l - k * U) < EPS * k) {
        for (let s = 0; s < k; s++) {
          const p = (f: number): Vec3 => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
          addEdge(edgeKey(p(s / k), p((s + 1) / k)), ti);
        }
      } else addEdge(edgeKey(a, b), ti);
    });
  });
  const parent = tiles.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const links = tiles.map(() => 0);
  let crowded = 0;
  for (const list of edges.values()) {
    if (list.length > 4) crowded++;
    for (let i = 1; i < list.length; i++) parent[find(list[i])] = find(list[0]);
    if (list.length > 1) for (const ti of list) links[ti]++;
  }
  if (crowded) issues.push({ level: 'warning', code: 'crowdedEdge', params: { n: crowded } });

  const isHorizontal = tiles.map((t) => {
    const n = cross(sub(t.verts[1], t.verts[0]), sub(t.verts[2], t.verts[0]));
    return Math.abs(n[1]) / (len(n) || 1) > 0.99 && !t.verts.every((v) => Math.abs(v[1]) < EPS);
  });

  // Gravity also holds things up: a tile standing with its bottom edge on a raised plate
  // (e.g. a small tower on a big floor tile) is supported even without a magnet edge there.
  // The surface may be made of several plates (a twisted tower standing across roof tiles):
  // every low corner must sit on some plate at that height.
  const plates = new Map<number, { i: number; poly: [number, number][] }[]>();
  tiles.forEach((h, hi) => {
    if (!isHorizontal[hi]) return;
    const key = Math.round(h.verts[0][1]);
    const list = plates.get(key) ?? [];
    list.push({ i: hi, poly: h.verts.map((v) => [v[0], v[2]] as [number, number]) });
    plates.set(key, list);
  });
  tiles.forEach((t, ti) => {
    if (isHorizontal[ti]) return;
    const minY = Math.min(...t.verts.map((v) => v[1]));
    if (minY < EPS) return;
    const low = t.verts.filter((v) => Math.abs(v[1] - minY) < EPS);
    if (low.length < 2) return;
    const level = plates.get(Math.round(minY)) ?? [];
    const under = low.map((v) => level.find((p) => insideOrOn(p.poly, [v[0], v[2]])));
    if (under.every(Boolean)) for (const p of under) parent[find(ti)] = find(p!.i);
  });

  // Horizontal tiles held by one edge only will droop.
  tiles.forEach((t, i) => {
    if (isHorizontal[i] && links[i] <= 1 && t.kind !== 'carBase' && t.kind !== 'spiral') issues.push({ level: 'warning', code: 'cantilever', moduleId: t.moduleId });
  });

  // A raised plate sitting on walls with 2+ edges is seated. A tile held by one wall edge is a
  // hinge. In a strip (bridge deck) a tile 2+ tiles from any seat sags; a tile held on 3+ sides
  // inside a grid (middle of a floor) does not.
  const neighbours = tiles.map(() => [] as number[]);
  const wallEdges = tiles.map(() => 0);
  for (const list of edges.values()) {
    for (const a of list) {
      if (!isHorizontal[a]) continue;
      let onWall = false;
      for (const b of list) {
        if (a === b) continue;
        if (isHorizontal[b]) neighbours[a].push(b);
        else onWall = true;
      }
      if (onWall) wallEdges[a]++;
    }
  }
  // Seated plates count 0, plates hinged on one wall edge count 1, others count from them.
  const dist = tiles.map((_, i) => (!isHorizontal[i] ? Infinity : wallEdges[i] >= 2 ? 0 : wallEdges[i] === 1 ? 1 : Infinity));
  const queue = [...dist.keys()].filter((i) => dist[i] < Infinity).sort((a, b) => dist[a] - dist[b]);
  while (queue.length) {
    const a = queue.shift()!;
    for (const b of neighbours[a]) if (dist[b] > dist[a] + 1) (dist[b] = dist[a] + 1), queue.push(b);
  }
  tiles.forEach((t, i) => {
    const held = new Set(neighbours[i]).size + wallEdges[i];
    if (isHorizontal[i] && dist[i] >= 2 && dist[i] < Infinity && held < 3) issues.push({ level: 'error', code: 'longSpan', moduleId: t.moduleId });
  });

  // 4. Every connected group must reach the ground and keep its centre of mass over its base.
  const groups = new Map<number, number[]>();
  tiles.forEach((_, i) => {
    const r = find(i);
    const g = groups.get(r);
    if (g) g.push(i);
    else groups.set(r, [i]);
  });
  for (const members of groups.values()) {
    const moduleId = tiles[members[0]].moduleId;
    const ground: [number, number][] = [];
    let mass = 0;
    const com = [0, 0];
    for (const i of members) {
      const t = tiles[i];
      // A car rides on its wheels: its whole footprint counts as standing on the floor.
      for (const v of t.verts) if (Math.abs(v[1]) < EPS || t.kind === 'carBase' || t.kind === 'spiral') ground.push([v[0], v[2]]);
      const a = tileArea(t);
      const c = tileCenter(t);
      mass += a;
      com[0] += c[0] * a;
      com[1] += c[2] * a;
    }
    if (!ground.length) {
      issues.push({ level: 'error', code: 'floating', moduleId });
      continue;
    }
    com[0] /= mass;
    com[1] /= mass;
    const h = hull(ground);
    if (h.length < 3 || polyArea(h) < U * U * 0.05) {
      issues.push({ level: 'error', code: 'flatBase', moduleId });
    } else if (!insideHull(h, [com[0], com[1]], U * 0.05)) {
      issues.push({ level: 'error', code: 'tipping', moduleId });
    }
  }

  // 4b. Gravity on each stacked part: it must rest on something, with its centre over the
  // part that is held up. Magnet edges do not hold a heavy overhang.
  issues.push(...overhangIssues(placed));

  // 5. Height limit for small hands.
  const maxY = tiles.reduce((m, t) => Math.max(m, ...t.verts.map((v) => v[1])), 0);
  const maxCells = opts.maxHeightCells ?? 6;
  if (maxY > maxCells * U + EPS) issues.push({ level: 'warning', code: 'tooTall', params: { cm: Math.round(maxY / 10) } });

  // 6. Stock at home.
  if (opts.inventory) {
    const need = countKinds(tiles);
    for (const k of TILE_KINDS) {
      if (need[k] > (opts.inventory[k] ?? 0)) issues.push({ level: 'error', code: 'notEnough', params: { kind: k, need: need[k], have: opts.inventory[k] ?? 0 } });
    }
  }

  // 7. Sizes nobody has measured yet.
  const used = new Set<TileKind>(tiles.map((t) => t.kind));
  if (!profile.unit.source) issues.push({ level: 'warning', code: 'unitUnverified' });
  if (used.has('triIso') && !profile.isoLeg.source) issues.push({ level: 'warning', code: 'isoUnverified' });

  return dedupe(issues);
}

/** Cells (x, z) whose flat top at `level` can carry something placed on it. */
function supportTops(placed: PlacedModule[]): Map<string, { level: number; id: string }[]> {
  const tops = new Map<string, { level: number; id: string }[]>();
  const put = (x: number, z: number, level: number, id: string) => {
    const k = `${x},${z}`;
    const list = tops.get(k) ?? [];
    list.push({ level, id });
    tops.set(k, list);
  };
  for (const p of placed) {
    const m = p.module;
    if (m.type === 'box' || m.type === 'tower') {
      // Pointed roofs carry nothing; flat or open tops do.
      if (m.roof && m.roof !== 'flat' && m.roof !== 'none') continue;
      if (m.type === 'tower' && (m.roof ?? 'spire') !== 'flat' && (m.roof ?? 'spire') !== 'none') continue;
      const v = p.volume!;
      for (let x = v[0]; x < v[3]; x++) for (let z = v[1]; z < v[4]; z++) put(x, z, v[5], m.id);
    } else if (m.type === 'slab') {
      const [w, d] = Array.isArray(m.size) ? m.size : [1, 1];
      for (let x = m.pos[0]; x < m.pos[0] + w; x++) for (let z = m.pos[1]; z < m.pos[1] + d; z++) put(x, z, p.y, m.id);
    } else if (m.type === 'stairs') {
      const steps = m.steps;
      const width = m.width ?? 1;
      for (let c = 0; c < steps; c++) {
        const h = m.rise === '-' ? steps - c : c + 1;
        for (let k = 0; k < width; k++) {
          const [x, z] = m.axis === 'z' ? [m.pos[0] + k, m.pos[1] + c] : [m.pos[0] + c, m.pos[1] + k];
          put(x, z, p.y + h, m.id);
        }
      }
    }
  }
  return tops;
}

/**
 * A raised part needs cells held from below (or, for a single cube, from the side by a part
 * at the same height), and its centre must lie over the held cells. Slabs and single tiles are
 * held by their edges and checked by the span / floating rules instead.
 */
function overhangIssues(placed: PlacedModule[]): Issue[] {
  const issues: Issue[] = [];
  const tops = supportTops(placed);
  for (const p of placed) {
    const m = p.module;
    // Gems on gems are held face to face by the gem below.
    if (p.detail || p.onGem || !p.volume || p.y <= 0 || m.type === 'slab' || m.type === 'wall') continue;
    const [x0, z0, y0, x1, z1, y1] = p.volume;
    const below = (x: number, z: number) => (tops.get(`${x},${z}`) ?? []).some((t) => t.id !== m.id && t.level === y0);
    const beside = (x: number, z: number) =>
      placed.some((q) => {
        if (q === p || !q.volume || q.detail) return false;
        const v = q.volume;
        const inCell = (cx: number, cz: number) => cx >= v[0] && cx < v[3] && cz >= v[1] && cz < v[4];
        const overlapY = v[2] < y1 && y0 < v[5];
        return overlapY && [[x - 1, z], [x + 1, z], [x, z - 1], [x, z + 1]].some(([cx, cz]) => (cx < x0 || cx >= x1 || cz < z0 || cz >= z1) && inCell(cx, cz));
      });
    const cells: [number, number][] = [];
    let fromBelow = 0;
    const area = (x1 - x0) * (z1 - z0);
    for (let x = x0; x < x1; x++)
      for (let z = z0; z < z1; z++) {
        if (below(x, z)) {
          fromBelow++;
          cells.push([x, z]);
        } else if (area === 1 && beside(x, z)) cells.push([x, z]);
      }
    if (!cells.length) {
      issues.push({ level: 'error', code: 'unsupported', moduleId: m.id });
      continue;
    }
    // Held area: the cells' corners. The part's centre must be inside it, not on its edge.
    const hull: [number, number][] = [];
    for (const [x, z] of cells) hull.push([x, z], [x + 1, z], [x, z + 1], [x + 1, z + 1]);
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const minX = Math.min(...hull.map((h) => h[0]));
    const maxX = Math.max(...hull.map((h) => h[0]));
    const minZ = Math.min(...hull.map((h) => h[1]));
    const maxZ = Math.max(...hull.map((h) => h[1]));
    const m2 = 0.05;
    const inside = cx > minX + m2 && cx < maxX - m2 && cz > minZ + m2 && cz < maxZ - m2;
    if (!inside || (fromBelow === 0 && area > 1)) issues.push({ level: 'error', code: 'overhang', moduleId: m.id });
  }
  return issues;
}

/** Point inside or on the border of a convex polygon (any winding), 0.6 mm slack. */
function insideOrOn(poly: [number, number][], p: [number, number]): boolean {
  let sign = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const c = ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l;
    if (Math.abs(c) < EPS) continue;
    const s = Math.sign(c);
    if (sign && s !== sign) return false;
    sign = s;
  }
  return true;
}

/** Separating-axis test for two convex polygons; they overlap only if they cross by more than `tol`. */
function polysOverlap(a: [number, number][], b: [number, number][], tol: number): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i];
      const q = poly[(i + 1) % poly.length];
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const ax = -(q[1] - p[1]) / l;
      const ay = (q[0] - p[0]) / l;
      const proj = (pts: [number, number][]) => pts.map((v) => v[0] * ax + v[1] * ay);
      const pa = proj(a);
      const pb = proj(b);
      const overlap = Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb));
      if (overlap < tol) return false;
    }
  }
  return true;
}

function dedupe(issues: Issue[]): Issue[] {
  const seen = new Set<string>();
  return issues.filter((i) => {
    const k = `${i.code}|${i.moduleId ?? ''}|${JSON.stringify(i.params ?? {})}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
