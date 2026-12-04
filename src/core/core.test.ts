import { describe, expect, it } from 'vitest';
import { planDesign, BRAND_PROFILES, DEFAULT_INVENTORY, TILE_KINDS, countKinds, textViews, type Design, type TileKind } from './index';
import { PRESETS } from '../presets';

const profile = BRAND_PROFILES[0];

const plenty = Object.fromEntries(TILE_KINDS.map((k) => [k, 999])) as Record<TileKind, number>;

describe('presets', () => {
  for (const p of PRESETS) {
    it(`${p.id} compiles into a buildable plan`, () => {
      const plan = planDesign(p.design, profile, plenty);
      const errors = plan.issues.filter((i) => i.level === 'error');
      expect(errors).toEqual([]);
      expect(plan.tiles.length).toBeGreaterThan(0);
      // every tile appears in exactly one step
      const ids = plan.steps.flatMap((s) => s.tileIds);
      expect(new Set(ids).size).toBe(plan.tiles.length);
    });
  }

  it('offers at least three builds at every difficulty level', () => {
    const levels = PRESETS.map((p) => planDesign(p.design, profile).level);
    for (const l of [1, 2, 3, 4, 5, 6]) expect(levels.filter((x) => x === l).length).toBeGreaterThanOrEqual(3);
  });

  it('keeps small builds within the default home inventory', () => {
    for (const p of PRESETS) {
      const plan = planDesign(p.design, profile, DEFAULT_INVENTORY);
      if (plan.level <= 2) expect(plan.issues.filter((i) => i.code === 'notEnough')).toEqual([]);
    }
  });
});

describe('solids and new modules', () => {
  it.each([
    ['tetra', 4],
    ['octa', 8],
    ['icosa', 20],
  ] as const)('%s has %i equilateral faces and stands on the ground', (shape, faces) => {
    const plan = planDesign({ name: 't', modules: [{ id: 'g', type: 'gem', pos: [0, 0], shape }] }, profile);
    expect(plan.tiles.length).toBe(faces);
    expect(plan.tiles.every((t) => t.kind === 'triEq')).toBe(true);
    expect(plan.ok).toBe(true);
  });

  it('builds a hexagonal tower with a spire', () => {
    const plan = planDesign({ name: 't', modules: [{ id: 'h', type: 'hexTower', pos: [0, 0], height: 2, floor: true }] }, profile);
    expect(countKinds(plan.tiles)).toMatchObject({ square: 12, triEq: 6, triIso: 6 });
    expect(plan.ok).toBe(true);
  });

  it('connects a big-square box to unit squares on top of it', () => {
    const d: Design = {
      name: 't',
      modules: [
        { id: 'base', type: 'box', pos: [0, 0], size: [2, 2, 2], big: true },
        { id: 'top', type: 'box', pos: [0, 0], size: [2, 2, 1] },
      ],
    };
    const plan = planDesign(d, profile);
    expect(countKinds(plan.tiles)).toMatchObject({ bigSquare: 4, square: 8 });
    expect(plan.ok).toBe(true);
  });

  it('lets a small tower rest on a big floor tile by gravity', () => {
    const d: Design = {
      name: 't',
      modules: [
        { id: 'base', type: 'box', pos: [0, 0], size: [2, 2, 2], big: true, roof: 'flat' },
        { id: 'top', type: 'tower', pos: [0, 0], height: 1, roof: 'none' },
      ],
    };
    expect(planDesign(d, profile).issues.map((i) => i.code)).not.toContain('floating');
  });

  it('rejects big tiles on odd sizes', () => {
    const plan = planDesign({ name: 't', modules: [{ id: 'b', type: 'box', pos: [0, 0], size: [3, 2, 2], big: true }] }, profile);
    expect(plan.issues.map((i) => i.code)).toContain('bigNeedsEven');
  });

  it('catches two tiles overlapping in the same plane', () => {
    const d: Design = {
      name: 't',
      modules: [
        { id: 'a', type: 'box', pos: [0, 0], size: [2, 2, 2], big: true, y: 0 },
        { id: 'b', type: 'box', pos: [1, -2], size: [2, 2, 2], big: true, y: 0 },
      ],
    };
    expect(planDesign(d, profile).issues.map((i) => i.code)).toContain('tileClash');
  });

  it.each([4, 5, 6] as const)('builds a %i-sided twisted tower from equilateral triangles', (sides) => {
    const plan = planDesign({ name: 't', modules: [{ id: 'tw', type: 'twistTower', pos: [0, 0], sides, layers: 3, roof: 'spire' }] }, profile);
    expect(countKinds(plan.tiles)).toMatchObject({ triEq: sides * 2 * 3, triIso: sides });
    expect(plan.ok).toBe(true);
  });

  it('stands a twisted tower on a flat roof made of several tiles', () => {
    const d: Design = {
      name: 't',
      modules: [
        { id: 'b', type: 'box', pos: [0, 0], size: [3, 3, 1], roof: 'flat' },
        { id: 'tw', type: 'twistTower', pos: [0, 0], sides: 5, layers: 2, roof: 'pyramid' },
      ],
    };
    const plan = planDesign(d, profile);
    expect(plan.placed[1].y).toBe(1);
    expect(plan.issues.map((i) => i.code)).not.toContain('floating');
  });

  it('builds stairs that meet a higher platform', () => {
    const d: Design = {
      name: 't',
      modules: [
        { id: 'p', type: 'box', pos: [0, 0], size: [2, 2, 2], big: true, roof: 'flat' },
        { id: 's', type: 'stairs', pos: [0, 2], axis: 'z', steps: 2, width: 2, rise: '-' },
      ],
    };
    const plan = planDesign(d, profile);
    expect(plan.ok).toBe(true);
    // the stairs' back wall is the platform's big tile, not a second tile in the same spot
    expect(plan.issues.map((i) => i.code)).not.toContain('tileClash');
  });

  it('clips a flap onto an existing edge and builds it last', () => {
    const d: Design = {
      name: 't',
      modules: [
        { id: 'beak', type: 'flap', edge: [[1, 1, 0], [1, 1, 1]], toward: 'right', shape: 'square', color: 'orange' },
        { id: 'head', type: 'box', pos: [0, 0], size: [1, 1, 2] },
      ],
    };
    const plan = planDesign(d, profile);
    expect(plan.ok).toBe(true);
    expect(plan.steps[plan.steps.length - 1].tileIds.some((id) => id.startsWith('beak'))).toBe(true);
  });

  it('rejects a flap on an edge that is not there or pointing along its edge', () => {
    const away = planDesign({ name: 't', modules: [{ id: 'b', type: 'box', pos: [0, 0], size: [1, 1, 1] }, { id: 'f', type: 'flap', edge: [[5, 1, 5], [5, 1, 6]], toward: 'right' }] }, profile);
    expect(away.issues.map((i) => i.code)).toContain('floating');
    const along = planDesign({ name: 't', modules: [{ id: 'b', type: 'box', pos: [0, 0], size: [1, 1, 1] }, { id: 'f', type: 'flap', edge: [[0, 1, 0], [1, 1, 0]], toward: 'right' }] }, profile);
    expect(along.issues.map((i) => i.code)).toContain('flapDirection');
  });

  it('reports a flap lying flat against a wall instead of dropping it', () => {
    const d: Design = {
      name: 't',
      modules: [
        { id: 'b', type: 'box', pos: [0, 0], size: [1, 1, 2] },
        { id: 'f', type: 'flap', edge: [[1, 2, 0], [1, 2, 1]], toward: 'down', shape: 'square' },
      ],
    };
    expect(planDesign(d, profile).issues.map((i) => i.code)).toContain('flapHidden');
  });

  it('draws text views a model can read', () => {
    const plan = planDesign({ name: 't', modules: [{ id: 'b', type: 'box', pos: [0, 0], size: [1, 1, 2], color: 'red' }] }, profile);
    const v = textViews(plan.tiles, profile.unit.mm);
    expect(v).toContain('FRONT');
    expect(v).toMatch(/R{4}/);
  });

  it('rates difficulty from size and technique', () => {
    const small = planDesign({ name: 't', modules: [{ id: 'c', type: 'box', pos: [0, 0], size: [1, 1, 1] }] }, profile);
    const ball = planDesign({ name: 't', modules: [{ id: 'g', type: 'gem', pos: [0, 0], shape: 'icosa' }] }, profile);
    expect(small.level).toBe(1);
    expect(ball.level).toBe(4);
  });
});

describe('geometry', () => {
  it('shares the wall between two touching boxes', () => {
    const d: Design = {
      name: 't',
      modules: [
        { id: 'a', type: 'box', pos: [0, 0], size: [1, 1, 1] },
        { id: 'b', type: 'box', pos: [1, 0], size: [1, 1, 1] },
      ],
    };
    expect(countKinds(planDesign(d, profile).tiles).square).toBe(7);
  });

  it('drops a module onto a flat roof', () => {
    const d: Design = {
      name: 't',
      modules: [
        { id: 'a', type: 'box', pos: [0, 0], size: [2, 2, 1], roof: 'flat' },
        { id: 'b', type: 'tower', pos: [0, 0], height: 1 },
      ],
    };
    const plan = planDesign(d, profile);
    expect(plan.placed[1].y).toBe(1);
    expect(plan.ok).toBe(true);
  });

  it('flags a floating slab', () => {
    const d: Design = { name: 't', modules: [{ id: 's', type: 'slab', pos: [0, 0], size: [1, 1], y: 2 }] };
    expect(planDesign(d, profile).issues.map((i) => i.code)).toContain('floating');
  });

  it('flags a lone wall that cannot stand', () => {
    const d: Design = { name: 't', modules: [{ id: 'w', type: 'wall', pos: [0, 0], axis: 'x', length: 3, height: 1 }] };
    expect(planDesign(d, profile).issues.map((i) => i.code)).toContain('flatBase');
  });

  it('flags overlapping modules', () => {
    const d: Design = {
      name: 't',
      modules: [
        { id: 'a', type: 'box', pos: [0, 0], size: [2, 2, 1], y: 0 },
        { id: 'b', type: 'box', pos: [1, 1], size: [2, 2, 1], y: 0 },
      ],
    };
    expect(planDesign(d, profile).issues.map((i) => i.code)).toContain('overlap');
  });

  it('flags missing stock', () => {
    const d: Design = { name: 't', modules: [{ id: 'a', type: 'box', pos: [0, 0], size: [3, 3, 3] }] };
    const plan = planDesign(d, profile, { ...DEFAULT_INVENTORY, square: 10 });
    expect(plan.issues.find((i) => i.code === 'notEnough')?.params).toMatchObject({ kind: 'square', need: 36, have: 10 });
  });

  it('survives garbage input from a model', () => {
    const plan = planDesign({ name: 'x', modules: [{ type: 'banana' } as never, null as never] }, profile);
    expect(plan.ok).toBe(false);
  });
});

describe('spans', () => {
  it('flags a bridge deck with three unsupported tiles in a row', () => {
    const d: Design = {
      name: 't',
      modules: [
        { id: 'a', type: 'tower', pos: [0, 0], height: 1, roof: 'none' },
        { id: 'b', type: 'tower', pos: [4, 0], height: 1, roof: 'none' },
        { id: 's', type: 'slab', pos: [0, 0], size: [5, 1] },
      ],
    };
    expect(planDesign(d, profile).issues.map((i) => i.code)).toContain('longSpan');
  });
});

describe('gravity on stacked parts', () => {
  it('a 2-wide box with only one cell on a tower falls (the reported case)', () => {
    const d: Design = {
      name: 't',
      modules: [
        { id: 'tower', type: 'box', pos: [0, 0], size: [1, 1, 2], roof: 'flat' },
        { id: 'top', type: 'box', pos: [0, 0], size: [2, 1, 1] },
      ],
    };
    const plan = planDesign(d, profile);
    expect(plan.placed[1].y).toBe(2);
    expect(plan.issues.find((i) => i.code === 'overhang')?.moduleId).toBe('top');
  });

  it('the same box resting on two towers is fine', () => {
    const d: Design = {
      name: 't',
      modules: [
        { id: 'a', type: 'box', pos: [0, 0], size: [1, 1, 2], roof: 'flat' },
        { id: 'b', type: 'box', pos: [1, 0], size: [1, 1, 2], roof: 'flat' },
        { id: 'top', type: 'box', pos: [0, 0], size: [2, 1, 1] },
      ],
    };
    expect(planDesign(d, profile).issues.map((i) => i.code)).not.toContain('overhang');
  });

  it('a 3-wide box balanced on a 1-wide tower stays; one cube clipped to a side holds', () => {
    const wide: Design = {
      name: 't',
      modules: [
        { id: 'a', type: 'box', pos: [1, 0], size: [1, 1, 1], roof: 'flat' },
        { id: 'top', type: 'box', pos: [0, 0], size: [3, 1, 1] },
      ],
    };
    // centre is over the held cell, so this one stays up…
    expect(planDesign(wide, profile).issues.map((i) => i.code)).not.toContain('overhang');
    const side: Design = {
      name: 't',
      modules: [
        { id: 'body', type: 'box', pos: [0, 0], size: [1, 1, 2], roof: 'flat' },
        { id: 'tail', type: 'box', pos: [-1, 0], y: 1, size: [1, 1, 1] },
      ],
    };
    // …and a single cube on the side of a part at the same height is held by it.
    expect(planDesign(side, profile).issues.map((i) => i.code)).not.toContain('unsupported');
  });

  it('a raised part with nothing under or beside it is unsupported', () => {
    const d: Design = { name: 't', modules: [{ id: 'box', type: 'box', pos: [0, 0], size: [2, 1, 1], y: 2 }] };
    expect(planDesign(d, profile).issues.map((i) => i.code)).toContain('unsupported');
  });
});

describe('stacking gems', () => {
  it('an icosahedron stacks face to face on another, sharing the touching triangle', () => {
    const d: Design = {
      name: 't',
      modules: [
        { id: 'a', type: 'gem', pos: [0, 0], shape: 'icosa' },
        { id: 'b', type: 'gem', pos: [0, 0], shape: 'icosa' },
      ],
    };
    const plan = planDesign(d, profile);
    expect(plan.issues.filter((i) => i.level === 'error')).toEqual([]);
    // 20 + 19: the touching triangle is one tile
    expect(plan.tiles.length).toBe(39);
    const topOfA = Math.max(...plan.tiles.filter((t) => t.moduleId === 'a').flatMap((t) => t.verts.map((v) => v[1])));
    const bottomOfB = Math.min(...plan.tiles.filter((t) => t.moduleId === 'b').flatMap((t) => t.verts.map((v) => v[1])));
    expect(Math.abs(topOfA - bottomOfB)).toBeLessThan(0.01);
  });

  it('a diamond stacks on a ball too, but nothing stacks on a pointed tetrahedron', () => {
    const ok = planDesign({ name: 't', modules: [{ id: 'a', type: 'gem', pos: [0, 0], shape: 'icosa' }, { id: 'b', type: 'gem', pos: [0, 0], shape: 'octa' }] }, profile);
    expect(ok.issues.filter((i) => i.level === 'error')).toEqual([]);
    const tip = planDesign({ name: 't', modules: [{ id: 'a', type: 'gem', pos: [0, 0], shape: 'tetra' }, { id: 'b', type: 'gem', pos: [0, 0], shape: 'octa' }] }, profile);
    expect(tip.issues.map((i) => i.code)).toContain('stackOnPointed');
  });
});
