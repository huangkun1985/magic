import { describe, expect, it } from 'vitest';
import {
  BRAND_PROFILES,
  chainFlap,
  dockFlap,
  pivotFlap,
  flapBasis,
  snapTilt,
  tiltFromPoint,
  tiltPoint,
  type FlapModule,
  type Module,
  PREFABS,
  addModule,
  attachedFlaps,
  continueDirection,
  countKinds,
  widenEdge,
  moveModules,
  cycleRoof,
  edgeAt,
  groundEdgeAt,
  makeFlap,
  moveModule,
  paintTile,
  planDesign,
  removeModule,
  resizeModule,
  validDirections,
  type Design,
  TILE_KINDS,
  type TileKind,
  type Edge,
} from './index';

const profile = BRAND_PROFILES[0];
const U = profile.unit.mm;
const blank: Design = { name: 't', modules: [] };

describe('DIY editing', () => {
  it('every part from the toolbox builds cleanly on an empty table', () => {
    for (const p of PREFABS) {
      const plan = planDesign(addModule(blank, p.make('m1', 0, 0, 'blue')), profile);
      expect(plan.issues.filter((i) => i.level === 'error'), p.key).toEqual([]);
    }
  });

  it('builds a free-standing box from four single tiles on the floor', () => {
    const ring: Edge[] = [
      [[0, 0, 0], [1, 0, 0]],
      [[1, 0, 0], [1, 0, 1]],
      [[0, 0, 1], [1, 0, 1]],
      [[0, 0, 0], [0, 0, 1]],
    ];
    let d = blank;
    // One tile alone wobbles…
    d = addModule(d, makeFlap(d, ring[0], 'up', 'square', 0, 'red'));
    expect(planDesign(d, profile).issues.map((i) => i.code)).toContain('flatBase');
    // …four in a ring stand up.
    for (const e of ring.slice(1)) d = addModule(d, makeFlap(d, e, 'up', 'square', 0, 'red'));
    const plan = planDesign(d, profile);
    expect(plan.tiles.length).toBe(4);
    expect(plan.ok).toBe(true);
  });

  it('finds the tile edge under a tap, and the floor line under a tap', () => {
    const plan = planDesign(addModule(blank, PREFABS[0].make('c', 0, 0, 'blue')), profile);
    const front = plan.tiles.find((t) => t.verts.every((v) => Math.abs(v[2] - U) < 0.1))!;
    // tap near the top of the front wall
    expect(edgeAt(front, [U / 2, U * 0.95, U], U)).toEqual([[1, 1, 1], [0, 1, 1]]);
    expect(groundEdgeAt([U * 2.5, 0, U * 3.1], U)).toEqual([[2, 0, 3], [3, 0, 3]]);
  });

  it('only offers directions at right angles to the edge', () => {
    expect(validDirections([[0, 1, 0], [1, 1, 0]]).sort()).toEqual(['back', 'down', 'front', 'up']);
    expect(validDirections([[0, 0, 0], [0, 1, 0]]).sort()).toEqual(['back', 'front', 'left', 'right']);
  });

  it('moves, resizes, re-roofs and removes parts', () => {
    const box = PREFABS[0].make('b', 0, 0, 'blue');
    expect(moveModule(box, 2, -1)).toMatchObject({ pos: [2, -1] });
    expect(resizeModule(box, 'h', 2)).toMatchObject({ size: [1, 1, 3] });
    expect(resizeModule(box, 'w', -5)).toMatchObject({ size: [1, 1, 1] });
    expect(cycleRoof(box)).toMatchObject({ roof: 'gable' });
    expect(removeModule(addModule(blank, box), 'b').modules).toEqual([]);
  });

  it('paints one wall tile, e.g. an eye', () => {
    const d = addModule(blank, { id: 'head', type: 'box', pos: [0, 0], size: [3, 1, 2], color: 'orange' });
    const plan = planDesign(d, profile);
    const tile = plan.tiles.find((t) => t.verts.every((v) => Math.abs(v[2] - U) < 0.1) && Math.min(...t.verts.map((v) => v[0])) < 1 && Math.min(...t.verts.map((v) => v[1])) > U / 2)!;
    const painted = paintTile(d, plan.placed, tile, 'green', U)!;
    expect(painted.modules[0]).toMatchObject({ paint: [{ side: 'front', at: 0, level: 1, color: 'green' }] });
    const after = planDesign(painted, profile);
    expect(after.tiles.filter((t) => t.color === 'green').length).toBe(1);
  });
});

describe('attached tiles', () => {
  it('ears clipped onto the cat face move with it, the body stays', async () => {
    const { PRESETS } = await import('../presets');
    const cat = PRESETS.find((p) => p.id === 'cat')!.design;
    const plan = planDesign(cat, profile);
    const ids = attachedFlaps(cat, plan.tiles, 'head', U);
    expect(ids.sort()).toEqual(['earL', 'earR']);
    const moved = moveModules(cat, ['head', ...ids], 2, 0);
    // the ears are still on the face: nothing floating
    expect(planDesign(moved, profile).issues.filter((i) => i.code === 'floating' && i.moduleId?.startsWith('ear'))).toEqual([]);
  });
});

describe('continuing a surface with a single tile', () => {
  const plan = planDesign(addModule(blank, PREFABS[0].make('c', 0, 0, 'blue')), profile);
  const front = plan.tiles.find((t) => t.verts.every((v) => Math.abs(v[2] - U) < 0.1))!;
  const roof = plan.tiles.find((t) => t.verts.every((v) => Math.abs(v[1] - U) < 0.1))!;

  it('a wall top edge continues straight up, a side edge continues sideways', () => {
    expect(continueDirection(front, [[0, 1, 1], [1, 1, 1]], U)).toEqual({ toward: 'up', tilt: 0 });
    expect(continueDirection(front, [[1, 0, 1], [1, 1, 1]], U)).toEqual({ toward: 'right', tilt: 0 });
  });

  it('a flat roof edge continues outwards, the floor stands a tile up', () => {
    expect(continueDirection(roof, [[0, 1, 1], [1, 1, 1]], U)).toEqual({ toward: 'front', tilt: 0 });
    expect(continueDirection(null, [[3, 0, 3], [4, 0, 3]], U)).toEqual({ toward: 'up', tilt: 0 });
  });

  it('a gable roof slope continues at its slope', () => {
    const tent = planDesign(addModule(blank, { id: 't', type: 'tent', pos: [0, 0], length: 1 }), profile);
    const slope = tent.tiles.find((t) => t.kind === 'square' && t.verts.some((v) => Math.abs(v[2] - U) < 0.1))!;
    // continue the front slope down past its eave (the eave is the edge on the ground)
    const c = continueDirection(slope, [[0, 0, 1], [1, 0, 1]], U);
    expect(c?.toward).toBe('front');
    expect(c?.tilt).toBe(-60);
  });
});

describe('big squares and rectangles as single tiles', () => {
  const twoCubes = addModule(addModule(blank, PREFABS[0].make('a', 0, 0, 'blue')), PREFABS[0].make('b', 1, 0, 'blue'));

  it('a big square stands on a two-cell edge (the top of two cubes side by side)', () => {
    const d = addModule(twoCubes, makeFlap(twoCubes, [[0, 1, 1], [2, 1, 1]], 'up', 'bigSquare', 0, 'red'));
    const plan = planDesign(d, profile);
    expect(plan.ok).toBe(true);
    expect(countKinds(plan.tiles).bigSquare).toBe(1);
  });

  it('a rectangle stands on its short side and reaches two cells out', () => {
    const d = addModule(blank, makeFlap(blank, [[0, 0, 0], [1, 0, 0]], 'up', 'rect', 0, 'red'));
    const plan = planDesign(d, profile);
    const t = plan.tiles[0];
    expect(t.kind).toBe('rect');
    expect(Math.max(...t.verts.map((v) => v[1]))).toBeCloseTo(2 * U, 3);
  });

  it('a rectangle can also lie on its long side along a two-cell edge', () => {
    const d = addModule(twoCubes, makeFlap(twoCubes, [[0, 1, 1], [2, 1, 1]], 'front', 'rectLong', 0, 'red'));
    expect(planDesign(d, profile).tiles.filter((t) => t.kind === 'rect').length).toBe(1);
  });

  it('a big square on a one-cell edge is refused', () => {
    const d = addModule(blank, makeFlap(blank, [[0, 0, 0], [1, 0, 0]], 'up', 'bigSquare', 0, 'red'));
    expect(planDesign(d, profile).issues.map((i) => i.code)).toContain('flapEdge');
  });

  it('stretches a one-cell edge to two cells towards the pointer', () => {
    expect(widenEdge([[0, 0, 0], [1, 0, 0]], [0.9 * U, 0, 0], U)).toEqual([[0, 0, 0], [2, 0, 0]]);
    expect(widenEdge([[0, 0, 0], [1, 0, 0]], [0.1 * U, 0, 0], U)).toEqual([[-1, 0, 0], [1, 0, 0]]);
  });
});

const plenty = Object.fromEntries(TILE_KINDS.map((k) => [k, 999])) as Record<TileKind, number>;

describe('dragging a hinged tile', () => {
  const U = 75;
  const flap = (toward: 'front' | 'up', tilt: number): FlapModule => ({ id: 'f', type: 'flap', edge: [[0, 1, 0], [1, 1, 0]], toward, tilt });

  it('tiltFromPoint inverts tiltPoint, for sideways and upright tiles', () => {
    for (const toward of ['front', 'up'] as const)
      for (const a of [-120, -45, 0, 30, 90, 150]) {
        const b = flapBasis(flap(toward, a), U)!;
        expect(tiltFromPoint(b, tiltPoint(b, a, 100))).toBeCloseTo(a, 5);
      }
  });

  it('snaps to 5 degrees and to flat / 45 / upright', () => {
    expect(snapTilt(2)).toBe(0);
    expect(snapTilt(43)).toBe(45);
    expect(snapTilt(88)).toBe(90);
    expect(snapTilt(52)).toBe(50);
    expect(snapTilt(400)).toBe(170);
  });

  it('the compiler swings an upright tile sideways and allows past 90 degrees', () => {
    const d = { name: 't', modules: [{ id: 'b', type: 'box', pos: [0, 0], size: [1, 1, 1], floor: true, color: 'red', roof: 'flat' }, flap('up', 40), { ...flap('front', 120), id: 'g', edge: [[0, 1, 1], [1, 1, 1]] }] } as Design;
    const plan = planDesign(d, BRAND_PROFILES[0], plenty);
    expect(plan.issues.filter((i) => i.level === 'error')).toEqual([]);
    const lean = plan.tiles.find((x) => x.moduleId === 'f')!;
    expect(lean.verts[2][2]).toBeGreaterThan(lean.verts[0][2] + 10); // leans out towards the front
  });
});

describe('a tile hinged on a swung tile', () => {
  it('chains flat from the far edge and swings with the tilt', () => {
    const base: Design = {
      name: 't',
      modules: [
        { id: 'b', type: 'box', pos: [0, 0], size: [1, 1, 1], floor: true, color: 'red', roof: 'flat' },
        { id: 'f', type: 'flap', edge: [[0, 1, 1], [1, 1, 1]], toward: 'front', shape: 'square', tilt: 40 },
      ],
    };
    const U = BRAND_PROFILES[0].unit.mm;
    const parent = planDesign(base, BRAND_PROFILES[0], plenty).tiles.find((x) => x.moduleId === 'f')!;
    // The edge farthest from the box is the free one.
    const i = [0, 1, 2, 3].reduce((best, k) => {
      const mid = (j: number) => (parent.verts[j][2] + parent.verts[(j + 1) % 4][2]) / 2;
      return mid(k) > mid(best) ? k : best;
    }, 0);
    const next = chainFlap(base, parent, i, 'square', U)!;
    expect(next).toBeTruthy();
    for (const tilt of [0, 60, -50]) {
      const plan = planDesign(addModule(base, { ...next, tilt }), BRAND_PROFILES[0], plenty);
      expect(plan.issues.filter((x) => x.level === 'error')).toEqual([]);
      const child = plan.tiles.find((x) => x.moduleId === next.id)!;
      // It shares the free edge of the first tile.
      const shared = child.verts.filter((v) => parent.verts.some((p) => Math.hypot(v[0] - p[0], v[1] - p[1], v[2] - p[2]) < 0.5));
      expect(shared.length).toBe(2);
    }
  });
});

describe('turning a tile on another edge', () => {
  const U = BRAND_PROFILES[0].unit.mm;
  const same = (a: number[][], b: number[][]) => a.length === b.length && a.every((v) => b.some((w) => v.every((x, k) => Math.abs(x - w[k]) < 0.5)));
  for (const shape of ['square', 'rect', 'triEq', 'triRight', 'winSquare', 'rectLong'] as const) {
    it(`${shape}: choosing any edge keeps the tile where it is`, () => {
      const two = shape === 'rectLong';
      const f: FlapModule = { id: 'f', type: 'flap', edge: two ? [[0, 1, 1], [2, 1, 1]] : [[0, 1, 1], [1, 1, 1]], toward: 'front', shape, tilt: 35 };
      const d: Design = { name: 't', modules: [{ id: 'b', type: 'box', pos: [0, 0], size: [two ? 2 : 1, 1, 1], floor: true, color: 'red', roof: 'flat' }, f] };
      const plan = planDesign(d, BRAND_PROFILES[0], plenty);
      const tile = plan.tiles.find((x) => x.moduleId === 'f')!;
      let done = 0;
      for (let i = 0; i < tile.verts.length; i++) {
        const np = pivotFlap(f, tile, i, U);
        if (!np) continue;
        done++;
        const again = planDesign({ ...d, modules: [d.modules[0], np] }, BRAND_PROFILES[0], plenty);
        expect(again.issues.filter((x) => x.level === 'error' && x.code !== 'floating')).toEqual([]);
        expect(same(again.tiles.find((x) => x.moduleId === 'f')!.verts, tile.verts)).toBe(true);
        // and it turns about the new edge: tilting leaves that edge in place
        const turned = planDesign({ ...d, modules: [d.modules[0], { ...np, tilt: 50 }] }, BRAND_PROFILES[0], plenty).tiles.find((x) => x.moduleId === 'f')!;
        const keep = (vs: number[][]) => vs.filter((v) => tile.verts[i].every((x, k) => Math.abs(x - v[k]) < 0.5) || tile.verts[(i + 1) % tile.verts.length].every((x, k) => Math.abs(x - v[k]) < 0.5)).length;
        expect(keep(turned.verts)).toBe(2);
      }
      expect(done).toBeGreaterThan(1);
    });
  }
});

describe('magnet snap', () => {
  const U = BRAND_PROFILES[0].unit.mm;
  it('docks a dragged tile onto the free edge of another tile', () => {
    const box: Module = { id: 'b', type: 'box', pos: [0, 0], size: [1, 1, 1], floor: true, color: 'red', roof: 'flat' };
    const f: FlapModule = { id: 'f', type: 'flap', edge: [[0, 1, 1], [1, 1, 1]], toward: 'front', shape: 'square', tilt: 40 };
    const g: FlapModule = { id: 'g', type: 'flap', edge: [[0, 1, 0], [1, 1, 0]], toward: 'back', shape: 'square', tilt: 0 };
    const d: Design = { name: 't', modules: [box, f, g] };
    const plan = planDesign(d, BRAND_PROFILES[0], plenty);
    const tf = plan.tiles.find((x) => x.moduleId === 'f')!;
    const tg = plan.tiles.find((x) => x.moduleId === 'g')!;
    // the free edge of f is its farthest-front edge
    const far = [0, 1, 2, 3].map((i) => (tf.verts[i][2] + tf.verts[(i + 1) % 4][2]) / 2);
    const k = far.indexOf(Math.max(...far));
    const tm = [(tf.verts[k][0] + tf.verts[(k + 1) % 4][0]) / 2, (tf.verts[k][1] + tf.verts[(k + 1) % 4][1]) / 2, far[k]];
    // g's edge that sits on the box is the nearest to the box; drag g so another edge comes close to tm
    const gm = [0, 1, 2, 3].map((i) => [(tg.verts[i][0] + tg.verts[(i + 1) % 4][0]) / 2, (tg.verts[(i)][1] + tg.verts[(i + 1) % 4][1]) / 2, (tg.verts[i][2] + tg.verts[(i + 1) % 4][2]) / 2]);
    const j = gm.map((m) => m[2]).indexOf(Math.min(...gm.map((m) => m[2]))); // the far-back edge
    const shift = [tm[0] - gm[j][0] + 5, 0, tm[2] - gm[j][2] - 5];
    const moved = { ...tg, verts: tg.verts.map((v) => [v[0] + shift[0], v[1], v[2] + shift[2]] as [number, number, number]) };
    const dock = dockFlap(g, moved, plan.tiles.filter((x) => x.moduleId !== 'g'), U, U * 0.6);
    expect(dock).toBeTruthy();
    const after = planDesign({ ...d, modules: [box, f, dock!.module] }, BRAND_PROFILES[0], plenty);
    expect(after.issues.filter((x) => x.level === 'error')).toEqual([]);
    const ng = after.tiles.find((x) => x.moduleId === 'g')!;
    const shared = ng.verts.filter((v) => tf.verts.some((p) => Math.hypot(v[0] - p[0], v[1] - p[1], v[2] - p[2]) < 0.6));
    expect(shared.length).toBe(2);
    // and nothing near enough: no snap
    expect(dockFlap(g, { ...moved, verts: moved.verts.map((v) => [v[0] + 400, v[1], v[2]] as [number, number, number]) }, plan.tiles.filter((x) => x.moduleId !== 'g'), U, U * 0.6)).toBeNull();
  });
});

describe('groups', () => {
  const d = (ids: string[]): Design => ({
    name: 't',
    modules: ids.map((id, i) => ({ id, type: 'slab', pos: [i * 3, 0], size: [1, 1] }) as Module),
  });
  it('combines, pulls in existing groups, and splits again', async () => {
    const { groupMembers, groupModules, ungroupModules } = await import('./edit');
    let x = groupModules(d(['a', 'b', 'c', 'e']), ['a', 'b']);
    expect(groupMembers(x, 'a').sort()).toEqual(['a', 'b']);
    expect(groupMembers(x, 'c')).toEqual(['c']);
    x = groupModules(x, ['b', 'c']);
    expect(groupMembers(x, 'a').sort()).toEqual(['a', 'b', 'c']);
    expect(new Set(x.modules.map((m) => m.group).filter(Boolean)).size).toBe(1);
    const y = ungroupModules(x, 'c');
    expect(y.modules.every((m) => !m.group)).toBe(true);
    expect(groupModules(d(['a']), ['a']).modules[0].group).toBeUndefined();
  });
});
