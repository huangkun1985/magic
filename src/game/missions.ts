import type { Tile } from '../core';
import { measure, type Measures, type ShapeGroup } from './measure';

/**
 * 數學工程師: mission cards played in the DIY studio. Each card has goals that are checked live
 * from the planned tiles (counts, edges, faces, corners, height, symmetry, floor area and
 * perimeter), so the maths happens while building. Pure: the words live in i18n.
 */

export type Goal =
  /** Exactly n tiles of a shape (squares, triangles, rectangles). */
  | { type: 'shape'; shape: ShapeGroup; n: number }
  /** Nothing but these shapes. */
  | { type: 'only'; shapes: ShapeGroup[] }
  | { type: 'total'; n: number }
  | { type: 'totalMax'; n: number }
  | { type: 'totalMin'; n: number }
  | { type: 'height'; n: number }
  | { type: 'closed' }
  | { type: 'edges'; n: number }
  | { type: 'faces'; n: number }
  | { type: 'vertices'; n: number }
  | { type: 'symmetric' }
  | { type: 'area'; n: number }
  | { type: 'perimeter'; n: number }
  | { type: 'span' }
  | { type: 'colours'; n: number }
  /** Stands up and holds together (no errors from the checks). */
  | { type: 'stable' };

export interface Mission {
  id: string;
  /** 1 (3–4 歲) … 5 (8 歲以上). */
  tier: number;
  emoji: string;
  goals: Goal[];
  /** Seconds for the third star. */
  par: number;
}

export const MISSIONS: Mission[] = [
  { id: 'tower2', tier: 1, emoji: '🗼', goals: [{ type: 'height', n: 2 }, { type: 'stable' }], par: 90 },
  { id: 'ten-squares', tier: 1, emoji: '🟦', goals: [{ type: 'shape', shape: 'square', n: 10 }, { type: 'only', shapes: ['square'] }], par: 120 },
  { id: 'colours3', tier: 1, emoji: '🌈', goals: [{ type: 'colours', n: 3 }, { type: 'totalMin', n: 6 }], par: 150 },
  { id: 'tri3sq2', tier: 2, emoji: '🔺', goals: [{ type: 'shape', shape: 'triangle', n: 3 }, { type: 'shape', shape: 'square', n: 2 }, { type: 'total', n: 5 }], par: 150 },
  { id: 'area6', tier: 2, emoji: '🧮', goals: [{ type: 'area', n: 6 }], par: 120 },
  { id: 'cube12', tier: 3, emoji: '🎲', goals: [{ type: 'closed' }, { type: 'edges', n: 12 }, { type: 'faces', n: 6 }], par: 150 },
  { id: 'mirror', tier: 3, emoji: '🦋', goals: [{ type: 'symmetric' }, { type: 'totalMin', n: 8 }, { type: 'stable' }], par: 240 },
  { id: 'area8p12', tier: 3, emoji: '📐', goals: [{ type: 'area', n: 8 }, { type: 'perimeter', n: 12 }], par: 180 },
  { id: 'pyramid', tier: 4, emoji: '🔼', goals: [{ type: 'closed' }, { type: 'faces', n: 5 }, { type: 'edges', n: 8 }, { type: 'vertices', n: 5 }], par: 240 },
  { id: 'tall4', tier: 4, emoji: '🏙️', goals: [{ type: 'height', n: 4 }, { type: 'totalMax', n: 24 }, { type: 'stable' }], par: 240 },
  { id: 'bridge', tier: 4, emoji: '🌉', goals: [{ type: 'span' }, { type: 'stable' }], par: 300 },
  { id: 'prism', tier: 5, emoji: '⛺', goals: [{ type: 'closed' }, { type: 'faces', n: 5 }, { type: 'edges', n: 9 }, { type: 'vertices', n: 6 }], par: 300 },
  { id: 'area9p12', tier: 5, emoji: '🧩', goals: [{ type: 'area', n: 9 }, { type: 'perimeter', n: 12 }], par: 240 },
  { id: 'euler', tier: 5, emoji: '💎', goals: [{ type: 'closed' }, { type: 'only', shapes: ['triangle'] }, { type: 'faces', n: 8 }, { type: 'edges', n: 12 }], par: 360 },
];

export interface GoalState {
  goal: Goal;
  ok: boolean;
  /** What the build has now, to show next to the goal (e.g. edges so far). */
  now: number | boolean;
}

export function checkGoal(g: Goal, m: Measures, stable: boolean): GoalState {
  const is = (now: number, ok: boolean): GoalState => ({ goal: g, ok, now });
  switch (g.type) {
    case 'shape':
      return is(m.byGroup[g.shape], m.byGroup[g.shape] === g.n);
    case 'only': {
      const other = (Object.keys(m.byGroup) as ShapeGroup[]).filter((k) => !g.shapes.includes(k)).reduce((a, k) => a + m.byGroup[k], 0);
      return is(other, m.total > 0 && other === 0);
    }
    case 'total':
      return is(m.total, m.total === g.n);
    case 'totalMax':
      return is(m.total, m.total > 0 && m.total <= g.n);
    case 'totalMin':
      return is(m.total, m.total >= g.n);
    case 'height':
      return is(m.heightCells, m.heightCells >= g.n);
    case 'closed':
      return { goal: g, ok: m.closed, now: m.closed };
    case 'edges':
      return is(m.edges, m.edges === g.n);
    case 'faces':
      return is(m.faces, m.faces === g.n);
    case 'vertices':
      return is(m.vertices, m.vertices === g.n);
    case 'symmetric':
      return { goal: g, ok: m.total > 0 && m.symmetric, now: m.symmetric };
    case 'area':
      return is(m.floorArea, Math.abs(m.floorArea - g.n) < 0.01);
    case 'perimeter':
      return is(m.floorPerimeter, Math.abs(m.floorPerimeter - g.n) < 0.01);
    case 'span':
      return { goal: g, ok: m.span, now: m.span };
    case 'colours':
      return is(m.colours, m.colours >= g.n);
    case 'stable':
      return { goal: g, ok: m.total > 0 && stable, now: stable };
  }
}

export interface MissionState {
  goals: GoalState[];
  done: boolean;
  measures: Measures;
}

/** Live check of a mission against the build. `stable`: the build has no errors. */
export function checkMission(mission: Mission, tiles: Tile[], U: number, stable: boolean): MissionState {
  const measures = measure(tiles, U);
  const goals = mission.goals.map((g) => checkGoal(g, measures, stable));
  return { goals, done: goals.every((g) => g.ok), measures };
}

/** Stars: goals met; also stands up; also within the time. */
export function missionStars(stable: boolean, seconds: number, par: number): 1 | 2 | 3 {
  if (!stable) return 1;
  return seconds <= par ? 3 : 2;
}
