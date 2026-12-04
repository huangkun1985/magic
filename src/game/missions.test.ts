import { describe, expect, it } from 'vitest';
import { BRAND_PROFILES, planDesign, type Module } from '../core';
import { measure } from './measure';
import { checkMission, missionStars, MISSIONS } from './missions';

const profile = BRAND_PROFILES[0];
const U = profile.unit.mm;
const tilesOf = (...modules: Module[]) => planDesign({ name: 't', modules }, profile).tiles;
const plan = (...modules: Module[]) => planDesign({ name: 't', modules }, profile);
const mission = (id: string) => MISSIONS.find((m) => m.id === id)!;

describe('measures', () => {
  it('a closed cube: 6 faces, 12 edges, 8 corners', () => {
    const m = measure(tilesOf({ id: 'c', type: 'box', pos: [0, 0], size: [1, 1, 1], floor: true, roof: 'flat' }), U);
    expect(m).toMatchObject({ faces: 6, edges: 12, vertices: 8, closed: true, heightCells: 1 });
    expect(m.vertices - m.edges + m.faces).toBe(2);
  });

  it('an open box is not closed', () => {
    expect(measure(tilesOf({ id: 'c', type: 'box', pos: [0, 0], size: [1, 1, 1], floor: true }), U).closed).toBe(false);
  });

  it('square pyramid: 5 faces, 8 edges, 5 corners', () => {
    const m = measure(tilesOf({ id: 'p', type: 'box', pos: [0, 0], size: [1, 1, 0], floor: true, roof: 'pyramid' }), U);
    expect(m).toMatchObject({ faces: 5, edges: 8, vertices: 5, closed: true });
  });

  it('diamond (octahedron): 8 triangles, 12 edges, 6 corners', () => {
    const m = measure(tilesOf({ id: 'g', type: 'gem', pos: [0, 0], shape: 'octa' }), U);
    expect(m).toMatchObject({ faces: 8, edges: 12, vertices: 6, closed: true });
    expect(m.byGroup.triangle).toBe(8);
  });

  it('floor area and perimeter of a 2 x 3 slab', () => {
    const m = measure(tilesOf({ id: 's', type: 'slab', pos: [0, 0], size: [2, 3] }), U);
    expect(m.floorArea).toBe(6);
    expect(m.floorPerimeter).toBe(10);
  });

  it('symmetry: a box is, a box with a tower on one corner is not', () => {
    expect(measure(tilesOf({ id: 'b', type: 'box', pos: [0, 0], size: [2, 1, 1] }), U).symmetric).toBe(true);
    const lop = tilesOf({ id: 'b', type: 'box', pos: [0, 0], size: [2, 2, 1] }, { id: 't', type: 'tower', pos: [3, 0], height: 2, roof: 'none' });
    expect(measure(lop, U).symmetric).toBe(false);
  });

  it('height in cells', () => {
    expect(measure(tilesOf({ id: 't', type: 'tower', pos: [0, 0], height: 3, roof: 'none' }), U).heightCells).toBe(3);
  });
});

describe('maths missions', () => {
  it('the cube mission passes with a closed cube, not an open one', () => {
    const cube = plan({ id: 'c', type: 'box', pos: [0, 0], size: [1, 1, 1], floor: true, roof: 'flat' });
    expect(checkMission(mission('cube12'), cube.tiles, U, cube.ok).done).toBe(true);
    const open = plan({ id: 'c', type: 'box', pos: [0, 0], size: [1, 1, 1], floor: true });
    const st = checkMission(mission('cube12'), open.tiles, U, open.ok);
    expect(st.done).toBe(false);
    expect(st.goals.find((g) => g.goal.type === 'closed')!.ok).toBe(false);
  });

  it('area 6 passes with a 2 x 3 slab, fails with 2 x 2', () => {
    const six = plan({ id: 's', type: 'slab', pos: [0, 0], size: [2, 3] });
    expect(checkMission(mission('area6'), six.tiles, U, six.ok).done).toBe(true);
    const four = plan({ id: 's', type: 'slab', pos: [0, 0], size: [2, 2] });
    expect(checkMission(mission('area6'), four.tiles, U, four.ok).done).toBe(false);
  });

  it('area 9 with the shortest outline (3 x 3)', () => {
    const sq = plan({ id: 's', type: 'slab', pos: [0, 0], size: [3, 3] });
    expect(checkMission(mission('area9p12'), sq.tiles, U, sq.ok).done).toBe(true);
  });

  it('pyramid mission', () => {
    const p = plan({ id: 'p', type: 'box', pos: [0, 0], size: [1, 1, 0], floor: true, roof: 'pyramid' });
    expect(checkMission(mission('pyramid'), p.tiles, U, p.ok).done).toBe(true);
  });

  it('an empty build meets nothing', () => {
    for (const m of MISSIONS) expect(checkMission(m, [], U, true).done).toBe(false);
  });

  it('stars', () => {
    expect(missionStars(true, 10, 60)).toBe(3);
    expect(missionStars(true, 100, 60)).toBe(2);
    expect(missionStars(false, 10, 60)).toBe(1);
  });
});

describe('missions that need special builds', () => {
  it('the bridge preset has a span and stands', async () => {
    const { PRESETS } = await import('../presets');
    const p = PRESETS.find((x) => x.design.name === '拱橋')!;
    const pl = planDesign(p.design, profile);
    expect(checkMission(mission('bridge'), pl.tiles, U, pl.ok).done).toBe(true);
    // A plain box has nothing up in the air.
    const box = plan({ id: 'b', type: 'box', pos: [0, 0], size: [2, 2, 1], floor: true });
    expect(measure(box.tiles, U).span).toBe(false);
  });

  it('a tent with a floor is a triangular prism: 5 faces, 9 edges, 6 corners', () => {
    const t = plan({ id: 'f', type: 'slab', pos: [0, 0], size: [1, 1] }, { id: 't', type: 'tent', pos: [0, 0], length: 1, y: 0 });
    const m = measure(t.tiles, U);
    expect([m.faces, m.edges, m.vertices, m.closed]).toEqual([5, 9, 6, true]);
  });
});

describe('hand-built solids (tiles turned by hand, a hair off the exact angle)', () => {
  it('a square pyramid from a floor tile and four triangles turned to 55° counts as 5 faces, 8 edges, 5 corners', () => {
    const tri = (id: string, edge: [[number, number, number], [number, number, number]], toward: 'front' | 'back' | 'left' | 'right'): Module => ({ id, type: 'flap', edge, toward, shape: 'triEq', tilt: 55, color: 'yellow' });
    const p = plan(
      { id: 's', type: 'slab', pos: [0, 0], size: [1, 1] },
      tri('a', [[0, 0, 0], [1, 0, 0]], 'front'),
      tri('b', [[0, 0, 1], [1, 0, 1]], 'back'),
      tri('c', [[0, 0, 0], [0, 0, 1]], 'right'),
      tri('d', [[1, 0, 0], [1, 0, 1]], 'left'),
    );
    const m = measure(p.tiles, U);
    expect([m.faces, m.edges, m.vertices, m.closed]).toEqual([5, 8, 5, true]);
    expect(checkMission(mission('pyramid'), p.tiles, U, true).done).toBe(true);
  });
});

describe('voice lines', () => {
  it('every mission card is read out with its title and all of its goals', async () => {
    const { t } = await import('../i18n');
    const M = t.game.mission;
    for (const m of MISSIONS) {
      const c = M.cards[m.id];
      expect(c).toBeDefined();
      const line = t.game.voice.missionIntro(c.title, c.brief, m.goals.map(M.goal));
      expect(line).toContain(c.title);
      for (const g of m.goals) expect(line).toContain(M.goal(g));
    }
  });

  it('every puzzle level is introduced with its name and how many gaps it has', async () => {
    const { t } = await import('../i18n');
    const { puzzleLadder } = await import('./puzzle');
    puzzleLadder(profile).forEach((l, i) => {
      const line = t.game.voice.puzzleIntro(t.game.levelNo(i + 1), l.name, l.slots.length, !l.help.autoTilt);
      expect(line).toContain(l.name);
      expect(line).toContain(`${l.slots.length} 個窿`);
      expect(line.includes('轉啱角度')).toBe(!l.help.autoTilt);
    });
  });
});
